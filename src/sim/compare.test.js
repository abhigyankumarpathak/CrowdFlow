import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { compareStaffing, isClearlyBetter, staffSplits } from './compare';
import { explain, fewerServed, moves } from './recommend';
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

  it('says when the middle wait gets longer, as well as a longer line', () => {
    const stations = [{ name: 'Badges' }, { name: 'Coffee bar' }];
    const current = { staff: [3, 3], medianWait: 153, p95Wait: 1314, unfinished: 16, peakQueues: [22, 40] };
    const best = { staff: [2, 4], medianWait: 164, p95Wait: 1195, unfinished: 11, peakQueues: [25, 38] };
    const { detail } = explain({ current, best, rows: [best, current], improved: true, splitsTested: 5 }, stations);
    expect(detail).toContain('The trade-off: the middle wait rises from 2 min 33 sec to 2 min 44 sec');
    expect(detail).toContain('Also, the longest line grows at Badges from 22 to 25 people.');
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

  it('reports a place that serves fewer people even when its line gets shorter', () => {
    const stations = [{ name: 'Gate' }, { name: 'Concessions' }];
    const current = { staff: [2, 3], p95Wait: 900, medianWait: 300, unfinished: 40, finished: 960, peakQueues: [60, 50], servedAt: [1000, 900] };
    const best = { staff: [4, 1], p95Wait: 480, medianWait: 200, unfinished: 20, finished: 980, peakQueues: [30, 36], servedAt: [1000, 660] };
    expect(fewerServed(current, best, stations)).toEqual([{ text: '240 fewer people get served at Concessions (660 instead of 900)', places: 1 }]);
    const { detail } = explain({ current, best, rows: [current, best], improved: true, splitsTested: 4 }, stations);
    expect(detail).toContain('The trade-off: about 240 fewer people get served at Concessions (660 instead of 900), because more people skip it or give up there.');
    // Small drops and results saved before this count existed say nothing.
    expect(fewerServed(current, { ...best, servedAt: [998, 897] }, stations)).toEqual([]);
    expect(fewerServed({ ...current, servedAt: undefined }, best, stations)).toEqual([]);
  });

  it('does not call it a loss when people move to another place that does the same job', () => {
    const stations = [{ id: 'a', name: 'Gate A' }, { id: 'c', name: 'Gate C' }, { id: 'f', name: 'Food' }];
    const visitorGroups = [{ share: 1, stops: [{ places: ['a', 'c'] }, { places: ['f'], percent: 50 }] }];
    const current = { staff: [3, 1, 2], servedAt: [700, 300, 400] };
    const moved = { staff: [2, 2, 2], servedAt: [500, 500, 400] };
    expect(fewerServed(current, moved, stations, visitorGroups)).toEqual([]);
    const lost = { staff: [2, 2, 2], servedAt: [500, 400, 400] };
    expect(fewerServed(current, lost, stations, visitorGroups)).toEqual([{ text: '100 fewer people get served at Gate A and Gate C (900 instead of 1,000)', places: 2 }]);
    // A place that keeps its staff is not blamed for serving fewer.
    expect(fewerServed(current, { staff: [3, 1, 2], servedAt: [700, 300, 300] }, stations, visitorGroups)).toEqual([]);
  });

  it('counts each person served once, not people who gave up in line', async () => {
    const { settings, network } = plan([3, 3]);
    const result = await compareStaffing(settings, network);
    for (const row of result.rows) {
      expect(row.servedAt).toHaveLength(2);
      // Everyone served at pickup was served at check-in first.
      expect(row.servedAt[1]).toBeLessThanOrEqual(row.servedAt[0] + 1e-9);
      expect(row.servedAt[0]).toBeLessThanOrEqual(row.finished + row.unfinished + 1e-9);
    }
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
