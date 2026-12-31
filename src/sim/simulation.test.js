import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { arrivals, evenCounts } from './arrivals';
import { findPath } from './pathfinding';
import { HUMAN } from './people';
import { createRandom, variation } from './rng';
import { arrivalsPerHour } from './settings';
import { advance, crowdSpeed, startWalk } from './walking';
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
    expect(runSimulation(settings, { seed: 3, network, bodies: true })).toEqual(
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
    const busy = simulation.people.filter((p) => ['walking', 'waiting', 'served', 'gathering'].includes(p.state)).length;
    expect(busy).toBe(unfinished);
  });

  it('matches a line worked out by hand', () => {
    // Three people at once, one server, 60 seconds each: waits of 0, 60 and 120.
    const simulation = createSimulation(
      { ...settings, attendance: 3, stations: [{ id: 'a', name: 'A', staff: 1, serviceSeconds: 60 }] },
      { seed: 1, fixedService: true },
    );
    for (const p of simulation.people) p.group.arrival = p.group.clock = 10;
    while (simulation.step());
    expect(simulation.summary()).toMatchObject({ meanWait: 60, medianWait: 60, peakQueue: 2, finished: 3 });
  });

  it('serves people in the order they joined', () => {
    const simulation = createSimulation(settings, { seed: 5, network });
    let previous = [];
    while (simulation.step()) {
      const { line } = simulation.stations[0];
      const joined = line.map((p) => p.group.joined);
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
  const finishAll = (plan, options = {}) => {
    const simulation = createSimulation(plan, { seed: 4, network, ...options });
    while (simulation.step());
    return simulation;
  };

  it('gives people their own speeds, within a believable range', () => {
    const people = crowd({ ...settings, attendance: 5000 });
    const speeds = people.map((p) => p.speed);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(HUMAN.minSpeed);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(HUMAN.maxSpeed);
    expect(new Set(speeds).size).toBeGreaterThan(1000);
    expect(new Set(people.map((p) => p.kind))).toEqual(new Set(['adult', 'child', 'older']));
  });

  it('brings people in groups that go at the pace of their slowest member', () => {
    const groups = [...new Set(crowd(settings).map((p) => p.group))];
    expect(groups.reduce((sum, g) => sum + g.members.length, 0)).toBe(400);
    expect(new Set(groups.map((g) => g.members.length))).toEqual(new Set([1, 2, 3, 4]));
    for (const group of groups) {
      expect(group.speed).toBe(Math.min(...group.members.map((p) => p.speed)));
      expect(group.members[0].kind).not.toBe('child');
    }
  });

  it('gives every staffing plan the same crowd', () => {
    const traits = (plan) => crowd(plan).map(({ speed, service, group }) => [speed, service, group.arrival, group.pauses]);
    expect(traits(settingsWith(3, 3))).toEqual(traits(settingsWith(5, 1)));
  });

  it('lets groups skip stations at random, but never all of them', () => {
    const plan = settingsWith(3, 3, { attendance: 5000 });
    plan.stations[0].visitPercent = 60;
    plan.stations[1].visitPercent = 50;
    const visits = crowd(plan).map((p) => p.group.visits.map((stop) => stop.options[0]).join());
    expect(new Set(visits)).toEqual(new Set(['0', '1', '0,1']));
    // A group that would skip both goes to one, so the true shares are a little higher.
    const share = (i) => visits.filter((v) => v.includes(i)).length / 5000;
    expect(share('0')).toBeCloseTo(180 / arrivalsPerHour(plan.stations[0], plan.stations), 1);
    expect(share('1')).toBeCloseTo(360 / arrivalsPerHour(plan.stations[1], plan.stations), 1);
  });

  it('sends everyone to every station in plans saved without the setting', () => {
    const plan = { ...settings, stations: settings.stations.map((s) => ({ ...s, visitPercent: undefined })) };
    expect(crowd(plan).every((p) => p.group.visits.length === 2)).toBe(true);
  });

  it('serves a whole group in one turn when asked, which serves more people', () => {
    const together = settingsWith(3, 3);
    together.stations[0].groupsTogether = true;
    const simulation = createSimulation(together, { seed: 4, network });
    while (simulation.step()) {
      for (const { group, state } of simulation.people) {
        if (state === 'served' && group.stop === 0) expect(group.members.every((p) => p.state === 'served')).toBe(true);
      }
    }
    expect(simulation.summary().p95Wait).toBeLessThan(finishAll(settingsWith(3, 3)).summary().p95Wait);
  });

  it('only lets people give up when that is turned on, and still counts them', () => {
    expect(finishAll(settingsWith(1, 1)).summary().gaveUp).toBe(0);
    const simulation = finishAll(settingsWith(2, 2, { patienceMinutes: 5 }));
    const { gaveUp, finished, unfinished } = simulation.summary();
    expect(gaveUp).toBeGreaterThan(20);
    expect(finished + unfinished).toBe(400);
    expect(unfinished).toBeGreaterThanOrEqual(gaveUp);
    for (const p of simulation.people) if (p.group.gaveUp) expect(p.finishedAt).toBeNull();
    // Nobody waits in one line past their own limit, unless their group is already being served.
    for (const station of simulation.stations) {
      for (const { group } of station.line) {
        if (!group.called) {
          expect(simulation.time - group.joined).toBeLessThanOrEqual(group.patience[group.stop]);
        }
      }
    }
  });

  it('keeps everyone drawn inside open space', () => {
    const simulation = createSimulation(settings, { seed: 1, network, bodies: true });
    const { blocked, cols } = network.grid;
    let checked = 0;
    let inside = 0;
    for (let i = 0; i < 6000; i++) {
      simulation.step();
      for (const { body, state } of simulation.people) {
        // Only people who are inside may be drawn.
        if (body) expect(['coming', 'gone']).not.toContain(state);
        if (!body) continue;
        checked++;
        if (blocked[Math.floor(body.y / CELL) * cols + Math.floor(body.x / CELL)]) inside++;
      }
    }
    expect(checked).toBeGreaterThan(10000);
    expect(inside / checked).toBeLessThan(0.001);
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

describe('walking', () => {
  const walker = (length, speed = 1) => ({ route: null, speed, members: [{}], length });

  it('stops for a pause and arrives at the exact moment', () => {
    const group = walker(10);
    startWalk(group, { length: 10 }, 100, { at: 0.5, seconds: 8 });
    const at = (time) => [advance(group, time, 1), group.distance];
    expect([103, 110, 115].map(at)).toEqual([[false, 3], [false, 5], [false, 7]]);
    expect(at(120)).toEqual([true, 10]);
    expect(group.clock).toBe(118);
  });

  it('slows people only when it gets crowded, and never stops them', () => {
    expect(crowdSpeed(0.3)).toBe(1);
    const shares = [0.5, 1, 2, 3, 4, 6].map(crowdSpeed);
    expect(shares).toEqual([...shares].sort((a, b) => b - a));
    expect(shares.at(-1)).toBeGreaterThan(0);
  });

  it('makes walks longer in a packed venue', () => {
    const walkTime = (attendance) => {
      const plan = settingsWith(15, 15, { attendance, durationMinutes: 15 });
      const network = buildVenue(exampleVenue(), plan.stations);
      const simulation = createSimulation(plan, { seed: 1, network });
      const walks = new Map();
      while (simulation.step()) {
        for (const { group: g } of simulation.people) {
          if (g.joined && !walks.has(g)) walks.set(g, g.joined - g.arrival - (g.pauses[g.stop]?.seconds ?? 0));
        }
      }
      return [...walks.values()].reduce((a, b) => a + b) / walks.size;
    };
    const [quiet, packed] = [50, 3000].map(walkTime);
    expect(packed).toBeGreaterThan(quiet * 1.1);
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
    const times = arrivals(settings, createRandom(1)).flatMap((g) => Array(g.size).fill(g.time));
    expect(times.filter((t) => t < 900)).toHaveLength(5);
    expect(times.filter((t) => t >= 1800 && t < 2700)).toHaveLength(7);
    expect(times).toHaveLength(12);
  });

  it('brings most people early in an early rush', () => {
    const times = arrivals({ ...exampleSettings(), arrivalPattern: 'early' }, createRandom(1)).flatMap((g) =>
      Array(g.size).fill(g.time),
    );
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
