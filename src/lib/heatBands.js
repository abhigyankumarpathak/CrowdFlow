/**
 * Heat map colors by people per square meter. These are display settings
 * chosen to make busy areas easy to see. They are not safety limits, and the
 * legend must say so. Change them here only: the top view, the 3D view, the
 * legend and the results all read this list.
 */
export const HEAT_BANDS = [
  { key: 'green', name: 'Green', below: 1, label: 'Under 1', rgb: [52, 199, 89] },
  { key: 'yellow', name: 'Yellow', below: 2, label: '1 to 2', rgb: [255, 204, 0] },
  { key: 'orange', name: 'Orange', below: 3.5, label: '2 to 3.5', rgb: [255, 149, 0] },
  { key: 'red', name: 'Red', below: Infinity, label: 'Over 3.5', rgb: [255, 59, 48] },
];

/** The heat map proper shows crowding over time; the other two are ways to look closer. */
export const HEAT_MODES = [
  { key: 'average', label: 'Over time', about: 'how crowded each spot has been on average since the event began' },
  { key: 'peak', label: 'Busiest minute', about: 'the most crowded minute each spot has had so far' },
  { key: 'now', label: 'Crowd density now', about: 'how crowded each spot is at this moment' },
];
export const DEFAULT_HEAT_MODE = HEAT_MODES[0].key;

/** Below this, a square counts as empty and isn't colored. */
export const HEAT_EMPTY = 0.05;

export const HEAT_NOTE =
  'Colors show simulated people per square meter. They are display settings to make busy areas easy to see, not safety limits.';

export function bandOf(density) {
  return HEAT_BANDS.find((band) => density < band.below) ?? HEAT_BANDS[HEAT_BANDS.length - 1];
}

/** "2.4 people per m²", rounded to one decimal place. */
export function densityText(density) {
  const rounded = Math.round(density * 10) / 10;
  return `${rounded.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} people per m²`;
}

const UNNAMED_FOR_HEAT = new Set(['wall', 'floor', 'walkway', 'scenery']);

/** The name of the object nearest a point, for saying where the busiest spot is, or null if none is close. */
export function nearestPlace(venue, names, { x, y }) {
  let best = null;
  let bestDistance = 6; // meters; farther than this and "near" would mislead
  for (const o of venue.objects) {
    // Name somewhere people go or stand: not a wall, painted floor, walkway or decoration.
    if (UNNAMED_FOR_HEAT.has(o.type)) continue;
    const dx = Math.max(o.x - x, 0, x - (o.x + o.w));
    const dy = Math.max(o.y - y, 0, y - (o.y + o.h));
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance && names.get(o.id)) [best, bestDistance] = [names.get(o.id), distance];
  }
  return best;
}
