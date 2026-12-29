import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { settingsProblems } from '../sim/settings';
import { buildVenue } from '../sim/venue';
import { PALETTE, addObject, removeObject, snapInside } from './objects';

const plan = () => ({ settings: exampleSettings(), venue: exampleVenue() });
const item = (key) => PALETTE.find((p) => p.key === key);

describe('venue editing', () => {
  it('adds and removes a station without changing the total staff', () => {
    const added = addObject(plan(), item('station'));
    expect(added.settings.stations).toHaveLength(3);
    expect(added.settings.totalStaff).toBe(6);
    expect(settingsProblems(added.settings)).toEqual([]);
    expect(buildVenue(added.venue, added.settings.stations).problems).toEqual([]);
    const object = added.venue.objects.find((o) => o.id === added.id);
    const removed = removeObject(added, object);
    expect(removed.settings.stations).toHaveLength(2);
    expect(settingsProblems(removed.settings)).toEqual([]);
  });

  it('allows no more than three stations', () => {
    expect(addObject(addObject(plan(), item('station')), item('station'))).toBeNull();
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
