import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const settingsValidator = v.object({
  attendance: v.number(),
  durationMinutes: v.number(),
  arrivalPattern: v.union(v.literal('steady'), v.literal('early'), v.literal('waves'), v.literal('custom')),
  // Arrivals in each time interval. Used only when the pattern is "custom".
  customArrivals: v.array(v.number()),
  totalStaff: v.number(),
  // Attendees visit stations in this order.
  stations: v.array(
    v.object({ id: v.string(), name: v.string(), staff: v.number(), serviceSeconds: v.number() }),
  ),
});

export const venueValidator = v.object({
  // All lengths are in meters.
  width: v.number(),
  height: v.number(),
  objects: v.array(
    v.object({
      id: v.string(),
      type: v.union(
        v.literal('entrance'),
        v.literal('exit'),
        v.literal('wall'),
        v.literal('table'),
        v.literal('booth'),
        v.literal('station'),
      ),
      x: v.number(),
      y: v.number(),
      w: v.number(),
      h: v.number(),
      stationId: v.optional(v.string()),
    }),
  ),
});

const planResult = v.object({
  staff: v.array(v.number()),
  meanWait: v.number(),
  medianWait: v.number(),
  p95Wait: v.number(),
  peakQueue: v.number(),
  peakQueues: v.array(v.number()),
  perHour: v.number(),
  finished: v.number(),
  unfinished: v.number(),
});

export const comparisonValidator = v.object({
  trials: v.number(),
  splitsTested: v.number(),
  current: planResult,
  best: planResult,
  rows: v.array(planResult),
  improved: v.boolean(),
  headline: v.string(),
  detail: v.string(),
});

export default defineSchema({
  plans: defineTable({
    workspaceId: v.string(),
    name: v.string(),
    schemaVersion: v.number(),
    settings: settingsValidator,
    venue: venueValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_workspace', ['workspaceId', 'updatedAt']),

  runs: defineTable({
    workspaceId: v.string(),
    planId: v.id('plans'),
    seed: v.number(),
    settings: settingsValidator,
    venue: venueValidator,
    comparison: comparisonValidator,
    createdAt: v.number(),
  }).index('by_plan', ['planId', 'createdAt']),
});
