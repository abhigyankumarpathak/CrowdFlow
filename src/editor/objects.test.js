import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { settingsProblems } from '../sim/settings';
import { buildVenue } from '../sim/venue';
import { PALETTE, PLACE_ITEMS, addObject, removeObject, snapInside } from './objects';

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
