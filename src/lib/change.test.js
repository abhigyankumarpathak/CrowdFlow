import { describe, expect, test } from 'vitest';
import { describeChange } from './change';

describe('describing a change', () => {
  test('lower waits are better and higher throughput is better', () => {
    expect(describeChange(600, 300)).toEqual({ verdict: 'better', text: '50% lower' });
    expect(describeChange(180, 240, 'higher')).toEqual({ verdict: 'better', text: '33% higher' });
    expect(describeChange(10, 20)).toEqual({ verdict: 'worse', text: '100% higher' });
  });

  test('a start of zero never gives infinity or NaN', () => {
    expect(describeChange(0, 0)).toEqual({ verdict: 'same', text: 'About the same' });
    expect(describeChange(0, 12)).toEqual({ verdict: 'worse', text: 'Up from 0' });
    expect(describeChange(0, 12, 'higher').verdict).toBe('better');
    expect(describeChange(NaN, 3).text).toBe('—');
  });

  test('tiny changes are about the same', () => {
    expect(describeChange(1000, 1000.3).verdict).toBe('same');
    expect(describeChange(100, 100.4, 'higher').verdict).toBe('same');
  });
});
