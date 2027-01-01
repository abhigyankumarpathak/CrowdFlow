import { FLOORS, TURNED, isGround } from '../sim/floors';
import { CATALOG_ITEMS, isStaffed, newPlace } from '../sim/places';
import { SCENERY } from '../sim/scenery';
import { MAX_STATIONS } from '../sim/settings';
import { CELL } from '../sim/venue';

/** The layout pieces nobody visits, with their real size in meters. Places come from the catalog. */
export const PALETTE = [
  { key: 'entrance', type: 'entrance', label: 'Entrance', w: 2, h: 1.5 },
  { key: 'exit', type: 'exit', label: 'Exit', w: 2, h: 1.5 },
  { key: 'wall-h', type: 'wall', label: 'Wall (across)', w: 4, h: 0.5 },
  { key: 'wall-v', type: 'wall', label: 'Wall (down)', w: 0.5, h: 4 },
  { key: 'table', type: 'table', label: 'Table', w: 2, h: 1 },
  { key: 'booth', type: 'booth', label: 'Display', w: 2, h: 2 },
];

/** Scenery, ready to add like any other piece. */
export const SCENERY_ITEMS = Object.entries(SCENERY).map(([item, s]) => ({
  key: `scenery-${item}`,
  type: 'scenery',
  item,
  label: s.label,
  w: s.w,
  h: s.h,
  blocks: s.blocks,
  about: s.about,
}));

/** Painted floors and walkways. They lie under everything and change walking only when set to. */
export const GROUND_ITEMS = [
  ...Object.entries(FLOORS).map(([material, f]) => ({ key: `floor-${material}`, type: 'floor', material, label: f.label, w: f.w, h: f.h })),
  { key: 'walkway', type: 'walkway', label: 'Walkway', w: 6, h: 1.5 },
  { key: 'walkway-one-way', type: 'walkway', oneWay: 'right', label: 'One-way walkway', w: 6, h: 1.5 },
];

/** Catalog places, ready to add like any other piece. */
export const PLACE_ITEMS = CATALOG_ITEMS.map((item) => ({ ...item, key: `place-${item.category}`, type: 'station' }));

// Older plans called a display a booth; it is still a layout piece nobody visits.
const NAMES = { entrance: 'Entrance', exit: 'Exit', wall: 'Wall', table: 'Table', booth: 'Display', walkway: 'Walkway' };

export function objectName(object, venue, stations) {
  if (object.type === 'station') return stations.find((s) => s.id === object.stationId)?.name ?? 'Station';
  if (object.label) return object.label;
  const sameKind = (o) => o.type === object.type && o.item === object.item && o.material === object.material;
  const same = venue.objects.filter(sameKind);
  const base =
    object.type === 'scenery'
      ? (SCENERY[object.item]?.label ?? 'Scenery')
      : object.type === 'floor'
        ? (FLOORS[object.material]?.label ?? 'Floor')
        : NAMES[object.type];
  return same.length > 1 ? `${base} ${same.indexOf(object) + 1}` : base;
}

/** Whether an object stops people walking through it, as the simulation sees it. */
export function blocksWay(object) {
  if (object.type === 'scenery') return SCENERY[object.item]?.blocks ?? true;
  if (object.type === 'floor') return object.walk === 'closed';
  if (object.type === 'walkway') return false;
  return object.type !== 'entrance' && object.type !== 'exit';
}

/**
 * Where a piece being placed would land, centered on the pointer and on the
 * grid, and whether it fits there: inside the venue, and not on top of
 * anything it would collide with. Overhead scenery, such as a tent, fits
 * over anything.
 */
export function placement(venue, item, [px, py]) {
  const snap = (v) => Math.round(v / CELL) * CELL;
  const rect = { x: snap(px - item.w / 2), y: snap(py - item.h / 2), w: item.w, h: item.h };
  const inside = rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= venue.width + 1e-9 && rect.y + rect.h <= venue.height + 1e-9;
  // A saved piece fits where none of its own objects collides with anything.
  const parts = item.type === 'piece' ? item.piece.objects.map((o) => ({ ...o, x: o.x + rect.x, y: o.y + rect.y })) : [{ ...item, ...rect }];
  const blocked = parts.some((part) => collides(venue, part));
  return { ...rect, fits: inside && !blocked, outside: !inside };
}

/** Whether an object at its spot would collide with anything already on the plan. */
function collides(venue, part) {
  // Floors and walkways go under anything, and anything goes on them.
  const solid = blocksWay(part) && !isGround(part);
  const hits = (o) => !isGround(o) && part.x < o.x + o.w && o.x < part.x + part.w && part.y < o.y + o.h && o.y < part.y + part.h;
  // Solid pieces can't overlap each other or stand in a doorway. See-through pieces go anywhere.
  if (solid) return venue.objects.some((o) => hits(o) && (blocksWay(o) || o.type === 'entrance' || o.type === 'exit'));
  return (part.type === 'entrance' || part.type === 'exit') && venue.objects.some((o) => hits(o) && blocksWay(o));
}

/** Every object that moves with these: whole groups, never half of one. */
export function withGroups(venue, ids) {
  const picked = new Set(ids);
  const groups = new Set(venue.objects.filter((o) => picked.has(o.id) && o.group).map((o) => o.group));
  return venue.objects.filter((o) => picked.has(o.id) || (o.group && groups.has(o.group))).map((o) => o.id);
}

/**
 * Move several objects together by the same amount, snapped to the grid.
 * Locked objects stay put. The move is cut short at the venue's edge, so the
 * whole set stays inside.
 */
export function moveObjects(venue, ids, dx, dy) {
  const moving = venue.objects.filter((o) => ids.includes(o.id) && !o.locked);
  if (!moving.length) return venue;
  const snap = (v) => Math.round(v / CELL) * CELL;
  const limit = (d, lowest, highest) => Math.min(highest, Math.max(lowest, snap(d)));
  const sx = limit(dx, -Math.min(...moving.map((o) => o.x)), Math.min(...moving.map((o) => venue.width - o.x - o.w)));
  const sy = limit(dy, -Math.min(...moving.map((o) => o.y)), Math.min(...moving.map((o) => venue.height - o.y - o.h)));
  if (!sx && !sy) return venue;
  const moved = new Set(moving.map((o) => o.id));
  const shift = (o) => carryQueue(o, { ...o, x: o.x + sx, y: o.y + sy }, venue);
  return { ...venue, objects: venue.objects.map((o) => (moved.has(o.id) ? shift(o) : o)) };
}

/**
 * A place's hand-shaped line goes wherever the place goes: moved by the same
 * amount, and turned with it a quarter turn clockwise.
 */
export function carryQueue(before, after, venue) {
  if (!before.queue || !after.queue) return after;
  if (!venue) throw new Error('carryQueue needs the venue');
  const [bx, by] = [before.x + before.w / 2, before.y + before.h / 2];
  const [ax, ay] = [after.x + after.w / 2, after.y + after.h / 2];
  const turned = before.w !== before.h && before.w === after.h && before.h === after.w && before.w !== after.w;
  const queue = after.queue.map(([x, y]) => (turned ? [ax - (y - by), ay + (x - bx)] : [x + ax - bx, y + ay - by]));
  return { ...after, queue: insideVenue(queue, venue) };
}

/** Line corners kept inside the venue, in the middle of a grid square. */
function insideVenue(queue, { width, height }) {
  const keep = (v, max) => Math.min(max - CELL / 2, Math.max(CELL / 2, (Math.floor(v / CELL) + 0.5) * CELL));
  return queue.map(([x, y]) => [keep(x, width), keep(y, height)]);
}

/** Change one object's own label, color or lock, leaving out anything set back to its default. */
export function updateObject(venue, id, changes) {
  return {
    ...venue,
    objects: venue.objects.map((o) => {
      if (o.id !== id) return o;
      const next = { ...o, ...changes };
      for (const key of Object.keys(changes)) if (changes[key] === undefined || changes[key] === '' || changes[key] === false) delete next[key];
      return next;
    }),
  };
}

/** Lock or unlock several objects, so they stay where they are. */
export function setLocked(venue, ids, locked) {
  return ids.reduce((v, id) => updateObject(v, id, { locked }), venue);
}

/** Make several objects one group that is picked and moved together. */
export function groupObjects(venue, ids) {
  const group = crypto.randomUUID();
  const picked = new Set(ids);
  return { ...venue, objects: venue.objects.map((o) => (picked.has(o.id) ? { ...o, group } : o)) };
}

export function ungroupObjects(venue, ids) {
  return ids.reduce((v, id) => updateObject(v, id, { group: undefined }), venue);
}

/**
 * Copies of several objects, one step to the right and down, or wherever
 * there is room. Places get their own settings, like "Add another". Copies
 * of a group form a new group. Returns the plan and the copies' ids.
 */
export function duplicateObjects(plan, ids) {
  let next = plan;
  const copies = [];
  const groups = new Map();
  for (const id of ids) {
    const object = next.venue.objects.find((o) => o.id === id);
    if (!object) continue;
    const spot = { x: object.x + 1, y: object.y + 1 };
    const fits = spot.x + object.w <= next.venue.width && spot.y + object.h <= next.venue.height;
    const added =
      object.type === 'station'
        ? addObject(next, { type: 'station', w: object.w, h: object.h }, { copyOf: object.stationId, ...(fits ? { at: spot } : { near: object }) })
        : addObject(next, { type: object.type, item: object.item, w: object.w, h: object.h }, fits ? { at: spot } : { near: object });
    if (!added) break; // a plan holds up to 12 places
    // A copy keeps everything the organizer chose, such as its name, color, icon and floor finish.
    const own = {};
    for (const key of OWN_KEYS) if (object[key] !== undefined) own[key] = object[key];
    if (object.type === 'station') delete own.label;
    if (object.queue) {
      const copy = added.venue.objects.find((o) => o.id === added.id);
      own.queue = carryQueue(object, { ...copy, queue: object.queue }, added.venue).queue;
    }
    if (object.group) {
      if (!groups.has(object.group)) groups.set(object.group, crypto.randomUUID());
      own.group = groups.get(object.group);
    }
    next = { ...added, venue: Object.keys(own).length ? updateObject(added.venue, added.id, own) : added.venue };
    copies.push(added.id);
  }
  return { ...next, ids: copies };
}

/** Remove several objects. The last place in a plan always stays. */
export function removeObjects(plan, ids) {
  let next = plan;
  for (const id of ids) {
    const object = next.venue.objects.find((o) => o.id === id);
    if (!object || (object.type === 'station' && next.settings.stations.length === 1)) continue;
    next = removeObject(next, object);
  }
  return next;
}

export function snapInside(object, venue) {
  const snap = (value, max) => Math.min(max, Math.max(0, Math.round(value / CELL) * CELL));
  return { ...object, x: snap(object.x, venue.width - object.w), y: snap(object.y, venue.height - object.h) };
}

/** Pull back harder the further something is dragged past an edge. */
export function rubberBand(value, max, dimension) {
  const resist = (over) => (over * dimension * 0.2) / (dimension + 0.2 * Math.abs(over));
  if (value < 0) return resist(value);
  return value > max ? max + resist(value - max) : value;
}

/**
 * Kinds of place where a second one is another of the same, such as a second
 * check-in desk: people use whichever looks quicker, not both. A second booth
 * or stage is a different place to visit.
 */
const SAME_JOB = new Set(['registration', 'security', 'tickets', 'food', 'pickup', 'info', 'merch', 'firstaid', 'restroom', 'water']);

/** One visitor group that follows the plan as it is: the places in order, with their shares. */
export function groupsFromStations(stations) {
  return [
    {
      id: crypto.randomUUID(),
      name: 'Everyone',
      share: 100,
      stops: stations.map((s) => ({ places: [s.id], percent: s.visitPercent ?? 100 })),
    },
  ];
}

/** Wherever a visitor path stops at `originalId`, let people use `newId` instead. */
function besideOriginal(settings, originalId, newId) {
  const groups = settings.visitorGroups?.length
    ? settings.visitorGroups
    : groupsFromStations(settings.stations.filter((s) => s.id !== newId));
  return groups.map((g) => ({
    ...g,
    stops: g.stops.map((stop) => (stop.places.includes(originalId) ? { ...stop, places: [...stop.places, newId] } : stop)),
  }));
}

/** Add an object near the middle, on a spot nothing else is using. */
export function addObject({ settings, venue }, item, { copyOf = null, near = null, at = null, template = null } = {}) {
  const id = crypto.randomUUID();
  const spot = at ? { x: at.x, y: at.y } : freeSpot(venue, item, near);
  const object = {
    id,
    type: item.type,
    ...(item.item && { item: item.item }),
    ...(item.material && { material: item.material }),
    ...(item.oneWay && { oneWay: item.oneWay }),
    w: item.w,
    h: item.h,
    ...spot,
  };
  if (item.type !== 'station') return { id, settings, venue: { ...venue, objects: [...venue.objects, object] } };
  if (settings.stations.length >= MAX_STATIONS) return null;

  const category = template?.category ?? item.category;
  const original =
    (copyOf && settings.stations.find((s) => s.id === copyOf)) ??
    (SAME_JOB.has(category) ? settings.stations.find((s) => s.category === category) : null);
  // A place from a saved piece keeps its own settings, under a name not used yet.
  const place = template
    ? { ...template, id, name: placeName({ label: template.name }, settings.stations) }
    : copyOf && original
      ? { ...original, id, name: placeName({ label: original.name }, settings.stations) }
      : newPlace(item, id, placeName(item, settings.stations));
  let { totalStaff } = settings;
  let stations = settings.stations;
  if (isStaffed(place)) {
    // Staff the new place from the busiest team, so the total stays the same.
    place.staff = 1;
    const staffed = stations.filter(isStaffed);
    const donor = staffed.length ? staffed.reduce((a, b) => (b.staff > a.staff ? b : a)) : null;
    if (donor && donor.staff > 1) stations = stations.map((s) => (s === donor ? { ...s, staff: s.staff - 1 } : s));
    else totalStaff += 1;
  }
  // Another of the same is listed right after the first.
  const index = original ? stations.findIndex((s) => s.id === original.id) + 1 : stations.length;
  stations = [...stations.slice(0, index), place, ...stations.slice(index)];
  const changes = { stations, totalStaff };
  if (original) {
    // Another of the same: people use whichever looks quicker.
    changes.visitorGroups = besideOriginal({ ...settings, stations }, original.id, id);
  } else if (settings.visitorGroups) {
    // Everyone may stop at a new place, as often as the catalog suggests. Change it per group.
    changes.visitorGroups = settings.visitorGroups.map((g) => ({
      ...g,
      stops: [...g.stops, { places: [id], percent: place.visitPercent ?? 100 }],
    }));
  }
  return {
    id,
    settings: { ...settings, ...changes },
    venue: { ...venue, objects: [...venue.objects, { ...object, stationId: id }] },
  };
}

/** Another place just like `stationId`, beside it on the floor plan, that people can use instead. */
export function addAnother(plan, stationId) {
  const object = plan.venue.objects.find((o) => o.type === 'station' && o.stationId === stationId);
  if (!object) return null;
  const item = { type: 'station', w: object.w, h: object.h };
  return addObject(plan, item, { copyOf: stationId, near: { x: object.x, y: object.y } });
}

/** A name not already used, such as "Restrooms 2". */
function placeName(item, stations) {
  const base = (item.label ?? 'Station').replace(/ \d+$/, '');
  const used = new Set(stations.map((s) => s.name));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Remove an object. Staff from a removed place join the first staffed place left, or leave the total. */
export function removeObject({ settings, venue }, object) {
  const next = { settings, venue: { ...venue, objects: venue.objects.filter((o) => o.id !== object.id) } };
  if (object.type !== 'station') return next;
  const removed = settings.stations.find((s) => s.id === object.stationId);
  let stations = settings.stations.filter((s) => s !== removed);
  if (!removed || !stations.length) return next;
  let { totalStaff } = settings;
  if (isStaffed(removed)) {
    const first = stations.findIndex(isStaffed);
    if (first >= 0) stations = stations.map((s, i) => (i === first ? { ...s, staff: Math.min(30, s.staff + removed.staff) } : s));
    else totalStaff -= removed.staff;
  }
  const changes = { stations, totalStaff };
  if (settings.visitorGroups) {
    changes.visitorGroups = settings.visitorGroups.map((g) => ({
      ...g,
      stops: g.stops
        .map((stop) => ({ ...stop, places: stop.places.filter((pid) => pid !== removed.id) }))
        .filter((stop) => stop.places.length),
    }));
  }
  return { ...next, settings: { ...settings, ...changes } };
}

/** The free spot closest to `near`, or to the middle. Leaves a meter around other objects when it can. */
function freeSpot(venue, { w, h, type }, near = null) {
  const gap = near ? 1 : 0;
  // Floors and walkways lie under everything, so they neither need a free spot nor take one.
  const ground = isGround({ type });
  const overlaps = (x, y) =>
    !ground &&
    venue.objects.some(
      (o) => !isGround(o) && x < o.x + o.w + gap && x + w + gap > o.x && y < o.y + o.h + gap && y + h + gap > o.y,
    );
  const cx = near ? near.x : (venue.width - w) / 2;
  const cy = near ? near.y : (venue.height - h) / 2;
  let best = null;
  for (let x = 0; x <= venue.width - w; x += CELL) {
    for (let y = 0; y <= venue.height - h; y += CELL) {
      // Beside something means in the same row first, so a second desk lines up with the first.
      const distance = Math.hypot(x - cx, (y - cy) * (near ? 3 : 1));
      if ((!best || distance < best.distance) && !overlaps(x, y)) best = { x, y, distance };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: 0, y: 0 };
}

/**
 * Put a saved piece into a plan with its top-left corner at `at`: new ids,
 * its places added like any new place (staffed from the busiest team, so the
 * staff total stays the same), and its groups kept together. Null when it
 * doesn't fit in the venue or the plan has no room for its places.
 */
export function insertPiece(plan, piece, at) {
  if (piece.w > plan.venue.width + 1e-9 || piece.h > plan.venue.height + 1e-9) return null;
  const places = piece.objects.filter((o) => o.type === 'station').length;
  if (plan.settings.stations.length + places > MAX_STATIONS) return null;
  const x0 = Math.min(Math.max(0, at.x), plan.venue.width - piece.w);
  const y0 = Math.min(Math.max(0, at.y), plan.venue.height - piece.h);
  const groups = new Map();
  const ids = [];
  let next = plan;
  for (const stored of piece.objects) {
    const spot = { x: stored.x + x0, y: stored.y + y0 };
    const own = {};
    for (const key of OWN_KEYS) if (stored[key] !== undefined) own[key] = stored[key];
    if (stored.group) {
      if (!groups.has(stored.group)) groups.set(stored.group, crypto.randomUUID());
      own.group = groups.get(stored.group);
    }
    if (stored.queue) own.queue = insideVenue(stored.queue.map(([x, y]) => [x + x0, y + y0]), plan.venue);
    let added;
    if (stored.type === 'station') {
      const template = piece.places[stored.stationId];
      if (!template) continue;
      added = addObject(next, { type: 'station', w: stored.w, h: stored.h, category: template?.category }, { at: spot, template });
      if (!added) return null;
      delete own.label; // a place's name lives with its settings
    } else {
      added = addObject(next, { type: stored.type, w: stored.w, h: stored.h }, { at: spot });
    }
    next = { ...added, venue: Object.keys(own).length ? updateObject(added.venue, added.id, own) : added.venue };
    ids.push(added.id);
  }
  return { ...next, ids };
}

/** What an organizer can set on an object, kept when it is copied or saved as a piece. */
const OWN_KEYS = ['item', 'label', 'color', 'icon', 'material', 'walk', 'oneWay', 'front'];

/** Smallest and largest venue, in meters. */
export const VENUE_SIZE = [10, 150];

/**
 * The venue at a new size. Anything against the right or bottom wall, such as
 * a door, stays against it; everything else stays where it is, moved in just
 * enough to fit inside. Long walls are shortened to fit.
 */
export function resizeVenue(venue, width, height) {
  const edge = 0.01;
  const objects = venue.objects.map((o) => {
    const w = Math.min(o.w, width);
    const h = Math.min(o.h, height);
    let x = o.x + o.w >= venue.width - edge && o.x > edge ? width - w : o.x;
    let y = o.y + o.h >= venue.height - edge && o.y > edge ? height - h : o.y;
    x = Math.min(Math.max(0, x), width - w);
    y = Math.min(Math.max(0, y), height - h);
    if (x === o.x && y === o.y && w === o.w && h === o.h && !o.queue) return o;
    // A shaped line moves with its place and stays inside the new size.
    return o.queue ? carryQueue(o, { ...o, x, y, w, h }, { width, height }) : { ...o, x, y, w, h };
  });
  return { ...venue, width, height, objects };
}

/** The smallest side an object can have, in meters: one square of the walking grid. */
export const MIN_SIDE = CELL;
const snapTo = (value) => Math.round(value / CELL) * CELL;

/** Turn an object a quarter turn about its middle, keeping it inside the venue. */
export function rotateObject(object, venue) {
  const w = Math.min(object.h, venue.width);
  const h = Math.min(object.w, venue.height);
  const x = object.x + (object.w - w) / 2;
  const y = object.y + (object.h - h) / 2;
  // A one-way walkway's arrow turns with it.
  const oneWay = object.oneWay && { oneWay: TURNED[object.oneWay] };
  // So does the side people come to, if the organizer chose one.
  const front = object.front && { front: TURNED[object.front] };
  return snapInside({ ...object, x, y, w, h, ...oneWay, ...front }, venue);
}

/**
 * Drag one corner (`nw`, `ne`, `sw` or `se`) to a point in meters, keeping
 * the opposite corner where it is. Not snapped yet: call snapRect on release.
 */
export function resizeObject(object, corner, [px, py], venue) {
  const left = object.x;
  const top = object.y;
  const right = object.x + object.w;
  const bottom = object.y + object.h;
  const clampX = (v) => Math.min(venue.width, Math.max(0, v));
  const clampY = (v) => Math.min(venue.height, Math.max(0, v));
  const x1 = corner.includes('w') ? Math.min(clampX(px), right - MIN_SIDE) : left;
  const x2 = corner.includes('e') ? Math.max(clampX(px), left + MIN_SIDE) : right;
  const y1 = corner.includes('n') ? Math.min(clampY(py), bottom - MIN_SIDE) : top;
  const y2 = corner.includes('s') ? Math.max(clampY(py), top + MIN_SIDE) : bottom;
  return { ...object, x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Settle position and size onto the grid, at least one square, inside the venue. */
export function snapRect(object, venue) {
  const w = Math.min(venue.width, Math.max(MIN_SIDE, snapTo(object.w)));
  const h = Math.min(venue.height, Math.max(MIN_SIDE, snapTo(object.h)));
  return snapInside({ ...object, w, h }, venue);
}

/** A new width and length in meters, keeping the top-left corner where it can. */
export function setSize(object, w, h, venue) {
  return snapRect({ ...object, w, h }, venue);
}

/** Move by whole squares, as the arrow keys do. */
export function nudge(object, dx, dy, venue) {
  return snapInside({ ...object, x: object.x + dx, y: object.y + dy }, venue);
}
