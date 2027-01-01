import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { createSimulation, runSimulation } from './simulation';
import { CELL, buildVenue } from './venue';

const settings = exampleSettings();
const withObjects = (...objects) => {
  const venue = exampleVenue();
  return { ...venue, objects: [...venue.objects, ...objects] };
};
const cell = (network, x, y) => Math.floor(y / CELL) * network.grid.cols + Math.floor(x / CELL);
const run = (venue) => runSimulation(settings, { seed: 3, network: buildVenue(venue, settings.stations) });
/** Share of a route's points inside a rectangle. */
const shareInside = (route, { x, y, w, h }) =>
  route.points.filter(([px, py]) => px >= x && px <= x + w && py >= y && py <= y + h).length / route.points.length;

describe('painted floors', () => {
  it('changes nothing when a floor is only a look', () => {
    const plain = run(exampleVenue());
    const painted = run(withObjects({ id: 'f', type: 'floor', material: 'carpet', x: 2, y: 8, w: 20, h: 8 }));
    expect(painted).toEqual(plain);
  });

  it('blocks the way when closed', () => {
    const closed = { id: 'f', type: 'floor', material: 'grass', walk: 'closed', x: 0, y: 12, w: 30, h: 1 };
    expect(buildVenue(withObjects(closed), settings.stations).problems[0]).toContain('can’t get from the entrance');
  });

  it('slows people down where it is slow to walk on', () => {
    const slowEverywhere = { id: 'f', type: 'floor', material: 'sand', walk: 'slow', x: 0, y: 0, w: 30, h: 20 };
    // Few visitors, so nobody waits and the time inside is mostly walking.
    const few = { ...settings, attendance: 20 };
    const walkTime = (venue) => {
      const simulation = createSimulation(few, { seed: 3, network: buildVenue(venue, few.stations) });
      while (simulation.step());
      const done = simulation.people.filter((p) => p.finishedAt);
      return done.reduce((sum, p) => sum + p.finishedAt - p.group.arrival, 0) / done.length;
    };
    // Service takes the same time either way; only the walking between places is slower.
    expect(walkTime(withObjects(slowEverywhere))).toBeGreaterThan(walkTime(exampleVenue()) + 5);
  });

  it('is walked around when the way around is short', () => {
    const patch = { id: 'f', type: 'floor', material: 'sand', walk: 'slow', x: 9, y: 9, w: 3, h: 3 };
    const network = buildVenue(withObjects(patch), settings.stations);
    const route = network.route(cell(network, 4, 10.25), cell(network, 17, 10.25));
    expect(shareInside(route, patch)).toBe(0);
  });
});

describe('walkways', () => {
  it('are preferred when they are not much longer', () => {
    const path = { id: 'w', type: 'walkway', x: 3, y: 12, w: 20, h: 1.5 };
    const network = buildVenue(withObjects(path), settings.stations);
    const route = network.route(cell(network, 3, 10.25), cell(network, 23, 10.25));
    expect(shareInside(route, path)).toBeGreaterThan(0.7);
  });

  it('send people the other way round when one-way points against them', () => {
    // Two corridors through a wall, one of them one-way to the right.
    const venue = {
      width: 20,
      height: 10,
      objects: [
        { id: 'wall-a', type: 'wall', x: 9, y: 0, w: 1, h: 3 },
        { id: 'wall-b', type: 'wall', x: 9, y: 4, w: 1, h: 3 },
        { id: 'wall-c', type: 'wall', x: 9, y: 8, w: 1, h: 2 },
        { id: 'one-way', type: 'walkway', oneWay: 'right', x: 8, y: 3, w: 3, h: 1 },
        { id: 'in', type: 'entrance', x: 0, y: 4, w: 1, h: 2 },
        { id: 'out', type: 'exit', x: 19, y: 4, w: 1, h: 2 },
      ],
    };
    const network = buildVenue(venue, []);
    const rightward = network.route(cell(network, 2, 3.25), cell(network, 18, 3.25));
    const leftward = network.route(cell(network, 18, 3.25), cell(network, 2, 3.25));
    const through = (route, y0, y1) => route.points.some(([x, y]) => x > 9 && x < 10 && y >= y0 && y <= y1);
    expect(through(rightward, 3, 4)).toBe(true);
    expect(through(leftward, 3, 4)).toBe(false);
    expect(through(leftward, 7, 8)).toBe(true);
  });
});

describe('lines shaped by hand', () => {
  const shaped = (queue) => {
    const venue = exampleVenue();
    return {
      ...venue,
      objects: venue.objects.map((o) => (o.id === 'station-check-in' ? { ...o, queue } : o)),
    };
  };
  const slotsOf = (venue) => buildVenue(venue, settings.stations).lines[0].slots;
  const point = (network, cellIndex) => network.point(cellIndex);

  it('follow the points, one cell to the next', () => {
    const venue = shaped([[7.75, 8.25], [11.75, 8.25]]);
    const network = buildVenue(venue, settings.stations);
    const { slots, out } = network.lines[0];
    expect(out).toEqual([0, 1]);
    expect(point(network, slots[0])).toEqual([7.75, 4.25]);
    expect(point(network, slots.at(-1))).toEqual([11.75, 8.25]);
    // Each slot is next to the one before it, never diagonal.
    for (let i = 1; i < slots.length; i++) {
      const [a, b] = [point(network, slots[i - 1]), point(network, slots[i])];
      expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])).toBeCloseTo(CELL);
    }
    expect(slots).toHaveLength(8 + 8 + 1);
  });

  it('stop where something blocks the way', () => {
    // The wall at x 13 to 13.5 cuts the second stretch.
    const slots = slotsOf(shaped([[7.75, 6.25], [20, 6.25]]));
    const network = buildVenue(shaped([[7.75, 6.25], [20, 6.25]]), settings.stations);
    expect(Math.max(...slots.map((s) => point(network, s)[0]))).toBeLessThan(13);
  });

  it('stop at the edge of the venue', () => {
    expect(slotsOf(shaped([[7.75, -1]]))).toHaveLength(2);
  });

  it('fall back to an automatic line when its first spot is taken', () => {
    const venue = shaped([[7.75, 8.25]]);
    venue.objects.push({ id: 'in-the-way', type: 'table', x: 7, y: 4, w: 2, h: 1 });
    expect(slotsOf(venue).length).toBeGreaterThan(5);
  });

  it('run a simulation where everyone still ends in one outcome', () => {
    const network = buildVenue(shaped([[7.75, 8.25], [11.75, 8.25], [11.75, 12.25], [4.25, 12.25]]), settings.stations);
    const results = runSimulation(settings, { seed: 2, network });
    expect(results.stillThere).toBeGreaterThanOrEqual(0);
    expect(results.finished + results.leftEarly + results.stillThere).toBe(results.finished + results.unfinished);
    expect(results.finished).toBeGreaterThan(0);
  });
});
