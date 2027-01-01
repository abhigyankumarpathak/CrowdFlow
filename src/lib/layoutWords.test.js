import { describe, expect, it } from 'vitest';
import { exampleSettings, exampleVenue } from './defaults';
import { changeSteps, explainLayout } from './layoutWords';

const averages = (over = {}) => ({ medianWait: 600, p95Wait: 1200, peakQueue: 40, perHour: 150, unfinished: 20, finished: 380, ...over });

describe('layout answer in words', () => {
  const settings = exampleSettings();
  const venue = exampleVenue();

  it('says what to move, which way and how far, and what to do with staff', () => {
    const steps = changeSteps(
      {
        changes: [
          { kind: 'move', id: 'station-check-in', dx: -1.5, dy: 0, turned: false },
          { kind: 'move', id: 'table-1', dx: 0, dy: 0, turned: true },
          { kind: 'move', id: 'booth-1', dx: 3, dy: -1.5, turned: true },
          { kind: 'staff', from: [3, 3], to: [4, 2] },
        ],
      },
      settings,
      venue,
    );
    expect(steps).toEqual([
      'Move Check-in 1.5 m left.',
      'Turn Table a quarter turn.',
      'Turn Display a quarter turn and move it 3 m right and 1.5 m up.',
      'Move 1 person from Pickup to Check-in.',
    ]);
  });

  it('gives how much it helps and lists what gets worse', () => {
    const result = {
      improved: true,
      trials: 30,
      changes: [{ kind: 'move', id: 'station-check-in', dx: 0, dy: 3, turned: false }],
      current: averages(),
      best: averages({ p95Wait: 900, unfinished: 12, peakQueue: 48 }),
    };
    const { headline, detail, worse } = explainLayout(result, settings, venue);
    expect(headline).toBe('Move Check-in 3 m down.');
    expect(detail).toContain('Long waits (19 in 20) go from 20 min to 15 min, and about 8 more people finish');
    expect(worse).toEqual(['longest line']);
    expect(detail).toContain('Gets worse: longest line.');
  });

  it('counts fewer people served at a place that was moved or lost staff as worse', () => {
    const result = {
      improved: true,
      trials: 30,
      changes: [{ kind: 'move', id: 'station-check-in', dx: 0, dy: 3, turned: false }],
      current: averages({ staff: [3, 3], servedAt: [400, 380] }),
      best: averages({ staff: [3, 3], p95Wait: 900, servedAt: [340, 330] }),
    };
    const { worse } = explainLayout(result, settings, venue);
    // Check-in was moved and serves fewer; pickup was not touched, so it is not blamed.
    expect(worse).toEqual(['about 60 fewer people get served at Check-in (340 instead of 400)']);
  });

  it('lists a longer line at one place even when the longest line overall is shorter', () => {
    const result = {
      improved: true,
      trials: 30,
      changes: [{ kind: 'staff', from: [3, 3], to: [4, 2] }],
      current: averages({ staff: [3, 3], peakQueues: [99, 8] }),
      best: averages({ staff: [4, 2], p95Wait: 900, peakQueue: 35, peakQueues: [95, 23] }),
    };
    const { worse, detail } = explainLayout(result, settings, venue);
    expect(worse).toEqual(['longest line at Pickup (8 to 23)']);
    expect(detail).toContain('Gets worse: longest line at Pickup (8 to 23).');
  });

  it('says plainly when nothing helps, and never shows infinity or NaN from zeros', () => {
    const zero = averages({ medianWait: 0, p95Wait: 0, peakQueue: 0, unfinished: 0 });
    const none = explainLayout({ improved: false, trials: 30, tested: 12, changes: [], current: zero, best: zero }, settings, venue);
    expect(none.headline).toBe('Keep your layout.');
    expect(none.detail).toContain('12 plans were tried');
    const some = explainLayout(
      { improved: true, trials: 30, changes: [{ kind: 'staff', from: [3, 3], to: [4, 2] }], current: zero, best: averages({ p95Wait: 0, unfinished: 0, peakQueue: 2 }) },
      settings,
      venue,
    );
    expect(some.detail).not.toMatch(/Infinity|NaN/);
  });
});
