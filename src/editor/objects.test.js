import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { settingsProblems } from '../sim/settings';
import { buildVenue } from '../sim/venue';
import { GROUND_ITEMS, PALETTE, PLACE_ITEMS, SCENERY_ITEMS, addAnother, carryQueue, addObject, duplicateObjects, groupObjects, moveObjects, objectName, placement, removeObject, removeObjects, resizeVenue, setLocked, snapInside, MIN_SIDE, nudge, resizeObject, rotateObject, setSize, snapRect, ungroupObjects, updateObject, withGroups } from './objects';
import { runSimulation } from '../sim/simulation';

const plan = () => ({ settings: exampleSettings(), venue: exampleVenue() });
const item = (key) => PALETTE.find((p) => p.key === key) ?? PLACE_ITEMS.find((p) => p.category === key);

describe('venue editing', () => {
  it('adds and removes a station without changing the total staff', () => {
    const added = addObject(plan(), item('registration'));
    expect(added.settings.stations).toHaveLength(3);
    expect(added.settings.totalStaff).toBe(6);
    expect(settingsProblems(added.settings)).toEqual([]);
    expect(buildVenue(added.venue, added.settings.stations).problems).toEqual([]);
    const object = added.venue.objects.find((o) => o.id === added.id);
    const removed = removeObject(added, object);
    expect(removed.settings.stations).toHaveLength(2);
    expect(settingsProblems(removed.settings)).toEqual([]);
  });

  it('allows no more than twelve places', () => {
    let current = plan();
    for (let i = 0; i < 10; i++) current = addObject(current, item(i % 2 ? 'restroom' : 'food'));
    expect(current.settings.stations).toHaveLength(12);
    expect(addObject(current, item('activity'))).toBeNull();
  });

  it('adds places without staff and keeps names apart', () => {
    let current = addObject(plan(), item('restroom'));
    current = addObject(current, item('restroom'));
    const [a, b] = current.settings.stations.slice(2);
    expect([a.name, b.name]).toEqual(['Restrooms', 'Restrooms 2']);
    expect(a).toMatchObject({ kind: 'self', staff: 0, spots: 4 });
    expect(current.settings.totalStaff).toBe(6);
    expect(settingsProblems(current.settings)).toEqual([]);
  });

  it('keeps visitor groups in step with the places', () => {
    const start = plan();
    start.settings.visitorGroups = [{ id: 'g', name: 'Everyone', share: 100, stops: [{ places: ['check-in'], percent: 100 }] }];
    const added = addObject(start, item('food'));
    expect(added.settings.visitorGroups[0].stops.map((s) => s.places)).toEqual([['check-in'], [added.id]]);
    const object = added.venue.objects.find((o) => o.id === added.id);
    const removed = removeObject(added, object);
    expect(removed.settings.visitorGroups[0].stops).toHaveLength(1);
  });

  it('adds a second check-in that people use instead of the first, not as well', () => {
    const next = addAnother(plan(), 'check-in');
    const [first, second] = next.settings.stations;
    expect(second).toMatchObject({ name: 'Check-in 2', staff: 1, serviceSeconds: first.serviceSeconds });
    expect(next.settings.totalStaff).toBe(6);
    expect(next.settings.visitorGroups[0].stops.map((s) => s.places)).toEqual([['check-in', second.id], ['pickup']]);
    expect(settingsProblems(next.settings)).toEqual([]);
    const network = buildVenue(next.venue, next.settings.stations);
    expect(network.problems).toEqual([]);
    const result = runSimulation(next.settings, { seed: 1, network });
    expect(result.places[0].visits + result.places[1].visits).toBe(400);
    expect(result.places[1].visits).toBeGreaterThan(50);
    const [a, b] = next.venue.objects.filter((o) => o.type === 'station').slice(0, 1).concat(next.venue.objects.slice(-1));
    expect(b.y).toBe(a.y);
  });

  it('treats a second pickup from the catalog as another of the same', () => {
    let next = addObject(plan(), item('pickup'));
    next = addAnother(next, 'pickup');
    const stops = next.settings.visitorGroups[0].stops.map((s) => s.places.length);
    expect(stops).toEqual([1, 3]);
  });

  it('removes the staff of the last staffed place from the total', () => {
    let current = addObject(plan(), item('restroom'));
    for (const id of ['check-in', 'pickup']) {
      current = removeObject(current, current.venue.objects.find((o) => o.stationId === id));
    }
    expect(current.settings.totalStaff).toBe(0);
    expect(settingsProblems(current.settings)).toEqual([]);
  });

  it('does not place a new object on top of another', () => {
    let current = plan();
    for (let i = 0; i < 5; i++) current = addObject(current, item('table'));
    const spots = current.venue.objects.filter((o) => o.type === 'table').map((o) => `${o.x},${o.y}`);
    expect(new Set(spots).size).toBe(6);
  });

  it('snaps to the grid and stays inside the venue', () => {
    const table = { w: 2, h: 1, x: 40, y: 3.3 };
    expect(snapInside(table, exampleVenue())).toMatchObject({ x: 28, y: 3.5 });
  });
});

describe('resizing the venue', () => {
  it('keeps doors on their walls and everything inside', () => {
    const venue = exampleVenue();
    const bigger = resizeVenue(venue, 50, 30);
    const exit = bigger.objects.find((o) => o.type === 'exit');
    expect(exit.x + exit.w).toBe(50); // still on the right wall
    expect(exit.y + exit.h).toBe(17.5); // not on the bottom wall, so it stays put
    const entrance = bigger.objects.find((o) => o.type === 'entrance');
    expect(entrance.x).toBe(0);
    const smaller = resizeVenue(venue, 12, 10);
    for (const o of smaller.objects) {
      expect(o.x).toBeGreaterThanOrEqual(0);
      expect(o.y).toBeGreaterThanOrEqual(0);
      expect(o.x + o.w).toBeLessThanOrEqual(12);
      expect(o.y + o.h).toBeLessThanOrEqual(10);
    }
  });

  it('leaves the plan unchanged at the same size', () => {
    const venue = exampleVenue();
    const same = resizeVenue(venue, venue.width, venue.height);
    same.objects.forEach((o, i) => expect(o).toBe(venue.objects[i]));
  });
});

describe('moving, turning and resizing objects', () => {
  const venue = { width: 20, height: 10, objects: [] };
  const table = { id: 't', type: 'table', x: 4, y: 4, w: 3, h: 1 };

  it('a quarter turn swaps the sides about the middle and stays inside', () => {
    const turned = rotateObject(table, venue);
    expect([turned.w, turned.h]).toEqual([1, 3]);
    expect(turned.x + turned.w / 2).toBeCloseTo(5.5, 0);
    const corner = rotateObject({ ...table, x: 0, y: 9, w: 6, h: 1 }, venue);
    expect(corner.y + corner.h).toBeLessThanOrEqual(10);
    expect(corner.x).toBeGreaterThanOrEqual(0);
    // Two turns of something on the grid gives back the same size.
    const back = rotateObject(rotateObject(table, venue), venue);
    expect([back.w, back.h]).toEqual([3, 1]);
  });

  it('dragging a corner keeps the opposite corner and never goes below one square', () => {
    const bigger = resizeObject(table, 'se', [10, 8], venue);
    expect([bigger.x, bigger.y, bigger.w, bigger.h]).toEqual([4, 4, 6, 4]);
    const flipped = resizeObject(table, 'nw', [9, 9], venue);
    expect(flipped.w).toBeCloseTo(MIN_SIDE);
    expect(flipped.h).toBeCloseTo(MIN_SIDE);
    expect(flipped.x + flipped.w).toBe(7);
    const outside = resizeObject(table, 'ne', [50, -5], venue);
    expect(outside.x + outside.w).toBe(20);
    expect(outside.y).toBe(0);
  });

  it('snapping rounds to the grid; nudging and new sizes stay inside', () => {
    const snapped = snapRect({ ...table, x: 4.2, w: 2.74, h: 0.1 }, venue);
    expect([snapped.x, snapped.w, snapped.h]).toEqual([4, 2.5, 0.5]);
    expect(nudge(table, 100, 0, venue).x).toBe(17);
    expect(nudge(table, -0.5, 0, venue).x).toBe(3.5);
    const huge = setSize(table, 50, 50, venue);
    expect([huge.w, huge.h, huge.x, huge.y]).toEqual([20, 10, 0, 0]);
  });
});

describe('scenery and placing from the catalog', () => {
  const plan = { settings: exampleSettings(), venue: exampleVenue() };
  const tree = SCENERY_ITEMS.find((i) => i.item === 'tree');
  const tent = SCENERY_ITEMS.find((i) => i.item === 'tent');

  it('puts a piece exactly where it is placed, centered on the pointer and on the grid', () => {
    const spot = placement(plan.venue, tree, [10.2, 10.1]);
    expect(spot).toMatchObject({ x: 9.5, y: 9.5, w: 1, h: 1, fits: true });
    const next = addObject(plan, tree, { at: spot });
    expect(next.venue.objects.at(-1)).toMatchObject({ type: 'scenery', item: 'tree', x: 9.5, y: 9.5 });
  });

  it('marks spots where a piece does not fit, but lets overhead scenery go over anything', () => {
    const station = plan.venue.objects.find((o) => o.type === 'station');
    const center = [station.x + station.w / 2, station.y + station.h / 2];
    expect(placement(plan.venue, tree, center).fits).toBe(false);
    expect(placement(plan.venue, tent, center).fits).toBe(true);
    expect(placement(plan.venue, tree, [0.2, 0.2]).outside).toBe(true);
    const entrance = plan.venue.objects.find((o) => o.type === 'entrance');
    expect(placement(plan.venue, tree, [entrance.x + 1, entrance.y + 0.75]).fits).toBe(false);
  });

  it('names scenery by kind, or by the label the organizer gives it', () => {
    let next = addObject(plan, tree);
    next = addObject(next, tree);
    const trees = next.venue.objects.filter((o) => o.item === 'tree');
    expect(trees.map((o) => objectName(o, next.venue, next.settings.stations))).toEqual(['Tree 1', 'Tree 2']);
    expect(objectName({ ...trees[0], label: 'Big oak' }, next.venue, next.settings.stations)).toBe('Big oak');
  });

  it('blocks the way only where scenery takes up floor space, and leaves older plans unchanged', () => {
    const base = buildVenue(plan.venue, plan.settings.stations);
    const at = { x: 15, y: 10 };
    const withTree = addObject(plan, tree, { at }).venue;
    const withTent = addObject(plan, tent, { at }).venue;
    const cell = () => Math.floor((at.y + 0.25) / 0.5) * base.grid.cols + Math.floor((at.x + 0.25) / 0.5);
    expect(buildVenue(withTree, plan.settings.stations).grid.blocked[cell()]).toBe(1);
    expect(buildVenue(withTent, plan.settings.stations).grid.blocked[cell()]).toBe(0);
    expect(base.grid.blocked[cell()]).toBe(0);
  });
});

describe('working with several objects', () => {
  const plan = { settings: exampleSettings(), venue: exampleVenue() };
  const tables = () => plan.venue.objects.filter((o) => o.type === 'table' || o.type === 'booth').map((o) => o.id);

  it('moves a selection together, stops at the edge and leaves locked objects where they are', () => {
    const ids = tables();
    const moved = moveObjects(plan.venue, ids, 1.2, 0);
    for (const id of ids) {
      const [a, b] = [plan.venue, moved].map((v) => v.objects.find((o) => o.id === id));
      expect(b.x - a.x).toBe(1);
    }
    const far = moveObjects(plan.venue, ids, 100, 0);
    expect(Math.max(...far.objects.filter((o) => ids.includes(o.id)).map((o) => o.x + o.w))).toBe(plan.venue.width);
    const locked = setLocked(plan.venue, [ids[0]], true);
    const after = moveObjects(locked, ids, 2, 0);
    expect(after.objects.find((o) => o.id === ids[0]).x).toBe(plan.venue.objects.find((o) => o.id === ids[0]).x);
    expect(setLocked(locked, [ids[0]], false).objects.find((o) => o.id === ids[0])).not.toHaveProperty('locked');
  });

  it('picks and moves a group as one, and can break it up again', () => {
    const ids = tables();
    const grouped = groupObjects(plan.venue, ids);
    expect(withGroups(grouped, [ids[0]]).sort()).toEqual([...ids].sort());
    const apart = ungroupObjects(grouped, ids);
    expect(withGroups(apart, [ids[0]])).toEqual([ids[0]]);
  });

  it('duplicates with the same label and color, places get their own settings, and copies of a group form a new group', () => {
    const ids = tables();
    let venue = updateObject(plan.venue, ids[0], { label: 'Sign-up table', color: '#2563eb' });
    venue = groupObjects(venue, ids);
    const copied = duplicateObjects({ ...plan, venue }, ids);
    expect(copied.ids).toHaveLength(ids.length);
    const copies = copied.venue.objects.filter((o) => copied.ids.includes(o.id));
    expect(copies[0]).toMatchObject({ label: 'Sign-up table', color: '#2563eb' });
    const originalGroup = venue.objects.find((o) => o.id === ids[0]).group;
    expect(new Set(copies.map((o) => o.group)).size).toBe(1);
    expect(copies[0].group).not.toBe(originalGroup);

    const station = plan.venue.objects.find((o) => o.type === 'station');
    const withPlace = duplicateObjects(plan, [station.id]);
    expect(withPlace.settings.stations).toHaveLength(plan.settings.stations.length + 1);
    expect(settingsProblems(withPlace.settings)).toEqual([]);
  });

  it('removes a selection but always keeps the last place', () => {
    const all = plan.venue.objects.map((o) => o.id);
    const left = removeObjects(plan, all);
    expect(left.settings.stations).toHaveLength(1);
    expect(left.venue.objects.filter((o) => o.type === 'station')).toHaveLength(1);
  });

  it('clears a label or color set back to nothing', () => {
    const id = tables()[0];
    const named = updateObject(plan.venue, id, { label: 'Water', color: '#0369a1' });
    const cleared = updateObject(named, id, { label: '', color: undefined });
    expect(cleared.objects.find((o) => o.id === id)).not.toHaveProperty('label');
    expect(cleared.objects.find((o) => o.id === id)).not.toHaveProperty('color');
  });
});

describe('floors and walkways', () => {
  const grass = GROUND_ITEMS.find((i) => i.key === 'floor-grass');
  const oneWay = GROUND_ITEMS.find((i) => i.key === 'walkway-one-way');

  it('go under furniture, and furniture goes on them', () => {
    const venue = exampleVenue();
    // Right over the table at (13, 16).
    expect(placement(venue, grass, [14, 16.5]).fits).toBe(true);
    const withFloor = { ...venue, objects: [...venue.objects, { id: 'g', type: 'floor', material: 'grass', x: 2, y: 8, w: 8, h: 6 }] };
    const table = PALETTE.find((p) => p.key === 'table');
    expect(placement(withFloor, table, [5, 10]).fits).toBe(true);
  });

  it('are named by their finish, and keep it when added', () => {
    const plan = { settings: exampleSettings(), venue: exampleVenue() };
    const added = addObject(plan, grass);
    const object = added.venue.objects.find((o) => o.id === added.id);
    expect(object).toMatchObject({ type: 'floor', material: 'grass', w: 4, h: 4 });
    expect(objectName(object, added.venue, plan.settings.stations)).toBe('Grass');
  });

  it('turn a one-way arrow with the walkway', () => {
    const venue = exampleVenue();
    const walkway = { id: 'w', type: 'walkway', oneWay: oneWay.oneWay, x: 4, y: 8, w: 6, h: 1.5 };
    const turned = rotateObject(walkway, venue);
    expect(turned).toMatchObject({ w: 1.5, h: 6, oneWay: 'down' });
    expect(rotateObject(rotateObject(rotateObject(turned, venue), venue), venue).oneWay).toBe('right');
  });
});

describe('lines shaped by hand', () => {
  const withQueue = () => {
    const venue = exampleVenue();
    return { ...venue, objects: venue.objects.map((o) => (o.id === 'station-check-in' ? { ...o, queue: [[7.75, 6.25], [11.75, 6.25]] } : o)) };
  };

  it('move with their place', () => {
    const moved = moveObjects(withQueue(), ['station-check-in'], 2, 1);
    expect(moved.objects.find((o) => o.id === 'station-check-in').queue).toEqual([[9.75, 7.25], [13.75, 7.25]]);
  });

  it('turn with their place and stay inside the venue', () => {
    const venue = withQueue();
    const station = venue.objects.find((o) => o.id === 'station-check-in');
    const turned = carryQueue(station, rotateObject(station, venue), venue);
    // The counter's middle stays at (7.5, 2.5); the first corner was 3.75 m below it and now sits 3.75 m to its left.
    expect(turned.queue[0]).toEqual([3.75, 2.75]);
    for (const [x, y] of carryQueue(station, { ...station, x: 26, y: 18 }, venue).queue) {
      expect(x).toBeLessThan(30);
      expect(y).toBeLessThan(20);
    }
  });

  it('are copied with a duplicated place', () => {
    const plan = { settings: exampleSettings(), venue: withQueue() };
    const next = duplicateObjects(plan, ['station-check-in']);
    const copy = next.venue.objects.find((o) => o.id === next.ids[0]);
    expect(copy.queue).toEqual([[8.75, 7.25], [12.75, 7.25]]);
  });
});

describe('copies', () => {
  it('keep a floor’s finish, walking, icon and color', () => {
    const venue = exampleVenue();
    venue.objects.push({ id: 'f', type: 'floor', material: 'sand', walk: 'slow', icon: 'alert', color: '#ca8a04', x: 2, y: 8, w: 4, h: 4 });
    const next = duplicateObjects({ settings: exampleSettings(), venue }, ['f']);
    const copy = next.venue.objects.find((o) => o.id === next.ids[0]);
    expect(copy).toMatchObject({ type: 'floor', material: 'sand', walk: 'slow', icon: 'alert', color: '#ca8a04' });
  });
});
