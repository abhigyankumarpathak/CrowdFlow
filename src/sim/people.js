import { arrivals } from './arrivals';
import { CROWDS } from './behavior';
import { drawLife } from './lifelike';
import { normal, variation } from './rng';
import { choosePath } from './settings';
import { ROUTE_VARIANTS } from './venue';

/**
 * What makes people different from each other. These are assumptions, not
 * measurements. Staff are not varied, so a station serves at the average speed
 * the organizer enters.
 */
export const HUMAN = {
  // Walking speed in meters per second. Groups go at the pace of their slowest member.
  kinds: {
    adult: { speed: 1.35, size: 1 },
    child: { speed: 1.15, size: 0.72 },
    older: { speed: 1.0, size: 0.96 },
  },
  speedSpread: 0.15,
  minSpeed: 0.7,
  maxSpeed: 1.8,
  olderChance: 0.13, // of adults
  childChance: 0.4, // of everyone in a group after its first member
  pauseChance: 0.15, // on the walk to each station
  pauseSeconds: 8, // average
  gatherSeconds: [1, 3], // between being served and walking off
  skipChance: 0.5, // of passing by a line that looks longer than they would wait
};

/**
 * Everyone who comes, in groups of one to four that stay together. Uses only the
 * seed's numbers, never the staffing, so plans can be compared fairly.
 */
export function createGroups(settings, random, { network, fixedService, seed = 0, values = null }) {
  let nextId = 0;
  const each = (make) => settings.stations.map(make);
  // Lifelike visitors may come from a ready-made crowd, with its own group sizes and ages.
  const crowd = settings.lifelike ? CROWDS[settings.crowd] ?? CROWDS.mixed : null;
  const childChance = crowd ? crowd.childChance : HUMAN.childChance;
  const olderChance = crowd ? crowd.olderChance : HUMAN.olderChance;
  const groups = arrivals(settings, random, crowd?.sizes).map(({ time, size }, id) => {
    // The order of these draws is fixed, so plans from the prototype get the same crowd.
    const door = network ? network.entrances[Math.floor(random() * network.entrances.length)] : 0;
    const variant = Math.floor(random() * ROUTE_VARIANTS);
    const path = choosePath(settings, random);
    const group = {
      id,
      arrival: time,
      door,
      variant,
      visitorGroup: path.visitorGroup,
      visits: path.stops, // stops they plan to make, in order; each lists places that do the same job
      pauses: each(() =>
        random() < HUMAN.pauseChance
          ? { at: 0.2 + 0.6 * random(), seconds: HUMAN.pauseSeconds * variation(random) }
          : null,
      ),
      gather: each(() => HUMAN.gatherSeconds[0] + random() * (HUMAN.gatherSeconds[1] - HUMAN.gatherSeconds[0])),
      patience: each(() => variation(random) * (settings.patienceMinutes ?? Infinity) * 60),
      skipsLongLine: each(() => random() < HUMAN.skipChance),
      visited: 0,
      route: null,
      distance: 0, // meters covered on the current walk
      segment: 0, // part of the route they are on
      clock: time, // how far through time their walk has been worked out
      pause: null,
      pauseLeft: 0,
      crowdCell: -1,
      joined: 0,
      called: false, // whether any member has reached the front of the current line
      unserved: 0, // members still to be served at this station
      gaveUp: false,
      missedRequired: false, // reached a session everyone in the group meant to attend after it ended
    };
    group.stop = group.visits[0]?.options[0] ?? 0; // the place they are at or heading to
    group.members = Array.from({ length: size }, (_, place) => {
      const kind =
        place > 0 && random() < childChance ? 'child' : random() < olderChance ? 'older' : 'adult';
      const speed = HUMAN.kinds[kind].speed + HUMAN.speedSpread * normal(random);
      return {
        id: nextId++,
        group,
        place,
        kind,
        speed: Math.max(HUMAN.minSpeed, Math.min(HUMAN.maxSpeed, speed)),
        service: each((s) => s.serviceSeconds * (fixedService ? 1 : variation(random))),
        look: random(), // hair, spacing in line and small differences in where they stand
        state: 'coming',
        linePosition: 0,
        shuffling: false,
        server: 0,
        waited: 0, // seconds in lines before service started
        inService: 0, // seconds being served by staff
        atPlaces: 0, // seconds at places without staff: using them, staying or waiting for a session
        timeAt: { booths: 0, resting: 0, talks: 0, comfort: 0 }, // the same time, by what it was for
        leftAt: null,
        finishedAt: null,
      };
    });
    group.speed = Math.min(...group.members.map((p) => p.speed));
    return group;
  });
  // Everything lifelike comes from each group's own stream, after all the shared draws.
  if (crowd) for (const group of groups) drawLife(group, settings, values, crowd, seed);
  return groups;
}
