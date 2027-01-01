import { forNearby } from './venue';

const STANDING_WEIGHT = 0.5; // people in line stand aside, so they slow walkers less
const FREE_DENSITY = 0.5; // people per square meter below which nobody slows down
export const JAM_DENSITY = 5.4; // where walking all but stops
const SLOWEST = 0.15; // share of normal speed that people can always manage

/**
 * Share of normal walking speed at a crowd density in people per square meter.
 * The curve is Weidmann's widely used speed and density relation (1993).
 */
export function crowdSpeed(density) {
  if (density <= FREE_DENSITY) return 1;
  const share = (d) => 1 - Math.exp(-1.913 * (1 / d - 1 / JAM_DENSITY));
  return Math.max(SLOWEST, density >= JAM_DENSITY ? 0 : share(density) / share(FREE_DENSITY));
}

/** How many people are near each part of the venue, kept up to date as they move. */
export function createCrowd({ width, height, area, cellAt }) {
  const nearby = new Float64Array(width * height);
  const add = (cell, change) => forNearby(cell, width, height, (near) => (nearby[near] += change));
  return {
    stand: (point, change) => add(cellAt(...point), change * STANDING_WEIGHT),
    /** Record the square a walking group is in, or -1 to take it away. */
    move(group, cell) {
      if (cell === group.crowdCell) return;
      if (group.crowdCell >= 0) add(group.crowdCell, -group.members.length);
      if (cell >= 0) add(cell, group.members.length);
      group.crowdCell = cell;
    },
    /** People per square meter around a square, for choosing quieter routes. */
    densityAt: (cell) => (cell >= 0 ? nearby[cell] / area[cell] : 0),
    /** People per square meter around a walking group, leaving out the group itself. */
    density: (group) => (nearby[group.crowdCell] - group.members.length) / area[group.crowdCell],
  };
}

/** Send a group along a route from a moment in time. */
export function startWalk(group, route, start, pause = null) {
  Object.assign(group, { route, distance: 0, segment: 0, clock: start, pause, pauseLeft: pause?.seconds ?? 0 });
}

/** Walk until `time` and return whether the group has arrived. `clock` then holds the exact moment. */
export function advance(group, time, speedShare) {
  const { route, pause } = group;
  if (!route) return true;
  const speed = group.speed * speedShare;
  while (group.clock < time) {
    const stop = pause && group.pauseLeft > 0 ? pause.at * route.length : route.length;
    if (group.distance >= stop) {
      if (group.pauseLeft <= 0) return true;
      const rest = Math.min(group.pauseLeft, time - group.clock);
      group.pauseLeft -= rest;
      group.clock += rest;
      continue;
    }
    const needed = (stop - group.distance) / speed;
    if (group.clock + needed <= time) {
      group.distance = stop;
      group.clock += needed;
    } else {
      group.distance += speed * (time - group.clock);
      group.clock = time;
    }
  }
  return group.distance >= route.length && group.pauseLeft <= 0;
}

function findSegment(group) {
  const { points, distances } = group.route;
  while (group.segment < points.length - 2 && distances[group.segment + 1] <= group.distance) group.segment++;
}

/** The share of normal speed the ground allows where a walking group is: slower on slow floors. */
export function groundShare(group, slowShare) {
  if (!group.route?.slow) return 1;
  findSegment(group);
  return group.route.slow[group.segment] ? slowShare : 1;
}

/** The crowding square a walking group is in. */
export function crowdCell(group) {
  findSegment(group);
  return group.route.crowdCells[group.segment];
}

/** Where a group is on its route, and the direction it is heading. */
export function routePlace(group) {
  const { points, distances, length } = group.route;
  if (points.length === 1) return { point: points[0], heading: [0, 0] };
  const distance = Math.min(group.distance, length);
  findSegment(group);
  const [a, b] = [points[group.segment], points[group.segment + 1]];
  const step = distances[group.segment + 1] - distances[group.segment];
  const share = (distance - distances[group.segment]) / step;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return { point: [a[0] + dx * share, a[1] + dy * share], heading: [dx / step, dy / step] };
}
