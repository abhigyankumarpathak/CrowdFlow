import { isStaffed } from './places';
import { settingsProblems } from './settings';
import { runSimulation } from './simulation';

/** Paired trials behind every reported number. */
export const TRIALS = 30;
/** With more splits than this, a quick first round picks which ones get all the trials. */
const MAX_FULL_SPLITS = 30;
const QUICK_TRIALS = 5;
const FINALISTS = 8;
/** With more splits than this, the quick round is replaced by a search in stages. */
const MAX_QUICK_SPLITS = 500; // covers every plan with three staffed places, as in the prototype
/** Most rounds of the staged search, each trying every one-person move. */
const MAX_STAGES = 12;
/** Seeds used only to confirm the winner. */
const CONFIRM_FROM = 1001;

/** Every way to share `total` staff between `count` stations, with at least one each. */
export function staffSplits(total, count) {
  if (count === 0) return [[]];
  if (count === 1) return total >= 1 ? [[total]] : [];
  const splits = [];
  for (let first = 1; first <= total - (count - 1); first++) {
    for (const rest of staffSplits(total - first, count - 1)) splits.push([first, ...rest]);
  }
  return splits;
}

/** How many ways there are to share `total` staff between `count` places, with at least one each. */
export function countSplits(total, count) {
  if (count === 0) return 1;
  if (total < count) return 0;
  // Choose where to cut a row of `total` people into `count` teams.
  let ways = 1;
  for (let k = 1; k < count; k++) ways = (ways * (total - k)) / k;
  return Math.round(ways);
}

/** Splits one move away: one person moved from one staffed place to another. */
export function oneMoveAway(staff, staffed) {
  const next = [];
  for (const from of staffed) {
    if (staff[from] <= 1) continue;
    for (const to of staffed) {
      if (to === from) continue;
      const moved = [...staff];
      moved[from]--;
      moved[to]++;
      next.push(moved);
    }
  }
  return next;
}

/** The plan with staff shared as in `staff` (one number per place, in order). */
export function withStaff(settings, staff) {
  return { ...settings, stations: settings.stations.map((s, i) => ({ ...s, staff: staff[i] })) };
}

/** Average results over several seeds. The same seeds give every plan the same crowds. */
export function averageResult(settings, staff, network, firstSeed, trials) {
  const plan = withStaff(settings, staff);
  const runs = Array.from({ length: trials }, (_, i) => runSimulation(plan, { seed: firstSeed + i, network }));
  const average = (pick) => runs.reduce((sum, r) => sum + pick(r), 0) / trials;
  return {
    staff,
    meanWait: average((r) => r.meanWait),
    medianWait: average((r) => r.medianWait),
    p95Wait: average((r) => r.p95Wait),
    peakQueue: average((r) => r.peakQueue),
    peakQueues: staff.map((_, i) => average((r) => r.peakQueues[i])),
    servedAt: staff.map((_, i) => average((r) => r.places[i]?.served ?? 0)),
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
  // Only places served by staff share the staff. Others keep 0 in every split.
  const staffed = settings.stations.flatMap((s, i) => (isStaffed(s) ? [i] : []));
  const currentStaff = settings.stations.map((s) => (isStaffed(s) ? s.staff : 0));
  const isCurrent = (staff) => staff.every((n, i) => n === currentStaff[i]);
  const spread = (split) => {
    const staff = settings.stations.map(() => 0);
    staffed.forEach((index, k) => (staff[index] = split[k]));
    return staff;
  };
  const possible = countSplits(settings.totalStaff, staffed.length);
  const search = possible <= MAX_FULL_SPLITS ? 'every' : possible <= MAX_QUICK_SPLITS ? 'quick' : 'staged';
  const allSplits = search === 'staged' ? null : staffSplits(settings.totalStaff, staffed.length).map(spread);
  // For the staged search, a rough guess of the work, so the progress bar moves steadily.
  const moves = staffed.length * Math.max(0, staffed.length - 1);
  const work = {
    every: possible * TRIALS,
    quick: possible * QUICK_TRIALS + (FINALISTS + 1) * TRIALS,
    staged: (MAX_STAGES / 2) * moves * QUICK_TRIALS + (FINALISTS + 1) * TRIALS,
  }[search];
  let done = 0;
  let tested = 0;
  let lastPause = performance.now();

  async function evaluate(list, trials) {
    const results = [];
    for (const staff of list) {
      results.push(averageResult(settings, staff, network, 1, trials));
      done += trials;
      if (trials === QUICK_TRIALS || search === 'every') tested++;
      if (performance.now() - lastPause > 30) {
        onProgress(Math.min(0.97, done / work));
        await pause();
        lastPause = performance.now();
        if (isCancelled()) return null;
      }
    }
    return results;
  }

  let finalists = allSplits;
  if (search === 'quick') {
    const quick = await evaluate(allSplits, QUICK_TRIALS);
    if (!quick) return null;
    quick.sort(rankAgainst(quick.find((r) => isCurrent(r.staff))));
    finalists = quick.slice(0, FINALISTS).map((r) => r.staff);
    if (!finalists.some(isCurrent)) finalists.push(currentStaff);
  } else if (search === 'staged') {
    // Too many splits to try them all: start from the current plan and keep the
    // best one-person move each round, until no move helps.
    const seen = new Map();
    const key = (staff) => staff.join();
    const [start] = await evaluate([currentStaff], QUICK_TRIALS) ?? [];
    if (!start) return null;
    seen.set(key(currentStaff), start);
    const rank = rankAgainst(start);
    let here = start;
    for (let stage = 0; stage < MAX_STAGES; stage++) {
      const fresh = oneMoveAway(here.staff, staffed).filter((staff) => !seen.has(key(staff)));
      const results = await evaluate(fresh, QUICK_TRIALS);
      if (!results) return null;
      for (const r of results) seen.set(key(r.staff), r);
      const best = [here, ...results].sort(rank)[0];
      if (best === here) break;
      here = best;
    }
    finalists = [...seen.values()].sort(rank).slice(0, FINALISTS).map((r) => r.staff);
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
    splitsTested: search === 'every' ? possible : tested,
    splitsPossible: possible,
    search,
    current,
    best: improved ? rows[0] : current,
    rows,
    improved,
  };
}
