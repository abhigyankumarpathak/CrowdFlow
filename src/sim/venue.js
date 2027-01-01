import { findPath } from './pathfinding';
import { createRandom } from './rng';
import { AGAINST_ONE_WAY, ONE_WAY, SLOW_FLOOR, WALKWAY_PULL } from './floors';
import { sceneryBlocks } from './scenery';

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
  const lines = objects.map((object, i) => {
    // A line the organizer shaped by hand follows their points, as far as it is free.
    const shaped = shapedLine(object, sides[i], grid, taken, area);
    if (shaped) {
      for (const cell of shaped.slots) taken.add(cell);
      return { ...shaped, object };
    }
    const options = sides[i]
      .filter(({ front }) => area[front])
      .map((side) => ({ ...side, slots: lineCells(side, grid, taken) }));
    const longest = options.reduce((a, b) => (b.slots.length > a.slots.length ? b : a));
    const best = fromEntrance
      ? facingArrivals(options, object, longest, fromEntrance, stations[i].category === 'restroom')
      : longest;
    for (const cell of best.slots) taken.add(cell);
    return { ...best, object };
  });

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
  const crowding = crowdingArea(grid);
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
