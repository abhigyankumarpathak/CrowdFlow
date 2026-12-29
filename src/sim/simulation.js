import { createBodies } from './bodies';
import { createGroups } from './people';
import { createRandom } from './rng';
import { summarize } from './results';
import { advance, createCrowd, crowdCell, crowdSpeed, startWalk } from './walking';

/** Fixed time step in seconds. Playback speed never changes it. */
export const TIME_STEP = 0.5;
/** Raise this when a change to the model changes results, so saved comparisons are not shown as current. */
export const MODEL_VERSION = 3;

/**
 * Groups arrive, visit the stations they chose in order and leave. A group walks
 * together, and waits for all its members to be served before moving on.
 *
 * What each group and person is like comes from the seed alone, so two staffing
 * plans with the same seed face the same crowd.
 *
 * `network` comes from buildVenue. Leave it out to turn walking off.
 * `bodies` also works out where to draw each person. It never changes results.
 */
export function createSimulation(settings, { seed, network = null, fixedService = false, bodies = false }) {
  const random = createRandom(seed);
  const groups = createGroups(settings, random, { network, fixedService });
  const people = groups.flatMap((g) => g.members);
  const stations = settings.stations.map((s, i) => ({
    line: [],
    freeAt: new Array(s.staff).fill(0),
    peakLine: 0,
    standing: 0, // line spaces counted as crowded
    seconds: s.serviceSeconds,
    together: Boolean(s.groupsTogether),
    network: network?.lines[i],
  }));
  const impatient = Boolean(settings.patienceMinutes);
  const crowd = network && createCrowd(network.crowding);

  const end = settings.durationMinutes * 60;
  let time = 0;
  let arrived = 0;
  let walking = []; // groups on their way to a station or an exit
  let serving = []; // turns: the people served at once, by whom and until when

  const setState = (members, state) => {
    for (const p of members) p.state = state;
  };

  function walkToStation(group, fromCell, start) {
    setState(group.members, 'walking');
    let route = null;
    if (network) {
      const { line, network: place } = stations[group.stop];
      const slot = Math.min(line.length, place.slots.length - 1);
      route = network.route(fromCell, place.slots[slot], group.variant);
    }
    startWalk(group, route, start, group.pauses[group.stop]);
    walking.push(group);
  }

  function leave(group, fromCell, start) {
    if (!network) return setState(group.members, 'gone');
    setState(group.members, 'leaving');
    const routes = network.exits.map((exit) => network.route(fromCell, exit, group.variant));
    startWalk(
      group,
      routes.reduce((a, b) => (b.length < a.length ? b : a)),
      start,
    );
    return walking.push(group);
  }

  /** Go to the next chosen station, or home. */
  function moveOn(group, fromCell, start) {
    if (++group.visited === group.visits.length) return leave(group, fromCell, start);
    group.stop = group.visits[group.visited];
    return walkToStation(group, fromCell, start);
  }

  /** The cell a group is standing on in a line. */
  function lineCell(station, index) {
    const slots = station.network?.slots;
    return slots?.[Math.min(index, slots.length - 1)];
  }

  function joinLine(group) {
    const station = stations[group.stop];
    const { line } = station;
    if (impatient && line.length && group.skipsLongLine[group.stop]) {
      const turns = station.together ? line.filter((p) => p.place === 0).length : line.length;
      if ((turns * station.seconds) / station.freeAt.length > group.patience[group.stop]) {
        group.gaveUp = true;
        moveOn(group, lineCell(station, line.length), group.clock);
        return;
      }
    }
    group.joined = group.clock;
    group.called = false;
    group.unserved = group.members.length;
    for (const person of group.members) {
      person.state = 'waiting';
      person.linePosition = station.network ? Math.min(line.length, station.network.slots.length - 1) : 0;
      line.push(person);
    }
  }

  /** Give up while still waiting. Once one member is being served, the whole group stays. */
  function quitLine(station, group, index) {
    const moment = group.joined + group.patience[group.stop];
    group.gaveUp = true;
    for (const person of group.members) person.waited += moment - group.joined;
    station.line.splice(index, group.members.length);
    leave(group, lineCell(station, index), moment);
  }

  function serveLine(station) {
    const { line, freeAt } = station;
    while (line.length) {
      const { group } = line[0];
      let server = 0;
      for (let i = 1; i < freeAt.length; i++) if (freeAt[i] < freeAt[server]) server = i;
      // Exact times, so waits do not depend on the size of the time step.
      const start = Math.max(freeAt[server], group.joined);
      if (!group.called && start > group.joined + group.patience[group.stop]) {
        if (group.joined + group.patience[group.stop] > time) break;
        quitLine(station, group, 0);
        continue;
      }
      if (start > time) break;
      group.called = true;
      const members = line.splice(0, station.together ? group.members.length : 1);
      const until = start + members[0].service[group.stop];
      for (const person of members) {
        person.waited += start - group.joined;
        person.state = 'served';
        person.server = server;
      }
      freeAt[server] = until;
      serving.push({ group, members, until });
    }
    if (!impatient) return;
    for (let i = 0; i < line.length; ) {
      const { group } = line[i];
      if (!group.called && group.joined + group.patience[group.stop] <= time) quitLine(station, group, i);
      else i += group.called ? 1 : group.members.length;
    }
  }

  function finishTurns() {
    let due = null;
    for (const turn of serving) if (turn.until <= time) (due ??= []).push(turn);
    if (!due) return;
    serving = serving.filter((turn) => turn.until > time);
    due.sort((a, b) => a.until - b.until || a.members[0].id - b.members[0].id);
    for (const { group, members, until } of due) {
      const last = group.visited === group.visits.length - 1;
      for (const person of members) {
        person.state = 'gathering';
        if (last && !group.gaveUp) person.finishedAt = until;
      }
      group.unserved -= members.length;
      if (group.unserved === 0) {
        moveOn(group, stations[group.stop].network?.front, until + (network ? group.gather[group.stop] : 0));
      }
    }
  }

  function walk() {
    const here = walking;
    walking = [];
    const arrivals = [];
    for (const group of here) {
      let share = 1;
      if (crowd) {
        crowd.move(group, crowdCell(group));
        share = crowdSpeed(crowd.density(group));
      }
      if (advance(group, time, share)) arrivals.push(group);
      else walking.push(group);
    }
    arrivals.sort((a, b) => a.clock - b.clock || a.id - b.id);
    for (const group of arrivals) {
      crowd?.move(group, -1);
      if (group.members[0].state === 'leaving') setState(group.members, 'gone');
      else joinLine(group);
    }
  }

  function step() {
    if (time >= end) return false;
    time = Math.min(end, time + TIME_STEP);
    while (arrived < groups.length && groups[arrived].arrival <= time) {
      const group = groups[arrived++];
      walkToStation(group, group.door, group.arrival);
    }
    finishTurns();
    walk();
    for (const station of stations) {
      serveLine(station);
      station.peakLine = Math.max(station.peakLine, station.line.length);
      if (!crowd) continue;
      const { slots } = station.network;
      const standing = Math.min(station.line.length, slots.length);
      while (station.standing < standing) crowd.stand(network.point(slots[station.standing++]), 1);
      while (station.standing > standing) crowd.stand(network.point(slots[--station.standing]), -1);
    }
    drawn?.update(TIME_STEP);
    return time < end;
  }

  const simulation = {
    people,
    stations,
    network,
    end,
    get time() {
      return time;
    },
    get done() {
      return time >= end;
    },
    step,
    /** Run to the end without working out every position on the way. */
    skipToEnd() {
      const paused = drawn;
      drawn = null;
      while (step());
      drawn = paused;
      drawn?.settle();
    },
    summary: () => summarize(people, time, end, stations),
  };
  let drawn = bodies && network ? createBodies(simulation) : null;
  return simulation;
}

export function runSimulation(settings, options) {
  const simulation = createSimulation(settings, options);
  while (simulation.step());
  return simulation.summary();
}
