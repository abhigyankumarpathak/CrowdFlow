import { ConvexError } from 'convex/values';
import { BEHAVIOR } from '../src/sim/behavior.js';
import { FLOORS, ONE_WAY } from '../src/sim/floors.js';
import { SCENERY } from '../src/sim/scenery.js';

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
  inRange(s.totalStaff, 0, 100, 'Staff');
  if (s.patienceMinutes !== undefined) inRange(s.patienceMinutes, 1, 240, 'Patience');
  if (s.opensAtMinute !== undefined) inRange(s.opensAtMinute, 0, 720, 'Opening time');
  if (s.behavior) {
    const keys = Object.keys(s.behavior);
    if (keys.length > Object.keys(BEHAVIOR).length) throw new ConvexError('Too many behavior settings.');
    for (const key of keys) {
      const known = Object.hasOwn(BEHAVIOR, key) ? BEHAVIOR[key] : null;
      if (!known) throw new ConvexError('Unknown behavior setting.');
      inRange(s.behavior[key], known.range[0], known.range[1], known.label);
    }
  }
  inRange(s.stations.length, 1, 12, 'Number of places');
  inRange(s.customArrivals.length, 0, 48, 'Number of arrival intervals');
  for (const count of s.customArrivals) inRange(count, 0, 5000, 'Arrivals');
  const ids = new Set();
  for (const station of s.stations) {
    const kind = station.kind ?? 'staffed';
    inRange(station.name.length, 1, 40, 'Place name length');
    if (station.id.length > 64 || ids.has(station.id)) throw new ConvexError('Each place needs its own id.');
    ids.add(station.id);
    if (kind === 'staffed') inRange(station.staff, 1, 100, 'Staff at a place');
    else {
      if (station.staff !== 0) throw new ConvexError('Only places served by staff can have staff.');
      inRange(station.spots ?? 0, 1, 2000, 'Spots');
    }
    inRange(station.serviceSeconds, 5, kind === 'stay' ? 10800 : 1800, 'Service time');
    inRange(station.visitPercent ?? 100, 1, 100, 'Share of visitors');
    if (station.color !== undefined && !/^#[0-9a-f]{6}$/.test(station.color)) throw new ConvexError('Colors must look like #1e3a8a.');
    if (station.category !== undefined && !/^[a-z]{1,20}$/.test(station.category)) {
      throw new ConvexError('Unknown kind of place.');
    }
    if (kind === 'scheduled') {
      // Times that do not fit the event are shown as problems in the app, so a plan can still be saved while editing.
      inRange(station.startMinute ?? -1, 0, 720, 'Start time');
      inRange(station.endMinute ?? -1, 0, 720, 'End time');
    }
  }
  if (s.visitorGroups) {
    inRange(s.visitorGroups.length, 1, 8, 'Number of visitor groups');
    for (const group of s.visitorGroups) {
      inRange(group.name.length, 1, 40, 'Visitor group name length');
      inRange(group.share, 0, 100, 'Visitor group share');
      inRange(group.stops.length, 0, 20, 'Number of stops');
      for (const stop of group.stops) {
        inRange(stop.percent, 1, 100, 'Share who make a stop');
        inRange(stop.places.length, 1, 12, 'Places in a stop');
        for (const id of stop.places) if (!ids.has(id)) throw new ConvexError('A stop names a place that is not in the plan.');
      }
    }
  }
}

/** The venue color themes, by name. The same names as THEMES in src/canvas/looks.js. */
export const THEME_NAMES = ['classic', 'warm', 'cool', 'bright', 'evening'];
/** The icons an object can show. The same names as ICONS in src/canvas/icons.js. */
export const ICON_NAMES = ['info', 'food', 'drink', 'restroom', 'firstaid', 'music', 'star', 'heart', 'arrow', 'alert'];

export function checkVenue(venue) {
  inRange(venue.width, 5, 200, 'Venue width');
  if (venue.theme !== undefined && !THEME_NAMES.includes(venue.theme)) throw new ConvexError('Unknown color theme.');
  inRange(venue.height, 5, 200, 'Venue height');
  inRange(venue.objects.length, 0, LIMITS.objects, 'Number of objects');
  const ids = new Set();
  for (const o of venue.objects) {
    if (o.id.length > 64 || ids.has(o.id)) throw new ConvexError('Each object needs its own id.');
    ids.add(o.id);
    if (o.stationId !== undefined && o.stationId.length > 64) throw new ConvexError('Invalid place on the floor plan.');
    inRange(o.w, 0.5, 200, 'Object width');
    inRange(o.h, 0.5, 200, 'Object height');
    inRange(o.x, 0, venue.width, 'Object position');
    inRange(o.y, 0, venue.height, 'Object position');
    if (o.type === 'scenery' && !Object.hasOwn(SCENERY, o.item ?? '')) throw new ConvexError('Unknown kind of scenery.');
    if (o.type !== 'scenery' && o.item !== undefined) throw new ConvexError('Only scenery has a kind of scenery.');
    if (o.type === 'floor' && !Object.hasOwn(FLOORS, o.material ?? '')) throw new ConvexError('Unknown kind of floor.');
    if (o.type !== 'floor' && (o.material !== undefined || o.walk !== undefined)) throw new ConvexError('Only floors have a finish.');
    if (o.walk !== undefined && o.walk !== 'slow' && o.walk !== 'closed') throw new ConvexError('A floor is slow, closed or normal.');
    if (o.oneWay !== undefined && (o.type !== 'walkway' || !Object.hasOwn(ONE_WAY, o.oneWay))) throw new ConvexError('Unknown walkway direction.');
    if (o.queue !== undefined) {
      if (o.type !== 'station') throw new ConvexError('Only places have a line.');
      inRange(o.queue.length, 1, 30, 'Number of corners in a line');
      for (const point of o.queue) {
        if (point.length !== 2) throw new ConvexError('Each corner of a line is an x and a y.');
        inRange(point[0], 0, venue.width, 'Line corner x');
        inRange(point[1], 0, venue.height, 'Line corner y');
      }
    }
    if (o.front !== undefined) {
      if (o.type !== 'station') throw new ConvexError('Only places have a side people come to.');
      if (!['up', 'down', 'left', 'right'].includes(o.front)) throw new ConvexError('A place faces up, down, left or right.');
    }
    if (o.icon !== undefined && !ICON_NAMES.includes(o.icon)) throw new ConvexError('Unknown icon.');
    if (o.label !== undefined) inRange(o.label.trim().length, 1, 40, 'Label length');
    if (o.color !== undefined && !/^#[0-9a-f]{6}$/.test(o.color)) throw new ConvexError('Colors must look like #1e3a8a.');
    if (o.group !== undefined && (o.group.length < 1 || o.group.length > 64)) throw new ConvexError('Invalid group.');
  }
}

/** A new plan must be whole: every place on the floor plan is one of the plan's places. */
export function checkPlanMatches(settings, venue) {
  const places = new Set(settings.stations.map((s) => s.id));
  for (const o of venue.objects) {
    if (o.type === 'station' && !places.has(o.stationId)) throw new ConvexError('A place on the floor plan is missing from the plan.');
  }
}
