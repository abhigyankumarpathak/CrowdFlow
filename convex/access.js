import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError } from 'convex/values';
import { components } from './_generated/api';
import { checkWorkspaceId } from './checks';

/** The account signed in, as stored: a Google sign-in added to another account is still its own row. */
export async function signedInUserId(ctx) {
  const id = await getAuthUserId(ctx);
  return id && (await ctx.db.get('users', id)) ? id : null;
}

/** The account that is acting. A Google sign-in added to an account acts as that account. */
export async function currentUserId(ctx) {
  const id = await signedInUserId(ctx);
  if (!id) return null;
  const link = await ctx.db
    .query('userLinks')
    .withIndex('by_user', (q) => q.eq('userId', id))
    .unique();
  return link ? link.primaryId : id;
}

export async function requireUser(ctx) {
  const userId = await currentUserId(ctx);
  if (!userId) throw new ConvexError('Sign in to do this.');
  return userId;
}

export async function usernameOf(ctx, userId) {
  return (await ctx.runQuery(components.authUsername.public.getUsername, { userId })) ?? 'Unknown user';
}

/** The username, or null for an account made with Google that hasn't chosen one yet. */
export function maybeUsername(ctx, userId) {
  return ctx.runQuery(components.authUsername.public.getUsername, { userId });
}

export function membership(ctx, planId, userId) {
  return ctx.db
    .query('members')
    .withIndex('by_plan_user', (q) => q.eq('planId', planId).eq('userId', userId))
    .unique();
}

/**
 * The plan and what the caller may do with it, or null.
 *
 * - "owner": the account that owns it, or the browser that made it when no account does.
 * - "editor": an account the owner invited.
 */
export async function planAccess(ctx, { workspaceId, planId }) {
  checkWorkspaceId(workspaceId);
  const id = ctx.db.normalizeId('plans', planId);
  const plan = id && (await ctx.db.get('plans', id));
  if (!plan) return null;
  if (!plan.ownerId) return plan.workspaceId === workspaceId ? { plan, role: 'owner', userId: null } : null;
  const userId = await currentUserId(ctx);
  if (!userId) return null;
  if (plan.ownerId === userId) return { plan, role: 'owner', userId };
  return (await membership(ctx, plan._id, userId)) ? { plan, role: 'editor', userId } : null;
}

export async function requirePlan(ctx, args) {
  const access = await planAccess(ctx, args);
  if (!access) throw new ConvexError('You no longer have access to this plan.');
  return access;
}

/** For sharing, which needs an account that owns the plan. */
export async function requireAccountOwner(ctx, args) {
  const access = await requirePlan(ctx, args);
  if (access.role !== 'owner') throw new ConvexError('Only the owner can change sharing.');
  if (!access.userId) throw new ConvexError('Sign in and add this plan to your account to share it.');
  return access;
}
