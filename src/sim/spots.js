/**
 * Where people stand when they are not walking. Pure functions of the
 * simulation's state, shared by the drawing (`bodies.js`) and the crowding
 * measure (`heat.js`); Lifelike visitors also leave a show from their audience
 * spot. They draw no random numbers and change nothing.
 */
import { CELL } from './venue';

/** Meters between staff side by side at a counter, and between the people they serve. */
export const STAFF_SPACING = 0.75;

/** Places people use from inside rather than from the front. */
export const INSIDE = new Set(['seating', 'activity', 'restroom']);

/** A point `position` slots along a line, between two slots if it isn't whole. */
export function linePoint(network, slots, position) {
  const low = Math.min(slots.length - 1, Math.max(0, Math.floor(position)));
  const high = Math.min(slots.length - 1, low + 1);
  const [a, b] = [network.point(slots[low]), network.point(slots[high])];
  const share = Math.min(1, Math.max(0, position - low));
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

/**
 * Where someone stands at a place: being served, waiting for the rest of
 * their group, or using a place without staff. Returns a goal for drawing.
 */
export function stationSpot(network, station, person) {
  const { group } = person;
  const { front, out, sideLength } = station.network;
  const wobble = [(person.look - 0.5) * 0.2, (((person.look * 7) % 1) - 0.5) * 0.2];
  const [fx, fy] = network.point(front);
  const along = [Math.abs(out[1]), Math.abs(out[0])];
  if (person.state === 'served' && station.kind !== 'staffed') {
    const spot = placeSpot(network, station, person.server, person.look);
    if (spot) return spot;
  }
  const count = station.freeAt.length;
  let shift = (person.server - (count - 1) / 2) * Math.min(STAFF_SPACING, sideLength / count);
  let away = 0;
  if (station.together || person.state === 'gathering') {
    shift += (person.place % 2) * 0.4;
    away = Math.floor(person.place / 2) * 0.4;
  }
  // People waiting for the rest of their group step aside to a free spot nearby, inside the venue and
  // out of the lines, each group at its own spot so groups don't pile up on one another.
  if (person.state === 'gathering' && group.unserved > 0) {
    const cell = network.lifelike ? network.quietSpot(front, group.id) : undefined;
    if (cell !== undefined && cell !== front) {
      const [qx, qy] = network.point(cell);
      const n = person.place;
      // A spot by an outer wall: keep the whole body inside it.
      const within = (v, size) => Math.min(size - 0.3, Math.max(0.3, v));
      return {
        x: within(qx + ((n % 2) - 0.5) * 0.45 + wobble[0] * 0.5, network.grid.cols * CELL),
        y: within(qy + (Math.floor(n / 2) % 2 - 0.5) * 0.45 + wobble[1] * 0.5, network.grid.rows * CELL),
        face: [fx - qx, fy - qy],
        moving: false,
      };
    }
  }
  // Older plans: they stand together a little past the end of the station.
  if (person.state === 'gathering' && group.unserved > 0 && !network.lifelike) {
    const spot = group.id % 6;
    shift = sideLength / 2 + 0.8 + (spot % 2) * 0.9 + (person.place % 2) * 0.4;
    away = 0.3 + Math.floor(spot / 2) * 0.9 + Math.floor(person.place / 2) * 0.4;
  }
  return {
    x: fx + along[0] * shift + out[0] * away + wobble[0] * 0.5,
    y: fy + along[1] * shift + out[1] * away + wobble[1] * 0.5,
    face: [-out[0], -out[1]],
    moving: false,
  };
}

/**
 * Where someone stands at a place without staff. Areas such as seating are
 * used from inside; at a stage the audience stands in rows in front of it.
 */
export function placeSpot(network, station, index, look) {
  const { front, out, sideLength, object } = station.network;
  const jitter = (look - 0.5) * 0.16;
  if (INSIDE.has(station.category)) {
    const columns = Math.max(1, Math.floor((object.w - 0.3) / 0.6));
    const rows = Math.max(1, Math.floor((object.h - 0.3) / 0.6));
    const n = index % (columns * rows);
    const x = object.x + (object.w - (columns - 1) * 0.6) / 2 + (n % columns) * 0.6 + jitter;
    const y = object.y + (object.h - (rows - 1) * 0.6) / 2 + Math.floor(n / columns) * 0.6 - jitter;
    const toward = network.point(front);
    return { x, y, face: [toward[0] - x, toward[1] - y], moving: false, inside: true };
  }
  if (station.freeAt.length <= 4 && station.kind !== 'scheduled') return null;
  const [fx, fy] = network.point(front);
  const along = [Math.abs(out[1]), Math.abs(out[0])];
  const columns = Math.max(2, Math.floor((sideLength + 1) / 0.55));
  const row = Math.floor(index / columns) % 12;
  const shift = ((index % columns) - (columns - 1) / 2) * 0.55 + (row % 2) * 0.27;
  const away = 0.4 + row * 0.55;
  return {
    x: fx + along[0] * shift + out[0] * away + jitter,
    y: fy + along[1] * shift + out[1] * away,
    face: [-out[0], -out[1]],
    moving: false,
  };
}
