import { formatCount, formatWait, people } from '../lib/format';
import { isClearlyBetter } from './compare';
import { sameJob } from './settings';

/** A middle wait this much longer (seconds) is reported as a trade-off. */
const MEDIAN_WORSE_SECONDS = 5;

/** Turn a comparison into plain sentences an organizer can act on. */
export function explain({ current, best, rows, improved, splitsTested }, stations, visitorGroups) {
  if (splitsTested === 1) {
    return {
      headline: 'There is only one way to share these staff.',
      detail: 'Every place served by staff needs at least one person. Add staff or remove a staffed place to compare plans.',
    };
  }
  if (!improved) {
    const shift = shiftedLine(current, rows, stations);
    return {
      headline: 'Keep your current staffing.',
      detail: `No other way to share the same staff gave a clear improvement.${shift ? ` ${shift}` : ''}`,
    };
  }

  const sentences = [
    current.p95Wait - best.p95Wait >= 1
      ? `19 out of 20 people would wait ${formatWait(best.p95Wait)} or less in total, down from ${formatWait(current.p95Wait)}.`
      : 'Waits stay about the same.',
  ];
  if (current.unfinished - best.unfinished >= 1) {
    sentences.push(
      best.unfinished < 0.5
        ? `Almost everyone would finish before the event ends, instead of leaving about ${people(current.unfinished)} unfinished.`
        : `About ${people(best.unfinished)} would not finish before the event ends, down from ${people(current.unfinished)}.`,
    );
  }
  const growth = best.peakQueues
    .map((line, i) => ({ line, before: current.peakQueues[i], name: stations[i].name }))
    .filter(({ line, before }) => line - before >= 3)
    .map(({ line, before, name }) => `at ${name} from ${formatCount(before)} to ${people(line)}`);
  // Anything that gets worse is said, the first as "The trade-off" and the rest with "Also".
  const before = sentences.length;
  const lead = () => (sentences.length > before ? 'Also,' : 'The trade-off:');
  if (best.medianWait - current.medianWait >= MEDIAN_WORSE_SECONDS) {
    sentences.push(
      `${lead()} the middle wait rises from ${formatWait(current.medianWait)} to ${formatWait(best.medianWait)}, so half of people wait a little longer.`,
    );
  }
  if (growth.length) sentences.push(`${lead()} the longest line grows ${growth.join(' and ')}.`);
  const fewer = fewerServed(current, best, stations, visitorGroups);
  if (fewer.length) {
    const several = fewer.length > 1 || fewer[0].places > 1;
    sentences.push(
      `${lead()} about ${fewer.map((f) => f.text).join(' and about ')}, because more people skip ${several ? 'them' : 'it'} or give up there.`,
    );
  }
  return { headline: `${moves(current.staff, best.staff, stations)}.`, detail: sentences.join(' ') };
}

/**
 * Places that give up staff, or that were moved (`moved`, a set of place
 * indexes), and then serve noticeably fewer people: at least 5
 * people and 5% fewer. A shorter line can hide this, because people who skip a
 * slow place never join its line. Places that do the same job ("one of these")
 * are counted together, so people moving to the other line is not a loss. Older
 * saved results have no `servedAt` and are skipped. Each entry has its sentence
 * part and how many places it names.
 */
export function fewerServed(current, best, stations, visitorGroups, moved = new Set()) {
  if (!current.servedAt || !best.servedAt) return [];
  const job = sameJob({ stations, visitorGroups });
  const total = (served, i) => served.reduce((sum, n, k) => sum + (job[k] === job[i] ? n : 0), 0);
  const seen = new Set();
  return stations.flatMap((station, i) => {
    if ((best.staff[i] >= current.staff[i] && !moved.has(i)) || seen.has(job[i])) return [];
    seen.add(job[i]);
    const before = total(current.servedAt, i);
    const after = total(best.servedAt, i);
    if (before - after < Math.max(5, 0.05 * before)) return [];
    const together = stations.filter((_, k) => job[k] === job[i]).map((s) => s.name);
    const where = together.length > 1 ? together.join(' and ') : station.name;
    const text = `${formatCount(before - after)} fewer people get served at ${where} (${formatCount(after)} instead of ${formatCount(before)})`;
    return [{ text, places: together.length }];
  });
}

export function moves(from, to, stations) {
  const giving = from.map((n, i) => ({ i, n: n - to[i] })).filter((g) => g.n > 0);
  const taking = to.map((n, i) => ({ i, n: n - from[i] })).filter((t) => t.n > 0);
  const parts = [];
  while (giving.length && taking.length) {
    const n = Math.min(giving[0].n, taking[0].n);
    parts.push(`${n} ${n === 1 ? 'person' : 'people'} from ${stations[giving[0].i].name} to ${stations[taking[0].i].name}`);
    giving[0].n -= n;
    taking[0].n -= n;
    if (!giving[0].n) giving.shift();
    if (!taking[0].n) taking.shift();
  }
  return `Move ${parts.join(' and ')}`;
}

/** Would sending one more person to the longest line only move the line elsewhere? */
function shiftedLine(current, rows, stations) {
  const busiest = current.peakQueues.indexOf(Math.max(...current.peakQueues));
  if (current.peakQueues[busiest] < 3) return null;
  for (const row of rows) {
    const change = row.staff.map((n, i) => n - current.staff[i]);
    const donor = change.indexOf(-1);
    const oneMove = change[busiest] === 1 && donor !== -1 && change.filter(Boolean).length === 2;
    if (!oneMove || isClearlyBetter(row, current)) continue;
    const shorter = row.peakQueues[busiest] < 0.8 * current.peakQueues[busiest];
    const longer = row.peakQueues[donor] >= current.peakQueues[donor] + 3;
    if (shorter && longer) {
      return `Moving 1 person from ${stations[donor].name} to ${stations[busiest].name} would only shift the line to ${stations[donor].name}.`;
    }
  }
  return null;
}
