import { ConvexError } from 'convex/values';

export const LIMITS = { plans: 100, objects: 200, runsPerPlan: 5 };

function inRange(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConvexError(`${label} must be between ${min} and ${max}.`);
  }
}

export function checkWorkspaceId(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new ConvexError('Invalid workspace.');
}

export function cleanName(name) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) throw new ConvexError('Plan names must be 1 to 80 characters.');
  return trimmed;
}

export function checkSettings(s) {
  inRange(s.attendance, 1, 5000, 'Attendance');
  inRange(s.durationMinutes, 15, 720, 'Duration');
  inRange(s.totalStaff, 1, 30, 'Staff');
  inRange(s.stations.length, 1, 3, 'Number of stations');
  inRange(s.customArrivals.length, 0, 48, 'Number of arrival intervals');
  for (const count of s.customArrivals) inRange(count, 0, 5000, 'Arrivals');
  for (const station of s.stations) {
    inRange(station.name.length, 1, 40, 'Station name length');
    inRange(station.staff, 1, 30, 'Station staff');
    inRange(station.serviceSeconds, 5, 1800, 'Service time');
  }
}

export function checkVenue(venue) {
  inRange(venue.width, 5, 200, 'Venue width');
  inRange(venue.height, 5, 200, 'Venue height');
  inRange(venue.objects.length, 0, LIMITS.objects, 'Number of objects');
  for (const o of venue.objects) {
    inRange(o.w, 0.5, 200, 'Object width');
    inRange(o.h, 0.5, 200, 'Object height');
    inRange(o.x, 0, venue.width, 'Object position');
    inRange(o.y, 0, venue.height, 'Object position');
  }
}

/** Load a plan only if it belongs to this workspace. */
export async function ownedPlan(ctx, workspaceId, planId) {
  checkWorkspaceId(workspaceId);
  const id = ctx.db.normalizeId('plans', planId);
  const plan = id && (await ctx.db.get('plans', id));
  return plan && plan.workspaceId === workspaceId ? plan : null;
}
