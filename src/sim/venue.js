import { findPath } from './pathfinding';
import { createRandom } from './rng';
import { AGAINST_ONE_WAY, ONE_WAY, SLOW_FLOOR, WALKWAY_PULL } from './floors';
import { sceneryBlocks } from './scenery';
import { isStaffed } from './places';

/** Grid size in meters. Also the space one waiting person takes in a line. */
export const CELL = 0.5;
/** Different sensible ways to walk between the same two places. */
export const ROUTE_VARIANTS = 6;
const LINE_HALF_WIDTH = 8;
const LINE_COST = 6; // extra effort of walking through a line area
const MAX_LINE_CELLS = 160;
/**
 * With Lifelike visitors, a place is served from the long side that people
 * reach first from the entrance, as long as that side has room for a line:
 * at least this many cells (10 m), or half the longest line any side allows.
 */
const ENOUGH_LINE_CELLS = 20;
/** A restroom's door goes on a long wall if a line of at least this many people fits there. */
const ENOUGH_RESTROOM_CELLS = 4;
const OBSTACLES = new Set(['wall', 'table', 'booth', 'station']);
/** Whether an object stops people walking through it. */
const blocks = (object) =>
  OBSTACLES.has(object.type) ||
  (object.type === 'scenery' && sceneryBlocks(object)) ||
  (object.type === 'floor' && object.walk === 'closed');
/** Lines never form across a doorway. */
const DOORS = new Set(['entrance', 'exit']);
const SIDES = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
/** The side of a place people come to, when the organizer chose one: `front` on the object. */
export const FRONTS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
/**
 * With Lifelike visitors, a line runs straight out from the place in lanes
 * (6 m long), folding back when longer. A place without staff, such as a booth
 * or restrooms, rarely has a long line, so it takes a smaller area with 3 m
 * lanes and leaves the aisle to its neighbors.
 */
const LANES = { staffed: { cells: MAX_LINE_CELLS, lane: 12 }, other: { cells: 40, lane: 6 } };
/** With Lifelike visitors, lines keep this far (2.5 m) from entrances and exits, so nobody queues in a doorway. */
const DOOR_CLEARANCE = 5;
/** With Lifelike visitors, people wait at a booth in rows along its front, at most this many rows deep. */
const BOOTH_ROWS = 4;
/** With Lifelike visitors, the extra effort of walking through the staff space behind a counter. */
const STAFF_COST = 20;

/**
 * Turn a drawn venue into a walkable grid with a line area for every station.
 * `problems` is empty when at least one entrance connects to every station and an exit.
 */
export function buildVenue(venue, stations, { avoidLines = false } = {}) {
  const cols = Math.round(venue.width / CELL);
  const rows = Math.round(venue.height / CELL);
  const grid = { cols, rows, blocked: new Uint8Array(cols * rows) };
  const doors = new Set();
  // Floors and walkways change walking only in plans that have them, so older plans give the same results.
  let slow = null;
  let walkways = null;
  for (const object of venue.objects) {
    for (const cell of cellsOf(object, grid)) {
      if (blocks(object)) grid.blocked[cell] = 1;
      else if (DOORS.has(object.type)) doors.add(cell);
      else if (object.type === 'floor' && object.walk === 'slow') (slow ??= new Uint8Array(cols * rows))[cell] = 1;
      else if (object.type === 'walkway') {
        (walkways ??= new Uint8Array(cols * rows))[cell] = 1;
        if (ONE_WAY[object.oneWay]) {
          grid.oneWay ??= { directions: Object.values(ONE_WAY), cells: new Int8Array(cols * rows), against: AGAINST_ONE_WAY };
          grid.oneWay.cells[cell] = Object.keys(ONE_WAY).indexOf(object.oneWay) + 1;
        }
      }
    }
  }

  const entrances = venue.objects.filter((o) => o.type === 'entrance').map((o) => centerCell(o, grid));
  const exits = venue.objects.filter((o) => o.type === 'exit').map((o) => centerCell(o, grid));
  const objects = stations.map((s) => venue.objects.find((o) => o.type === 'station' && o.stationId === s.id));

  const problems = [];
  if (!entrances.length) problems.push('Add an entrance so people can come in.');
  if (!exits.length) problems.push('Add an exit so people can leave.');
  stations.forEach((s, i) => {
    if (!objects[i]) problems.push(`Add ${s.name} to the floor plan.`);
  });
  if (problems.length) return { problems };

  const sides = objects.map((o) => sideCells(o, grid));
  let area = null;
  for (const entrance of entrances) {
    const reachable = flood(grid, entrance);
    const missing = [
      ...stations.filter((_, i) => !sides[i].some(({ front }) => reachable[front])).map((s) => s.name),
      ...(exits.some((cell) => reachable[cell]) ? [] : ['the exit']),
    ];
    if (!missing.length) {
      area = reachable;
      break;
    }
    if (!problems.length) {
      problems.push(
        `People can’t get from the entrance to ${missing.join(' or ')}. Move the object that blocks the way.`,
      );
    }
  }
  if (!area) return { problems };

  const taken = new Set(doors);
  // With Lifelike visitors, how many steps each cell is from the nearest entrance. Older plans keep the longest line.
  const fromEntrance = avoidLines ? stepsFrom(grid, entrances.filter((cell) => area[cell])) : null;
  // With Lifelike visitors, lines also keep clear of the space just inside each entrance and exit.
  if (avoidLines) for (const cell of nearDoors(venue, grid)) taken.add(cell);
  // With Lifelike visitors, the small line areas of places without staff are laid out first, so a long
  // staffed line folding across the floor never takes a booth's or a restroom's only space.
  const order = objects.map((_, i) => i);
  if (avoidLines) order.sort((a, b) => isStaffed(stations[a]) - isStaffed(stations[b]) || a - b);
  // With Lifelike visitors, the floor just in front of each place with a chosen side stays clear of other lines.
  const kept = objects.map((o) => (avoidLines ? frontStrip(o, grid).filter((cell) => !taken.has(cell)) : []));
  for (const strip of kept) for (const cell of strip) taken.add(cell);
  const lines = [];
  for (const i of order) {
    for (const cell of kept[i]) taken.delete(cell);
    lines[i] = lineFor(objects[i], i);
  }
  function lineFor(object, i) {
    // A line the organizer shaped by hand follows their points, as far as it is free.
    const shaped = shapedLine(object, sides[i], grid, taken, area);
    if (shaped) {
      for (const cell of shaped.slots) taken.add(cell);
      return { ...shaped, object };
    }
    const options = sides[i]
      .filter(({ front }) => area[front])
      .map((side) => ({
        ...side,
        ...(avoidLines && stations[i].category === 'booth'
          ? boothRows(side, grid, taken)
          : avoidLines
            ? laneLine(side, grid, taken, fromEntrance, LANES[isStaffed(stations[i]) ? 'staffed' : 'other'])
            : { slots: lineCells(side, grid, taken) }),
      }));
    const longest = options.reduce((a, b) => (b.slots.length > a.slots.length ? b : a));
    // The side the organizer chose, if people can reach it.
    const chosen = FRONTS[object.front] && options.find((o) => o.out[0] === FRONTS[object.front][0] && o.out[1] === FRONTS[object.front][1]);
    const best =
      chosen ??
      (fromEntrance ? facingArrivals(options, object, longest, fromEntrance, stations[i].category === 'restroom') : longest);
    for (const cell of best.slots) taken.add(cell);
    return { ...best, object };
  }

  const costs = Array.from({ length: ROUTE_VARIANTS }, (_, i) => walkingCosts(grid, i + 1));
  if (slow || walkways) {
    for (const c of costs) {
      for (let cell = 0; cell < c.length; cell++) {
        if (slow?.[cell]) c[cell] += SLOW_FLOOR.cost;
        if (walkways && !walkways[cell]) c[cell] += WALKWAY_PULL;
      }
    }
  }
  if (avoidLines) {
    // Lifelike visitors walk around other places' lines rather than through them, when there is room.
    for (const line of lines) {
      for (const cell of line.slots) for (const c of costs) c[cell] += LINE_COST;
    }
  }
  if (avoidLines) {
    // Lifelike visitors keep out of the space behind a counter, where the staff stand, unless there is no other way.
    lines.forEach((line, i) => {
      if (!isStaffed(stations[i])) return;
      for (const cell of staffCells(objects[i], line.out, grid)) {
        taken.add(cell);
        for (const c of costs) c[cell] += STAFF_COST;
      }
    });
  }
  const crowding = crowdingArea(grid);
  // Where a Lifelike group can wait for a while without standing in a line, at a counter or in a doorway.
  const busy = avoidLines ? busyCells(grid, lines, taken) : null;
  const quietSpots = new Map();
  // Routes found so far. Lifelike visitors route from wherever they stand, so the
  // number of routes keeps growing; past ROUTE_MEMORY the older half is dropped,
  // keeping routes used recently. A dropped route is found again exactly the same,
  // so results never depend on what is remembered.
  let cache = new Map();
  let older = new Map();
  // Lifelike visitors (who also avoid lines) take good routes rather than the very shortest, found much faster.
  // Everyone else keeps the shortest route, so older plans give the same results.
  const greed = avoidLines ? 1.4 : 1;
  return {
    problems: [],
    /** Whether this network was built for Lifelike visitors. */
    lifelike: avoidLines,
    outdoor: Boolean(venue.outdoor),
    grid,
    entrances: entrances.filter((cell) => area[cell]),
    exits: exits.filter((cell) => area[cell]),
    lines,
    /** Walking route between two cells, remembered for reuse. */
    route(from, to, variant = 0) {
      const key = (from * cols * rows + to) * ROUTE_VARIANTS + variant;
      let route = cache.get(key);
      if (!route && (route = older.get(key))) cache.set(key, route);
      if (!route) {
        route = measure(findPath(grid, from, to, costs[variant], greed), cols);
        route.crowdCells = route.points.map(([x, y]) => crowding.cellAt(x, y));
        if (slow) route.slow = route.points.map(([x, y]) => slow[Math.floor(y / CELL) * cols + Math.floor(x / CELL)]);
        cache.set(key, route);
      }
      if (cache.size > ROUTE_MEMORY / 2) {
        older = cache;
        cache = new Map();
      }
      return route;
    },
    point: (cell) => center(cell, cols),
    /**
     * A quiet open cell near `cell` for a group to wait on: at least 2 m away,
     * clear of lines, counters and doorways. `n` picks among the nearest few,
     * so waiting groups spread out. Only for Lifelike visitors; else `cell`.
     */
    quietSpot(cell, n) {
      if (!busy) return cell;
      let near = quietSpots.get(cell);
      if (!near) quietSpots.set(cell, (near = nearestQuiet(grid, busy, cell)));
      return near.length ? near[n % near.length] : cell;
    },
    crowding,
  };
}

/** Most walking routes one venue remembers: as fast as remembering all of them, and a few hundred MB at most for a large venue. */
export const ROUTE_MEMORY = 30000;

/** Side of the squares used to count nearby people, in meters. */
export const CROWD_CELL = 1;

/** Square meters people can stand on in the 3 by 3 squares around each crowding square. */
function crowdingArea({ cols, rows, blocked }) {
  const per = CROWD_CELL / CELL;
  const width = Math.ceil(cols / per);
  const height = Math.ceil(rows / per);
  const free = new Float64Array(width * height);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!blocked[r * cols + c]) free[Math.floor(r / per) * width + Math.floor(c / per)] += CELL * CELL;
    }
  }
  const area = free.map((_, cell) => {
    let sum = 0;
    forNearby(cell, width, height, (near) => (sum += free[near]));
    return Math.max(1, sum);
  });
  return { width, height, area, cellAt: (x, y) => Math.floor(y / CROWD_CELL) * width + Math.floor(x / CROWD_CELL) };
}

export function forNearby(cell, width, height, visit) {
  const c = cell % width;
  const r = Math.floor(cell / width);
  for (let y = Math.max(0, r - 1); y <= Math.min(height - 1, r + 1); y++) {
    for (let x = Math.max(0, c - 1); x <= Math.min(width - 1, c + 1); x++) visit(y * width + x);
  }
}

/**
 * How much people avoid each cell, from 1 up. Everyone prefers a little space
 * beside obstacles. Smooth differences between variants spread people out, so
 * they don't all follow the same track.
 */
function walkingCosts({ cols, rows, blocked }, seed) {
  const random = createRandom(seed);
  const patch = 6; // cells
  const width = Math.ceil(cols / patch) + 2;
  const taste = Array.from({ length: width * (Math.ceil(rows / patch) + 2) }, random);
  const costs = new Float64Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, y] = [c / patch, r / patch];
      const corner = Math.floor(y) * width + Math.floor(x);
      const mix = (a, b, share) => a + (b - a) * share;
      const top = mix(taste[corner], taste[corner + 1], x % 1);
      const bottom = mix(taste[corner + width], taste[corner + width + 1], x % 1);
      const beside = SIDES.some(
        ([dx, dy]) => c + dx >= 0 && c + dx < cols && r + dy >= 0 && r + dy < rows && blocked[(r + dy) * cols + c + dx],
      );
      costs[r * cols + c] = 1 + 0.6 * mix(top, bottom, y % 1) + (beside ? 1 : 0);
    }
  }
  return costs;
}

function center(cell, cols) {
  return [((cell % cols) + 0.5) * CELL, (Math.floor(cell / cols) + 0.5) * CELL];
}

function measure(cells, cols) {
  const points = cells.map((cell) => center(cell, cols));
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, distances, length: distances[distances.length - 1] };
}

function cellsOf({ x, y, w, h }, { cols, rows }) {
  const cells = [];
  const inside = (from, size, cell) => (cell + 0.5) * CELL >= from && (cell + 0.5) * CELL < from + size;
  for (let r = Math.max(0, Math.floor(y / CELL)); r < Math.min(rows, Math.ceil((y + h) / CELL)); r++) {
    for (let c = Math.max(0, Math.floor(x / CELL)); c < Math.min(cols, Math.ceil((x + w) / CELL)); c++) {
      if (inside(x, w, c) && inside(y, h, r)) cells.push(r * cols + c);
    }
  }
  return cells;
}

function centerCell({ x, y, w, h }, { cols, rows }) {
  const c = Math.min(cols - 1, Math.floor((x + w / 2) / CELL));
  const r = Math.min(rows - 1, Math.floor((y + h / 2) / CELL));
  return r * cols + c;
}

/** The cell in front of the middle of each side of a station, where that cell is free. */
function sideCells({ x, y, w, h }, { cols, rows, blocked }) {
  const result = [];
  for (const [dx, dy] of SIDES) {
    const px = dx ? (dx > 0 ? x + w : x - CELL) : x + w / 2;
    const py = dy ? (dy > 0 ? y + h : y - CELL) : y + h / 2;
    const c = Math.floor(px / CELL + 1e-9);
    const r = Math.floor(py / CELL + 1e-9);
    if (c < 0 || r < 0 || c >= cols || r >= rows || blocked[r * cols + c]) continue;
    result.push({ front: r * cols + c, out: [dx, dy], sideLength: dx ? h : w });
  }
  return result;
}

/** Steps on foot from the nearest of several cells to every cell; -1 where none can be reached. */
function stepsFrom({ cols, rows, blocked }, starts) {
  const steps = new Int32Array(cols * rows).fill(-1);
  let ring = [];
  for (const cell of starts) {
    if (blocked[cell] || steps[cell] >= 0) continue;
    steps[cell] = 0;
    ring.push(cell);
  }
  for (let d = 1; ring.length; d++) {
    const next = [];
    for (const cell of ring) {
      const c = cell % cols;
      const r = Math.floor(cell / cols);
      for (const [dx, dy] of SIDES) {
        if (c + dx < 0 || r + dy < 0 || c + dx >= cols || r + dy >= rows) continue;
        const n = (r + dy) * cols + c + dx;
        if (steps[n] < 0 && !blocked[n]) {
          steps[n] = d;
          next.push(n);
        }
      }
    }
    ring = next;
  }
  return steps;
}

/**
 * The side people are served from: a long side (so staff stand along the
 * counter, and a small building's door is on its long wall), the one nearest
 * the entrance on foot, where the line has room. Falls back to any side with
 * room, then to the side with the longest line. A restroom needs only a short line, so its door nearly always goes on a long wall.
 */
function facingArrivals(options, object, longest, fromEntrance, restroom = false) {
  const enough = Math.min(restroom ? ENOUGH_RESTROOM_CELLS : ENOUGH_LINE_CELLS, longest.slots.length / 2);
  const roomy = options.filter((o) => o.slots.length >= enough);
  const long = roomy.filter((o) => o.sideLength >= Math.max(object.w, object.h) - 1e-9);
  const pool = long.length ? long : roomy;
  const far = (o) => (fromEntrance[o.front] < 0 ? Infinity : fromEntrance[o.front]);
  return pool.reduce((a, b) => (far(b) < far(a) || (far(b) === far(a) && b.slots.length > a.slots.length) ? b : a), pool[0] ?? longest);
}

/** Every cell that can be reached on foot from a starting cell. */
function flood({ cols, rows, blocked }, start) {
  const seen = new Uint8Array(cols * rows);
  if (blocked[start]) return seen;
  const queue = [start];
  seen[start] = 1;
  while (queue.length) {
    const cell = queue.pop();
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    for (const [dx, dy] of SIDES) {
      if (c + dx < 0 || r + dy < 0 || c + dx >= cols || r + dy >= rows) continue;
      const next = (r + dy) * cols + c + dx;
      if (!seen[next] && !blocked[next]) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return seen;
}

/**
 * Where a hand-shaped line runs, in meters: from two cells out in front of the
 * side that faces the first point, through each point in turn. Null when the
 * line is automatic. Drawing the rope posts uses the same path.
 */
export function queuePath(object) {
  const points = object.queue;
  if (!points?.length) return null;
  const { x, y, w, h } = object;
  const [dx, dy] = [points[0][0] - (x + w / 2), points[0][1] - (y + h / 2)];
  const across = Math.abs(dx) / Math.max(w, CELL) > Math.abs(dy) / Math.max(h, CELL);
  const out = across ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
  const cell = (v) => (Math.floor(v / CELL + 1e-9) + 0.5) * CELL;
  // The middle of that side, two cells out: the same spot where an automatic line starts.
  const start = across
    ? [cell(out[0] > 0 ? x + w : x - CELL) + 2 * CELL * out[0], cell(y + h / 2)]
    : [cell(x + w / 2), cell(out[1] > 0 ? y + h : y - CELL) + 2 * CELL * out[1]];
  return { out, points: [start, ...points] };
}

function shapedLine(object, sides, grid, taken, area) {
  const path = queuePath(object);
  if (!path) return null;
  const side = sides.find((s) => s.out[0] === path.out[0] && s.out[1] === path.out[1] && area[s.front]);
  if (!side) return null;
  const { cols, rows, blocked } = grid;
  const free = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && !blocked[r * cols + c] && !taken.has(r * cols + c);
  const slots = [];
  const seen = new Set();
  let [c, r] = [Math.floor(path.points[0][0] / CELL), Math.floor(path.points[0][1] / CELL)];
  if (!free(c, r)) return null;
  slots.push(r * cols + c);
  seen.add(r * cols + c);
  // Step from cell to neighboring cell along each stretch, so the line never cuts a corner or crosses an obstacle.
  for (let i = 1; i < path.points.length; i++) {
    const [tc, tr] = [Math.floor(path.points[i][0] / CELL), Math.floor(path.points[i][1] / CELL)];
    const [sc, sr] = [c, r];
    const steps = Math.max(Math.abs(tc - sc), Math.abs(tr - sr));
    for (let k = 1; k <= steps; k++) {
      const nc = Math.round(sc + ((tc - sc) * k) / steps);
      const nr = Math.round(sr + ((tr - sr) * k) / steps);
      const moves = nc !== c && nr !== r ? [[nc, r], [c, nr]] : [];
      const corner = moves.find(([mc, mr]) => free(mc, mr) && !seen.has(mr * cols + mc));
      if (moves.length && !corner) return finish();
      for (const [mc, mr] of [...(corner ? [corner] : []), [nc, nr]]) {
        if (mc === c && mr === r) continue;
        if (!free(mc, mr) || seen.has(mr * cols + mc)) return finish();
        [c, r] = [mc, mr];
        slots.push(r * cols + c);
        seen.add(r * cols + c);
        if (slots.length >= MAX_LINE_CELLS) return finish();
      }
    }
  }
  return finish();

  function finish() {
    return slots.length >= 2 ? { ...side, slots } : null;
  }
}

/** The floor 2 m deep in front of a place's chosen side, as grid cells; none when the side is automatic. */
function frontStrip(object, { cols, rows, blocked }) {
  const out = FRONTS[object.front];
  if (!out) return [];
  const depth = 4;
  let [x0, x1, y0, y1] = [object.x, object.x + object.w, object.y, object.y + object.h];
  if (out[0] > 0) [x0, x1] = [x1, x1 + depth * CELL];
  if (out[0] < 0) [x0, x1] = [x0 - depth * CELL, x0];
  if (out[1] > 0) [y0, y1] = [y1, y1 + depth * CELL];
  if (out[1] < 0) [y0, y1] = [y0 - depth * CELL, y0];
  const cells = [];
  for (let r = Math.max(0, Math.floor(y0 / CELL)); r < Math.min(rows, Math.ceil(y1 / CELL)); r++) {
    for (let c = Math.max(0, Math.floor(x0 / CELL)); c < Math.min(cols, Math.ceil(x1 / CELL)); c++) {
      if (!blocked[r * cols + c]) cells.push(r * cols + c);
    }
  }
  return cells;
}

/** Cells where a waiting group would be in the way: lines and the space beside them, near counters, doorways. */
function busyCells({ cols, rows, blocked }, lines, taken) {
  const busy = new Uint8Array(cols * rows);
  const mark = (cell, reach) => {
    const c0 = cell % cols;
    const r0 = Math.floor(cell / cols);
    for (let r = Math.max(0, r0 - reach); r <= Math.min(rows - 1, r0 + reach); r++) {
      for (let c = Math.max(0, c0 - reach); c <= Math.min(cols - 1, c0 + reach); c++) busy[r * cols + c] = 1;
    }
  };
  for (const cell of taken) busy[cell] = 1;
  for (const line of lines) {
    mark(line.front, 3);
    for (const cell of line.slots) mark(cell, 1);
  }
  for (let i = 0; i < busy.length; i++) if (blocked[i]) busy[i] = 1;
  return busy;
}

/** The nearest few quiet cells at least 4 steps (2 m) from `start`, nearest first. */
/** Waiting spots found around one place, each at least SPOT_GAP cells from the others, so waiting groups spread out. */
const QUIET_SPOTS = 24;
const SPOT_GAP = 3;

function nearestQuiet({ cols, rows, blocked }, busy, start) {
  const found = [];
  const seen = new Set([start]);
  const apart = (n) =>
    found.every((f) => Math.max(Math.abs((f % cols) - (n % cols)), Math.abs(Math.floor(f / cols) - Math.floor(n / cols))) >= SPOT_GAP);
  let ring = [start];
  for (let d = 1; ring.length && d <= 40 && found.length < QUIET_SPOTS; d++) {
    const next = [];
    for (const cell of ring) {
      const c = cell % cols;
      const r = Math.floor(cell / cols);
      for (const [dx, dy] of SIDES) {
        if (c + dx < 0 || r + dy < 0 || c + dx >= cols || r + dy >= rows) continue;
        const n = (r + dy) * cols + c + dx;
        if (seen.has(n) || blocked[n]) continue;
        seen.add(n);
        next.push(n);
        if (d >= 4 && !busy[n] && found.length < QUIET_SPOTS && apart(n)) found.push(n);
      }
    }
    ring = next;
  }
  return found;
}

/** Cells within DOOR_CLEARANCE of an entrance or exit, where Lifelike visitors' lines don't form. */
function nearDoors(venue, { cols, rows }) {
  const cells = new Set();
  for (const o of venue.objects) {
    if (!DOORS.has(o.type)) continue;
    const c0 = Math.max(0, Math.floor(o.x / CELL) - DOOR_CLEARANCE);
    const c1 = Math.min(cols - 1, Math.ceil((o.x + o.w) / CELL) - 1 + DOOR_CLEARANCE);
    const r0 = Math.max(0, Math.floor(o.y / CELL) - DOOR_CLEARANCE);
    const r1 = Math.min(rows - 1, Math.ceil((o.y + o.h) / CELL) - 1 + DOOR_CLEARANCE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells.add(r * cols + c);
  }
  return cells;
}

/**
 * A line as people really form one, for Lifelike visitors: straight out from
 * the middle of the served side, and when it is long, folding back in lanes
 * 1 meter apart, like a line guided by dividers. It folds toward whichever
 * side has more room, or, when both have the same, away from the entrance.
 * `lanes` describes each straight run, for drawing the dividers; it changes
 * nothing in the simulation.
 */
/**
 * A booth's line as rows along its front, center first, a row at a time: people
 * crowd around a booth rather than queue in single file.
 */
function boothRows({ front, out, sideLength }, grid, taken) {
  const { cols, rows, blocked } = grid;
  const free = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && !blocked[r * cols + c] && !taken.has(r * cols + c);
  const [c0, r0] = [front % cols, Math.floor(front / cols)];
  const along = [Math.abs(out[1]), Math.abs(out[0])];
  const half = Math.max(0, Math.floor((sideLength / CELL - 1) / 2));
  const offsets = [0];
  for (let k = 1; k <= half; k++) offsets.push(k, -k);
  const slots = [];
  // The first row leaves room for the people at the booth.
  for (let depth = 2; depth < 2 + BOOTH_ROWS; depth++) {
    for (const k of offsets) {
      const [c, r] = [c0 + out[0] * depth + along[0] * k, r0 + out[1] * depth + along[1] * k];
      if (free(c, r)) slots.push(r * cols + c);
    }
  }
  return { slots: slots.length ? slots : [front] };
}

/** The cells just behind a counter, opposite the side people come to, where its staff stand. */
function staffCells(object, out, grid) {
  if (!out) return [];
  const { x, y, w, h } = object;
  const strip = out[1] > 0 ? { x, y: y - 1, w, h: 1 } : out[1] < 0 ? { x, y: y + h, w, h: 1 } : out[0] > 0 ? { x: x - 1, y, w: 1, h } : { x: x + w, y, w: 1, h };
  return cellsOf(strip, grid).filter((cell) => !grid.blocked[cell]);
}

function laneLine({ front, out }, grid, taken, fromEntrance, { cells: most, lane: laneCells }) {
  const { cols, rows, blocked } = grid;
  const free = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && !blocked[r * cols + c] && !taken.has(r * cols + c);
  let c0 = front % cols;
  let r0 = Math.floor(front / cols);
  // Leave one row next to the place for the people being served.
  if (free(c0 + out[0], r0 + out[1]) && free(c0 + 2 * out[0], r0 + 2 * out[1])) {
    c0 += 2 * out[0];
    r0 += 2 * out[1];
  }
  const build = (sign) => {
    const side = [-out[1] * sign, out[0] * sign];
    const slots = [r0 * cols + c0];
    const lanes = [{ first: 0, offset: 0, from: 0, to: 0 }];
    if (!free(c0, r0)) return { slots, lanes, side };
    let [c, r, depth, offset, way, base, turn, blocks] = [c0, r0, 0, 0, 1, 0, 1, 1];
    while (slots.length < most) {
      const [nc, nr] = [c + out[0] * way, r + out[1] * way];
      const lane = lanes[lanes.length - 1];
      if (depth + way >= base && depth + way < base + laneCells && free(nc, nr)) {
        [c, r, depth] = [nc, nr, depth + way];
        lane.to = depth;
        slots.push(r * cols + c);
        continue;
      }
      // Fold: two cells to the side, then back the other way.
      const [tc, tr] = [c + side[0] * turn, r + side[1] * turn];
      const [lc, lr] = [c + 2 * side[0] * turn, r + 2 * side[1] * turn];
      // At the far end, with no room for the lane after next, start the second block now rather
      // than end the line beside the counter.
      const back = depth - base; // the lane after next turns at the near end, this many cells back
      const near = (k) => free(c + k * side[0] * turn - out[0] * back, r + k * side[1] * turn - out[1] * back);
      const cornered = way === 1 && blocks < 2 && !(near(3) && near(4));
      if (!cornered && free(tc, tr) && free(lc, lr)) {
        slots.push(tr * cols + tc, lr * cols + lc);
        [c, r, offset, way] = [lc, lr, offset + 2 * turn, -way];
        lanes.push({ first: slots.length - 1, offset, from: depth, to: depth });
        continue;
      }
      // Out of room to the side at the far end of a lane: a second block of lanes
      // starts further out and folds back the other way.
      const [jc, jr] = [c + out[0], r + out[1]];
      const [kc, kr] = [c + 2 * out[0], r + 2 * out[1]];
      if (way !== 1 || blocks >= 2 || !free(jc, jr) || !free(kc, kr)) break;
      slots.push(jr * cols + jc, kr * cols + kc);
      [c, r, depth, base, turn, blocks] = [kc, kr, depth + 2, depth + 2, -turn, blocks + 1];
      lanes.push({ first: slots.length - 1, offset, from: depth, to: depth });
    }
    return { slots, lanes, side };
  };
  const options = [build(1), build(-1)];
  const away = (o) => o.slots.reduce((sum, cell) => sum + Math.max(0, fromEntrance?.[cell] ?? 0), 0) / o.slots.length;
  const [a, b] = options;
  // Fold away from the entrance when that way still has room for a long line (30 m); else take the longer way.
  const enough = Math.min(most, 60);
  const best =
    a.slots.length >= enough && b.slots.length >= enough
      ? away(b) > away(a) ? b : a
      : b.slots.length > a.slots.length || (b.slots.length === a.slots.length && away(b) > away(a)) ? b : a;
  return { slots: best.slots, lanes: { start: [(c0 + 0.5) * CELL, (r0 + 0.5) * CELL], out, side: best.side, runs: best.lanes } };
}

/**
 * A back-and-forth line leading away from a station. Each step goes to a
 * neighboring free cell, so a line never crosses an obstacle.
 */
function lineCells({ front, out }, { cols, rows, blocked }, taken) {
  const along = [-out[1], out[0]];
  let c = front % cols;
  let r = Math.floor(front / cols);
  const free = (col, row) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
    const cell = row * cols + col;
    return !blocked[cell] && !taken.has(cell);
  };
  // Leave one row next to the station for the people being served.
  const canStepOut = () => free(c + out[0], r + out[1]) && free(c + 2 * out[0], r + 2 * out[1]);
  if (canStepOut()) {
    c += 2 * out[0];
    r += 2 * out[1];
  }
  const cells = [r * cols + c];
  let offset = 0;
  let direction = 1;
  while (cells.length < MAX_LINE_CELLS) {
    const nc = c + along[0] * direction;
    const nr = r + along[1] * direction;
    if (Math.abs(offset + direction) <= LINE_HALF_WIDTH && free(nc, nr)) {
      offset += direction;
      c = nc;
      r = nr;
      cells.push(r * cols + c);
    } else if (canStepOut()) {
      for (let i = 0; i < 2; i++) {
        c += out[0];
        r += out[1];
        cells.push(r * cols + c);
      }
      direction = -direction;
    } else break;
  }
  return cells;
}
