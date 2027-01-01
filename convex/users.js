import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { ConvexError, v } from 'convex/values';
import { components } from './_generated/api';
import { internalMutation, mutation, query } from './_generated/server';
import { currentUserId, maybeUsername, requireUser, signedInUserId } from './access';

/** Called once for each new account. The auth components keep the username and password. */
export const createUser = internalMutation({
  args: { method: v.object({ name: v.literal('usernamePassword'), profile: v.object({}) }) },
  returns: v.id('users'),
  handler: (ctx) => ctx.db.insert('users', {}),
});

/**
 * Called the first time a Google account signs in. Nothing from the Google
 * profile is kept: no name, email or picture. The Google component keeps only
 * Google's number for the account, to recognize it next time.
 */
export const createGoogleUser = internalMutation({
  args: { method: v.object({ name: v.literal('google'), profile: vGoogleProfile }) },
  returns: v.id('users'),
  handler: (ctx) => ctx.db.insert('users', { google: true }),
});

const linkTo = (ctx, primaryId) =>
  ctx.db
    .query('userLinks')
    .withIndex('by_primary', (q) => q.eq('primaryId', primaryId))
    .first();

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await currentUserId(ctx);
    if (!userId) return null;
    const [user, username, link, signedIn] = await Promise.all([
      ctx.db.get('users', userId),
      maybeUsername(ctx, userId),
      linkTo(ctx, userId),
      signedInUserId(ctx),
    ]);
    return {
      username,
      // An account made with Google has no username until its owner chooses one.
      needsUsername: !username,
      // Made with Google, so it has no password to change.
      google: user?.google === true,
      // A username account that can also be opened with Google.
      googleAdded: Boolean(link),
      // Signed in this time through an added Google sign-in.
      viaAddedGoogle: signedIn !== userId,
    };
  },
});

/** A username for an account made with Google, so people can share plans with it. */
export const chooseUsername = mutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const userId = await requireUser(ctx);
    if ((await ctx.db.get('users', userId))?.google !== true) throw new ConvexError('This account already has a username.');
    if (await maybeUsername(ctx, userId)) throw new ConvexError('This account already has a username.');
    const result = await ctx.runMutation(components.authUsername.public.setUsername, { userId, username });
    return result.success ? { success: true } : { success: false, userError: result.userError };
  },
});

const LINK_MINUTES = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function hash(code) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Step 1 of adding Google to a username account: remember, for 15 minutes,
 * that the browser holding this one-time code is about to sign in with Google
 * on this account's behalf.
 */
export const startGoogleLink = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    if (!UUID.test(code)) throw new ConvexError('Invalid request.');
    const primaryId = await requireUser(ctx);
    if ((await signedInUserId(ctx)) !== primaryId) throw new ConvexError('Sign in with your username and password to add Google.');
    if ((await ctx.db.get('users', primaryId))?.google) throw new ConvexError('This account already signs in with Google.');
    if (await linkTo(ctx, primaryId)) throw new ConvexError('Google sign-in is already added to this account.');
    for (const old of await ctx.db
      .query('linkRequests')
      .withIndex('by_primary', (q) => q.eq('primaryId', primaryId))
      .take(20)) {
      await ctx.db.delete('linkRequests', old._id);
    }
    await ctx.db.insert('linkRequests', { primaryId, codeHash: await hash(code), expiresAt: Date.now() + LINK_MINUTES * 60_000 });
  },
});

/**
 * Step 2, back from Google: make the Google account open the username account.
 * Anything the Google account already had (its plans, plans shared with it)
 * moves to the username account, so nothing is lost.
 */
export const finishGoogleLink = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    if (!UUID.test(code)) throw new ConvexError('Invalid request.');
    const codeHash = await hash(code);
    const request = await ctx.db
      .query('linkRequests')
      .withIndex('by_code', (q) => q.eq('codeHash', codeHash))
      .unique();
    if (!request || request.expiresAt < Date.now()) {
      if (request) await ctx.db.delete('linkRequests', request._id);
      throw new ConvexError('Adding Google took too long. Sign in with your username and try again.');
    }
    await ctx.db.delete('linkRequests', request._id);
    const googleId = await signedInUserId(ctx);
    const primaryId = request.primaryId;
    if (!googleId || (await ctx.db.get('users', googleId))?.google !== true) {
      throw new ConvexError('Google sign-in didn’t finish. Try again.');
    }
    if (googleId === primaryId) return;
    const existing = await ctx.db
      .query('userLinks')
      .withIndex('by_user', (q) => q.eq('userId', googleId))
      .unique();
    if (existing) {
      if (existing.primaryId === primaryId) return;
      throw new ConvexError('That Google account already opens a different CrowdFlow account.');
    }
    if (await linkTo(ctx, primaryId)) throw new ConvexError('Google sign-in is already added to this account.');

    // Move what the Google account had.
    for (const plan of await ctx.db
      .query('plans')
      .withIndex('by_owner', (q) => q.eq('ownerId', googleId))
      .take(1000)) {
      await ctx.db.patch('plans', plan._id, { ownerId: primaryId });
    }
    for (const member of await ctx.db
      .query('members')
      .withIndex('by_user', (q) => q.eq('userId', googleId))
      .take(1000)) {
      const plan = await ctx.db.get('plans', member.planId);
      const already = await ctx.db
        .query('members')
        .withIndex('by_plan_user', (q) => q.eq('planId', member.planId).eq('userId', primaryId))
        .unique();
      if (!plan || plan.ownerId === primaryId || already) await ctx.db.delete('members', member._id);
      else await ctx.db.patch('members', member._id, { userId: primaryId });
    }
    await ctx.runMutation(components.authUsername.public.deleteUsername, { userId: googleId });
    await ctx.db.insert('userLinks', { userId: googleId, primaryId });
  },
});

/** Stop Google from opening this account. Signing in with Google afterwards makes a separate, empty account. */
export const removeGoogleLink = mutation({
  args: {},
  handler: async (ctx) => {
    const primaryId = await requireUser(ctx);
    const viaGoogle = (await signedInUserId(ctx)) !== primaryId;
    const link = await linkTo(ctx, primaryId);
    if (link) await ctx.db.delete('userLinks', link._id);
    return { signOut: viaGoogle };
  },
});
