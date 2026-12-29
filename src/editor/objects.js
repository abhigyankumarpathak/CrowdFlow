import { MAX_STATIONS } from '../sim/settings';
import { CELL } from '../sim/venue';

/** Everything that can be placed, with its real size in meters. */
export const PALETTE = [
  { key: 'entrance', type: 'entrance', label: 'Entrance', w: 2, h: 1.5 },
  { key: 'exit', type: 'exit', label: 'Exit', w: 2, h: 1.5 },
  { key: 'wall-h', type: 'wall', label: 'Wall (across)', w: 4, h: 0.5 },
  { key: 'wall-v', type: 'wall', label: 'Wall (down)', w: 0.5, h: 4 },
  { key: 'table', type: 'table', label: 'Table', w: 2, h: 1 },
  { key: 'booth', type: 'booth', label: 'Booth', w: 2, h: 2 },
  { key: 'station', type: 'station', label: 'Registration station', w: 3, h: 1 },
];

const NAMES = { entrance: 'Entrance', exit: 'Exit', wall: 'Wall', table: 'Table', booth: 'Booth' };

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

  // Staff the new station from the busiest team, so the total stays the same.
  const donor = settings.stations.reduce((a, b) => (b.staff > a.staff ? b : a));
  const canGive = donor.staff > 1;
  const stations = settings.stations.map((s) => (s === donor && canGive ? { ...s, staff: s.staff - 1 } : s));
  stations.push({ id, name: `Station ${stations.length + 1}`, staff: 1, serviceSeconds: 30, visitPercent: 70 });
  return {
    id,
    settings: { ...settings, stations, totalStaff: settings.totalStaff + (canGive ? 0 : 1) },
    venue: { ...venue, objects: [...venue.objects, { ...object, stationId: id }] },
  };
}

/** Remove an object. Staff from a removed station join the first one left. */
export function removeObject({ settings, venue }, object) {
  const next = { settings, venue: { ...venue, objects: venue.objects.filter((o) => o.id !== object.id) } };
  if (object.type !== 'station') return next;
  const removed = settings.stations.find((s) => s.id === object.stationId);
  const stations = settings.stations.filter((s) => s !== removed);
  if (!removed || !stations.length) return next;
  stations[0] = { ...stations[0], staff: Math.min(30, stations[0].staff + removed.staff) };
  return { ...next, settings: { ...settings, stations } };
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
