import { CELL } from './venue';
import { INSIDE, linePoint, stationSpot } from './spots';
import { JAM_DENSITY, routePlace } from './walking';

/** Side of a square in the crowding measure, in meters. */
export const HEAT_CELL = 1;
/** How often crowding is measured while the event runs, in simulated seconds. */
export const HEAT_SECONDS = 10;
/**
 * "Busiest" uses the average over this many measurements (one minute), so it
 * shows crowding that lasts, such as a line, rather than a group walking past.
 */
export const HEAT_AVERAGE = 6;
/** Weights for a square and its neighbors, so density is measured over about 4 m² and reads smoothly. */
const NEAR = [
  [0, 0, 1],
  [-1, 0, 0.5], [1, 0, 0.5], [0, -1, 0.5], [0, 1, 0.5],
  [-1, -1, 0.25], [1, -1, 0.25], [-1, 1, 0.25], [1, 1, 0.25],
];
/** Below this much open floor around a square (m², weighted), its density isn't shown. */
const LEAST_AREA = 0.75;

/**
 * Measures people per square meter across the venue. It reads where the
 * simulation puts people and never changes the simulation or draws random
 * numbers, so turning it on changes no result.
 */
export function createHeat(simulation) {
  const { network, stations, people } = simulation;
  const { grid } = network;
  const cols = Math.ceil((grid.cols * CELL) / HEAT_CELL);
  const rows = Math.ceil((grid.rows * CELL) / HEAT_CELL);
  const size = cols * rows;
  const open = new Float32Array(size);
  const per = HEAT_CELL / CELL;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (grid.blocked[r * grid.cols + c]) continue;
      const square = Math.floor(r / per) * cols + Math.floor(c / per);
      if (square < size) open[square] += CELL * CELL;
    }
  }
  // People also stand inside places used from inside, such as seating and restrooms.
  for (const station of stations) {
    const object = station.network?.object;
    if (!object || !INSIDE.has(station.category)) continue;
    for (let r = Math.floor(object.y / HEAT_CELL); r < Math.ceil((object.y + object.h) / HEAT_CELL); r++) {
      for (let c = Math.floor(object.x / HEAT_CELL); c < Math.ceil((object.x + object.w) / HEAT_CELL); c++) {
        if (c >= 0 && r >= 0 && c < cols && r < rows) open[r * cols + c] = HEAT_CELL * HEAT_CELL;
      }
    }
  }
  // The most people a square holds. The simulation can put people on the same spot (for example
  // everyone waiting to try a line again), but real people spread out, so extras move to the
  // squares around. Weidmann's jam density is where walking stops (see walking.js).
  const capacity = open.map((a) => a * JAM_DENSITY);
  const area = new Float32Array(size);
  forEachNear((square, near, weight) => (area[square] += open[near] * weight));

  const counts = new Float32Array(size);
  const now = new Float32Array(size);
  const peak = new Float32Array(size);
  const recent = Array.from({ length: HEAT_AVERAGE }, () => new Float32Array(size));
  const sum = new Float32Array(size);
  // Every measurement added up, for the average over the whole event so far.
  const total = new Float64Array(size); // 64-bit, so a long event adds up without drift
  const average = new Float32Array(size);
  let measured = 0;
  const timeline = [];
  let measuredAt = -1;
  let first = 0;
  const highest = { density: 0, x: 0, y: 0, time: 0 };

  function forEachNear(visit) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const [dc, dr, weight] of NEAR) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) visit(r * cols + c, nr * cols + nc, weight);
        }
      }
    }
  }

  function add(x, y) {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(x / HEAT_CELL)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(y / HEAT_CELL)));
    counts[r * cols + c] += 1;
  }

  /** Where the simulation has someone, to within about a meter. */
  function count() {
    counts.fill(0);
    const lineIndex = new Map();
    for (const { line } of stations) line.forEach((person, i) => lineIndex.set(person, i));
    while (first < people.length && people[first].state === 'gone') first++;
    for (let i = first; i < people.length && people[i].state !== 'coming'; i++) {
      const person = people[i];
      const { state, group } = person;
      if (state === 'gone') continue;
      if (state === 'walking' || state === 'leaving') {
        if (!group.route) continue;
        const { point } = routePlace(group);
        add(point[0], point[1]);
        continue;
      }
      const station = stations[group.stop];
      if (!station?.network) continue;
      if (state === 'waiting') {
        const { slots } = station.network;
        const [x, y] = linePoint(network, slots, Math.min(lineIndex.get(person) ?? 0, slots.length - 1));
        add(x, y);
        continue;
      }
      const spot = stationSpot(network, station, person);
      add(spot.x, spot.y);
    }
    spread();
  }

  /**
   * Move people from overfull squares to the nearest open squares with room,
   * searching outward, so the total stays the same.
   */
  function spread() {
    for (let i = 0; i < size; i++) {
      let extra = counts[i] - capacity[i];
      if (extra <= 1e-6) continue;
      counts[i] = capacity[i];
      const seen = new Set([i]);
      let ring = [i];
      while (extra > 1e-6 && ring.length) {
        const next = [];
        for (const j of ring) {
          const c = j % cols;
          for (const k of [c > 0 ? j - 1 : -1, c < cols - 1 ? j + 1 : -1, j - cols, j + cols]) {
            if (k < 0 || k >= size || seen.has(k) || capacity[k] <= 0) continue;
            seen.add(k);
            next.push(k);
            const room = capacity[k] - counts[k];
            if (room <= 0) continue;
            const moved = Math.min(room, extra);
            counts[k] += moved;
            extra -= moved;
          }
        }
        ring = next;
      }
      counts[i] += extra; // only if there was nowhere to go
    }
  }

  /** People per square meter around each square, right now. */
  function measure() {
    if (measuredAt === simulation.time) return now;
    measuredAt = simulation.time;
    count();
    now.fill(0);
    forEachNear((square, near, weight) => (now[square] += counts[near] * weight));
    for (let i = 0; i < size; i++) now[i] = area[i] >= LEAST_AREA ? now[i] / area[i] : 0;
    return now;
  }

  return {
    cols,
    rows,
    cell: HEAT_CELL,
    /** Density now, in people per square meter, one value per square. */
    now: measure,
    /** The highest one-minute average density each square has had so far. */
    peak,
    /** Each square's average density over the event so far: how crowded it has been over time. */
    average,
    /** The busiest square so far, by one-minute average: density, where (meters) and when (seconds). */
    highest,
    /** The busiest square's one-minute average density at each measurement: [{ time, density }]. */
    timeline,
    /** Measure and remember. The simulation calls this every HEAT_SECONDS. */
    record(time) {
      const density = measure();
      const slot = recent[measured % HEAT_AVERAGE];
      measured++;
      const count = Math.min(measured, HEAT_AVERAGE);
      let top = 0;
      let topAt = -1;
      for (let i = 0; i < size; i++) {
        sum[i] += density[i] - slot[i];
        slot[i] = density[i];
        total[i] += density[i];
        average[i] = total[i] / measured;
        const minute = Math.max(0, sum[i]) / count;
        if (minute > peak[i]) peak[i] = minute;
        if (minute > top) [top, topAt] = [minute, i];
      }
      timeline.push({ time, density: top });
      if (top > highest.density) {
        Object.assign(highest, {
          density: top,
          x: ((topAt % cols) + 0.5) * HEAT_CELL,
          y: (Math.floor(topAt / cols) + 0.5) * HEAT_CELL,
          time,
        });
      }
    },
  };
}
