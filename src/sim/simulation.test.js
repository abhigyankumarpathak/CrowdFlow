import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { arrivals, evenCounts } from './arrivals';
import { findPath } from './pathfinding';
import { HUMAN, walkSeconds, walkedDistance } from './people';
import { createRandom, variation } from './rng';
import { arrivalsPerHour } from './settings';
import { createSimulation, runSimulation } from './simulation';
import { CELL, buildVenue } from './venue';

function settingsWith(checkIn, pickup, changes = {}) {
  const settings = { ...exampleSettings(), ...changes, totalStaff: checkIn + pickup };
  settings.stations[0].staff = checkIn;
  settings.stations[1].staff = pickup;
  for (const station of settings.stations) station.visitPercent = 100;
  return settings;
}

/** People finished per hour between hours 1 and 4, with a constant supply of visitors. */
function steadyThroughput(checkIn, pickup) {
  const settings = settingsWith(checkIn, pickup, { attendance: 2500, durationMinutes: 300 });
  const simulation = createSimulation(settings, { seed: 1, fixedService: true });
  while (simulation.step());
  const count = simulation.people.filter((p) => p.finishedAt > 3600 && p.finishedAt <= 4 * 3600).length;
  return count / 3;
}

describe('benchmark', () => {
  it('serves 180 people per hour with 3 at check-in and 3 at pickup', () => {
    expect(steadyThroughput(3, 3)).toBeCloseTo(180, 0);
  });

  it('serves 240 people per hour with 4 at check-in and 2 at pickup', () => {
    expect(steadyThroughput(4, 2)).toBeCloseTo(240, 0);
  });
});

describe('simulation', () => {
  const settings = exampleSettings();
  const network = buildVenue(exampleVenue(), settings.stations);

  it('gives the same result for the same seed, and a different one otherwise', () => {
    const run = (seed) => runSimulation(settings, { seed, network });
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });

  it('gives the same result with and without tracking for drawing', () => {
    expect(runSimulation(settings, { seed: 3, network, trackLines: true })).toEqual(
      runSimulation(settings, { seed: 3, network }),
    );
  });

  it.each(['steady', 'early', 'waves', 'custom'])('accounts for everyone with %s arrivals', (arrivalPattern) => {
    const plan = settingsWith(1, 1, { arrivalPattern, customArrivals: evenCounts(400, 120) });
    const simulation = createSimulation(plan, { seed: 2, network });
    while (simulation.step());
    const { finished, unfinished } = simulation.summary();
    expect(finished + unfinished).toBe(400);
    expect(unfinished).toBeGreaterThan(0);
    const busy = simulation.people.filter((p) => ['walking', 'waiting', 'served'].includes(p.state)).length;
    expect(busy).toBe(unfinished);
  });

  it('matches a line worked out by hand', () => {
    // Three people at once, one server, 60 seconds each: waits of 0, 60 and 120.
    const simulation = createSimulation(
      { ...settings, attendance: 3, stations: [{ id: 'a', name: 'A', staff: 1, serviceSeconds: 60 }] },
      { seed: 1, fixedService: true },
    );
    for (const p of simulation.people) p.arrival = 10;
    while (simulation.step());
    expect(simulation.summary()).toMatchObject({ meanWait: 60, medianWait: 60, peakQueue: 2, finished: 3 });
  });

  it('serves people in the order they joined', () => {
    const simulation = createSimulation(settings, { seed: 5, network });
    let previous = [];
    while (simulation.step()) {
      const { line } = simulation.stations[0];
      const joined = line.map((p) => p.joined);
      expect(joined).toEqual([...joined].sort((a, b) => a - b));
      const left = previous.filter((p) => !line.includes(p));
      expect(left).toEqual(previous.slice(0, left.length));
      previous = [...line];
    }
  });
});

describe('differences between people', () => {
  const settings = exampleSettings();
  const network = buildVenue(exampleVenue(), settings.stations);
  const crowd = (plan, seed = 1) => createSimulation(plan, { seed, network }).people;

  it('gives people their own speeds, within a believable range', () => {
    const speeds = crowd({ ...settings, attendance: 5000 }).map((p) => p.speed);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(HUMAN.speed.min);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(HUMAN.speed.max);
    expect(speeds.reduce((a, b) => a + b) / speeds.length).toBeCloseTo(HUMAN.speed.mean, 1);
    expect(new Set(speeds).size).toBeGreaterThan(1000);
  });

  it('brings some people in groups that arrive close together', () => {
    const groups = Map.groupBy(crowd(settings), (p) => p.group);
    const sizes = [...groups.values()].map((g) => g.length);
    expect(sizes.reduce((a, b) => a + b)).toBe(400);
    expect(new Set(sizes)).toEqual(new Set([1, 2, 3, 4]));
    for (const group of groups.values()) {
      expect(group.at(-1).arrival - group[0].arrival).toBeLessThan(5);
      expect(new Set(group.map((p) => `${p.door} ${p.speed} ${p.variant}`)).size).toBe(1);
    }
  });

  it('gives every staffing plan the same crowd', () => {
    const traits = (plan) => crowd(plan).map(({ arrival, speed, pauses, service }) => ({ arrival, speed, pauses, service }));
    expect(traits(settingsWith(3, 3))).toEqual(traits(settingsWith(5, 1)));
  });

  it('lets people skip stations at random, but never all of them', () => {
    const plan = settingsWith(3, 3, { attendance: 5000 });
    plan.stations[0].visitPercent = 60;
    plan.stations[1].visitPercent = 50;
    const visits = crowd(plan).map((p) => p.visits.join());
    expect(new Set(visits)).toEqual(new Set(['0', '1', '0,1']));
    // Someone who would skip both goes to one, so the true shares are a little higher.
    const share = (i) => visits.filter((v) => v.includes(i)).length / 5000;
    expect(share('0')).toBeCloseTo(180 / arrivalsPerHour(plan.stations[0], plan.stations), 1);
    expect(share('1')).toBeCloseTo(360 / arrivalsPerHour(plan.stations[1], plan.stations), 1);
  });

  it('only sends people to the stations they chose', () => {
    const simulation = createSimulation(settings, { seed: 4, network });
    const seen = new Map(simulation.people.map((p) => [p, new Set()]));
    while (simulation.step()) for (const p of simulation.people) if (p.state === 'served') seen.get(p).add(p.stop);
    const done = simulation.people.filter((p) => p.finishedAt !== null);
    expect(done.length).toBeGreaterThan(300);
    for (const p of done) expect([...seen.get(p)]).toEqual(p.visits);
  });

  it('sends everyone to every station in plans saved without the setting', () => {
    const plan = { ...settings, stations: settings.stations.map((s) => ({ ...s, visitPercent: undefined })) };
    expect(crowd(plan).every((p) => p.visits.length === 2)).toBe(true);
  });

  it('stops people during a pause, then lets them finish the walk on time', () => {
    const walk = { route: { length: 10 }, speed: 1, pause: { at: 0.5, seconds: 8 }, from: 100 };
    expect(walkSeconds(walk)).toBe(18);
    expect([103, 105, 110, 113, 115, 118].map((t) => walkedDistance(walk, t))).toEqual([3, 5, 5, 5, 7, 10]);
  });

  it('offers different routes that all avoid obstacles', () => {
    const [from, to] = [network.entrances[0], network.lines[0].slots[0]];
    const routes = Array.from({ length: 6 }, (_, i) => network.route(from, to, i));
    expect(new Set(routes.map((r) => JSON.stringify(r.points))).size).toBeGreaterThan(2);
    const shortest = findPath(network.grid, from, to).length * CELL;
    for (const { points, length } of routes) {
      expect(length).toBeLessThan(shortest * 1.6);
      for (const [x, y] of points) {
        expect(network.grid.blocked[Math.floor(y / CELL) * network.grid.cols + Math.floor(x / CELL)]).toBe(0);
      }
    }
  });
});

describe('random numbers and arrivals', () => {
  it('varies service times around an average of 1', () => {
    const random = createRandom(1);
    let sum = 0;
    for (let i = 0; i < 50000; i++) sum += variation(random);
    expect(sum / 50000).toBeCloseTo(1, 1);
  });

  it('puts custom arrivals in their own interval', () => {
    const settings = { ...exampleSettings(), arrivalPattern: 'custom', customArrivals: [5, 0, 7, 0, 0, 0, 0, 0] };
    const times = arrivals(settings, createRandom(1)).map((a) => a.time);
    expect(times.filter((t) => t < 900)).toHaveLength(5);
    expect(times.filter((t) => t >= 1800 && t < 2700)).toHaveLength(7);
    expect(times).toHaveLength(12);
  });

  it('brings most people early in an early rush', () => {
    const times = arrivals({ ...exampleSettings(), arrivalPattern: 'early' }, createRandom(1)).map((a) => a.time);
    expect(times.filter((t) => t < 3600).length).toBeGreaterThan(280);
  });
});

describe('pathfinding', () => {
  const grid = (lines) => ({
    cols: lines[0].length,
    rows: lines.length,
    blocked: Uint8Array.from(lines.join(''), (c) => (c === '#' ? 1 : 0)),
  });

  it('goes around a wall without cutting corners', () => {
    const map = grid(['.....', '..#..', '..#..', '..#..']);
    const path = findPath(map, 15, 19);
    expect(path[0]).toBe(15);
    expect(path.at(-1)).toBe(19);
    expect(path.some((cell) => map.blocked[cell])).toBe(false);
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const corners = [Math.floor(a / 5) * 5 + (b % 5), Math.floor(b / 5) * 5 + (a % 5)];
      expect(corners.some((cell) => map.blocked[cell])).toBe(false);
    }
  });

  it('returns null when there is no route', () => {
    expect(findPath(grid(['..#..', '..#..']), 0, 4)).toBeNull();
  });
});

describe('venue', () => {
  const { stations } = exampleSettings();

  it('reports a wall that blocks the only route', () => {
    const venue = exampleVenue();
    venue.objects.push({ id: 'w', type: 'wall', x: 16, y: 0, w: 0.5, h: 20 });
    expect(buildVenue(venue, stations).problems[0]).toContain('Pickup or the exit');
  });

  it('reports missing objects', () => {
    expect(buildVenue({ width: 30, height: 20, objects: [] }, stations).problems).toHaveLength(4);
  });

  it('keeps lines in connected, free, separate cells', () => {
    const { lines, grid } = buildVenue(exampleVenue(), stations);
    const all = lines.flatMap((l) => l.slots);
    expect(new Set(all).size).toBe(all.length);
    for (const { slots } of lines) {
      expect(slots.length).toBeGreaterThan(100);
      slots.forEach((cell, i) => {
        expect(grid.blocked[cell]).toBe(0);
        if (i) expect([1, grid.cols]).toContain(Math.abs(cell - slots[i - 1]));
      });
    }
    expect(CELL).toBe(0.5);
  });
});
