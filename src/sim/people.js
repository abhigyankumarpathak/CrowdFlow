import { arrivals } from './arrivals';
import { normal, variation } from './rng';
import { chooseStations } from './settings';
import { ROUTE_VARIANTS } from './venue';

/**
 * What makes people different from each other. These are assumptions, not
 * measurements. Staff are not varied, so a station serves at the average speed
 * the organizer enters.
 */
export const HUMAN = {
  speed: { mean: 1.3, spread: 0.2, min: 0.8, max: 1.8 }, // meters per second
  pauseChance: 0.15, // on the walk to each station
  pauseSeconds: 8, // average
  standOffset: 0.1, // meters away from the exact spot, at most, in each direction
};

/** Everyone who comes. Uses only the seed's numbers, never the staffing, so plans can be compared fairly. */
export function createPeople(settings, random, { network, fixedService }) {
  const groups = new Map();
  return arrivals(settings, random).map(({ time, group }, id) => {
    // People who come together share a doorway, a pace, a route and pauses.
    if (!groups.has(group)) groups.set(group, createGroup(settings, random, network));
    const visits = chooseStations(settings.stations, random);
    return {
      ...groups.get(group),
      id,
      group,
      arrival: time,
      service: settings.stations.map((s) => s.serviceSeconds * (fixedService ? 1 : variation(random))),
      offset: [0, 1].map(() => (2 * random() - 1) * HUMAN.standOffset),
      sway: random() * 2 * Math.PI,
      visits, // stations this person chose, in order
      visited: 0,
      stop: visits[0], // the station they are at or heading to
      state: 'coming',
      from: 0, // when the current walk or service began
      until: time, // when it ends
      route: null,
      pause: null, // the pause on the current walk
      joined: 0,
      linePosition: 0,
      server: 0,
      waited: 0,
      finishedAt: null,
    };
  });
}

function createGroup(settings, random, network) {
  const { mean, spread, min, max } = HUMAN.speed;
  return {
    door: network ? network.entrances[Math.floor(random() * network.entrances.length)] : 0,
    variant: Math.floor(random() * ROUTE_VARIANTS),
    speed: Math.max(min, Math.min(max, mean + spread * normal(random))),
    pauses: settings.stations.map(() =>
      random() < HUMAN.pauseChance
        ? { at: 0.2 + 0.6 * random(), seconds: HUMAN.pauseSeconds * variation(random) }
        : null,
    ),
  };
}

/** Seconds the current walk takes, with any pause. */
export function walkSeconds({ route, speed, pause }) {
  return route.length / speed + (pause?.seconds ?? 0);
}

/** Meters covered on the current walk at a moment in time. */
export function walkedDistance({ route, speed, pause, from }, time) {
  const walked = (time - from) * speed;
  if (!pause) return walked;
  const stop = pause.at * route.length;
  return walked <= stop ? walked : Math.max(stop, walked - pause.seconds * speed);
}
