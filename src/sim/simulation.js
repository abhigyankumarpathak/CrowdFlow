import { createBodies } from './bodies';
import { behaviorValues } from './behavior';
import { createLifelike } from './lifelike';
import { createGroups } from './people';
import { createRandom } from './rng';
import { kindOf, serversOf } from './places';
import { summarize } from './results';
import { createHeat, HEAT_SECONDS } from './heat';
import { createTimeline, TIMELINE_SECONDS } from './timeline';
import { SLOW_FLOOR } from './floors';
import { advance, createCrowd, crowdCell, crowdSpeed, groundShare, startWalk } from './walking';
import { ROUTE_VARIANTS } from './venue';

/** What time at a place without staff counts as, in the results. Anything else counts as booths. */
const USE = { seating: 'resting', restroom: 'comfort', water: 'comfort' };

/** Fixed time step in seconds. Playback speed never changes it. */
export const TIME_STEP = 0.5;
/** Raise this when a change to the model changes results, so saved comparisons are not shown as current. */
export const MODEL_VERSION = 9;

/**
 * The oldest model whose saved results are still current for this plan.
 * Version 4 added places without staff and visitor paths; plans that use
 * neither give exactly the results they gave in version 3. Version 5 changed
 * only Lifelike visitors (switching counts the walk; people who are leaving
 * because they're done may stop at a booth on the way out). Version 6 changed
 * only Lifelike visitors' routes (found faster, rerouted only around crowds).
 * Versions 7 to 9 changed only Lifelike visitors too (9: shorter stands, shared
 * stay times, booth rows, lines that fold away from the entrance).
 */
export function oldestCurrentModel(settings) {
  if (settings.lifelike) return MODEL_VERSION;
  const newer =
    settings.visitorGroups?.length ||
    settings.opensAtMinute ||
    settings.stations.some((s) => kindOf(s) !== 'staffed');
  return newer ? 4 : 3;
}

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
export function createSimulation(settings, { seed, network = null, fixedService = false, bodies = false, heat: measureHeat = false, timeline: keepTimeline = false }) {
  const random = createRandom(seed);
  const values = settings.lifelike ? behaviorValues(settings.behavior) : null;
  const groups = createGroups(settings, random, { network, fixedService, seed, values });
  const people = groups.flatMap((g) => g.members);
  // Places open at the opening time, if one is set. People who come earlier wait in line.
  const doorsOpen = (settings.opensAtMinute ?? 0) * 60;
  const stations = settings.stations.map((s, i) => ({
    kind: kindOf(s),
    category: s.category ?? null,
    line: [],
    freeAt: new Array(serversOf(s)).fill(kindOf(s) === 'scheduled' ? 0 : doorsOpen),
    lastStart: 0, // when a turn last started here
    // Scheduled places have no line: people gather, the session runs, and everyone leaves when it ends.
    opensAt: kindOf(s) === 'scheduled' ? s.startMinute * 60 : null,
    closesAt: kindOf(s) === 'scheduled' ? s.endMinute * 60 : null,
    inside: 0, // people at a scheduled place now
    peakInside: 0,
    attended: 0, // people who went in to a scheduled place
    missed: 0, // people who reached it after it ended
    waits: [], // time each person spent in this line, once they left it
    served: 0, // people whose service began here; counting only, never changes results
    balked: 0, // groups that saw the line and went elsewhere
    peakLine: 0,
    standing: 0, // line spaces counted as crowded
    seconds: s.serviceSeconds,
    together: Boolean(s.groupsTogether),
    network: network?.lines[i],
  }));
  // Lifelike visitors decide for themselves when to give up, so the simple rule is off for them.
  const impatient = Boolean(settings.patienceMinutes) && !settings.lifelike;
  const crowd = network && createCrowd(network.crowding);

  const end = settings.durationMinutes * 60;
  let time = 0;
  let arrived = 0;
  let walking = []; // groups on their way to a station or an exit
  let serving = []; // turns: the people served at once, by whom and until when

  const setState = (members, state) => {
    for (const p of members) p.state = state;
  };

  /** Walk to `group.stop`. Lifelike visitors take the least crowded of their usual routes. */
  function walkTo(group, fromCell, start) {
    if (network && crowd && !group.isParty) {
      // Score the routes to the front of the line: those repeat, so they stay remembered, unlike routes to
      // wherever the back of the line happens to be.
      const target = stations[group.stop].network.slots[0];
      const costOf = (v) => {
        const route = network.route(fromCell, target, v);
        // The last few meters run through the line itself, which is crowded whichever way people come.
        let packed = 0;
        const { crowdCells, distances, length } = route;
        for (let k = 0; k < crowdCells.length && distances[k] < length - 4; k++) packed += crowd.densityAt(crowdCells[k]);
        return { cost: length + 2 * packed, packed };
      };
      // Only look for another way when the usual route is crowded: about one person per square meter over a
      // couple of meters of it.
      const usual = costOf(group.variant);
      let best = group.variant;
      let bestCost = usual.cost;
      if (usual.packed > 2) {
        for (let v = 0; v < ROUTE_VARIANTS; v++) {
          if (v === group.variant) continue;
          const { cost } = costOf(v);
          if (cost < bestCost) [best, bestCost] = [v, cost];
        }
      }
      group.variant = best;
    }
    walkToStation(group, fromCell, start);
  }

  function walkToStation(group, fromCell, start) {
    setState(group.members, 'walking');
    let route = null;
    if (network) {
      const { line, network: place } = stations[group.stop];
      const slot = Math.min(line.length, place.slots.length - 1);
      route = network.route(fromCell, place.slots[slot], group.variant);
    }
    startWalk(group, route, start, group.pauses[group.stop]);
    if (!walking.includes(group)) walking.push(group);
  }

  function gone(members, at) {
    for (const p of members) {
      p.state = 'gone';
      p.leftAt = at;
    }
  }

  function leave(group, fromCell, start) {
    if (!network) return gone(group.members, start);
    setState(group.members, 'leaving');
    const routes = network.exits.map((exit) => network.route(fromCell, exit, group.variant));
    startWalk(
      group,
      routes.reduce((a, b) => (b.length < a.length ? b : a)),
      start,
    );
    if (!walking.includes(group)) walking.push(group);
  }

  /**
   * Of several places that do the same job, the one that should take least
   * time: the expected wait in its line plus the walk there. Ties go to the first listed.
   */
  function choosePlace(options, fromCell, group) {
    if (options.length === 1) return options[0];
    const from = network && network.point(fromCell);
    let best = options[0];
    let bestTime = Infinity;
    for (const i of options) {
      const station = stations[i];
      let time = station.closesAt !== null ? 0 : (station.line.length * station.seconds) / station.freeAt.length;
      if (from) {
        const [x, y] = network.point(station.network.front);
        time += Math.hypot(x - from[0], y - from[1]) / group.speed;
      }
      if (time < bestTime) [best, bestTime] = [i, time];
    }
    return best;
  }

  /** Go to the next chosen place, or home. */
  function moveOn(group, fromCell, start) {
    if (++group.visited === group.visits.length) return leave(group, fromCell, start);
    group.stop = choosePlace(group.visits[group.visited].options, fromCell, group);
    return walkToStation(group, fromCell, start);
  }

  function arrive(group) {
    if (life) return life.arrive(group);
    if (!group.visits.length) {
      // Nothing planned: they come in, look around and go.
      for (const person of group.members) person.finishedAt = group.arrival;
      leave(group, group.door, group.arrival);
      return;
    }
    group.stop = choosePlace(group.visits[0].options, group.door, group);
    walkToStation(group, group.door, group.arrival);
  }

  /** The cell a group is standing on in a line. */
  function lineCell(station, index) {
    const slots = station.network?.slots;
    return slots?.[Math.min(index, slots.length - 1)];
  }

  function joinLine(group) {
    if (life) return life.atPlace(group);
    const station = stations[group.stop];
    const { line } = station;
    if (station.closesAt !== null) return attend(station, group);
    if (impatient && line.length && group.skipsLongLine[group.stop]) {
      const turns = station.together ? line.filter((p) => p.place === 0).length : line.length;
      if ((turns * station.seconds) / station.freeAt.length > group.patience[group.stop]) {
        group.gaveUp = true;
        station.balked++;
        moveOn(group, lineCell(station, line.length), group.clock);
        return;
      }
    }
    enterLine(group);
  }

  function enterLine(group) {
    const station = stations[group.stop];
    const { line } = station;
    group.joined = group.clock;
    group.called = false;
    group.unserved = group.members.length;
    for (const person of group.members) {
      person.state = 'waiting';
      person.linePosition = station.network ? Math.min(line.length, station.network.slots.length - 1) : 0;
      line.push(person);
    }
  }

  /** Join the audience of a scheduled place, or move on if it has already ended. */
  function attend(station, group) {
    const at = group.clock;
    if (at >= station.closesAt) {
      station.missed += group.members.length;
      // Missing an optional session is fine; missing one everyone in the group meant to attend is not.
      if (group.visits[group.visited]?.required) group.missedRequired = true;
      moveOn(group, station.network?.front, at);
      return;
    }
    group.unserved = group.members.length;
    for (const person of group.members) {
      person.state = 'served';
      person.server = station.inside++;
      person.atPlaces += station.closesAt - at; // including any time before it starts
      person.timeAt.talks += station.closesAt - at;
    }
    station.attended += group.members.length;
    station.peakInside = Math.max(station.peakInside, station.inside);
    serving.push({ group, members: group.members, until: station.closesAt, station });
  }

  /** Give up while still waiting. Once one member is being served, the whole group stays. */
  function quitLine(station, group, index) {
    const moment = group.joined + group.patience[group.stop];
    group.gaveUp = true;
    for (const person of group.members) {
      person.waited += moment - group.joined;
      station.waits.push(moment - group.joined);
    }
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
      station.lastStart = start;
      // A whole group takes one turn: everyone of it standing together at the front.
      let count = 1;
      if (station.together) while (count < line.length && line[count].group === group) count++;
      const members = line.splice(0, count);
      life?.called(group, station, start);
      const until = start + members[0].service[group.stop];
      const staffed = station.kind === 'staffed';
      for (const person of members) {
        person.waited += start - group.joined;
        if (staffed) person.inService += until - start;
        else {
          person.atPlaces += until - start;
          person.timeAt[USE[station.category] ?? 'booths'] += until - start;
        }
        station.waits.push(start - group.joined);
        station.served++;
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
    for (const { group, members, until, station } of due) {
      if (station) station.inside -= members.length;
      const last = group.visited === group.visits.length - 1;
      for (const person of members) {
        person.state = 'gathering';
        if (!life && last && !group.gaveUp && !group.missedRequired) person.finishedAt = until;
      }
      group.unserved -= members.length;
      if (group.unserved === 0) {
        if (life) life.afterService(group, stations[group.stop].network?.front, until);
        else moveOn(group, stations[group.stop].network?.front, until + (network ? group.gather[group.stop] : 0));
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
      if (group.route?.slow) share *= groundShare(group, SLOW_FLOOR.speed);
      if (advance(group, time, share)) arrivals.push(group);
      else {
        walking.push(group);
        life?.walked(group);
      }
    }
    arrivals.sort((a, b) => a.clock - b.clock || a.id - b.id);
    for (const group of arrivals) {
      crowd?.move(group, -1);
      if (group.members[0].state === 'leaving') gone(group.members, group.clock);
      else joinLine(group);
    }
  }

  /** The moves Lifelike visitors may make. */
  const life = settings.lifelike
    ? createLifelike({
        settings,
        values,
        stations,
        network,
        end,
        now: () => time,
        walkTo,
        leave,
        enterLine,
        attend,
        takeOut(station, group) {
          const index = station.line.findIndex((p) => p.group === group);
          const waited = time - group.joined;
          removeWhere(station.line, (p) => p.group === group);
          for (const person of group.members) {
            person.waited += waited;
            station.waits.push(waited);
          }
          return index;
        },
        /** Step aside to a quiet spot nearby and stay there until `seconds` have passed. Returns that spot's cell. */
        /** Stand aside at a quiet spot near `cell`; `turn` picks a different spot each time. */
        wait(group, cell, at, seconds, turn = 0) {
          setState(group.members, 'walking');
          // Without walking there is no route, so stand on a spot that goes nowhere.
          if (!network) {
            startWalk(group, { length: 0, points: [[0, 0]], distances: [0], crowdCells: [-1] }, at, { at: 0, seconds });
            if (!walking.includes(group)) walking.push(group);
            return cell;
          }
          const spot = network.quietSpot(cell, group.id + 7 * turn);
          const route = network.route(cell, spot);
          startWalk(group, route, at, { at: 1, seconds: Math.max(0, seconds - route.length / group.speed) });
          if (!walking.includes(group)) walking.push(group);
          return spot;
        },
        pauseFirst(group, seconds) {
          group.pause = { at: 0, seconds };
          group.pauseLeft = seconds;
        },
        glance(group, seconds) {
          if (!group.route?.length || (group.pause && group.pauseLeft > 0)) return;
          group.pause = { at: Math.min(1, (group.distance + 0.3) / group.route.length), seconds };
          group.pauseLeft = seconds;
        },
        leaveSession(station, group, at) {
          serving = serving.filter((turn) => turn.group !== group);
          station.inside -= group.members.length;
          for (const person of group.members) {
            person.atPlaces -= station.closesAt - at;
            person.timeAt.talks -= station.closesAt - at;
            person.state = 'gathering';
          }
          group.unserved = 0;
        },
        /** Part of a group leaves its line for a while; the rest keep the place. */
        makeParty(group, members) {
          const station = stations[group.stop];
          removeWhere(station.line, (p) => members.includes(p));
          const party = {
            id: group.id,
            isParty: true,
            parent: group,
            members,
            arrival: group.arrival,
            visitorGroup: group.visitorGroup,
            variant: group.variant,
            speed: Math.min(...members.map((p) => p.speed)),
            visits: [],
            pauses: [],
            gather: [],
            patience: stations.map(() => Infinity),
            stop: group.stop,
            route: null,
            distance: 0,
            segment: 0,
            clock: time,
            pause: null,
            pauseLeft: 0,
            crowdCell: -1,
            joined: 0,
            called: false,
            unserved: 0,
            gaveUp: false,
            missedRequired: false,
          };
          members.forEach((person, place) => {
            person.homeGroup = group;
            person.homePlace = person.place;
            person.group = party;
            person.place = place;
          });
          return party;
        },
        /** The party is back: its members rejoin their group, next to whoever kept the place. */
        rejoin(party) {
          const group = party.parent;
          const station = stations[group.stop];
          for (const person of party.members) {
            person.group = group;
            person.place = person.homePlace;
            person.homeGroup = undefined;
            person.state = 'waiting';
          }
          crowd?.move(party, -1);
          let at = -1;
          station.line.forEach((p, i) => p.group === group && (at = i));
          // If the one keeping the place has already been called, the others go straight to the front.
          const index = at >= 0 ? at + 1 : 0;
          for (const person of party.members) person.linePosition = station.network ? Math.min(index, station.network.slots.length - 1) : 0;
          station.line.splice(index, 0, ...party.members);
        },
      })
    : null;

  function step() {
    if (time >= end) return false;
    time = Math.min(end, time + TIME_STEP);
    while (arrived < groups.length && groups[arrived].arrival <= time) {
      arrive(groups[arrived++]);
    }
    life?.tick(time);
    finishTurns();
    walk();
    for (const station of stations) {
      serveLine(station);
      life?.review(station);
      station.peakLine = Math.max(station.peakLine, station.line.length);
      if (!crowd) continue;
      const { slots } = station.network;
      const standing = Math.min(station.line.length, slots.length);
      while (station.standing < standing) crowd.stand(network.point(slots[station.standing++]), 1);
      while (station.standing > standing) crowd.stand(network.point(slots[--station.standing]), -1);
    }
    drawn?.update(TIME_STEP);
    if (heat && time % HEAT_SECONDS === 0) heat.record(time);
    if (timeline && (time % TIMELINE_SECONDS === 0 || time >= end)) timeline.record(time);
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
    /**
     * Run forward to `target` seconds without working out every position on
     * the way, taking at most `maxSteps` steps so a caller can spread a long
     * jump over several frames. Returns true once the target (or the end) is
     * reached. Gives exactly the same results as stepping one at a time.
     */
    runTo(target, maxSteps = Infinity) {
      const goal = Math.min(target, end);
      const paused = drawn;
      drawn = null;
      for (let n = 0; time < goal && n < maxSteps; n++) step();
      drawn = paused;
      // Put everyone where they now are, so a long jump can be watched as it goes.
      drawn?.settle();
      return time >= goal;
    },
    /** Run to the end without working out every position on the way. */
    skipToEnd() {
      simulation.runTo(end);
    },
    summary: () => summarize(people, time, end, stations, settings.visitorGroups?.length ?? 1, life?.report(people)),
  };
  let drawn = bodies && network ? createBodies(simulation) : null;
  // Crowding is measured only for watching. It reads the simulation and changes no result.
  const heat = measureHeat && network ? createHeat(simulation) : null;
  simulation.heat = heat;
  const timeline = keepTimeline ? createTimeline(simulation, settings.visitorGroups?.length ?? 1) : null;
  simulation.timeline = timeline;
  return simulation;
}

/** Take matching items out of a list in place, keeping the order of the rest. */
function removeWhere(list, matches) {
  let kept = 0;
  for (const item of list) if (!matches(item)) list[kept++] = item;
  list.length = kept;
}

export function runSimulation(settings, options) {
  const simulation = createSimulation(settings, options);
  while (simulation.step());
  return simulation.summary();
}
