import { describe, expect, test } from 'vitest';
import { binMinutes, busiestByMinute, lineSeries, minuteText, peopleSeries, waitBins } from './chartData';

const samples = [
  { time: 0, lines: [[0, 0]], arrived: [0, 0], finished: [0, 0], leftEarly: [0, 0] },
  { time: 60, lines: [[3, 1]], arrived: [5, 2], finished: [1, 0], leftEarly: [0, 1] },
  { time: 120, lines: [[2, 4]], arrived: [9, 6], finished: [4, 2], leftEarly: [1, 1] },
];

describe('chart data', () => {
  test('line lengths for everyone or one visitor group', () => {
    expect(lineSeries(samples, 0)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 4 }, { x: 2, y: 6 }]);
    expect(lineSeries(samples, 0, 1).map((p) => p.y)).toEqual([0, 1, 4]);
  });

  test('people over time', () => {
    const all = peopleSeries(samples);
    expect(all.arrived.at(-1).y).toBe(15);
    expect(all.finished.at(-1).y).toBe(6);
    expect(peopleSeries(samples, 0).leftEarly.at(-1).y).toBe(1);
  });

  test('wait bins hold everyone and pick a readable width', () => {
    expect(binMinutes(5 * 60)).toBe(1);
    expect(binMinutes(25 * 60)).toBe(2);
    expect(binMinutes(70 * 60)).toBe(5);
    const waits = [[0, 30, 90, 200, 610], [45, 3000]];
    const { bins, width } = waitBins(waits);
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(7);
    expect(width).toBeGreaterThanOrEqual(1);
    expect(waitBins(waits, 1).bins.reduce((n, b) => n + b.count, 0)).toBe(2);
    expect(waitBins([[]]).bins).toEqual([]);
    // Everyone waited 0: one bar, no infinite or empty chart.
    expect(waitBins([[0, 0, 0]]).bins).toEqual([{ from: 0, to: 1, count: 3, open: false }]);
  });

  test('one extreme wait goes in a last open bin', () => {
    const waits = [Array.from({ length: 200 }, (_, i) => (i % 10) * 60).concat([7200])];
    const { bins } = waitBins(waits);
    expect(bins.at(-1).open).toBe(true);
    expect(bins.length).toBeLessThanOrEqual(15);
  });

  test('busiest by minute and clock labels', () => {
    const series = busiestByMinute([{ time: 10, density: 1 }, { time: 50, density: 2 }, { time: 70, density: 0.5 }]);
    expect(series).toEqual([{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 0.5 }]);
    expect(minuteText(65)).toBe('1:05');
    expect(minuteText(0)).toBe('0:00');
  });
});
