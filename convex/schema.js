import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const settingsValidator = v.object({
  attendance: v.number(),
  durationMinutes: v.number(),
  arrivalPattern: v.union(v.literal('steady'), v.literal('early'), v.literal('waves'), v.literal('custom')),
  // Arrivals in each time interval. Used only when the pattern is "custom".
  customArrivals: v.array(v.number()),
  totalStaff: v.number(),
  patienceMinutes: v.optional(v.number()), // Average wait before giving up. Missing means nobody does.
  // Attendees visit the stations they choose in this order.
  stations: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      staff: v.number(),
      serviceSeconds: v.number(),
      groupsTogether: v.optional(v.boolean()), // Serve a whole group in one turn.
      visitPercent: v.optional(v.number()), // Missing on older plans, where everyone visits.
    }),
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
  gaveUp: v.optional(v.number()), // Missing on runs from before people could give up.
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
  users: defineTable({}),

  plans: defineTable({
    // A plan belongs to an account, or to one browser until it is added to an account.
    ownerId: v.optional(v.id('users')),
    workspaceId: v.optional(v.string()),
    // Anyone who has this code can view the plan. Missing when the link is off.
    shareToken: v.optional(v.string()),
    name: v.string(),
    schemaVersion: v.number(),
    settings: settingsValidator,
    venue: venueValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_workspace', ['workspaceId', 'updatedAt'])
    .index('by_owner', ['ownerId', 'updatedAt'])
    .index('by_share_token', ['shareToken']),

  // Accounts invited to edit a plan.
  members: defineTable({ planId: v.id('plans'), userId: v.id('users') })
    .index('by_plan_user', ['planId', 'userId'])
    .index('by_user', ['userId']),

  runs: defineTable({
    workspaceId: v.optional(v.string()), // Only on runs saved before accounts were added.
    planId: v.id('plans'),
    model: v.optional(v.number()), // Simulation version. Missing on runs from the first version.
    seed: v.number(),
    settings: settingsValidator,
    venue: venueValidator,
    comparison: comparisonValidator,
    createdAt: v.number(),
  }).index('by_plan', ['planId', 'createdAt']),
});
