import { describe, expect, it } from 'vitest';
import { checkSettings, checkVenue } from '../../convex/checks';
import { settingsProblems } from '../sim/settings';
import { createSimulation } from '../sim/simulation';
import { buildVenue } from '../sim/venue';
import { SCENARIOS, blankEvent } from './scenarios';

describe.each([...SCENARIOS, { title: 'blank event', make: blankEvent }])('the $title scenario', ({ make }) => {
  const { settings, venue } = make();

  it('is a valid plan the database accepts', () => {
    expect(settingsProblems(settings)).toEqual([]);
    expect(() => checkSettings(settings)).not.toThrow();
    expect(() => checkVenue(venue)).not.toThrow();
  });

  it('has a walkable venue with room for every line', () => {
    const network = buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) });
    expect(network.problems).toEqual([]);
    for (const line of network.lines) expect(line.slots.length).toBeGreaterThan(5);
  });

  it('runs with walking and every place gets visitors', () => {
    const network = buildVenue(venue, settings.stations);
    const simulation = createSimulation(settings, { seed: 1, network });
    simulation.skipToEnd();
    const result = simulation.summary();
    expect(result.finished + result.leftEarly + result.stillThere).toBe(simulation.people.length);
    settings.stations.forEach((s, i) => {
      if (s.category !== 'firstaid') expect(result.places[i].visits, s.name).toBeGreaterThan(0);
    });
    expect(result.finished / simulation.people.length).toBeGreaterThan(0.5);
  });
});
