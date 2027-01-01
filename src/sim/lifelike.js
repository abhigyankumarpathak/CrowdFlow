import { BASE_INTEREST, NOTICED } from './behavior';
import { createRandom, normal } from './rng';
import { CELL } from './venue';
import { routePlace } from './walking';
import { placeSpot } from './spots';

/**
 * Lifelike visitors: people who judge lines by how long they look, give up in
 * believable ways, notice booths, skip things, get tired and leave for real
 * reasons. Used only when the setting is on.
 *
 * Fairness: everything a group is like, and every choice it makes, comes from
 * its own random stream, seeded from the run's seed and the group's id. One
 * group's choices never change another group's numbers, and two staffing plans
 * with the same seed meet exactly the same people.
 *
 * Decisions run when something happens: arriving somewhere, finishing at a
 * place, a periodic look around while in line, a booth coming into view, or a
 * need becoming urgent. Nothing runs every step for everyone.
 */

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const lognormal = (random, sigma) => Math.exp(sigma * normal(random) - (sigma * sigma) / 2);
const minutes = (seconds) => Math.max(1, Math.round(seconds / 60));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Edges, in minutes waited, of the groups used to report when people leave lines. */
export const WAIT_BINS = [0, 2, 5, 10, 15, 20, 30, 45];
/** Kinds of place that count as booths for the booth results. */
const BOOTHS = new Set(['booth', 'activity', 'photo']);
const LOG_LENGTH = 5;

/** Chance of not joining a line that looks `looks` seconds long, for someone willing to wait `tolerance`. */
export function balkChance(looks, tolerance, softness) {
  return looks > 0 ? sigmoid((looks / tolerance - 1) / softness) : 0;
}

/**
 * Leaving rate per minute for someone in line. Low just after joining, highest
 * partway through, low near the front; lower with more people behind, higher when last.
 */
export function renegeHazard({ waited, remaining, drained, tolerance, behind }, V) {
  const progress = waited / (waited + remaining + 1);
  const pressure = Math.exp(2 * (drained / tolerance - 1));
  return (V.renegeRate * 4 * progress * (1 - progress) * pressure * (behind === 0 ? V.lastPlace : 1)) / (1 + V.behindEffect * behind);
}

/** A group's own seed, mixed from the run's seed and its id. */
export function streamSeed(seed, id) {
  let h = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(id + 1, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return h >>> 0;
}

/** What a group is like. Drawn once, from its own stream, never from the staffing. */
export function drawLife(group, settings, V, crowd, seed) {
  const random = createRandom(streamSeed(seed, group.id));
  const hasChild = group.members.some((p) => p.kind === 'child');
  const interest = {};
  for (const s of settings.stations) {
    const c = s.category ?? 'registration';
    if (!(c in interest)) interest[c] = clamp01((crowd.interest[c] ?? BASE_INTEREST[c] ?? 0.4) * lognormal(random, 0.45));
  }
  const life = {
    random,
    patience: V.patienceMinutes * 60 * crowd.patience * lognormal(random, 0.35) * (hasChild ? V.childPatience : 1),
    need: Math.min(1, crowd.need * (0.92 + 0.16 * random())),
    error: V.overestimate * lognormal(random, V.guessSpread),
    wanders: random() < crowd.wander,
    crowdPull: crowd.crowdPull * lognormal(random, 0.3),
    stamina: crowd.energy * (hasChild ? V.childEnergy : 1) * (0.8 + 0.4 * random()),
    timeBudget: V.timeBudgetMinutes * 60 * crowd.time * lognormal(random, 0.35),
    arriveBefore: V.arriveBeforeMinutes * 60 * (0.4 + 1.2 * random()),
    leavesTalksEarly: random() < V.leaveEarlyShare,
    earlyShare: random(),
    hungerPhase: random(),
    thirstPhase: random(),
    interest,
    // State during the event
    pending: [],
    goal: null,
    energy: 1,
    meters: 0,
    standing: 0,
    lastRest: -Infinity,
    frustration: 0,
    failedRequired: false,
    seen: new Set(),
    later: new Set(),
    booths: new Set(),
    stops: 0, // booth stops so far
    nextNotice: 0,
    lastSwitch: -Infinity,
    joined: 0,
    drained: 0,
    tolerance: Infinity,
    lastLook: 0,
    nextLook: Infinity,
    party: null,
    log: [],
    reason: null,
  };
  for (const p of group.members) {
    p.female = random() < 0.5;
    p.restroomEvery = (p.kind === 'child' ? V.childRestroomHours : V.restroomHours) * 3600 * (0.75 + 0.5 * random());
    // Time since their last visit is anywhere in that span when they arrive.
    p.restroomDue = group.arrival + p.restroomEvery * random();
  }
  group.life = life;
  // Lifelike visitors never use the simple "give up after a fixed time" rule.
  group.patience = group.patience.map(() => Infinity);
  group.speed *= 1 - V.sizeSlowdown * (group.members.length - 1);
  group.baseSpeed = group.speed;
}

/** A small heap of timed events, earliest first. */
function createEvents() {
  const items = [];
  const less = (a, b) => items[a].at < items[b].at || (items[a].at === items[b].at && items[a].n < items[b].n);
  const swap = (a, b) => ([items[a], items[b]] = [items[b], items[a]]);
  let n = 0;
  return {
    push(event) {
      event.n = n++;
      items.push(event);
      for (let i = items.length - 1; i > 0; ) {
        const parent = (i - 1) >> 1;
        if (!less(i, parent)) break;
        swap(i, parent);
        i = parent;
      }
    },
    peek: () => items[0],
    pop() {
      const top = items[0];
      const last = items.pop();
      if (items.length) {
        items[0] = last;
        for (let i = 0; ; ) {
          const [l, r] = [2 * i + 1, 2 * i + 2];
          let m = i;
          if (l < items.length && less(l, m)) m = l;
          if (r < items.length && less(r, m)) m = r;
          if (m === i) break;
          swap(i, m);
          i = m;
        }
      }
      return top;
    },
  };
}

/**
 * The decision-maker for a run. `engine` gives it the simulation's places and
 * the few moves it may make: walk somewhere, join a line, leave a line, attend
 * a session, leave the event.
 */
export function createLifelike(engine) {
  const { settings, values: V, stations, network, end } = engine;
  const needsOn = Boolean(settings.needs);
  const outdoor = Boolean(network?.outdoor);
  const events = createEvents();
  const byCategory = (cats) => stations.flatMap((s, i) => (cats.includes(s.category) ? [i] : []));
  const restrooms = byCategory(['restroom']);
  const foods = byCategory(['food']);
  const drinks = byCategory(['water', 'food']);
  const seats = byCategory(['seating']);
  const noticed = stations.flatMap((s, i) => (NOTICED.has(s.category) && s.kind !== 'scheduled' ? [i] : []));
  const boothCount = stations.filter((s) => BOOTHS.has(s.category)).length;
  const entrances = network ? network.entrances.map((cell) => network.point(cell)) : [];
  const names = settings.stations.map((s) => s.name);
  const stats = { reasons: {}, skipped: 0, glances: 0, boothVisits: 0, boothSeconds: 0, engaged: 0, switchWait: [0, 0], stayWait: [0, 0] };
  // How many people are walking toward each place right now, as others would see them.
  const heading = stations.map(() => 0);
  for (const s of stations) {
    Object.assign(s, { joinedPeople: 0, reneged: 0, switched: 0, reached: WAIT_BINS.map(() => 0), left: WAIT_BINS.map(() => 0) });
  }

  // ---- small helpers ----

  const now = () => engine.now();
  const frontOf = (i) => (network ? network.point(stations[i].network.front) : [0, 0]);
  const pointOf = (cell) => (network && cell !== undefined ? network.point(cell) : null);
  const distance = (from, i) => {
    if (!from) return 0;
    const [x, y] = frontOf(i);
    return Math.hypot(x - from[0], y - from[1]);
  };
  function remember(group, text) {
    const { log } = group.life;
    log.push({ at: now(), text });
    if (log.length > LOG_LENGTH) log.shift();
  }

  /** People ahead, as turns: groups when a place serves groups together. */
  function turnsIn(station, upTo = station.line.length) {
    if (!station.together) return upTo;
    let turns = 0;
    for (let i = 0; i < upTo; i++) if (i === 0 || station.line[i].group !== station.line[i - 1].group) turns++;
    return turns;
  }

  /** How long a line looks to this group. People count heads and barely count staff. */
  function perceivedWait(group, i, ahead = null) {
    const station = stations[i];
    const turns = ahead ?? turnsIn(station);
    if (!turns) return 0;
    const servers = station.freeAt.length;
    return turns * (station.seconds / servers ** V.serverAwareness) * group.life.error;
  }

  function valueOf(group, i, stop) {
    if (stop?.required) return group.life.need;
    if (group.life.goal?.need) return 0.95;
    return group.life.interest[stations[i].category ?? 'registration'] ?? 0.4;
  }

  function toleranceOf(group, i, stop) {
    return group.life.patience * (0.3 + V.needWeight * valueOf(group, i, stop));
  }

  /** Which of several places that do the same job looks quickest from here. */
  function pickOption(group, stop, from) {
    const options = stop.options.filter((o) => !stop.tried?.has(o));
    const list = options.length ? options : stop.options;
    let best = list[0];
    let bestCost = Infinity;
    for (const o of list) {
      // With a choice of places, people also count the crowd already walking toward each one.
      const seen = list.length > 1 ? turnsIn(stations[o]) + heading[o] * V.headingSeen : null;
      const cost = (perceivedWait(group, o, seen) + distance(from, o) / group.speed) * lognormal(group.life.random, 0.15);
      if (cost < bestCost) [best, bestCost] = [o, cost];
    }
    return best;
  }

  /** Spend energy for the walking and standing since the last check, and slow down when tired. */
  function spendEnergy(group) {
    const L = group.life;
    if (!needsOn) return;
    L.energy = clamp01(L.energy - ((V.energyPerKm * L.meters) / 1000 + (V.energyPerHourStanding * L.standing) / 3600) / L.stamina);
    L.meters = 0;
    L.standing = 0;
    group.speed = group.baseSpeed * (V.tiredSpeed + (1 - V.tiredSpeed) * L.energy);
  }

  function cellAt(point) {
    const { cols, rows, blocked } = network.grid;
    const c = Math.min(cols - 1, Math.max(0, Math.floor(point[0] / CELL)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(point[1] / CELL)));
    const cell = r * cols + c;
    return blocked[cell] ? null : cell;
  }

  /** The cell a walking group is on, to start a new walk from. */
  function hereCell(group) {
    if (!network || !group.route) return group.door;
    const { point } = routePlace(group);
    const cell = cellAt(point);
    if (cell !== null) return cell;
    // Rounding put the point inside furniture: use the next point on the route.
    const next = group.route.points[Math.min(group.segment + 1, group.route.points.length - 1)];
    return cellAt(next) ?? group.door;
  }

  // ---- moving ----

  /** Count a group as walking toward place i (or nowhere), for others choosing between places. */
  function headFor(group, i) {
    const L = group.life;
    if (L.heading !== null && L.heading !== undefined) heading[L.heading] -= group.members.length;
    L.heading = i;
    if (i !== null) heading[i] += group.members.length;
  }

  function go(group, i, cell, at, goal) {
    const L = group.life;
    headFor(group, i);
    L.goal = goal;
    L.nextNotice = 2;
    group.stop = i;
    engine.walkTo(group, cell, at);
  }

  function goHome(group, cell, at, reason) {
    const L = group.life;
    headFor(group, null);
    L.reason = reason;
    L.goal = null;
    stats.reasons[reason] = (stats.reasons[reason] ?? 0) + group.members.length;
    if (!L.failedRequired && !L.pending.some((s) => s.required)) finish(group, at);
    remember(group, `heading home: ${reason}`);
    engine.leave(group, cell, at);
  }

  function finish(group, at) {
    for (const p of group.members) if (p.finishedAt === null) p.finishedAt = at;
  }

  /**
   * Stand aside until a set time, then think again. Nobody stands in one spot
   * for long: after a few minutes they move to another quiet spot nearby.
   */
  function idle(group, cell, at, until, why) {
    const L = group.life;
    if (L.idleUntil !== until) remember(group, why);
    L.idleUntil = until;
    L.idles = (L.idles ?? 0) + 1;
    headFor(group, null);
    const stand = Math.min(until - at, V.standMinutes * 60 * (0.7 + 0.6 * L.random()));
    // Step aside to a quiet spot nearby and wait there, not in front of a counter or in a doorway.
    L.goal = { idle: true, cell: engine.wait(group, cell, at, stand, L.idles) };
  }

  // ---- arriving and choosing what to do next ----

  function arrive(group) {
    const L = group.life;
    L.pending = group.visits.map((stop, key) => ({ ...stop, key, tried: new Set(), notBefore: 0, considered: false }));
    if (needsOn) {
      for (const p of group.members) events.push({ at: p.restroomDue, group, type: 'need' });
      L.hungerDue = group.arrival + V.hungerHours * 3600 * L.hungerPhase;
      L.thirstDue = group.arrival + ((V.thirstHours * 3600) / (outdoor ? 1.5 : 1)) * L.thirstPhase;
      if (foods.length) events.push({ at: L.hungerDue, group, type: 'need' });
      if (drinks.length) events.push({ at: L.thirstDue, group, type: 'need' });
    }
    remember(group, `arrived with ${plural(L.pending.length, 'stop')} planned`);
    decide(group, group.door, group.arrival, true);
  }

  /** Something the group needs right now, and the places that meet it. */
  function urgentNeed(group, at) {
    if (!needsOn) return null;
    const L = group.life;
    const bursting = group.members.filter((p) => p.restroomDue <= at);
    if (bursting.length && restrooms.length) return { need: 'restroom', places: restrooms, who: bursting };
    if (L.hungerDue <= at && foods.length) return { need: 'food', places: foods };
    if (L.thirstDue <= at && drinks.length) return { need: 'drink', places: drinks };
    if (L.energy < V.restEnergy && seats.length && at - L.lastRest > 1200) return { need: 'rest', places: seats };
    return null;
  }

  function utility(group, stop, i, from, at, order) {
    const L = group.life;
    const v = valueOf(group, i, stop);
    const d = distance(from, i);
    const wait = perceivedWait(group, i);
    const tolerance = toleranceOf(group, i, stop);
    const late = at - group.arrival > 0.8 * L.timeBudget || end - at < 900;
    const parts = {
      interest: 3 * v,
      walk: (-V.walkCost * d) / 25,
      line: (-2 * wait) / tolerance,
      late: !stop.required && late ? -1.2 : 0,
      tired: needsOn && !stop.required ? -(1 - L.energy) : 0,
      order: stop.required ? 0.5 : -0.08 * order,
      commit: L.goal?.stop === stop ? V.commitment : 0,
    };
    return { u: Object.values(parts).reduce((a, b) => a + b, 0), parts, wait, d };
  }

  function skipReason(parts) {
    const worst = Object.entries({ 'too far': parts.walk, 'the line looked too long': parts.line, 'running late': parts.late, 'too tired': parts.tired })
      .sort((a, b) => a[1] - b[1])[0];
    return worst[1] < -0.6 ? worst[0] : 'not interested enough';
  }

  function decide(group, cell, at, first = false) {
    const L = group.life;
    if (L.party) return;
    L.thoughts = (L.thoughts ?? 0) + 1;
    spendEnergy(group);
    const from = pointOf(cell);

    // Sessions that have ended can't be attended any more.
    for (const stop of [...L.pending]) {
      const i = stop.options[0];
      if (stations[i].closesAt !== null && at >= stations[i].closesAt) {
        L.pending.splice(L.pending.indexOf(stop), 1);
        stations[i].missed += group.members.length;
        if (stop.required) L.failedRequired = true;
        remember(group, `missed ${names[i]}: it had ended`);
      }
    }

    if (needsOn && L.energy < V.leaveEnergy) return goHome(group, cell, at, 'worn out');
    const spent = at - group.arrival;
    const required = L.pending.some((s) => s.required);
    if (spent > L.timeBudget * (required ? 1.6 : 1)) return goHome(group, cell, at, 'out of time');
    if (L.frustration >= V.frustrationLimit) return goHome(group, cell, at, 'frustrated after long waits');

    const need = urgentNeed(group, at);
    if (need) {
      const i = pickOption(group, { options: need.places }, from);
      remember(group, `went to ${names[i]}: ${{ restroom: 'needed the restroom', food: 'got hungry', drink: 'got thirsty', rest: 'tired, wanted to sit' }[need.need]}`);
      return go(group, i, cell, at, { need: need.need, who: need.who });
    }

    // What they could do now: optional stops in any order, the next required stop, and sessions about to start.
    const firstRequired = L.pending.findIndex((s) => s.required);
    let waitUntil = Infinity;
    const options = [];
    L.pending.forEach((stop, k) => {
      if (stop.notBefore > at) return void (waitUntil = Math.min(waitUntil, stop.notBefore));
      if (stop.required && k !== firstRequired) return;
      const i = stop.options[0];
      const station = stations[i];
      if (station.opensAt !== null) {
        const leaveAt = station.opensAt - L.arriveBefore - distance(from, i) / group.speed;
        if (at < leaveAt) return void (waitUntil = Math.min(waitUntil, leaveAt));
        options.push({ stop, i, ...utility(group, stop, i, from, at, k), u: 10 });
        return;
      }
      const best = pickOption(group, stop, from);
      options.push({ stop, i: best, ...utility(group, stop, best, from, at, k) });
    });
    // Booths they meant to come back to, when nothing else is planned.
    for (const b of L.later) {
      if (options.length) break;
      const stop = { options: [b], required: false, key: `later-${b}`, booth: true, tried: new Set(), considered: true };
      options.push({ stop, i: b, ...utility(group, stop, b, from, at, 0) });
    }

    // Optional stops get skipped when they look too far, too busy, too late or dull.
    const kept = options.filter(({ stop, u, parts, i }) => {
      if (stop.required || stop.considered || stations[i].opensAt !== null) return true;
      stop.considered = true;
      if (L.random() < sigmoid(V.sharpness * (u + 0.5))) return true;
      dropStop(group, stop, `skipped ${names[i]}: ${skipReason(parts)}`);
      return false;
    });

    if (!kept.length) {
      if (waitUntil < end) {
        const until = Math.min(end, waitUntil);
        // With time to fill, people browse a booth or sit down rather than stand around.
        const wander = noticed.filter((b) => !L.booths.has(b) && L.interest[stations[b].category] > 0.3);
        if (wander.length && until - at > 300 && (L.wanders || L.random() < 0.5)) {
          const b = wander[Math.floor(L.random() * wander.length)];
          return go(group, b, cell, at, { booth: true, browse: true });
        }
        if (seats.length && until - at > 600 && at - L.lastRest > 600) {
          const s = pickOption(group, { options: seats }, from);
          remember(group, `sat down at ${names[s]} to pass about ${minutes(until - at)} min`);
          return go(group, s, cell, at, { pass: true });
        }
        return idle(group, cell, at, until, `waiting about ${minutes(until - at)} min for what comes next`);
      }
      if (L.pending.length) {
        // Only sessions that already ended, or stops they couldn't make, are left.
        return goHome(group, cell, at, L.failedRequired ? 'gave up on something they came for' : 'done');
      }
      return goHome(group, cell, at, L.failedRequired ? 'gave up on something they came for' : 'done');
    }

    // Weighted random choice: the best usually wins, but not always.
    const top = Math.max(...kept.map((o) => o.u));
    const weights = kept.map((o) => Math.exp(V.sharpness * (o.u - top)));
    let pick = L.random() * weights.reduce((a, b) => a + b, 0);
    let chosen = kept[kept.length - 1];
    for (let k = 0; k < kept.length; k++) if ((pick -= weights[k]) < 0) {
      chosen = kept[k];
      break;
    }
    if (kept.length > 1 || first) {
      const alternatives = kept.length > 1 ? `, over ${plural(kept.length - 1, 'other option')}` : '';
      remember(group, `chose ${names[chosen.i]}${alternatives}${chosen.wait > 60 ? `; line looked about ${minutes(chosen.wait)} min` : ''}`);
    }
    go(group, chosen.i, cell, at, { stop: chosen.stop, booth: Boolean(chosen.stop.booth) });
    if (first && V.orientationSeconds > 0) engine.pauseFirst(group, V.orientationSeconds * (0.5 + L.random()));
  }

  function dropStop(group, stop, why) {
    const L = group.life;
    const k = L.pending.indexOf(stop);
    if (k >= 0) L.pending.splice(k, 1);
    if (stop.booth) L.later.delete(stop.options[0]);
    else if (!stop.required) stats.skipped += group.members.length;
    remember(group, why);
  }

  // ---- at a place ----

  /** A group (or part of one) has reached the place it was walking to. */
  function atPlace(group) {
    if (group.isParty) return partyArrives(group);
    const L = group.life;
    headFor(group, null);
    if (L.goal?.idle) return decide(group, L.goal.cell, group.clock);
    const i = group.stop;
    const station = stations[i];
    L.meters += group.route?.length ?? 0;
    const stop = L.goal?.stop;

    if (station.closesAt !== null && group.clock >= station.closesAt) {
      station.missed += group.members.length;
      if (stop) {
        if (stop.required) L.failedRequired = true;
        dropStop(group, stop, `missed ${names[i]}: it had ended`);
      }
      return decide(group, station.network?.front, group.clock);
    }
    if (station.closesAt !== null) {
      const length = station.closesAt - station.opensAt;
      if (group.clock > station.opensAt && station.closesAt - group.clock < 0.25 * length) {
        if (stop) dropStop(group, stop, `skipped ${names[i]}: too little of it left`);
        return decide(group, station.network?.front, group.clock);
      }
      if (L.leavesTalksEarly) {
        const from = Math.max(group.clock, station.opensAt);
        events.push({ at: from + L.earlyShare * (station.closesAt - from), group, type: 'leaveTalk', station: i });
      }
      remember(group, group.clock > station.opensAt ? `arrived late at ${names[i]}, stood at the back` : `waiting at ${names[i]} for it to start`);
      return engine.attend(station, group);
    }

    // Judge the line by what can be seen. The chance of not joining rises smoothly with its length.
    const full = station.line.length > 0 || station.freeAt.every((t) => t > group.clock);
    const looks = perceivedWait(group, i);
    const tolerance = toleranceOf(group, i, stop);
    const urgent = L.goal?.need === 'restroom';
    if (full && !urgent) {
      if (L.random() < balkChance(looks, tolerance, V.balkSoftness)) {
        station.balked++;
        L.frustration += 0.5;
        remember(group, `didn't join the line at ${names[i]}: ${plural(station.line.length, 'person', 'people')} in it, looked like ${minutes(looks)} min, would wait about ${minutes(tolerance)}`);
        return gaveUp(group, i, station.network?.front, group.clock);
      }
    }

    // How long each person will spend there.
    for (const p of group.members) {
      if (station.category === 'restroom') {
        p.service[i] = (p.female ? V.restroomWomenSeconds : V.restroomMenSeconds) * lognormal(L.random, 0.35);
      } else if (station.kind === 'stay' && BOOTHS.has(station.category)) {
        const interest = L.interest[station.category] ?? 0.4;
        const engaged = L.random() < interest * interest;
        const crowded = 1 - 0.3 * Math.min(1, (station.line.length + busy(station)) / V.crowdLimit);
        p.service[i] = (engaged ? station.seconds : V.shortStopMinutes * 60) * lognormal(L.random, 0.35) * crowded;
        stats.boothVisits++;
        stats.boothSeconds += p.service[i];
        if (engaged) stats.engaged++;
      }
    }
    // A group stays at a place for one shared time, so nobody is left waiting for the others.
    if (station.kind === 'stay' && group.members.length > 1) {
      const shared = group.members.reduce((sum, p) => sum + p.service[i], 0) / group.members.length;
      for (const p of group.members) p.service[i] = shared;
    }
    station.joinedPeople += group.members.length;
    // For places that share a job: time from first joining any of their lines, to compare switchers with others.
    if (L.goal?.stop?.options.length > 1) L.goal.stop.lineSince ??= group.clock;
    L.joined = group.clock;
    L.drained = 0;
    L.tolerance = tolerance;
    L.lastLook = group.clock;
    L.nextLook = group.clock + V.lookSeconds * (0.5 + L.random());
    engine.enterLine(group);
  }

  const busy = (station) => station.freeAt.filter((t) => t > now()).length;

  /** Record how long someone waited, for the results on when people leave lines. */
  function binWait(station, waited, left) {
    const m = waited / 60;
    for (let b = 0; b < WAIT_BINS.length; b++) {
      if (m < WAIT_BINS[b]) break;
      station.reached[b]++;
      if (left && (b === WAIT_BINS.length - 1 || m < WAIT_BINS[b + 1])) station.left[b]++;
    }
  }

  /** Called when a group's turn starts. */
  function called(group, station, start) {
    if (!group.life) return;
    const waited = start - group.joined;
    for (let k = 0; k < group.members.length; k++) binWait(station, waited, false);
    const stop = group.life.goal?.stop;
    if (stop?.lineSince != null) {
      const sum = stop.switched ? stats.switchWait : stats.stayWait;
      sum[0] += (start - stop.lineSince) * group.members.length;
      sum[1] += group.members.length;
    }
    group.life.standing += waited;
    group.life.nextLook = Infinity;
  }

  /** A periodic look around for groups waiting in a line, when each one is due. */
  function review(station) {
    const { line } = station;
    const t = now();
    for (let index = 0; index < line.length; index++) {
      const { group } = line[index];
      if (index > 0 && line[index - 1].group === group) continue;
      const L = group.life;
      if (!L || group.called || L.party || L.nextLook > t) continue;
      if (look(group, station, index, t)) index--; // the group left the line
    }
  }

  function look(group, station, index, t) {
    const L = group.life;
    const i = group.stop;
    const dt = t - L.lastLook;
    L.lastLook = t;
    L.nextLook = t + V.lookSeconds * (0.7 + 0.6 * L.random());
    const waited = t - group.joined;
    const inLine = station.line.filter((p) => p.group === group).length;
    const behind = station.line.length - index - inLine;
    const ahead = turnsIn(station, index);
    const stalled = t - station.lastStart > Math.max(60, (2 * station.seconds) / station.freeAt.length);
    L.drained += dt * (group.members.length === 1 ? V.aloneDrain : 1) * (stalled ? V.stalledDrain : V.movingDrain);
    const remaining = perceivedWait(group, i, ahead);
    const cell = station.network?.slots[Math.min(index, station.network.slots.length - 1)];

    // A pressing need: someone holds the place while others go, or a person alone has to leave it.
    const need = urgentNeed(group, t);
    if (need?.need === 'restroom' && station.category !== 'restroom') {
      // One keeps the place only if the others should be back before the front: nobody waits long for them.
      const trip = Math.min(
        ...need.places.map((r) => (2 * distance(pointOf(cell), r)) / group.speed + perceivedWait(group, r) + V.restroomWomenSeconds),
      );
      const keep = group.members.length > 1 && trip < 0.8 * remaining;
      if (keep && L.random() < V.holdSpot && split(group, station, need.who, need.places, cell, 'restroom')) return false;
      if (L.random() < 0.5 || group.members.length === 1) {
        leaveLine(group, station, waited, false);
        remember(group, `left the line at ${names[i]} for the restroom; will come back`);
        const stop = L.goal?.stop;
        if (stop) stop.notBefore = t + 60;
        decide(group, cell, t);
        return true;
      }
    }

    // While the wait is long, some of the group may visit a booth in view, then come back.
    if (group.members.length > 1 && remaining > 360 && network) {
      const b = nearbyBooths(cell).find((n) => !L.booths.has(n) && (L.interest[stations[n].category] ?? 0) > 0.55);
      if (b !== undefined && L.random() < V.holdSpot * 0.15) {
        const who = group.members.filter((p) => p !== station.line[index]).slice(0, group.members.length - 1);
        if (split(group, station, who, [b], cell, 'booth')) return false;
      }
    }

    // Switch to a line that looks shorter, by head count, now and then.
    const stop = L.goal?.stop;
    if (stop?.tried && stop.options.length > 1 && t - L.lastSwitch > V.switchCooldown * 60) {
      for (const o of stop.options) {
        if (o === i) continue;
        // The walk over counts too, as the turns that would pass meanwhile.
        const other = stations[o];
        const walkTurns = distance(pointOf(cell), o) / group.speed / (other.seconds / Math.max(1, other.freeAt.length));
        if (turnsIn(other) + V.switchMargin + walkTurns > ahead) continue;
        const chance = Math.min(1, 0.5 * (behind === 0 ? V.lastPlace : 1));
        if (L.random() < chance) {
          leaveLine(group, station, waited, false);
          station.switched += group.members.length;
          stop.switched = true;
          L.lastSwitch = t;
          stop.tried.add(i);
          remember(group, `switched from ${names[i]} (${plural(ahead, 'person', 'people')} ahead) to ${names[o]}, which looked shorter`);
          go(group, o, cell, t, L.goal);
          return true;
        }
        break;
      }
    }

    // Leaving is likeliest partway through a wait, less likely with people behind, more likely when last.
    const hazard = renegeHazard({ waited, remaining, drained: L.drained, tolerance: L.tolerance, behind }, V);
    if (L.random() < 1 - Math.exp((-hazard * dt) / 60)) {
      leaveLine(group, station, waited, true);
      L.frustration += 1;
      remember(
        group,
        `left the line at ${names[i]}: ${minutes(waited)} min waited, patience about ${minutes(L.tolerance)} min, ${behind ? `${behind} behind` : 'nobody behind'}`,
      );
      gaveUp(group, i, cell, t);
      return true;
    }
    return false;
  }

  function leaveLine(group, station, waited, gaveUpHere) {
    engine.takeOut(station, group);
    for (let k = 0; k < group.members.length; k++) binWait(station, waited, gaveUpHere);
    if (gaveUpHere) station.reneged += group.members.length;
    group.life.standing += waited;
  }

  /** After not joining or leaving a line: try another place, come back later, or move on. */
  function gaveUp(group, i, cell, at) {
    const L = group.life;
    const stop = L.goal?.stop;
    if (L.frustration >= V.frustrationLimit) {
      if (stop?.required) L.failedRequired = true;
      return goHome(group, cell, at, 'frustrated after long waits');
    }
    if (stop) {
      stop.tried ??= new Set();
      stop.tried.add(i);
      const untried = stop.options.find((o) => !stop.tried.has(o));
      if (untried !== undefined) {
        remember(group, `trying ${names[untried]} instead`);
        return go(group, untried, cell, at, L.goal);
      }
      if (stop.required && !stop.retried && end - at > V.comeBackMinutes * 60 + 600) {
        stop.retried = true;
        stop.tried.clear();
        stop.notBefore = at + V.comeBackMinutes * 60 * (0.7 + 0.6 * L.random());
        remember(group, `will try ${names[i]} again later, when the line may be shorter`);
      } else {
        if (stop.required) L.failedRequired = true;
        dropStop(group, stop, `gave up on ${names[i]}`);
      }
    }
    decide(group, cell, at);
  }

  /** A turn at a place ended for everyone in the group. */
  function afterService(group, cell, at) {
    if (group.isParty) return partyDone(group, cell, at);
    const L = group.life;
    const i = group.stop;
    const station = stations[i];
    // An audience leaves from where each group stood, not all from one spot at the stage.
    if (network && station.kind === 'scheduled' && cell === station.network?.front) {
      const spot = placeSpot(network, station, group.members[0].server, 0.5);
      cell = (spot && cellAt([spot.x, spot.y])) ?? cell;
    }
    const goal = L.goal ?? {};
    if (goal.stop) {
      const k = L.pending.indexOf(goal.stop);
      if (k >= 0) L.pending.splice(k, 1);
      if (goal.stop.required && !L.pending.some((s) => s.required) && !L.failedRequired) finish(group, at);
    }
    L.later.delete(i);
    if (BOOTHS.has(station.category)) {
      if (!L.booths.has(i)) L.stops++;
      L.booths.add(i);
    }
    L.seen.add(i);
    if (station.category === 'seating') {
      L.energy = Math.min(1, L.energy + V.restPerMinute * ((at - L.joined) / 60));
      L.lastRest = at;
    }
    if (goal.need) metNeed(group, goal, at);
    else if (station.category === 'restroom') metNeed(group, { need: 'restroom', who: group.members }, at);
    else if (station.category === 'food') metNeed(group, { need: 'food' }, at);
    if (goal.stop || goal.booth) remember(group, `${station.kind === 'staffed' ? 'served at' : 'visited'} ${names[i]}`);
    decide(group, cell, at + (group.gather?.[i] ?? 1.5));
  }

  function metNeed(group, { need, who = [] }, at) {
    const L = group.life;
    if (need === 'restroom') {
      for (const p of who) {
        p.restroomDue = at + p.restroomEvery;
        if (needsOn) events.push({ at: p.restroomDue, group, type: 'need' });
      }
    } else if (need === 'food') {
      L.hungerDue = at + V.hungerHours * 3600;
      L.thirstDue = at + (V.thirstHours * 3600) / (outdoor ? 1.5 : 1);
    } else if (need === 'drink') L.thirstDue = at + (V.thirstHours * 3600) / (outdoor ? 1.5 : 1);
  }

  // ---- holding a place in line ----

  function split(group, station, who, places, cell, why) {
    const L = group.life;
    const inLine = station.line.filter((p) => p.group === group);
    // Someone who doesn't need to go keeps the place, an adult if possible.
    const stays = inLine.filter((p) => !who.includes(p));
    const holder = stays.find((p) => p.kind !== 'child') ?? stays[0];
    if (!holder) return false;
    const going = inLine.filter((p) => p !== holder && (who.includes(p) || p.kind === 'child'));
    if (!going.length) return false;
    stats.splits = (stats.splits ?? 0) + 1;
    const party = engine.makeParty(group, going);
    party.why = why;
    party.who = who;
    L.party = party;
    const target = places.length > 1 ? pickOption(group, { options: places }, pointOf(cell)) : places[0];
    remember(group, `${names[group.stop]}: one kept the place in line while ${plural(going.length, 'person', 'people')} went to ${names[target]}`);
    party.stop = target;
    engine.walkTo(party, cell, now());
    return true;
  }

  function partyArrives(party) {
    const station = stations[party.stop];
    if (!party.returning) {
      for (const p of party.members) {
        if (station.category === 'restroom') p.service[party.stop] = (p.female ? V.restroomWomenSeconds : V.restroomMenSeconds) * lognormal(party.parent.life.random, 0.35);
        else if (station.kind === 'stay') p.service[party.stop] = V.shortStopMinutes * 60 * lognormal(party.parent.life.random, 0.35);
      }
      return engine.enterLine(party);
    }
    engine.rejoin(party);
    party.parent.life.party = null;
    party.parent.life.nextLook = now() + V.lookSeconds;
  }

  function partyDone(party, cell, at) {
    const parent = party.parent;
    if (party.why === 'restroom') metNeed(parent, { need: 'restroom', who: party.members }, at);
    if (party.why === 'booth') parent.life.booths.add(party.stop);
    party.returning = true;
    party.stop = parent.stop;
    engine.walkTo(party, cell, at);
  }

  // ---- noticing booths while walking ----

  const nearby = new Map();
  /** Booths within sight of a spot. Worked out once per square meter and remembered. */
  function nearbyBooths(cell) {
    if (cell === undefined || cell === null || !network) return [];
    const [x, y] = network.point(cell);
    const key = Math.floor(y) * 10000 + Math.floor(x);
    let list = nearby.get(key);
    if (!list) {
      list = noticed.filter((b) => distance([x, y], b) <= V.noticeMeters);
      nearby.set(key, list);
    }
    return list;
  }

  /** Called while a group walks; looks around every few meters. Returns true if it changed course. */
  function walked(group) {
    const L = group.life;
    if (!L || group.isParty || !network || group.distance < L.nextNotice || L.goal?.need) return false;
    L.nextNotice = group.distance + 3;
    const { point } = routePlace(group);
    if (entrances.some(([x, y]) => Math.hypot(point[0] - x, point[1] - y) < V.entranceMeters)) return false;
    const cell = cellAt(point);
    const t = group.clock;
    const leaving = group.members[0].state === 'leaving';
    // On the way out, only people who are done browse; those out of time or fed up head straight out.
    if (leaving && L.reason !== 'done') return false;
    for (const b of nearbyBooths(cell)) {
      if (L.seen.has(b) || b === group.stop) continue;
      L.seen.add(b);
      const station = stations[b];
      const crowd = station.line.length + busy(station);
      const look = 1 - (1 - V.baseLook) * Math.exp(-V.crowdLook * crowd * L.crowdPull);
      if (L.random() >= look) continue;
      const interest = L.interest[station.category] ?? 0.3;
      const fatigue = Math.exp(-V.fatigueRate * L.stops) * 2 ** (-(t - group.arrival) / (V.fatigueMinutes * 60));
      const energy = needsOn ? 0.5 + 0.5 * L.energy : 1;
      const crowding = crowd > V.crowdLimit ? V.crowdLimit / crowd : 1;
      const late = t - group.arrival > 0.8 * L.timeBudget || end - t < 900 ? 0.3 : 1;
      const planned = L.pending.find((s) => !s.required && s.options.includes(b));
      const chance = planned
        ? 0.9 * crowding
        : clamp01(V.stopChance * 2 * interest * fatigue * energy * crowding * late * (L.wanders ? 1.25 : 0.8) * (leaving ? 0.5 : 1));
      if (L.random() < chance) {
        remember(group, `noticed ${names[b]} on the way${crowd ? ` (${plural(crowd, 'person', 'people')} there)` : ''} and stopped`);
        if (leaving) {
          // Not leaving after all: their reason is counted again when they do.
          stats.reasons[L.reason] -= group.members.length;
          L.reason = null;
        }
        go(group, b, hereCell(group), t, { stop: planned, booth: true });
        return true;
      }
      if (crowding < 1 && interest > 0.6) {
        L.later.add(b);
        remember(group, `passed ${names[b]}: too crowded, may come back`);
      } else if (V.glanceSeconds > 0 && interest > 0.3) {
        stats.glances++;
        engine.glance(group, V.glanceSeconds * (0.5 + L.random()));
      }
    }
    return false;
  }

  // ---- timed events ----

  function tick(t) {
    while (events.peek() && events.peek().at <= t) {
      const event = events.pop();
      const { group } = event;
      const state = group.members[0].state;
      if (state === 'gone' || state === 'leaving' || group.life.party) continue;
      if (event.type === 'need') {
        if (!urgentNeed(group, event.at)) continue;
        if (group.life.goal?.idle) {
          decide(group, group.life.goal.cell, event.at);
          continue;
        }
        if (state === 'walking' && !group.life.goal?.need) decide(group, hereCell(group), event.at);
        else if (state === 'waiting') group.life.nextLook = event.at;
      } else if (event.type === 'leaveTalk') {
        if (group.stop !== event.station || state !== 'served') continue;
        const station = stations[event.station];
        engine.leaveSession(station, group, event.at);
        remember(group, `left ${names[event.station]} early`);
        afterService(group, station.network?.front, event.at);
      }
    }
  }

  // ---- results ----

  function report(people) {
    const groups = new Set(people.map((p) => p.homeGroup ?? p.group));
    let boothStops = 0;
    let diligent = 0;
    let came = 0;
    for (const g of groups) {
      if (!g.life || g.members[0].state === 'coming') continue;
      came += g.members.length;
      boothStops += g.life.booths.size * g.members.length;
      if (boothCount && g.life.booths.size > boothCount / 2) diligent += g.members.length;
    }
    const places = stations.map((s) => ({
      joined: s.joinedPeople,
      balked: s.balked,
      reneged: s.reneged,
      switched: s.switched,
      byWait: WAIT_BINS.map((from, b) => ({ from, reached: s.reached[b], left: s.left[b] })),
    }));
    return {
      places,
      boothCount,
      boothStopsPerPerson: came ? boothStops / came : 0,
      diligentShare: came && boothCount ? diligent / came : 0,
      meanBoothStay: stats.boothVisits ? stats.boothSeconds / stats.boothVisits : 0,
      engagedShare: stats.boothVisits ? stats.engaged / stats.boothVisits : 0,
      glances: stats.glances,
      // Average time from first joining a line to being served, for people who switched lines and those who didn't.
      switcherWait: stats.switchWait[1] ? stats.switchWait[0] / stats.switchWait[1] : null,
      stayerWait: stats.stayWait[1] ? stats.stayWait[0] / stats.stayWait[1] : null,
      skippedOptional: stats.skipped,
      splits: stats.splits ?? 0,
      reasons: stats.reasons,
    };
  }

  return { arrive, atPlace, called, review, afterService, walked, tick, report };
}
