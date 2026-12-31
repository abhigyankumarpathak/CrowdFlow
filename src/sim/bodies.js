import { HUMAN } from './people';
import { CELL } from './venue';
import { routePlace } from './walking';

const PERSONAL_SPACE = 0.44; // meters between the middles of two adults
const STEP_SECONDS = 0.5;
const CATCH_UP = 1.7; // how much faster than normal someone walks to rejoin their place
const TOO_FAR = 2.5; // meters behind before someone is put straight back in place
/** Places people use from inside rather than from the front. */
const INSIDE = new Set(['seating', 'activity', 'restroom']);

/** Side and back positions, in meters, for the members of a walking group. */
const FORMATIONS = [
  [[0, 0]],
  [[-0.28, 0], [0.28, 0]],
  [[-0.28, 0], [0.28, 0], [0, -0.55]],
  [[-0.28, 0], [0.28, 0], [-0.28, -0.6], [0.28, -0.6]],
];

/**
 * Where each person stands and which way they face, for drawing. Follows the
 * simulation and never changes it: people keep some space, step around each
 * other, turn gradually and shuffle forward in line one after another.
 */
export function createBodies(simulation) {
  const { network, stations } = simulation;
  const { grid } = network;
  let firstInside = 0;

  const isOpen = (x, y) => {
    const c = Math.floor(x / CELL);
    const r = Math.floor(y / CELL);
    return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && !grid.blocked[r * grid.cols + c];
  };

  function linePoint(slots, position) {
    const low = Math.min(slots.length - 1, Math.max(0, Math.floor(position)));
    const high = Math.min(slots.length - 1, low + 1);
    const [a, b] = [network.point(slots[low]), network.point(slots[high])];
    const share = Math.min(1, Math.max(0, position - low));
    return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
  }

  /** Each person moves up only once the person ahead has, so a line closes up in a ripple. */
  function shuffleLine({ line, network: { slots } }) {
    let ahead = null;
    line.forEach((person, i) => {
      if (i >= slots.length) return;
      const together = ahead && ahead.group === person.group;
      const gap = together ? 0.85 : 1 + 0.3 * (person.look - 0.5);
      const place = ahead ? Math.min(slots.length - 1, ahead.linePosition + gap) : 0;
      const behind = person.linePosition - place;
      if (behind > 0.35 + 0.5 * person.look) person.shuffling = true;
      if (person.shuffling) {
        person.linePosition -= Math.min(Math.max(0, behind), (person.speed * STEP_SECONDS) / CELL);
        if (person.linePosition - place < 0.05) person.shuffling = false;
      } else if (behind < 0) person.linePosition = place;
      ahead = person;
    });
  }

  /** Where someone wants to be, which way they want to face, and whether they give way. */
  function goalOf(person, index) {
    const { group } = person;
    const station = stations[group.stop];
    const { front, out, sideLength, slots } = station.network;
    const wobble = [(person.look - 0.5) * 0.2, (((person.look * 7) % 1) - 0.5) * 0.2];
    if (person.state === 'walking' || person.state === 'leaving') {
      const { point, heading } = routePlace(group);
      const [side, back] = FORMATIONS[group.members.length - 1][person.place];
      return {
        x: point[0] - heading[1] * side + heading[0] * back,
        y: point[1] + heading[0] * side + heading[1] * back,
        face: heading,
        moving: true,
      };
    }
    if (person.state === 'waiting') {
      const [x, y] = linePoint(slots, person.linePosition);
      const next = index === 0 ? network.point(front) : linePoint(slots, person.linePosition - 1);
      return { x: x + wobble[0], y: y + wobble[1], face: [next[0] - x, next[1] - y], moving: false };
    }
    const [fx, fy] = network.point(front);
    const along = [Math.abs(out[1]), Math.abs(out[0])];
    if (person.state === 'served' && station.kind !== 'staffed') {
      const spot = placeSpot(station, person.server, person.look);
      if (spot) return spot;
    }
    const count = station.freeAt.length;
    let shift = (person.server - (count - 1) / 2) * Math.min(0.7, sideLength / count);
    let away = 0;
    if (station.together || person.state === 'gathering') {
      shift += (person.place % 2) * 0.4;
      away = Math.floor(person.place / 2) * 0.4;
    }
    // People waiting for the rest of their group stand past the end of the station.
    if (person.state === 'gathering' && group.unserved > 0) shift = sideLength / 2 + 0.5 + person.place * 0.3;
    return {
      x: fx + along[0] * shift + out[0] * away + wobble[0] * 0.5,
      y: fy + along[1] * shift + out[1] * away + wobble[1] * 0.5,
      face: [-out[0], -out[1]],
      moving: false,
    };
  }

  /**
   * Where someone stands at a place without staff. Areas such as seating are
   * used from inside; at a stage the audience stands in rows in front of it.
   */
  function placeSpot(station, index, look) {
    const { front, out, sideLength, object } = station.network;
    const jitter = (look - 0.5) * 0.16;
    if (INSIDE.has(station.category)) {
      const columns = Math.max(1, Math.floor((object.w - 0.3) / 0.6));
      const rows = Math.max(1, Math.floor((object.h - 0.3) / 0.6));
      const n = index % (columns * rows);
      const x = object.x + (object.w - (columns - 1) * 0.6) / 2 + (n % columns) * 0.6 + jitter;
      const y = object.y + (object.h - (rows - 1) * 0.6) / 2 + Math.floor(n / columns) * 0.6 - jitter;
      const toward = network.point(front);
      return { x, y, face: [toward[0] - x, toward[1] - y], moving: false, inside: true };
    }
    if (station.freeAt.length <= 4 && station.kind !== 'scheduled') return null;
    const [fx, fy] = network.point(front);
    const along = [Math.abs(out[1]), Math.abs(out[0])];
    const columns = Math.max(2, Math.floor((sideLength + 1) / 0.55));
    const row = Math.floor(index / columns) % 12;
    const shift = ((index % columns) - (columns - 1) / 2) * 0.55 + (row % 2) * 0.27;
    const away = 0.4 + row * 0.55;
    return {
      x: fx + along[0] * shift + out[0] * away + jitter,
      y: fy + along[1] * shift + out[1] * away,
      face: [-out[0], -out[1]],
      moving: false,
    };
  }

  function collect(place) {
    const { people } = simulation;
    while (firstInside < people.length && people[firstInside].state === 'gone') people[firstInside++].body = null;
    const goals = [];
    const indexes = new Map();
    for (const { line, network: { slots } } of stations) {
      for (let i = 0; i < line.length; i++) indexes.set(line[i], i < slots.length ? i : -1);
    }
    for (let i = firstInside; i < people.length && people[i].state !== 'coming'; i++) {
      const person = people[i];
      const index = indexes.get(person) ?? 0;
      if (person.state === 'gone' || index < 0) {
        person.body = null;
        continue;
      }
      const goal = goalOf(person, index);
      goals.push({ person, goal });
      if (person.body && !place) continue;
      const angle = Math.atan2(goal.face[1], goal.face[0]);
      person.body = { x: goal.x, y: goal.y, angle, fromX: goal.x, fromY: goal.y, fromAngle: angle };
    }
    return goals;
  }

  function keepApart(goals) {
    const squares = new Map();
    const key = (x, y) => Math.floor(y / CELL) * 1000 + Math.floor(x / CELL);
    for (const entry of goals) {
      const { body } = entry.person;
      const k = key(body.x, body.y);
      if (squares.has(k)) squares.get(k).push(entry);
      else squares.set(k, [entry]);
      entry.push = [0, 0];
    }
    for (const a of goals) {
      const { body, kind, id } = a.person;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (const b of squares.get(key(body.x + dx * CELL, body.y + dy * CELL)) ?? []) {
            if (a === b) continue;
            const space = (PERSONAL_SPACE * (HUMAN.kinds[kind].size + HUMAN.kinds[b.person.kind].size)) / 2;
            let x = body.x - b.person.body.x;
            let y = body.y - b.person.body.y;
            let distance = Math.hypot(x, y);
            if (distance >= space) continue;
            if (distance < 0.01) [x, y, distance] = [Math.cos(id), Math.sin(id), 1];
            // Walkers go around people who are standing, not the other way round.
            const yields = a.goal.moving === b.goal.moving ? 0.5 : a.goal.moving ? 0.9 : 0.1;
            const overlap = distance === 1 ? space : space - distance;
            a.push[0] += (x / distance) * overlap * yields;
            a.push[1] += (y / distance) * overlap * yields;
          }
        }
      }
    }
    for (const { person, push, goal } of goals) {
      if (goal.inside) continue;
      const size = Math.hypot(...push);
      const share = size > 0.3 ? 0.3 / size : 1;
      moveBody(person.body, push[0] * share, push[1] * share);
    }
  }

  /** Move without entering an obstacle, sliding along it if needed. */
  function moveBody(body, dx, dy) {
    if (isOpen(body.x + dx, body.y + dy) || !isOpen(body.x, body.y)) {
      body.x += dx;
      body.y += dy;
    } else if (isOpen(body.x + dx, body.y)) body.x += dx;
    else if (isOpen(body.x, body.y + dy)) body.y += dy;
  }

  function turn(body, { face, moving }) {
    const dx = body.x - body.fromX;
    const dy = body.y - body.fromY;
    const walked = Math.hypot(dx, dy) > (moving ? 0.1 : 0.25);
    const [fx, fy] = walked ? [dx, dy] : face;
    if (!fx && !fy) return;
    const difference = Math.atan2(fy, fx) - body.angle;
    body.angle += Math.atan2(Math.sin(difference), Math.cos(difference)) * 0.6;
  }

  return {
    update(seconds) {
      for (const station of stations) shuffleLine(station);
      const goals = collect(false);
      for (const { person, goal } of goals) {
        const { body } = person;
        [body.fromX, body.fromY, body.fromAngle] = [body.x, body.y, body.angle];
        const dx = goal.x - body.x;
        const dy = goal.y - body.y;
        const distance = Math.hypot(dx, dy);
        if (distance > TOO_FAR) {
          [body.x, body.y] = [goal.x, goal.y];
          continue;
        }
        // Covering only part of a gap each step makes people start and stop gently.
        const share = Math.min(0.6, (person.speed * CATCH_UP * seconds) / Math.max(distance, 1e-6));
        if (goal.inside) {
          body.x += dx * share;
          body.y += dy * share;
        } else moveBody(body, dx * share, dy * share);
      }
      keepApart(goals);
      for (const { person, goal } of goals) turn(person.body, goal);
    },
    /** Put everyone straight in place, after skipping ahead. */
    settle() {
      for (const { line, network: { slots } } of stations) {
        line.forEach((person, i) => (person.linePosition = Math.min(i, slots.length - 1)));
      }
      collect(true);
    },
  };
}
