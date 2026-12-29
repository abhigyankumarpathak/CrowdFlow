import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { compareStaffing, isClearlyBetter, staffSplits } from './compare';
import { explain, moves } from './recommend';
import { limitingStation } from './settings';
import { buildVenue } from './venue';

function plan(staff, changes = {}) {
  const settings = { ...exampleSettings(), ...changes, totalStaff: staff.reduce((a, b) => a + b) };
  settings.stations.forEach((s, i) => Object.assign(s, { staff: staff[i], visitPercent: 100 }));
  return { settings, network: buildVenue(exampleVenue(), settings.stations) };
}

describe('staffing comparison', () => {
  it('lists every split with at least one person each', () => {
    expect(staffSplits(6, 2)).toEqual([[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]]);
    expect(staffSplits(30, 3)).toHaveLength(406);
    expect(staffSplits(1, 2)).toEqual([]);
  });

  it('recommends moving one volunteer in the six-volunteer example', async () => {
    const { settings, network } = plan([3, 3]);
    const result = await compareStaffing(settings, network);
    expect(result.improved).toBe(true);
    expect(result.best.staff).toEqual([4, 2]);
    expect(result.rows).toHaveLength(5);
    for (const row of result.rows) expect(row.staff[0] + row.staff[1]).toBe(6);
    const { headline, detail } = explain(result, settings.stations);
    expect(headline).toBe('Move 1 person from Pickup to Check-in.');
    expect(detail).toContain('The trade-off: the longest line grows at Pickup');
    expect(detail).toContain('Almost everyone would finish');
  });

  it('says to keep a plan that is already best, and why moving someone would not help', async () => {
    const { settings, network } = plan([4, 2]);
    const result = await compareStaffing(settings, network);
    expect(result.improved).toBe(false);
    expect(result.best).toBe(result.current);
    const { headline, detail } = explain(result, settings.stations);
    expect(headline).toBe('Keep your current staffing.');
    expect(detail).toContain('only shift the line to Pickup');
  });

  it('does not invent an improvement when nobody waits', async () => {
    const { settings, network } = plan([3, 3], { attendance: 5 });
    const result = await compareStaffing(settings, network);
    expect(result.improved).toBe(false);
  });

  it('never prefers a plan that leaves more people unfinished', () => {
    const base = { p95Wait: 100, finished: 90, unfinished: 10 };
    expect(isClearlyBetter({ p95Wait: 10, finished: 80, unfinished: 20 }, base)).toBe(false);
    expect(isClearlyBetter({ p95Wait: 100, finished: 95, unfinished: 5 }, base)).toBe(true);
  });

  it('can be cancelled', async () => {
    const { settings, network } = plan([15, 15], { attendance: 2000 });
    expect(await compareStaffing(settings, network, { isCancelled: () => true })).toBeNull();
  });

  it('describes moves between three stations', () => {
    const stations = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
    expect(moves([4, 1, 1], [1, 3, 2], stations)).toBe('Move 2 people from A to B and 1 person from A to C');
  });

  it('names the slowest station, or none when they are equal', () => {
    expect(limitingStation(plan([3, 3]).settings.stations).name).toBe('Check-in');
    expect(limitingStation(plan([4, 2]).settings.stations)).toBeNull();
    const [checkIn, pickup] = plan([4, 2]).settings.stations;
    expect(limitingStation([checkIn, { ...pickup, visitPercent: 50 }]).name).toBe('Check-in');
  });
});
