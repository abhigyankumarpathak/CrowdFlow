import { describe, expect, test } from 'vitest';
import { SCENARIOS } from './scenarios';
import { fileName, resultsRows, toCsv } from './exportResults';
import { MODEL_VERSION, runSimulation } from '../sim/simulation';
import { buildVenue } from '../sim/venue';

function scenario(key) {
  const { name, settings, venue } = SCENARIOS.find((s) => s.key === key).make();
  const network = buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) });
  return { name, settings, result: runSimulation(settings, { seed: 1, network }) };
}

const find = (rows, label) => rows.find((r) => r[0] === label);

describe('results spreadsheet', () => {
  test('lists the plan, every place and the main results in minutes', () => {
    const { name, settings, result } = scenario('food');
    const rows = resultsRows({ name, settings, result, seed: 1, model: MODEL_VERSION, madeAt: new Date(2027, 0, 5, 10, 30) });
    expect(find(rows, 'Plan')[1]).toBe(name);
    expect(find(rows, 'Made')[1]).toBe('2027-01-05 10:30');
    expect(find(rows, 'People expected')[1]).toBe(settings.attendance);
    for (const s of settings.stations) expect(rows.some((r) => r[0] === s.name)).toBe(true);
    expect(find(rows, 'Middle wait (half wait less)')[1]).toBeCloseTo(result.medianWait / 60, 1);
    expect(find(rows, 'Not finished')[1]).toBe(result.unfinished);
    expect(find(rows, 'Left early')[1] + find(rows, 'Still there at the end')[1]).toBe(result.unfinished);
    // Lifelike visitors are on in the scenarios, so behavior and reasons are included.
    expect(find(rows, 'Didn’t join a line')).toBeTruthy();
    expect(rows.some((r) => r[0] === 'Why people left')).toBe(true);
    expect(find(rows, 'About these numbers')[1]).toMatch(/do not show that a venue is safe/);
  });

  test('includes booth results and visitor groups at the career fair', () => {
    const { name, settings, result } = scenario('career');
    const rows = resultsRows({ name, settings, result, seed: 1, model: MODEL_VERSION });
    expect(find(rows, 'Booth stops per person')[1]).toBeGreaterThan(0);
    if (settings.visitorGroups?.length > 1) expect(rows.some((r) => r[0] === 'By visitor group')).toBe(true);
  });

  test('includes the staffing comparison with best and current marked', () => {
    const { name, settings, result } = scenario('food');
    const row = (staff, wait) => ({ staff, meanWait: wait, medianWait: wait, p95Wait: wait * 2, peakQueue: 10, peakQueues: [10], perHour: 180, finished: 360, unfinished: 40 });
    const current = row(settings.stations.map((s) => s.staff ?? 0), 900);
    const best = { ...row(settings.stations.map((s, i) => (i === 0 ? (s.staff ?? 0) + 1 : i === 1 ? (s.staff ?? 0) - 1 : (s.staff ?? 0))), 300) };
    const comparison = { trials: 30, rows: [best, current], best, current, headline: 'Move 1 person from Pickup to Check-in.', detail: 'Because.' };
    const rows = resultsRows({ name, settings, result, seed: 1, model: MODEL_VERSION, comparison });
    expect(find(rows, 'Answer')[1]).toBe(comparison.headline);
    const marks = rows.filter((r) => r.at(-1) === 'Best' || r.at(-1) === 'Your plan');
    expect(marks).toHaveLength(2);
  });

  test('without Lifelike visitors, leaves out behavior and shows giving up when on', () => {
    const { name, settings: base } = scenario('food');
    const settings = { ...base, lifelike: false, patienceMinutes: 8 };
    const network = buildVenue(SCENARIOS[0].make().venue, settings.stations);
    const result = runSimulation(settings, { seed: 1, network });
    const rows = resultsRows({ name, settings, result, seed: 1, model: MODEL_VERSION });
    expect(find(rows, 'Didn’t join a line')).toBeUndefined();
    expect(find(rows, 'Gave up (included in not finished)')[1]).toBe(result.gaveUp);
  });
});

describe('CSV', () => {
  test('quotes commas, quotes and line breaks', () => {
    expect(toCsv([['a,b', 'say "hi"', 'two\nlines', 3, '', null]])).toBe('"a,b","say ""hi""","two\nlines",3,,\r\n');
  });

  test('stops typed names from running as spreadsheet formulas', () => {
    expect(toCsv([['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)']])).toBe(`"'=HYPERLINK(""x"")",'+1,'-2,'@SUM(A1)\r\n`);
    expect(toCsv([[-2.5]])).toBe('-2.5\r\n');
  });

  test('never writes NaN or Infinity', () => {
    expect(toCsv([[NaN, Infinity, 0]])).toBe(',,0\r\n');
  });

  test('file names are safe', () => {
    expect(fileName('Food distribution: Jan 5!', 'results.csv')).toBe('crowdflow-food-distribution-jan-5-results.csv');
    expect(fileName('***', 'summary.csv')).toBe('crowdflow-plan-summary.csv');
  });
});

describe('timeline and busiest spot in the spreadsheet', () => {
  test('adds the busiest spot and a row every five minutes', async () => {
    const { SCENARIOS } = await import('./scenarios');
    const { createSimulation } = await import('../sim/simulation');
    const { buildVenue } = await import('../sim/venue');
    const { settings, venue } = SCENARIOS.find((s) => s.key === 'food').make();
    const simulation = createSimulation(settings, { seed: 1, network: buildVenue(venue, settings.stations), heat: true, timeline: true });
    while (simulation.step());
    const rows = resultsRows({
      name: 'Test',
      settings,
      result: simulation.summary(),
      seed: 1,
      model: 6,
      busiest: { ...simulation.heat.highest, near: 'Check-in' },
      samples: simulation.timeline.samples,
    });
    const busy = rows.find((r) => String(r[0]).startsWith('Busiest spot, one-minute'));
    expect(busy[1]).toBeGreaterThan(0);
    const start = rows.findIndex((r) => r[0] === 'Every 5 minutes');
    expect(rows[start + 1][0]).toBe('Minute');
    expect(rows[start + 2][0]).toBe(0);
    expect(rows[start + 3][0]).toBe(5);
  }, 60000);
});
