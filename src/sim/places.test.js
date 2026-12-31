import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { CATALOG_ITEMS, newPlace } from './places';
import { settingsProblems } from './settings';
import { MODEL_VERSION, createSimulation, oldestCurrentModel, runSimulation } from './simulation';
import { buildVenue } from './venue';

const item = (category) => CATALOG_ITEMS.find((i) => i.category === category);

/** A check-in desk plus the given places, everyone visiting them all in order. */
function planWith(places, changes = {}) {
  const settings = exampleSettings();
  settings.stations = [settings.stations[0], ...places];
  settings.totalStaff = 3;
  return { ...settings, ...changes };
}

const restroom = (spots, seconds = 60, visitPercent = 100) => ({
  ...newPlace(item('restroom'), 'wc', 'Restrooms'),
  spots,
  serviceSeconds: seconds,
  visitPercent,
});

function accountFor(simulation) {
  const s = simulation.summary();
  expect(s.finished + s.leftEarly + s.stillThere).toBe(simulation.people.length);
  for (const p of simulation.people) {
    const outcomes = [p.finishedAt !== null, p.finishedAt === null && p.state === 'gone', p.finishedAt === null && p.state !== 'gone'];
    expect(outcomes.filter(Boolean)).toHaveLength(1);
  }
  return s;
}

describe('places without staff', () => {
  it('serve people without using the staff total', () => {
    const settings = planWith([restroom(4)]);
    expect(settingsProblems(settings)).toEqual([]);
    const result = runSimulation(settings, { seed: 1 });
    expect(result.places[1].visits).toBeGreaterThan(300);
    expect(result.timeSpent.atPlaces).toBeGreaterThan(50);
  });

  it('make people wait when every spot is taken', () => {
    const busy = runSimulation(planWith([restroom(1, 90)]), { seed: 2 });
    const roomy = runSimulation(planWith([restroom(8, 90)]), { seed: 2 });
    expect(busy.places[1].meanWait).toBeGreaterThan(60);
    expect(roomy.places[1].meanWait).toBeLessThan(5);
  });

  it('end a scheduled session for everyone at its end time', () => {
    const talk = { ...newPlace(item('stage'), 'talk', 'Talk'), startMinute: 30, endMinute: 50, visitPercent: 100 };
    const simulation = createSimulation(planWith([talk]), { seed: 3 });
    while (simulation.step());
    const s = accountFor(simulation);
    const attended = simulation.people.filter((p) => p.finishedAt !== null);
    expect(attended.length).toBeGreaterThan(0);
    // Their last stop is the talk, so they all finish the moment it ends.
    for (const p of attended) expect(p.finishedAt).toBe(50 * 60);
    expect(s.places[1].visits).toBe(attended.length);
    // People who reach it after it ended move on without it, and do not count as finished.
    expect(s.places[1].missed).toBeGreaterThan(0);
    expect(s.places[1].meanWait).toBe(0);
  });
});

describe('visitor paths', () => {
  const two = () => {
    const settings = planWith([{ ...newPlace(item('food'), 'food', 'Food'), staff: 2 }, restroom(4)]);
    settings.totalStaff = 5;
    settings.visitorGroups = [
      { id: 'a', name: 'Hungry', share: 70, stops: [{ places: ['check-in'], percent: 100 }, { places: ['food'], percent: 100 }] },
      { id: 'b', name: 'Quick', share: 30, stops: [{ places: ['wc'], percent: 40 }] },
    ];
    return settings;
  };

  it('send each visitor group along its own path', () => {
    const simulation = createSimulation(two(), { seed: 4 });
    const groups = new Set(simulation.people.map((p) => p.group));
    let quick = 0;
    let withRestroom = 0;
    for (const g of groups) {
      const path = g.visits.map((stop) => stop.options.join('|')).join();
      if (g.visitorGroup === 0) expect(path).toBe('0,1');
      else {
        quick++;
        if (path === '2') withRestroom++;
        else expect(path).toBe('');
        expect(g.visits.every((stop) => !stop.required)).toBe(true);
      }
    }
    expect(quick / groups.size).toBeGreaterThan(0.25);
    expect(quick / groups.size).toBeLessThan(0.35);
    expect(withRestroom / quick).toBeGreaterThan(0.3);
    expect(withRestroom / quick).toBeLessThan(0.5);
    while (simulation.step());
    const s = accountFor(simulation);
    expect(s.groups.map((g) => g.people).reduce((a, b) => a + b)).toBe(simulation.people.length);
  });

  it('split a stop between places that do the same job', () => {
    const settings = planWith([{ ...newPlace(item('food'), 'f1', 'Food 1'), staff: 1 }, { ...newPlace(item('food'), 'f2', 'Food 2'), staff: 1 }]);
    settings.totalStaff = 5;
    settings.visitorGroups = [{ id: 'g', name: 'All', share: 100, stops: [{ places: ['f1', 'f2'], percent: 100 }] }];
    const result = runSimulation(settings, { seed: 5 });
    const [a, b] = [result.places[1].visits, result.places[2].visits];
    expect(Math.min(a, b) / Math.max(a, b)).toBeGreaterThan(0.6);
    expect(result.places[0].visits).toBe(0);
  });

  it('work with walking on, and leave nobody unaccounted for', () => {
    const settings = two();
    const venue = exampleVenue();
    venue.objects.push(
      { id: 'o-food', type: 'station', stationId: 'food', x: 6, y: 9, w: 3, h: 1.5 },
      { id: 'o-wc', type: 'station', stationId: 'wc', x: 20, y: 9, w: 3, h: 2 },
    );
    const network = buildVenue(venue, settings.stations);
    expect(network.problems).toEqual([]);
    const simulation = createSimulation(settings, { seed: 6, network, bodies: true });
    while (simulation.step());
    accountFor(simulation);
  });
});

describe('saved comparisons', () => {
  it('stay current for plans that use none of the newer features', () => {
    expect(oldestCurrentModel(exampleSettings())).toBe(3);
    expect(oldestCurrentModel(planWith([restroom(2)]))).toBe(4);
    expect(oldestCurrentModel({ ...exampleSettings(), lifelike: true })).toBe(MODEL_VERSION);
  });
});
