import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { LIMITS, checkSettings, checkVenue, checkWorkspaceId, cleanName, ownedPlan } from './checks';
import { settingsValidator, venueValidator } from './schema';

export const list = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    checkWorkspaceId(workspaceId);
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_workspace', (q) => q.eq('workspaceId', workspaceId))
      .order('desc')
      .take(LIMITS.plans);
    return plans.map((p) => ({
      _id: p._id,
      name: p.name,
      attendance: p.settings.attendance,
      totalStaff: p.settings.totalStaff,
      updatedAt: p.updatedAt,
    }));
  },
});

export const get = query({
  args: { workspaceId: v.string(), planId: v.string() },
  handler: (ctx, { workspaceId, planId }) => ownedPlan(ctx, workspaceId, planId),
});

export const create = mutation({
  args: { workspaceId: v.string(), name: v.string(), settings: settingsValidator, venue: venueValidator },
  handler: async (ctx, { workspaceId, name, settings, venue }) => {
    checkWorkspaceId(workspaceId);
    checkSettings(settings);
    checkVenue(venue);
    const existing = await ctx.db
      .query('plans')
      .withIndex('by_workspace', (q) => q.eq('workspaceId', workspaceId))
      .take(LIMITS.plans);
    if (existing.length >= LIMITS.plans) throw new ConvexError('Delete an old plan before adding a new one.');
    const now = Date.now();
    return ctx.db.insert('plans', {
      workspaceId,
      name: cleanName(name),
      schemaVersion: 1,
      settings,
      venue,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    workspaceId: v.string(),
    planId: v.string(),
    name: v.optional(v.string()),
    settings: v.optional(settingsValidator),
    venue: v.optional(venueValidator),
  },
  handler: async (ctx, { workspaceId, planId, name, settings, venue }) => {
    const plan = await ownedPlan(ctx, workspaceId, planId);
    if (!plan) throw new ConvexError('Plan not found.');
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

export const remove = mutation({
  args: { workspaceId: v.string(), planId: v.string() },
  handler: async (ctx, { workspaceId, planId }) => {
    const plan = await ownedPlan(ctx, workspaceId, planId);
    if (!plan) return;
    const runs = await ctx.db
      .query('runs')
      .withIndex('by_plan', (q) => q.eq('planId', plan._id))
      .take(LIMITS.runsPerPlan + 20);
    for (const run of runs) await ctx.db.delete('runs', run._id);
    await ctx.db.delete('plans', plan._id);
  },
});
