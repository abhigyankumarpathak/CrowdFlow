import { describe, expect, it } from 'vitest';
import { formatWait } from './format';

describe('formatWait', () => {
  it('reads seconds, minutes and hours plainly', () => {
    expect(formatWait(45)).toBe('45 sec');
    expect(formatWait(120)).toBe('2 min');
    expect(formatWait(1353)).toBe('22 min 33 sec');
    expect(formatWait(3900)).toBe('1 hr 5 min');
  });

  it('never shows 60 minutes or 0 minutes after the hours', () => {
    expect(formatWait(7170)).toBe('2 hr');
    expect(formatWait(7200)).toBe('2 hr');
    expect(formatWait(3629)).toBe('1 hr');
    expect(formatWait(3631)).toBe('1 hr 1 min');
  });
});
