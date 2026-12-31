import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { currentUserId, membership, planAccess, requirePlan, requireUser, usernameOf } from './access';
import { LIMITS, checkPlanMatches, checkSettings, checkVenue, checkWorkspaceId, cleanName } from './checks';
import { settingsValidator, venueValidator } from './schema';

const target = { workspaceId: v.string(), planId: v.string() };

const summary = (p) => ({
  _id: p._id,
  name: p.name,
  attendance: p.settings.attendance,
  totalStaff: p.settings.totalStaff,
  updatedAt: p.updatedAt,
});

const browserPlans = (ctx, workspaceId) =>
  ctx.db
    .query('plans')
    .withIndex('by_workspace', (q) => q.eq('workspaceId', workspaceId))
    .order('desc')
    .take(LIMITS.plans);

const accountPlans = (ctx, userId) =>
  ctx.db
    .query('plans')
    .withIndex('by_owner', (q) => q.eq('ownerId', userId))
    .order('desc')
    .take(LIMITS.plans);

/** Plans in this browser, in the account, and shared with the account. */
export const list = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    checkWorkspaceId(workspaceId);
    const userId = await currentUserId(ctx);
    const browser = (await browserPlans(ctx, workspaceId)).map(summary);
    if (!userId) return { signedIn: false, browser, account: [], shared: [] };

    const memberships = await ctx.db
      .query('members')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(LIMITS.plans);
    const shared = [];
    for (const { planId } of memberships) {
      const plan = await ctx.db.get('plans', planId);
      if (plan) shared.push({ ...summary(plan), owner: await usernameOf(ctx, plan.ownerId) });
    }
    shared.sort((a, b) => b.updatedAt - a.updatedAt);
    return { signedIn: true, browser, account: (await accountPlans(ctx, userId)).map(summary), shared };
  },
});

export const get = query({
  args: target,
  handler: async (ctx, args) => {
    const access = await planAccess(ctx, args);
    if (!access) return null;
    const { _id, name, settings, venue, ownerId } = access.plan;
    return { _id, name, settings, venue, role: access.role, inAccount: Boolean(ownerId) };
  },
});

/** Insert a new plan for the signed-in account, or for this browser. */
export async function insertPlan(ctx, workspaceId, { name, settings, venue }) {
  checkWorkspaceId(workspaceId);
  checkSettings(settings);
  checkVenue(venue);
  const userId = await currentUserId(ctx);
  const existing = userId ? await accountPlans(ctx, userId) : await browserPlans(ctx, workspaceId);
  if (existing.length >= LIMITS.plans) throw new ConvexError('Delete an old plan before adding a new one.');
  const now = Date.now();
  return ctx.db.insert('plans', {
    ...(userId ? { ownerId: userId } : { workspaceId }),
    name: cleanName(name),
    schemaVersion: 1,
    settings,
    venue,
    createdAt: now,
    updatedAt: now,
  });
}

export const create = mutation({
  args: { workspaceId: v.string(), name: v.string(), settings: settingsValidator, venue: venueValidator },
  handler: (ctx, { workspaceId, ...plan }) => {
    // New plans, including imported ones, must be whole. Copies of saved plans are taken as they are.
    checkPlanMatches(plan.settings, plan.venue);
    return insertPlan(ctx, workspaceId, plan);
  },
});

export const update = mutation({
  args: {
    ...target,
    name: v.optional(v.string()),
    settings: v.optional(settingsValidator),
    venue: v.optional(venueValidator),
  },
  handler: async (ctx, { workspaceId, planId, name, settings, venue }) => {
    const { plan } = await requirePlan(ctx, { workspaceId, planId });
    const changes = { updatedAt: Date.now() };
    if (name !== undefined) changes.name = cleanName(name);
    if (settings) {
      checkSettings(settings);
      changes.settings = settings;
    }
    if (venue) {
      checkVenue(venue);
      changes.venue = venue;
    }
    await ctx.db.patch('plans', plan._id, changes);
  },
});

/** Move this browser's plans into the signed-in account, as far as there is room. */
export const addToAccount = mutation({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    checkWorkspaceId(workspaceId);
    const userId = await requireUser(ctx);
    const plans = await browserPlans(ctx, workspaceId);
    const room = LIMITS.plans - (await accountPlans(ctx, userId)).length;
    for (const plan of plans.slice(0, room)) {
      await ctx.db.patch('plans', plan._id, { ownerId: userId, workspaceId: undefined });
    }
    return { left: Math.max(0, plans.length - room) };
  },
});

/** Owners delete the plan. Invited editors only remove it from their own list. */
export const remove = mutation({
  args: target,
  handler: async (ctx, args) => {
    const access = await planAccess(ctx, args);
    if (!access) return;
    const { plan, role, userId } = access;
    if (role === 'editor') {
      const member = await membership(ctx, plan._id, userId);
      await ctx.db.delete('members', member._id);
      return;
    }
    const runs = await ctx.db
      .query('runs')
      .withIndex('by_plan', (q) => q.eq('planId', plan._id))
      .take(LIMITS.runsPerPlan + 20);
    for (const run of runs) await ctx.db.delete('runs', run._id);
    const members = await ctx.db
      .query('members')
      .withIndex('by_plan_user', (q) => q.eq('planId', plan._id))
      .take(LIMITS.members + 20);
    for (const member of members) await ctx.db.delete('members', member._id);
    await ctx.db.delete('plans', plan._id);
  },
});
