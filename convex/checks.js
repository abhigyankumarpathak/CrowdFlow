import { ConvexError } from 'convex/values';

export const LIMITS = { plans: 100, objects: 200, runsPerPlan: 5, members: 20 };

function inRange(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConvexError(`${label} must be between ${min} and ${max}.`);
  }
}

export function checkWorkspaceId(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new ConvexError('Invalid workspace.');
}

export function checkShareToken(token) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token)) {
    throw new ConvexError('Invalid link.');
  }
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
  if (s.patienceMinutes !== undefined) inRange(s.patienceMinutes, 1, 240, 'Patience');
  inRange(s.stations.length, 1, 3, 'Number of stations');
  inRange(s.customArrivals.length, 0, 48, 'Number of arrival intervals');
  for (const count of s.customArrivals) inRange(count, 0, 5000, 'Arrivals');
  for (const station of s.stations) {
    inRange(station.name.length, 1, 40, 'Station name length');
    inRange(station.staff, 1, 30, 'Station staff');
    inRange(station.serviceSeconds, 5, 1800, 'Service time');
    inRange(station.visitPercent ?? 100, 1, 100, 'Share of visitors');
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
