import { ConvexError, v } from 'convex/values';
import { components } from './_generated/api';
import { mutation, query } from './_generated/server';
import { membership, planAccess, requireAccountOwner, usernameOf } from './access';
import { LIMITS, checkShareToken } from './checks';
import { insertPlan } from './plans';

const target = { workspaceId: v.string(), planId: v.string() };

const planMembers = (ctx, planId) =>
  ctx.db
    .query('members')
    .withIndex('by_plan_user', (q) => q.eq('planId', planId))
    .take(LIMITS.members);

async function planByToken(ctx, token) {
  checkShareToken(token);
  return ctx.db
    .query('plans')
    .withIndex('by_share_token', (q) => q.eq('shareToken', token))
    .unique();
}

/** Link and invited people. Only the owner's account can see them. */
export const settings = query({
  args: target,
  handler: async (ctx, args) => {
    const access = await planAccess(ctx, args);
    if (access?.role !== 'owner' || !access.userId) return null;
    const members = [];
    for (const { userId } of await planMembers(ctx, access.plan._id)) {
      members.push({ userId, username: await usernameOf(ctx, userId) });
    }
    return { token: access.plan.shareToken ?? null, members };
  },
});

/**
 * Turn the view link on with a new random code, or off with null. The browser
 * makes the code because random numbers inside Convex mutations are seeded.
 */
export const setLink = mutation({
  args: { ...target, token: v.union(v.string(), v.null()) },
  handler: async (ctx, { token, ...args }) => {
    const { plan } = await requireAccountOwner(ctx, args);
    if (token && (await planByToken(ctx, token))) throw new ConvexError('Try creating the link again.');
    await ctx.db.patch('plans', plan._id, { shareToken: token ?? undefined });
  },
});

export const invite = mutation({
  args: { ...target, username: v.string() },
  handler: async (ctx, { username, ...args }) => {
    const { plan, userId: ownerId } = await requireAccountOwner(ctx, args);
    const found = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: username.trim() });
    const userId = found && ctx.db.normalizeId('users', found);
    if (!userId) throw new ConvexError('No account has that username. Check the spelling, or ask them to sign up first.');
    if (userId === ownerId) throw new ConvexError('You already own this plan.');
    if (await membership(ctx, plan._id, userId)) throw new ConvexError('This person can already edit the plan.');
    if ((await planMembers(ctx, plan._id)).length >= LIMITS.members) {
      throw new ConvexError(`You can invite up to ${LIMITS.members} people.`);
    }
    await ctx.db.insert('members', { planId: plan._id, userId });
  },
});

export const removeMember = mutation({
  args: { ...target, userId: v.id('users') },
  handler: async (ctx, { userId, ...args }) => {
    const { plan } = await requireAccountOwner(ctx, args);
    const member = await membership(ctx, plan._id, userId);
    if (member) await ctx.db.delete('members', member._id);
  },
});

/** What someone with the link sees. Leaves out who owns or edits the plan. */
export const view = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const plan = await planByToken(ctx, token);
    if (!plan) return null;
    const run = await ctx.db
      .query('runs')
      .withIndex('by_plan', (q) => q.eq('planId', plan._id))
      .order('desc')
      .first();
    return {
      name: plan.name,
      settings: plan.settings,
      venue: plan.venue,
      run: run && { model: run.model, settings: run.settings, venue: run.venue, comparison: run.comparison },
    };
  },
});

/** Save a separate copy that belongs to the viewer. */
export const copy = mutation({
  args: { workspaceId: v.string(), token: v.string() },
  handler: async (ctx, { workspaceId, token }) => {
    const plan = await planByToken(ctx, token);
    if (!plan) throw new ConvexError('This link no longer works.');
    const name = `Copy of ${plan.name}`.slice(0, 80);
    return insertPlan(ctx, workspaceId, { name, settings: plan.settings, venue: plan.venue });
  },
});
