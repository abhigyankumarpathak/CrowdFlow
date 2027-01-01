import { objectName } from '../editor/objects';
import { fewerServed, moves } from '../sim/recommend';
import { describeChange, MEASURES } from './change';
import { formatCount, formatWait } from './format';

const meters = (n) => `${Math.abs(n).toLocaleString()} m`;

/** "2 m left and 1.5 m down" for a move on the floor plan, where down is toward the bottom of the plan. */
function direction(dx, dy) {
  const parts = [];
  if (dx) parts.push(`${meters(dx)} ${dx > 0 ? 'right' : 'left'}`);
  if (dy) parts.push(`${meters(dy)} ${dy > 0 ? 'down' : 'up'}`);
  return parts.join(' and ');
}

/** One sentence for each change, in the order an organizer would make them. */
export function changeSteps(result, settings, venue) {
  return result.changes.map((change) => {
    if (change.kind === 'staff') return `${moves(change.from, change.to, settings.stations)}.`;
    const object = venue.objects.find((o) => o.id === change.id);
    const name = object ? objectName(object, venue, settings.stations) : 'An object';
    const way = direction(change.dx, change.dy);
    if (change.turned && way) return `Turn ${name} a quarter turn and move it ${way}.`;
    if (change.turned) return `Turn ${name} a quarter turn.`;
    return `Move ${name} ${way}.`;
  });
}

/**
 * A plain-language answer: what to change, how much it helps and what gets
 * worse. Zero starting values never give infinity or NaN.
 */
export function explainLayout(result, settings, venue) {
  if (!result.improved) {
    return {
      headline: 'Keep your layout.',
      steps: [],
      detail: `No small move, turn or staffing change made the long waits clearly shorter, or let clearly more people finish, in ${result.trials} simulated events. ${result.tested} plans were tried.`,
      worse: [],
    };
  }
  const steps = changeSteps(result, settings, venue);
  const { current, best } = result;
  const parts = [];
  const waits = describeChange(current.p95Wait, best.p95Wait, 'lower');
  if (waits.verdict === 'better') parts.push(`long waits (19 in 20) go from ${formatWait(current.p95Wait)} to ${formatWait(best.p95Wait)}`);
  const served = current.unfinished - best.unfinished;
  if (served >= 0.5) parts.push(`about ${formatCount(served)} more ${Math.round(served) === 1 ? 'person finishes' : 'people finish'}`);
  const worse = MEASURES.filter((m) => describeChange(current[m.key], best[m.key], m.better).verdict === 'worse').map((m) =>
    m.label.toLowerCase(),
  );
  const moved = new Set(
    result.changes.flatMap((change) => {
      const object = change.kind === 'staff' ? null : venue.objects.find((o) => o.id === change.id);
      const i = object?.type === 'station' ? settings.stations.findIndex((s) => s.id === object.stationId) : -1;
      return i === -1 ? [] : [i];
    }),
  );
  for (const fewer of fewerServed(current, best, settings.stations, settings.visitorGroups, moved)) worse.push(`about ${fewer.text}`);
  // A longer line at one place counts even when the longest line overall got shorter, as in the staffing answer.
  (best.peakQueues ?? []).forEach((line, i) => {
    const before = current.peakQueues?.[i];
    if (before !== undefined && line - before >= 3) {
      worse.push(`longest line at ${settings.stations[i].name} (${formatCount(before)} to ${formatCount(line)})`);
    }
  });
  const helps = parts.length ? `${parts.join(', and ')[0].toUpperCase()}${parts.join(', and ').slice(1)}.` : '';
  const cost = worse.length ? ` Gets worse: ${worse.join(', ')}.` : ' Nothing measured gets worse.';
  return {
    headline: steps.length === 1 ? steps[0] : `Make ${steps.length} changes.`,
    steps,
    detail: `${helps}${cost} Averages from ${result.trials} simulated events, then checked again with new arrivals.`,
    worse,
  };
}
