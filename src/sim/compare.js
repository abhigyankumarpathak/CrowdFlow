import { settingsProblems } from './settings';
import { runSimulation } from './simulation';

/** Paired trials behind every reported number. */
export const TRIALS = 30;
/** With more splits than this, a quick first round picks which ones get all the trials. */
const MAX_FULL_SPLITS = 30;
const QUICK_TRIALS = 5;
const FINALISTS = 8;
/** Seeds used only to confirm the winner. */
const CONFIRM_FROM = 1001;

/** Every way to share `total` staff between `count` stations, with at least one each. */
export function staffSplits(total, count) {
  if (count === 1) return total >= 1 ? [[total]] : [];
  const splits = [];
  for (let first = 1; first <= total - (count - 1); first++) {
    for (const rest of staffSplits(total - first, count - 1)) splits.push([first, ...rest]);
  }
  return splits;
}

/** Average results over several seeds. The same seeds give every plan the same crowds. */
export function averageResult(settings, staff, network, firstSeed, trials) {
  const plan = { ...settings, stations: settings.stations.map((s, i) => ({ ...s, staff: staff[i] })) };
  const runs = Array.from({ length: trials }, (_, i) => runSimulation(plan, { seed: firstSeed + i, network }));
  const average = (pick) => runs.reduce((sum, r) => sum + pick(r), 0) / trials;
  return {
    staff,
    meanWait: average((r) => r.meanWait),
    medianWait: average((r) => r.medianWait),
    p95Wait: average((r) => r.p95Wait),
    peakQueue: average((r) => r.peakQueue),
    peakQueues: staff.map((_, i) => average((r) => r.peakQueues[i])),
    perHour: average((r) => r.perHour),
    finished: average((r) => r.finished),
    unfinished: average((r) => r.unfinished),
    gaveUp: average((r) => r.gaveUp),
  };
}

/** Lowest 95th-percentile wait first. Plans that leave more people unfinished go last. */
export function rankAgainst(current) {
  const rejected = (r) => (r.unfinished > current.unfinished + 0.5 ? 1 : 0);
  return (a, b) => rejected(a) - rejected(b) || a.p95Wait - b.p95Wait || a.medianWait - b.medianWait;
}

/** Big enough to matter: 10 seconds and 5% off the longest waits, or 1% more people served. */
export function isClearlyBetter(best, current) {
  const waitDrop = current.p95Wait - best.p95Wait;
  const served = current.unfinished - best.unfinished;
  const total = current.finished + current.unfinished;
  if (served < -0.5) return false;
  return waitDrop >= Math.max(10, 0.05 * current.p95Wait) || (waitDrop >= 0 && served >= Math.max(1, 0.01 * total));
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Compare every staffing split without adding staff. Works in short bursts so
 * the page stays responsive. Returns null when `isCancelled` becomes true.
 */
export async function compareStaffing(settings, network, { onProgress = () => {}, isCancelled = () => false } = {}) {
  if (settingsProblems(settings).length || network.problems.length) throw new Error('This plan has problems to fix.');
  const currentStaff = settings.stations.map((s) => s.staff);
  const isCurrent = (staff) => staff.every((n, i) => n === currentStaff[i]);
  const splits = staffSplits(settings.totalStaff, settings.stations.length);
  const quickRound = splits.length > MAX_FULL_SPLITS;
  const work = quickRound ? splits.length * QUICK_TRIALS + (FINALISTS + 1) * TRIALS : splits.length * TRIALS;
  let done = 0;
  let lastPause = performance.now();

  async function evaluate(list, trials) {
    const results = [];
    for (const staff of list) {
      results.push(averageResult(settings, staff, network, 1, trials));
      done += trials;
      if (performance.now() - lastPause > 30) {
        onProgress(Math.min(1, done / work));
        await pause();
        lastPause = performance.now();
        if (isCancelled()) return null;
      }
    }
    return results;
  }

  let finalists = splits;
  if (quickRound) {
    const quick = await evaluate(splits, QUICK_TRIALS);
    if (!quick) return null;
    quick.sort(rankAgainst(quick.find((r) => isCurrent(r.staff))));
    finalists = quick.slice(0, FINALISTS).map((r) => r.staff);
    if (!finalists.some(isCurrent)) finalists.push(currentStaff);
  }

  const rows = await evaluate(finalists, TRIALS);
  if (!rows) return null;
  const current = rows.find((r) => isCurrent(r.staff));
  rows.sort(rankAgainst(current));

  let improved = rows[0] !== current && isClearlyBetter(rows[0], current);
  if (improved) {
    // Check the winner on crowds it was not chosen with.
    const [best, now] = [rows[0].staff, currentStaff].map((s) =>
      averageResult(settings, s, network, CONFIRM_FROM, TRIALS),
    );
    improved = isClearlyBetter(best, now);
  }
  onProgress(1);
  return {
    trials: TRIALS,
    splitsTested: splits.length,
    current,
    best: improved ? rows[0] : current,
    rows,
    improved,
  };
}
