import { TIME_STEP } from '../sim/simulation';

/**
 * How each person moves their body, for drawing only: steps that match how
 * fast they really move, and what they do while standing, sitting or
 * playing. It reads the simulation and never changes it. Variety comes from a
 * hash of each person's id, never from the simulation's random numbers.
 */

/** Walk-cycle radians per meter for an adult. Shorter legs take more steps. */
export const STRIDE = 4.2;
/** Seconds between changes of resting pose, on average. */
const POSE_SECONDS = 18;

const hash = (n, salt = 0) => {
  let h = Math.imul((n + 1) * 374761393 + salt * 668265263, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Resting poses for people standing in line, with how common each is. */
const STANDING = [
  ['hang', 0.45],
  ['crossed', 0.22],
  ['phone', 0.2],
  ['behind', 0.13],
];

function restingPose(id, clock) {
  // Each person keeps a pose for a while, then may switch, at their own moments.
  const turn = Math.floor(clock / POSE_SECONDS + hash(id, 1));
  let roll = hash(id, turn + 7);
  for (const [pose, share] of STANDING) {
    if (roll < share) return pose;
    roll -= share;
  }
  return 'hang';
}

/**
 * One per view. Call `frame` once per drawn frame, then `of` for each person.
 * The animation clock moves by real time or simulated time, whichever is
 * less: slow playback slows the legs, fast playback never blurs them, and
 * nothing moves while paused or when jumping along the progress bar.
 */
export function createGait({ reducedMotion = false } = {}) {
  const state = new WeakMap();
  let lastReal = null;
  let lastTime = null;
  let dt = 0;
  let clock = 0;

  return {
    frame(simulation, ahead, now = performance.now()) {
      const time = simulation.time + ahead;
      const real = lastReal === null ? 0 : (now - lastReal) / 1000;
      const simulated = lastTime === null || lastTime > time ? 0 : time - lastTime;
      dt = Math.max(0, Math.min(0.1, real, simulated));
      clock += dt;
      lastReal = now;
      lastTime = time;
      return dt;
    },

    /**
     * How one person is moving: `stride` from 0 (standing) to about 1 (full
     * steps), the walk-cycle `phase`, a resting `pose`, a slow `sway` of
     * weight from foot to foot, where the head looks, and a `hop` for play.
     */
    of(person, station, tall) {
      const { body } = person;
      let s = state.get(person);
      if (!s) {
        s = { phase: person.id * 1.7, stride: 0 };
        state.set(person, s);
      }
      const travelled = Math.hypot(body.x - body.fromX, body.y - body.fromY) / TIME_STEP;
      const walking = person.state === 'walking' || person.state === 'leaving';
      const rate = walking ? Math.min(1.3, travelled / person.speed) : 0;
      // Slow shuffles in a crowd get short steps; stopping eases out rather than snapping.
      const target = rate < 0.08 ? 0 : Math.min(1, 0.35 + 0.65 * rate);
      s.stride += (target - s.stride) * Math.min(1, dt * 8);
      if (s.stride > 0.02) s.phase += dt * person.speed * (STRIDE / tall) * Math.max(0.4, rate);

      const id = person.id;
      let pose = 'hang';
      if (s.stride > 0.3) pose = 'walk';
      else if (walking) pose = person.group.pauseLeft > 0 ? 'phone' : 'hang';
      else if (person.state === 'served' && station?.category === 'seating') pose = 'sit';
      else if (person.state === 'served' && station?.category === 'activity' && tall < 0.85) pose = 'play';
      else if (person.state === 'served' && station?.kind === 'scheduled') pose = hash(id, 3) < 0.25 ? 'cheer' : 'hang';
      else if (person.state === 'served' && station?.kind === 'staffed') pose = 'counter';
      else if (person.state === 'waiting' || person.state === 'gathering') pose = restingPose(id, clock);

      if (reducedMotion) return { stride: s.stride, phase: s.phase, pose, sway: 0, look: 0, hop: 0, clapping: false, clock };
      const still = s.stride < 0.3 && pose !== 'sit';
      const period = 4 + 3 * hash(id, 4);
      const sway = still ? 0.022 * Math.sin((clock / period) * Math.PI * 2 + hash(id, 5) * 6.3) : 0;
      // Now and then people glance to one side, then back.
      const glance = Math.sin((clock / (7 + 5 * hash(id, 6))) * Math.PI * 2 + hash(id, 8) * 6.3);
      const look = still && glance > 0.75 ? (glance - 0.75) * 2.4 * (hash(id, 9) < 0.5 ? -1 : 1) : 0;
      const hop = pose === 'play' ? Math.abs(Math.sin(clock * 5 + hash(id, 10) * 6.3)) * 0.14 : 0;
      const clapping = pose === 'cheer' && Math.sin(clock * 0.6 + hash(id, 11) * 6.3) > 0.4;
      return { stride: s.stride, phase: s.phase, pose, sway, look, hop, clapping, clock };
    },

    get clock() {
      return clock;
    },
  };
}
