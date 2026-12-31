import { describe, expect, test } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { HEAT_SECONDS } from './heat';
import { createSimulation } from './simulation';
import { buildVenue } from './venue';

describe('heat map measure', () => {
  for (const key of ['food', 'festival']) {
    const { settings, venue } = SCENARIOS.find((s) => s.key === key).make();
    const network = buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) });

    test(`${key}: measuring crowding changes no result`, () => {
      const plain = createSimulation(settings, { seed: 3, network, bodies: true });
      const measured = createSimulation(settings, { seed: 3, network, bodies: true, heat: true });
      while (plain.step());
      while (measured.step());
      expect(measured.summary()).toEqual(plain.summary());
      expect(measured.heat.timeline.length).toBe(Math.floor(measured.end / HEAT_SECONDS));
    }, 60000);

    test(`${key}: densities are sensible and the peak never falls`, () => {
      const simulation = createSimulation(settings, { seed: 3, network, heat: true });
      const { heat } = simulation;
      simulation.runTo(simulation.end / 3);
      const before = Float32Array.from(heat.peak);
      simulation.runTo(simulation.end);
      for (let i = 0; i < before.length; i++) expect(heat.peak[i]).toBeGreaterThanOrEqual(before[i]);
      // People stand at least a little apart, so nobody reads denser than a packed crowd.
      expect(heat.highest.density).toBeGreaterThan(0.5);
      expect(heat.highest.density).toBeLessThanOrEqual(5.4 + 1e-6);
      expect(Math.max(...heat.timeline.map((t) => t.density))).toBeCloseTo(heat.highest.density, 5);
      expect(heat.highest.x).toBeGreaterThan(0);
      expect(heat.highest.x).toBeLessThan(venue.width);
    });
  }

  test('nobody inside means no crowding', () => {
    const { settings, venue } = SCENARIOS.find((s) => s.key === 'food').make();
    const simulation = createSimulation(settings, { seed: 1, network: buildVenue(venue, settings.stations), heat: true });
    expect(Math.max(...simulation.heat.now())).toBe(0);
  });

  test('a long line reads as crowded', () => {
    const { settings, venue } = SCENARIOS.find((s) => s.key === 'food').make();
    const busy = { ...settings, lifelike: false, attendance: 600 };
    const simulation = createSimulation(busy, { seed: 2, network: buildVenue(venue, busy.stations), heat: true });
    simulation.runTo(simulation.end * 0.6);
    const longest = Math.max(...simulation.stations.map((s) => s.line.length));
    expect(longest).toBeGreaterThan(30);
    expect(Math.max(...simulation.heat.now())).toBeGreaterThan(1);
  });
});

describe('results timeline', () => {
  const { settings, venue } = SCENARIOS.find((s) => s.key === 'career').make();
  const network = buildVenue(venue, settings.stations, { avoidLines: true });

  test('records every minute without changing results, and adds up', () => {
    const plain = createSimulation(settings, { seed: 5, network });
    const kept = createSimulation(settings, { seed: 5, network, timeline: true, heat: true });
    while (plain.step());
    while (kept.step());
    const summary = kept.summary();
    expect(summary).toEqual(plain.summary());
    const { samples } = kept.timeline;
    expect(samples[0].time).toBe(0);
    expect(samples.at(-1).time).toBe(kept.end);
    expect(samples.length).toBe(Math.floor(kept.end / 60) + 1 + (kept.end % 60 ? 1 : 0));
    const last = samples.at(-1);
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    expect(sum(last.finished)).toBe(summary.finished);
    expect(sum(last.leftEarly)).toBe(summary.leftEarly);
    // The longest line recorded is never more than the longest line the results report.
    const longest = Math.max(...samples.flatMap((s) => s.lines.map(sum)));
    expect(longest).toBeLessThanOrEqual(summary.peakQueue);
    for (let i = 1; i < samples.length; i++) expect(sum(samples[i].finished)).toBeGreaterThanOrEqual(sum(samples[i - 1].finished));
  }, 60000);
});
