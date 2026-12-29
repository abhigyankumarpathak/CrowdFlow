import { arrivalTimes } from './arrivals';
import { createRandom, variation } from './rng';
import { summarize } from './results';
import { CELL } from './venue';

/** Fixed time step in seconds. Playback speed never changes it. */
export const TIME_STEP = 0.5;
export const WALKING_SPEED = 1.3; // meters per second

/**
 * Attendees arrive, visit every station in order and leave.
 *
 * Each person's arrival time, doorway and service times come from the seed
 * alone, so two staffing plans with the same seed face the same crowd.
 *
 * `network` comes from buildVenue. Leave it out to turn walking off.
 */
export function createSimulation(settings, { seed, network = null, fixedService = false, trackLines = false }) {
  const random = createRandom(seed);
  const times = arrivalTimes(settings, random);
  const people = times.map((arrival, id) => ({
    id,
    arrival,
    door: network ? network.entrances[Math.floor(random() * network.entrances.length)] : 0,
    service: settings.stations.map((s) => s.serviceSeconds * (fixedService ? 1 : variation(random))),
    stop: 0,
    state: 'coming',
    from: 0, // when the current walk or service began
    until: arrival, // when it ends
    route: null,
    joined: 0,
    linePosition: 0,
    server: 0,
    waited: 0,
    finishedAt: null,
  }));
  const stations = settings.stations.map((s, i) => ({
    line: [],
    freeAt: new Array(s.staff).fill(0),
    peakLine: 0,
    network: network?.lines[i],
  }));

  const end = settings.durationMinutes * 60;
  let time = 0;
  let arrived = 0;
  let walking = [];
  let serving = [];
  let leaving = [];

  function walkToStation(person, fromCell, start) {
    person.state = 'walking';
    person.from = start;
    person.until = start;
    if (!network) return walking.push(person);
    const { slots } = stations[person.stop].network;
    const slot = Math.min(stations[person.stop].line.length, slots.length - 1);
    person.linePosition = slot;
    person.route = network.route(fromCell, slots[slot]);
    person.until = start + person.route.length / WALKING_SPEED;
    return walking.push(person);
  }

  function finish(person) {
    person.finishedAt = person.until;
    person.state = 'leaving';
    person.from = person.until;
    if (!network) {
      person.state = 'gone';
      return;
    }
    const start = stations[person.stop].network.front;
    person.route = network.exits
      .map((exit) => network.route(start, exit))
      .reduce((a, b) => (b.length < a.length ? b : a));
    person.until = person.from + person.route.length / WALKING_SPEED;
    leaving.push(person);
  }

  /** Remove everyone whose current activity has ended, in the order it ended. */
  function takeDue(list) {
    let due = null;
    for (const p of list) if (p.until <= time) (due ??= []).push(p);
    if (!due) return [list, []];
    due.sort((a, b) => a.until - b.until || a.id - b.id);
    return [list.filter((p) => p.until > time), due];
  }

  function step() {
    if (time >= end) return false;
    time = Math.min(end, time + TIME_STEP);
    let due;

    while (arrived < people.length && people[arrived].arrival <= time) {
      const person = people[arrived++];
      walkToStation(person, person.door, person.arrival);
    }

    [serving, due] = takeDue(serving);
    for (const person of due) {
      if (person.stop === stations.length - 1) finish(person);
      else {
        const cell = stations[person.stop].network?.front;
        person.stop++;
        walkToStation(person, cell, person.until);
      }
    }

    [walking, due] = takeDue(walking);
    for (const person of due) {
      person.state = 'waiting';
      person.joined = person.until;
      stations[person.stop].line.push(person);
    }

    [leaving, due] = takeDue(leaving);
    for (const person of due) person.state = 'gone';

    for (const station of stations) {
      const { line, freeAt } = station;
      while (line.length) {
        let server = 0;
        for (let i = 1; i < freeAt.length; i++) if (freeAt[i] < freeAt[server]) server = i;
        // Exact times, so results do not depend on the size of the time step.
        const start = Math.max(freeAt[server], line[0].joined);
        if (start > time) break;
        const person = line.shift();
        person.waited += start - person.joined;
        person.state = 'served';
        person.server = server;
        person.from = start;
        person.until = start + person.service[person.stop];
        freeAt[server] = person.until;
        serving.push(person);
      }
      station.peakLine = Math.max(station.peakLine, line.length);
      if (trackLines) {
        const reach = (TIME_STEP * WALKING_SPEED) / CELL;
        const last = station.network ? station.network.slots.length - 1 : Infinity;
        line.forEach((person, i) => {
          const gap = Math.min(i, last) - person.linePosition;
          person.linePosition += Math.max(-reach, Math.min(reach, gap));
        });
      }
    }
    return time < end;
  }

  return {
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
    summary: () => summarize(people, stations, time, end),
  };
}

export function runSimulation(settings, options) {
  const simulation = createSimulation(settings, options);
  while (simulation.step());
  return simulation.summary();
}
