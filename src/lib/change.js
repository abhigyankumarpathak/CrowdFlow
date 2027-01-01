/**
 * How a measure changed from one plan to another, in words that never show
 * infinity or NaN. `better` is 'lower' or 'higher'. Changes under half a
 * percent (or tiny in absolute terms) count as about the same.
 */
export function describeChange(before, after, better = 'lower', { tiny = 0.5 } = {}) {
  const difference = after - before;
  if (!Number.isFinite(before) || !Number.isFinite(after)) return { verdict: 'same', text: '—' };
  if (Math.abs(difference) <= tiny && (before === 0 || Math.abs(difference / before) < 0.005)) {
    return { verdict: 'same', text: 'About the same' };
  }
  const improved = better === 'lower' ? difference < 0 : difference > 0;
  const verdict = improved ? 'better' : 'worse';
  if (before === 0) return { verdict, text: `Up from 0` };
  const percent = Math.round((Math.abs(difference) / Math.abs(before)) * 100);
  const direction = difference < 0 ? 'lower' : 'higher';
  return { verdict, text: percent === 0 ? `Slightly ${direction}` : `${percent}% ${direction}` };
}
