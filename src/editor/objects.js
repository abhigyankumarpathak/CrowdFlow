import { CATALOG_ITEMS, isStaffed, newPlace } from '../sim/places';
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

/** Catalog places, ready to add like any other piece. */
export const PLACE_ITEMS = CATALOG_ITEMS.map((item) => ({ ...item, key: `place-${item.category}`, type: 'station' }));

// Older plans called a display a booth; it is still a layout piece nobody visits.
const NAMES = { entrance: 'Entrance', exit: 'Exit', wall: 'Wall', table: 'Table', booth: 'Display' };

export function objectName(object, venue, stations) {
  if (object.type === 'station') return stations.find((s) => s.id === object.stationId)?.name ?? 'Station';
  const same = venue.objects.filter((o) => o.type === object.type);
  return same.length > 1 ? `${NAMES[object.type]} ${same.indexOf(object) + 1}` : NAMES[object.type];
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

/** Add an object near the middle, on a spot nothing else is using. */
export function addObject({ settings, venue }, item) {
  const id = crypto.randomUUID();
  const object = { id, type: item.type, w: item.w, h: item.h, ...freeSpot(venue, item) };
  if (item.type !== 'station') return { id, settings, venue: { ...venue, objects: [...venue.objects, object] } };
  if (settings.stations.length >= MAX_STATIONS) return null;

  const place = newPlace(item, id, placeName(item, settings.stations));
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
  stations = [...stations, place];
  const changes = { stations, totalStaff };
  if (settings.visitorGroups) {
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

/** A name not already used, such as "Restrooms 2". */
function placeName(item, stations) {
  const base = item.label ?? 'Station';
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

function freeSpot(venue, { w, h }) {
  const overlaps = (x, y) =>
    venue.objects.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  const cx = (venue.width - w) / 2;
  const cy = (venue.height - h) / 2;
  let best = null;
  for (let x = 0; x <= venue.width - w; x += CELL) {
    for (let y = 0; y <= venue.height - h; y += CELL) {
      const distance = Math.hypot(x - cx, y - cy);
      if ((!best || distance < best.distance) && !overlaps(x, y)) best = { x, y, distance };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: 0, y: 0 };
}
