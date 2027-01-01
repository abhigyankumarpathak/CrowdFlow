import { TURNED, isGround } from './floors';
import { averageResult, isClearlyBetter, oneMoveAway, rankAgainst, TRIALS, withStaff } from './compare';
import { isStaffed } from './places';
import { createSimulation } from './simulation';
import { buildVenue, CELL } from './venue';

/**
 * Automatic plan improvement: small layout changes and staffing moves, using
 * only the staff and objects already in the plan. Follows the optimizer rules
 * in CLAUDE.md: nothing is added, walls, entrances and exits never move,
 * every route stays open, plans are compared in pairs on the same arrivals,
 * the winner is confirmed on new seeds, and plans that leave more people
 * unfinished are rejected.
 */

/** Object types the search may move. Walls, entrances, exits and scenery stay where they are. */
export const MOVABLE = new Set(['table', 'booth', 'station']);
/** Locked objects, and objects grouped with others, are never moved by the search. */
// A place whose line the organizer shaped by hand stays where they put it.
const movable = (object) => MOVABLE.has(object.type) && !object.locked && !object.group && !object.queue;
/** Steps tried for each object, in meters, plus a quarter turn. */
const SHIFTS = [
  [-3, 0], [3, 0], [0, -3], [0, 3],
  [-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5],
];
export const LAYOUT_SEARCH = {
  quickTrials: 4, // seeds per candidate while searching
  rounds: 3, // each round keeps the best single change
  focus: 4, // objects tried each round: the busiest places and whatever sits by the most crowded spot
  finalists: 3, // best plans given the full trials, besides the current one and the best of each kind
  confirmations: 2, // most plans checked on new seeds before giving up
  trials: TRIALS, // paired trials for the final numbers
  confirmFrom: 2001, // seeds kept apart from the search, to confirm the winner
};

// Floors and walkways lie under everything, so moving onto one is fine.
const overlaps = (a, b) => !isGround(b) && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The venue with one object moved or turned, or null if that breaks a rule. */
export function movedVenue(venue, settings, id, [dx, dy], turn, original) {
  const object = venue.objects.find((o) => o.id === id);
  if (!object || !movable(object)) return null;
  const w = turn ? object.h : object.w;
  const h = turn ? object.w : object.h;
  const snap = (v) => Math.round(v / CELL) * CELL;
  const x = snap(object.x + (object.w - w) / 2 + dx);
  const y = snap(object.y + (object.h - h) / 2 + dy);
  if (x < 0 || y < 0 || x + w > venue.width || y + h > venue.height) return null;
  const moved = { ...object, x, y, w, h, ...(turn && object.front ? { front: TURNED[object.front] } : {}) };
  if (venue.objects.some((o) => o.id !== id && overlaps(moved, o))) return null;
  const next = { ...venue, objects: venue.objects.map((o) => (o.id === id ? moved : o)) };
  const network = buildVenue(next, settings.stations, { avoidLines: Boolean(settings.lifelike) });
  if (network.problems.length) return null; // a route would be blocked
  // Every line keeps at least as much room as before, up to 12 places.
  const roomy = network.lines.every((line, i) => line.slots.length >= Math.min(12, original.lines[i].slots.length));
  return roomy ? { venue: next, network } : null;
}

/** The objects worth moving: places with the longest lines, then anything next to the most crowded spot. */
function focusObjects(settings, venue, network, staff, seed, count) {
  const plan = withStaff(settings, staff);
  const simulation = createSimulation(plan, { seed, network, heat: true });
  while (simulation.step());
  const summary = simulation.summary();
  const { highest } = simulation.heat;
  const byLine = settings.stations
    .map((s, i) => ({ id: venue.objects.find((o) => o.type === 'station' && o.stationId === s.id)?.id, line: summary.peakQueues[i] }))
    .filter((p) => p.id && p.line > 0)
    .sort((a, b) => b.line - a.line)
    .map((p) => p.id);
  const distance = (o) => Math.hypot(Math.max(o.x - highest.x, 0, highest.x - o.x - o.w), Math.max(o.y - highest.y, 0, highest.y - o.y - o.h));
  const nearBusy = venue.objects
    .filter(movable)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 3)
    .map((o) => o.id);
  return [...new Set([...byLine.slice(0, 2), ...nearBusy, ...byLine.slice(2)])].slice(0, count);
}

/**
 * Search for a better plan. Synchronous: run it in a Web Worker. Calls
 * `onProgress(share)` as it goes and stops early when `isCancelled()` is
 * true, returning null.
 */
export function searchLayout(settings, venue, { onProgress = () => {}, isCancelled = () => false, options = {} } = {}) {
  const o = { ...LAYOUT_SEARCH, ...options };
  const original = buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) });
  if (original.problems.length) throw new Error('This plan has problems to fix.');
  const staffed = settings.stations.flatMap((s, i) => (isStaffed(s) ? [i] : []));
  const startStaff = settings.stations.map((s) => (isStaffed(s) ? s.staff : 0));

  // Rough amount of work, so the progress bar moves steadily.
  const perRound = o.focus * (SHIFTS.length + 1) + staffed.length * Math.max(0, staffed.length - 1);
  const work = o.rounds * perRound * o.quickTrials + (o.finalists + 3) * o.trials + 2 * o.trials;
  let done = 0;
  const tick = (runs) => {
    done += runs;
    onProgress(Math.min(0.98, done / work));
    return isCancelled();
  };

  const evaluate = (plan, trials, firstSeed = 1) => ({
    ...plan,
    result: averageResult(settings, plan.staff, plan.network, firstSeed, trials),
  });

  let here = evaluate({ venue, network: original, staff: startStaff, changes: [] }, o.quickTrials);
  if (tick(o.quickTrials)) return null;
  const rank = rankAgainst(here.result);
  const seen = new Map([[key(here), here]]);

  for (let round = 0; round < o.rounds; round++) {
    const candidates = [];
    for (const staff of oneMoveAway(here.staff, staffed)) {
      candidates.push({ venue: here.venue, network: here.network, staff, changes: [...here.changes, { kind: 'staff', from: here.staff, to: staff }] });
    }
    for (const id of focusObjects(settings, here.venue, here.network, here.staff, 1, o.focus)) {
      for (const [shift, turn] of [...SHIFTS.map((s) => [s, false]), [[0, 0], true]]) {
        const moved = movedVenue(here.venue, settings, id, shift, turn, original);
        if (moved) candidates.push({ ...moved, staff: here.staff, changes: [...here.changes, { kind: 'move', id, shift, turn }] });
      }
    }
    const fresh = candidates.filter((c) => !seen.has(key(c)));
    const results = [];
    for (const candidate of fresh) {
      const tried = evaluate(candidate, o.quickTrials);
      seen.set(key(tried), tried);
      results.push(tried);
      if (tick(o.quickTrials)) return null;
    }
    // Keep a change only if it clearly helps, so moves that make no difference are left out.
    const best = results.filter((r) => isStep(r.result, here.result)).sort((a, b) => rank(a.result, b.result))[0];
    if (!best) break;
    here = best;
  }

  // The strongest plans, and the current one, get the full paired trials.
  const startKey = key({ venue, staff: startStaff });
  const ranked = [...seen.values()].filter((p) => key(p) !== startKey).sort((a, b) => rank(a.result, b.result));
  // The best staffing-only and layout-only plans always reach the final, so a lucky early move cannot hide them.
  const staffOnly = ranked.find((p) => p.changes.every((c) => c.kind === 'staff'));
  const layoutOnly = ranked.find((p) => p.changes.every((c) => c.kind === 'move'));
  const finalists = [...new Set([here, ...ranked.slice(0, o.finalists), staffOnly, layoutOnly])].filter(
    (p) => p && key(p) !== startKey,
  );
  const current = evaluate(seen.get(startKey), o.trials);
  if (tick(o.trials)) return null;
  const full = [];
  for (const plan of finalists) {
    full.push(evaluate(plan, o.trials));
    if (tick(o.trials)) return null;
  }
  const order = rankAgainst(current.result);
  full.sort((a, b) => order(a.result, b.result));
  // Go down the list: the first plan that is clearly better, and still is on crowds it was not chosen with, wins.
  let winner = null;
  let confirmed = null;
  let before = null;
  for (const plan of full.filter((p) => isClearlyBetter(p.result, current.result)).slice(0, o.confirmations)) {
    before ??= averageResult(settings, current.staff, current.network, o.confirmFrom, o.trials);
    const after = averageResult(settings, plan.staff, plan.network, o.confirmFrom, o.trials);
    if (tick(2 * o.trials)) return null;
    if (isClearlyBetter(after, before)) {
      winner = plan;
      confirmed = { before, after };
      break;
    }
  }
  onProgress(1);
  const improved = Boolean(winner);
  return {
    improved,
    trials: o.trials,
    tested: seen.size,
    current: current.result,
    best: winner?.result ?? current.result,
    confirmed,
    staff: winner?.staff ?? startStaff,
    venue: winner?.venue ?? venue,
    changes: winner ? summarizeChanges(winner.changes, venue, winner.venue) : [],
  };
}

/** A step worth taking while searching: clearly shorter long waits, or more people served without longer waits. */
function isStep(next, here) {
  if (next.unfinished > here.unfinished + 0.5) return false;
  const waitDrop = here.p95Wait - next.p95Wait;
  return waitDrop >= Math.max(5, 0.01 * here.p95Wait) || (waitDrop >= 0 && here.unfinished - next.unfinished >= 1);
}

const key = (plan) => `${plan.staff.join()}|${plan.venue.objects.map((o) => `${o.x},${o.y},${o.w},${o.h}`).join(';')}`;

/** Net changes from the starting plan: one entry per moved object, and the final staffing. */
function summarizeChanges(changes, before, after) {
  const out = [];
  for (const object of after.objects) {
    const old = before.objects.find((o) => o.id === object.id);
    if (!old || (old.x === object.x && old.y === object.y && old.w === object.w && old.h === object.h)) continue;
    const turned = old.w !== object.w;
    out.push({
      kind: 'move',
      id: object.id,
      dx: object.x + object.w / 2 - (old.x + old.w / 2),
      dy: object.y + object.h / 2 - (old.y + old.h / 2),
      turned,
    });
  }
  const staffChanges = changes.filter((c) => c.kind === 'staff');
  if (staffChanges.length) out.push({ kind: 'staff', from: staffChanges[0].from, to: staffChanges.at(-1).to });
  return out;
}
