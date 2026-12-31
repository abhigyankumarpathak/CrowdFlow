import { describe, expect, test } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { createSimulation } from './simulation';
import { buildVenue } from './venue';

// Jumping along the progress bar runs the engine without placing bodies and in
// chunks. It must give exactly the same results as playing step by step.
describe('jumping to a time', () => {
  const scenario = SCENARIOS.find((s) => s.key === 'food');
  const { settings, venue } = scenario.make();
  const network = buildVenue(venue, settings.stations);
  const fresh = () => createSimulation(settings, { seed: 4, network, bodies: true });

  test('runTo in small chunks matches stepping one at a time', () => {
    const stepped = fresh();
    while (stepped.time < 3000) stepped.step();
    const jumped = fresh();
    let calls = 0;
    while (!jumped.runTo(3000, 37)) calls++;
    expect(calls).toBeGreaterThan(10);
    expect(jumped.time).toBe(stepped.time);
    expect(jumped.people.map((p) => [p.x, p.y, p.finishedAt])).toEqual(stepped.people.map((p) => [p.x, p.y, p.finishedAt]));
    while (stepped.step());
    jumped.skipToEnd();
    expect(jumped.summary()).toEqual(stepped.summary());
  });

  test('runTo stops at the end of the event', () => {
    const simulation = fresh();
    expect(simulation.runTo(simulation.end * 2)).toBe(true);
    expect(simulation.done).toBe(true);
    expect(simulation.runTo(10)).toBe(true);
  });
});
