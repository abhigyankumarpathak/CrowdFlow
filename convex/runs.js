import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { LIMITS, checkSettings, checkVenue, ownedPlan } from './checks';
import { comparisonValidator, settingsValidator, venueValidator } from './schema';

export const latest = query({
  args: { workspaceId: v.string(), planId: v.string() },
  handler: async (ctx, { workspaceId, planId }) => {
    const plan = await ownedPlan(ctx, workspaceId, planId);
    if (!plan) return null;
    return ctx.db
      .query('runs')
      .withIndex('by_plan', (q) => q.eq('planId', plan._id))
      .order('desc')
      .first();
  },
});

/** Save a staffing comparison and keep only the most recent few. */
export const save = mutation({
  args: {
    workspaceId: v.string(),
    planId: v.string(),
    seed: v.number(),
    settings: settingsValidator,
    venue: venueValidator,
    comparison: comparisonValidator,
  },
  handler: async (ctx, { workspaceId, planId, seed, settings, venue, comparison }) => {
    const plan = await ownedPlan(ctx, workspaceId, planId);
    if (!plan) throw new ConvexError('Plan not found.');
    checkSettings(settings);
    checkVenue(venue);
    if (comparison.rows.length > 30) throw new ConvexError('Too many rows.');
    await ctx.db.insert('runs', {
      workspaceId,
      planId: plan._id,
      seed,
      settings,
      venue,
      comparison,
      createdAt: Date.now(),
    });
    const runs = await ctx.db
      .query('runs')
      .withIndex('by_plan', (q) => q.eq('planId', plan._id))
      .order('desc')
      .take(LIMITS.runsPerPlan + 20);
    for (const old of runs.slice(LIMITS.runsPerPlan)) await ctx.db.delete('runs', old._id);
  },
});
