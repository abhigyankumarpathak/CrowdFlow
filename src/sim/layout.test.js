import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { SCENARIOS } from '../lib/scenarios';
import { isStaffed } from './places';
import { movedVenue, searchLayout } from './layout';
import { buildVenue } from './venue';

// Small numbers of trials keep these tests quick. The app uses the full 30.
const QUICK = { quickTrials: 2, trials: 4, rounds: 2, focus: 2, finalists: 2, confirmations: 1 };

function example(staff, changes = {}) {
  const settings = { ...exampleSettings(), ...changes, totalStaff: staff.reduce((a, b) => a + b) };
  settings.stations.forEach((s, i) => Object.assign(s, { staff: staff[i], visitPercent: 100 }));
  return { settings, venue: exampleVenue() };
}

const fixed = (venue) => venue.objects.filter((o) => !['table', 'booth', 'station'].includes(o.type));

describe('layout search', { timeout: 60000 }, () => {
  it('never moves walls, entrances or exits', () => {
    const { settings, venue } = example([3, 3]);
    const network = buildVenue(venue, settings.stations);
    for (const object of fixed(venue)) {
      expect(movedVenue(venue, settings, object.id, [1.5, 0], false, network)).toBeNull();
      expect(movedVenue(venue, settings, object.id, [0, 0], true, network)).toBeNull();
    }
  });

  it('refuses moves that leave the venue, overlap something or block a route', () => {
    const { settings, venue } = example([3, 3]);
    const network = buildVenue(venue, settings.stations);
    const station = venue.objects.find((o) => o.type === 'station');
    expect(movedVenue(venue, settings, station.id, [-100, 0], false, network)).toBeNull();
    // Put a table right on top of the station.
    const onTop = { ...venue, objects: [...venue.objects, { id: 'blocker', type: 'table', x: station.x + 3, y: station.y, w: 2, h: 1 }] };
    expect(movedVenue(onTop, settings, 'blocker', [-3, 0], false, network)).toBeNull();
    // A wall with a gap below it, and a table lying across that gap. Standing it upright would seal the entrance in.
    const gap = {
      ...venue,
      objects: [
        ...venue.objects,
        { id: 'wall-split', type: 'wall', x: 5, y: 0, w: 1, h: 17 },
        { id: 'across', type: 'table', x: 4, y: 18, w: 3, h: 1 },
      ],
    };
    const open = buildVenue(gap, settings.stations);
    expect(open.problems).toEqual([]);
    expect(movedVenue(gap, settings, 'across', [0, 0], true, open)).toBeNull();
    expect(movedVenue(gap, settings, 'across', [3, 0], false, open)).not.toBeNull();
  });

  it('keeps every object, the staff total and at least one person at each place', () => {
    const plan = SCENARIOS.find((s) => s.key === 'food').make();
    const result = searchLayout(plan.settings, plan.venue, { options: QUICK });
    expect(result.venue.objects).toHaveLength(plan.venue.objects.length);
    expect(result.venue.objects.map((o) => o.id).sort()).toEqual(plan.venue.objects.map((o) => o.id).sort());
    expect(fixed(result.venue)).toEqual(fixed(plan.venue));
    const total = (staff) => staff.reduce((a, b) => a + b, 0);
    const start = plan.settings.stations.map((s) => (isStaffed(s) ? s.staff : 0));
    expect(total(result.staff)).toBe(total(start));
    plan.settings.stations.forEach((s, i) => {
      if (isStaffed(s)) expect(result.staff[i]).toBeGreaterThanOrEqual(1);
      else expect(result.staff[i]).toBe(0);
    });
    expect(buildVenue(result.venue, plan.settings.stations, { avoidLines: true }).problems).toEqual([]);
  });

  it('finds the extra check-in volunteer for the six-volunteer example, checked on new seeds', () => {
    const { settings, venue } = example([3, 3]);
    const result = searchLayout(settings, venue, { options: { ...QUICK, trials: 10 } });
    expect(result.improved).toBe(true);
    expect(result.staff).toEqual([4, 2]);
    expect(result.confirmed.after.p95Wait).toBeLessThan(result.confirmed.before.p95Wait);
    expect(result.changes.at(-1)).toMatchObject({ kind: 'staff', from: [3, 3], to: [4, 2] });
  });

  it('gives the same answer every time', () => {
    const { settings, venue } = example([3, 3]);
    const a = searchLayout(settings, venue, { options: QUICK });
    const b = searchLayout(settings, venue, { options: QUICK });
    expect(a).toEqual(b);
  });

  it('says so when nothing helps, and changes nothing', () => {
    const { settings, venue } = example([3, 3], { attendance: 30 });
    const result = searchLayout(settings, venue, { options: QUICK });
    expect(result.improved).toBe(false);
    expect(result.changes).toEqual([]);
    expect(result.venue).toBe(venue);
    expect(result.best).toEqual(result.current);
  });

  it('stops when cancelled, and reports progress up to the end', () => {
    const { settings, venue } = example([3, 3]);
    let calls = 0;
    expect(searchLayout(settings, venue, { options: QUICK, isCancelled: () => ++calls > 3 })).toBeNull();
    const seen = [];
    searchLayout(settings, venue, { options: QUICK, onProgress: (p) => seen.push(p) });
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((p, i) => i === 0 || p >= seen[i - 1])).toBe(true);
  });
});

describe('layout search and the organizer\'s own choices', () => {
  it('never moves a locked object or one grouped with others', () => {
    const { settings, venue } = example([3, 3]);
    const network = buildVenue(venue, settings.stations);
    const station = venue.objects.find((o) => o.type === 'station');
    const locked = { ...venue, objects: venue.objects.map((o) => (o.id === station.id ? { ...o, locked: true } : o)) };
    const grouped = { ...venue, objects: venue.objects.map((o) => (o.id === station.id ? { ...o, group: 'g' } : o)) };
    expect(movedVenue(venue, settings, station.id, [1.5, 0], false, network)).not.toBeNull();
    expect(movedVenue(locked, settings, station.id, [1.5, 0], false, network)).toBeNull();
    expect(movedVenue(grouped, settings, station.id, [1.5, 0], false, network)).toBeNull();
  });
});
