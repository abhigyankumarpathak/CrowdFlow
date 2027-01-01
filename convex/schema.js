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
  opensAtMinute: v.optional(v.number()), // Places open this long after the start; earlier arrivals wait in line.
  // Lifelike visitors: off when missing. The other three apply only when it is on.
  lifelike: v.optional(v.boolean()),
  crowd: v.optional(v.union(v.literal('mixed'), v.literal('families'), v.literal('students'), v.literal('needs'), v.literal('browsers'))),
  needs: v.optional(v.boolean()), // restrooms, hunger, thirst and tiredness
  behavior: v.optional(v.record(v.string(), v.number())), // behavior numbers the organizer changed, by name
  // Places people visit. Without visitor groups, attendees visit the ones they choose in this order.
  stations: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      staff: v.number(), // 0 for places not served by staff
      serviceSeconds: v.number(), // per visitor, per use, or the length of a stay
      groupsTogether: v.optional(v.boolean()), // Serve a whole group in one turn.
      visitPercent: v.optional(v.number()), // Missing on older plans, where everyone visits.
      // Missing on older plans, which are all staffed stations.
      kind: v.optional(v.union(v.literal('staffed'), v.literal('self'), v.literal('stay'), v.literal('scheduled'))),
      category: v.optional(v.string()),
      spots: v.optional(v.number()), // people served or held at once, for places without staff
      startMinute: v.optional(v.number()), // scheduled places only
      endMinute: v.optional(v.number()),
      color: v.optional(v.string()), // the organizer's own color, as #rrggbb
    }),
  ),
  // Groups of visitors with their own paths. Missing means one path for everyone.
  visitorGroups: v.optional(
    v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        share: v.number(), // percent of attendance
        // Each stop lists places that do the same job; people pick one.
        stops: v.array(v.object({ places: v.array(v.string()), percent: v.number() })),
      }),
    ),
  ),
});

export const venueValidator = v.object({
  // All lengths are in meters.
  width: v.number(),
  height: v.number(),
  outdoor: v.optional(v.boolean()), // grass and a fence instead of a floor and walls
  theme: v.optional(v.string()), // the venue's colors, such as 'warm'; missing means classic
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
        v.literal('scenery'),
        v.literal('floor'),
        v.literal('walkway'),
      ),
      x: v.number(),
      y: v.number(),
      w: v.number(),
      h: v.number(),
      stationId: v.optional(v.string()),
      item: v.optional(v.string()), // which piece of scenery, such as 'tree'
      label: v.optional(v.string()), // the organizer's own name, shown on signs and banners
      color: v.optional(v.string()), // the organizer's own color, as #rrggbb
      locked: v.optional(v.boolean()), // stays put while dragging and in layout suggestions
      group: v.optional(v.string()), // objects with the same group move together
      material: v.optional(v.string()), // a painted floor's finish, such as 'grass'
      walk: v.optional(v.string()), // a floor that is 'slow' to walk on or 'closed'; missing means normal
      oneWay: v.optional(v.string()), // a one-way walkway's direction: 'right', 'down', 'left' or 'up'
      icon: v.optional(v.string()), // an icon shown on the object, such as 'food'
      queue: v.optional(v.array(v.array(v.number()))), // corners of a place's line shaped by hand, as [x, y] in meters
      front: v.optional(v.string()), // the side of a place people come to: 'up', 'down', 'left' or 'right'; missing means automatic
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
  servedAt: v.optional(v.array(v.number())), // People served at each place; missing on older runs.
});

export const comparisonValidator = v.object({
  trials: v.number(),
  splitsTested: v.number(),
  current: planResult,
  best: planResult,
  rows: v.array(planResult),
  improved: v.boolean(),
  splitsPossible: v.optional(v.number()), // Missing on runs that tried every split.
  search: v.optional(v.union(v.literal('every'), v.literal('quick'), v.literal('staged'))),
  headline: v.string(),
  detail: v.string(),
});

export default defineSchema({
  // `google` marks an account made by signing in with Google. Nothing from the Google profile is kept.
  users: defineTable({ google: v.optional(v.boolean()) }),

  // A Google sign-in added to an existing account: signing in with Google opens the primary account.
  userLinks: defineTable({ userId: v.id('users'), primaryId: v.id('users') })
    .index('by_user', ['userId'])
    .index('by_primary', ['primaryId']),

  // Someone signed in is about to add Google. Holds a hash of a one-time code for 15 minutes.
  linkRequests: defineTable({ primaryId: v.id('users'), codeHash: v.string(), expiresAt: v.number() })
    .index('by_code', ['codeHash'])
    .index('by_primary', ['primaryId']),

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

  // Pictures read with AI: a count per person (account or browser) per day, and "all" for the whole site.
  // Never the picture itself.
  pictureReads: defineTable({ who: v.string(), day: v.string(), count: v.number() }).index('by_who_day', ['who', 'day']),

  // What reading pictures has cost this month, in cents, so it stays under the cap.
  aiSpend: defineTable({ month: v.string(), cents: v.number() }).index('by_month', ['month']),
});
