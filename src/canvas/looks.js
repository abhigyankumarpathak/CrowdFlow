import { placeColor } from '../sim/places';
import { CELL, queuePath } from '../sim/venue';
import { STAFF_SPACING } from '../sim/spots';

/**
 * How the venue and the people look, shared by the top view and the 3D view
 * so both read as the same place. Drawing only: nothing here changes results.
 */

export const ROOM = {
  outside: '#e3e5e8',
  floor: '#d6d2ca',
  floorFromAbove: '#e2ddd4', // the floor as it looks lit in 3D, for the flat top view
  grid: 'rgba(75, 79, 85, 0.1)',
  wall: '#e9e5dd', // the outer walls of the room
  trim: '#6f6861',
  divider: '#c9c4bb', // walls placed inside the room
  tableTop: '#d8cdbb',
  tableLeg: '#55504d',
  counterTop: '#eeeae0',
  sign: '#f5d28a', // the small accent line on station signs
};

/** An outdoor venue: grass inside a low fence. */
export const OUTDOOR = {
  outside: '#c9d3bd',
  ground: '#9cb77f',
  groundFromAbove: '#a9c28c',
  fence: '#7a6a55',
  fenceTop: '#5c4f3f',
};

/**
 * Color themes for the whole venue: the floor, walls, inside walls and
 * tables, indoors and out. Names, signs and people keep their own colors, and
 * every name sits on a white tag, so text stays readable on every theme.
 */
export const THEMES = {
  classic: { label: 'Classic', room: {}, outdoor: {} },
  warm: {
    label: 'Warm',
    room: { floor: '#d4bf9f', floorFromAbove: '#e0ceb2', wall: '#efe3d0', trim: '#7a5c43', divider: '#cbb494', tableTop: '#c8a47a', outside: '#e8e0d4' },
    outdoor: { ground: '#a9b56d', groundFromAbove: '#b6c17a', fence: '#8a6a48', fenceTop: '#5f4530', outside: '#d3d1b4' },
  },
  cool: {
    label: 'Cool',
    room: { floor: '#c9d1d8', floorFromAbove: '#d7dee4', wall: '#e4e9ee', trim: '#56677a', divider: '#b6c1cb', tableTop: '#d3d9df', outside: '#dfe4e9' },
    outdoor: { ground: '#8db497', groundFromAbove: '#9bbfa3', fence: '#66727e', fenceTop: '#48525d', outside: '#c5d1cb' },
  },
  bright: {
    label: 'Bright',
    room: { floor: '#e8e6e1', floorFromAbove: '#f3f1ed', wall: '#fbfaf7', trim: '#9a958e', divider: '#dad6cf', tableTop: '#ebe4d9', outside: '#eef0f2' },
    outdoor: { ground: '#acd08f', groundFromAbove: '#b9d99d', fence: '#a08d74', fenceTop: '#7d6b55', outside: '#dbe5d2' },
  },
  evening: {
    label: 'Evening',
    room: {
      floor: '#6c6864',
      floorFromAbove: '#7a7672',
      wall: '#8a857f',
      trim: '#3a3633',
      divider: '#5b5651',
      tableTop: '#a58d72',
      outside: '#4a4d52',
      grid: 'rgba(255, 255, 255, 0.08)',
    },
    outdoor: { ground: '#5f7a4f', groundFromAbove: '#6b875a', fence: '#5a4a3a', fenceTop: '#3d3228', outside: '#3f4a3c' },
  },
};

/** The room and outdoor colors of a venue, from its theme. Missing or unknown means classic. */
export function venueLook(venue) {
  const theme = THEMES[venue?.theme] ?? THEMES.classic;
  return { room: { ...ROOM, ...theme.room }, outdoor: { ...OUTDOOR, ...theme.outdoor } };
}

/** Painted floors, in both views. An organizer's own color replaces these. */
export const FLOOR_LOOK = {
  grass: '#8fb36f',
  pavement: '#b9b6b0',
  carpet: '#5f6f8f',
  wood: '#c79a68',
  stage: '#4a4441',
  sand: '#d8c49a',
};
/** Walkways: a paved path with edges, and arrows when one-way. */
export const WALKWAY_LOOK = { path: '#cdc6b6', edge: '#8f8778', arrow: '#ffffff' };

/** Rope posts along a hand-shaped line, in both views. */
export const ROPE_LOOK = { rope: '#8b1d2c', post: '#3f3f46', top: '#d4d4d8' };

/**
 * The two ropes either side of a hand-shaped line and the posts that hold
 * them, in meters, or null for an automatic line. Posts stand at every corner
 * and at most 2 meters apart.
 */
export function ropeLines(object) {
  const path = queuePath(object);
  if (!path) return null;
  const points = path.points.filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
  if (points.length < 2) return null;
  const half = 0.45;
  const normal = (a, b) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const length = Math.hypot(dx, dy) || 1;
    return [-dy / length, dx / length];
  };
  const side = (sign) =>
    points.map((p, i) => {
      const before = i > 0 ? normal(points[i - 1], p) : null;
      const after = i < points.length - 1 ? normal(p, points[i + 1]) : null;
      let [nx, ny] = before && after ? [before[0] + after[0], before[1] + after[1]] : (before ?? after);
      const length = Math.hypot(nx, ny) || 1;
      [nx, ny] = [nx / length, ny / length];
      // Corners reach out further so the gap between the ropes stays the same.
      const reach = half / Math.max(0.5, before && after ? nx * before[0] + ny * before[1] : 1);
      return [p[0] + sign * nx * reach, p[1] + sign * ny * reach];
    });
  const sides = [side(1), side(-1)];
  const posts = [];
  for (const rope of sides) {
    for (let i = 0; i < rope.length; i++) {
      posts.push(rope[i]);
      if (i === rope.length - 1) break;
      const [a, b] = [rope[i], rope[i + 1]];
      const gaps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
      for (let k = 1; k < gaps; k++) posts.push([a[0] + ((b[0] - a[0]) * k) / gaps, a[1] + ((b[1] - a[1]) * k) / gaps]);
    }
  }
  return { ropes: sides, posts };
}

/**
 * The dividers that guide a line folded into lanes (Lifelike visitors' lines),
 * one between each pair of lanes, leaving the turn open. Each is a segment in
 * meters, with `need`: how many people must have stood in the line at once for
 * it to be set out, so dividers appear lane by lane as a line grows. Empty for
 * a straight or hand-shaped line.
 */
export function laneDividers(line) {
  const lanes = line?.lanes;
  if (!lanes || lanes.runs.length < 2) return [];
  const { start, out, side, runs } = lanes;
  const at = (depth, offset) => [
    start[0] + (out[0] * depth + side[0] * offset) * CELL,
    start[1] + (out[1] * depth + side[1] * offset) * CELL,
  ];
  const dividers = [];
  for (let k = 0; k + 1 < runs.length; k++) {
    const [a, b] = [runs[k], runs[k + 1]];
    // Only lanes side by side get a divider; the step out to a second block of lanes has none.
    if (Math.abs(b.offset - a.offset) !== 2) continue;
    const lo = Math.max(Math.min(a.from, a.to), Math.min(b.from, b.to));
    const hi = Math.min(Math.max(a.from, a.to), Math.max(b.from, b.to));
    // The two lanes meet at the end where the first one stopped; the divider stops a cell short of it.
    const metFar = a.to > a.from || (a.to === a.from && k % 2 === 0);
    const [d0, d1] = metFar ? [lo - 0.5, hi - 1] : [lo + 1, hi + 0.5];
    if (d1 - d0 < 0.9) continue;
    dividers.push({ from: at(d0, (a.offset + b.offset) / 2), to: at(d1, (a.offset + b.offset) / 2), need: b.first + 1 });
  }
  return dividers;
}

/** Posts along a divider, at both ends and at most 2 meters apart. */
export function dividerPosts({ from, to }) {
  const gaps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 2));
  return Array.from({ length: gaps + 1 }, (_, k) => [from[0] + ((to[0] - from[0]) * k) / gaps, from[1] + ((to[1] - from[1]) * k) / gaps]);
}

/** Thickness of the outer walls, in meters. */
export const ROOM_WALL = 0.2;
/** How close an entrance or exit must be to an edge to open the outer wall there. */
export const DOOR_EDGE = 0.6;

const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#a5694f', '#8d5524', '#5c3a21', '#ffdbac'];
const SHIRTS = ['#3f5a7a', '#7a3f55', '#4f6b4a', '#8a6d3b', '#5b4f7a', '#2f4858', '#9b5d4a', '#6d6f73', '#b08b5a', '#3d6e6e'];
const PANTS = ['#282629', '#354a60', '#232c3b', '#86745e', '#42464a'];
const HAIR = ['#231915', '#372720', '#161316', '#795540', '#4b3526', '#a68d69'];
const GRAY_HAIR = '#b9b4ad';
const SHOES = ['#211e20', '#ddd8cb'];
export const STAFF_SHIRT = '#0f766e';

function hash(n, k) {
  const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
}
const pick = (list, n, k) => list[Math.floor(hash(n, k) * list.length)];

/** What someone wears, from their id alone, so they look the same in both views and every replay. */
export function lookOf(id, { older = false, staff = false } = {}) {
  const skin = pick(SKIN, id, 1);
  const shirt = staff ? STAFF_SHIRT : pick(SHIRTS, id, 2);
  return {
    skin,
    shirt,
    pants: pick(PANTS, id, 3),
    hair: older ? GRAY_HAIR : pick(HAIR, id, 4),
    shoes: hash(id, 5) < 0.25 ? SHOES[1] : SHOES[0],
    sleeves: staff || hash(id, 6) < 0.45 ? shirt : skin,
    build: staff ? 1 : 0.92 + hash(id, 9) * 0.18, // how broad they are
  };
}

/** How each kind of place is built, in both views. Everything else is a counter. */
const PLACE_STYLE = { booth: 'booth', stage: 'stage', seating: 'area', activity: 'area', restroom: 'room' };

/** The color and shape of one place, or of a catalog item before it is placed. */
export function placeLook(station) {
  return {
    color: placeColor(station),
    style: PLACE_STYLE[station?.category] ?? 'counter',
    category: station?.category ?? null,
  };
}

/**
 * The color and shape of every place on the plan, by object id. With a built
 * venue (`network`), each also gets `front`: the side people are served from,
 * as [dx, dy], so a stand's counter and a restroom's door face the line.
 */
export function placeLooks(venue, stations, network = null) {
  const fronts = new Map();
  for (const line of network?.lines ?? []) if (line?.object) fronts.set(line.object.id, line.out);
  const looks = new Map();
  for (const o of venue.objects) {
    if (o.type !== 'station') continue;
    looks.set(o.id, { ...placeLook(stations.find((s) => s.id === o.stationId)), front: fronts.get(o.id) ?? null });
  }
  return looks;
}

/**
 * Rectangles along one side of a box, in its own units: the strip `depth` deep
 * on the side facing `front` ([dx, dy], default the bottom), and the strip
 * `back` deep on the opposite side.
 */
export function frontStrips({ x, y, w, h }, front, depth, back) {
  const [dx, dy] = front ?? [0, 1];
  if (dx > 0) return { front: [x + w - depth, y, depth, h], back: [x, y, back, h] };
  if (dx < 0) return { front: [x, y, depth, h], back: [x + w - back, y, back, h] };
  if (dy < 0) return { front: [x, y, w, depth], back: [x, y + h - back, w, back] };
  return { front: [x, y + h - depth, w, depth], back: [x, y, w, back] };
}

/** Colors of scenery, shared by both views. `main` is what an organizer's own color replaces. */
export const SCENERY_LOOK = {
  tree: { main: '#4d8b3a', dark: '#3b7030', trunk: '#7a5230' },
  plant: { main: '#5a9a45', dark: '#457a35', pot: '#b86a3c' },
  bench: { main: '#a0703f', dark: '#7d5430', metal: '#4b5563' },
  bin: { main: '#2f6f4f', dark: '#245a3f' },
  light: { main: '#4b5563', lamp: '#fde68a' },
  sign: { main: '#ffffff', dark: '#4b5563' },
  fence: { main: '#8a8f98', dark: '#6b7079' },
  banner: { main: '#2563eb', dark: '#4b5563' },
  tent: { main: '#f8fafc', dark: '#dc2626' },
};

/** Black or white text, whichever reads better on a background color given as #rrggbb. */
export function readableText(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  // Contrast with white is (1.05) / (L + 0.05); with near-black #1d1d1f it is (L + 0.05) / 0.0625.
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.0625 ? '#ffffff' : '#1d1d1f';
}

/** A color to write with on white: the color itself if it reads well enough, otherwise near-black. */
export function onWhite(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex ?? '')) return hex;
  return readableText(hex) === '#ffffff' && contrastWithWhite(hex) >= 4.5 ? hex : '#1d1d1f';
}

function contrastWithWhite(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  return 1.05 / (light + 0.05);
}

/** A color mixed with white: 0 keeps it, 1 is white. */
export function tint(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

/** The station counter for each of the plan's stations, in the simulation's order. */
export function stationCounters(venue, stations) {
  return stations.map((s) => venue.objects.find((o) => o.type === 'station' && o.stationId === s.id));
}

const STAFF_GAP = 0.45; // meters between the counter and the staff behind it

/** Where staff stand behind each counter, facing the line, and whether they are serving right now. */
export function staffSpots(simulation, counters) {
  const spots = [];
  simulation.stations.forEach((station, i) => {
    const object = counters[i];
    if (!object || !station.network || (station.kind && station.kind !== 'staffed')) return;
    const { out, sideLength } = station.network;
    const along = [Math.abs(out[1]), Math.abs(out[0])];
    const depth = out[0] ? object.w : object.h;
    const cx = object.x + object.w / 2 - out[0] * (depth / 2 + STAFF_GAP);
    const cy = object.y + object.h / 2 - out[1] * (depth / 2 + STAFF_GAP);
    const count = station.freeAt.length;
    const spacing = Math.min(STAFF_SPACING, sideLength / count);
    for (let s = 0; s < count; s++) {
      const shift = (s - (count - 1) / 2) * spacing;
      spots.push({
        id: 100000 + i * 100 + s,
        x: cx + along[0] * shift,
        y: cy + along[1] * shift,
        facing: Math.atan2(out[1], out[0]),
        working: station.freeAt[s] > simulation.time,
      });
    }
  });
  return spots;
}

/** Gaps in one outer wall where an entrance or exit meets it, as [start, end] in meters along that wall. */
export function doorGaps(venue, side) {
  const gaps = [];
  for (const o of venue.objects) {
    if (o.type !== 'entrance' && o.type !== 'exit') continue;
    const touches = {
      top: o.y <= DOOR_EDGE,
      bottom: o.y + o.h >= venue.height - DOOR_EDGE,
      left: o.x <= DOOR_EDGE,
      right: o.x + o.w >= venue.width - DOOR_EDGE,
    };
    if (!touches[side]) continue;
    gaps.push(side === 'top' || side === 'bottom' ? [o.x, o.x + o.w] : [o.y, o.y + o.h]);
  }
  return gaps.sort((a, b) => a[0] - b[0]);
}

/** The stretches of one outer wall between its door gaps. */
export function wallStretches(venue, side) {
  const length = side === 'top' || side === 'bottom' ? venue.width : venue.height;
  const stretches = [];
  let from = 0;
  for (const [a, b] of doorGaps(venue, side)) {
    if (a > from) stretches.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < length) stretches.push([from, length]);
  return stretches;
}
