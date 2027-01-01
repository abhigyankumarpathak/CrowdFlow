import { describe, expect, test } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { pairSimulations } from './pair';
import { createSimulation } from './simulation';
import { buildVenue } from './venue';

describe('side by side', () => {
  const { settings, venue } = SCENARIOS.find((s) => s.key === 'food').make();
  const network = buildVenue(venue, settings.stations, { avoidLines: true });
  const moved = { ...settings, stations: settings.stations.map((s, i) => (i === 0 ? { ...s, staff: s.staff + 1 } : i === 1 ? { ...s, staff: s.staff - 1 } : s)) };

  test('both sides stay at the same moment and give the same results as alone', () => {
    const pair = pairSimulations(
      createSimulation(settings, { seed: 2, network, bodies: true }),
      createSimulation(moved, { seed: 2, network, bodies: true }),
    );
    for (let i = 0; i < 500; i++) pair.step();
    expect(pair.before.time).toBe(pair.after.time);
    while (!pair.runTo(pair.end, 37));
    expect(pair.done).toBe(true);
    const alone = (s) => {
      const sim = createSimulation(s, { seed: 2, network });
      while (sim.step());
      return sim.summary();
    };
    expect(pair.before.summary()).toEqual(alone(settings));
    expect(pair.after.summary()).toEqual(alone(moved));
  }, 60000);

  test('both sides face the same arrivals', () => {
    const a = createSimulation(settings, { seed: 9, network });
    const b = createSimulation(moved, { seed: 9, network });
    expect(a.people.map((p) => [p.group.arrival, p.kind])).toEqual(b.people.map((p) => [p.group.arrival, p.kind]));
  });
});
