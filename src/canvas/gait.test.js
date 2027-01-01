import { describe, expect, test } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { HUMAN } from '../sim/people';
import { createSimulation, TIME_STEP } from '../sim/simulation';
import { buildVenue } from '../sim/venue';
import { createGait } from './gait';

function festival(seed = 2) {
  const { settings, venue } = SCENARIOS.find((s) => s.key === 'festival').make();
  const network = buildVenue(venue, settings.stations, { avoidLines: true });
  return createSimulation(settings, { seed, network, bodies: true });
}

/** Play the simulation at 10× for `seconds` of event time, asking the gait about everyone each frame. */
function play(simulation, gait, seconds, onPerson = () => {}) {
  let now = 0;
  const frames = Math.round(seconds / (TIME_STEP * 2));
  for (let i = 0; i < frames; i++) {
    // Playback steps one at a time, which moves everyone's body; jumps (runTo) place them directly.
    simulation.step();
    simulation.step();
    now += 100; // a frame every 0.1 s of real time
    gait.frame(simulation, 0, now);
    for (const person of simulation.people) {
      if (person.state === 'coming') break;
      if (!person.body || person.state === 'gone') continue;
      onPerson(person, gait.of(person, simulation.stations[person.group.stop], HUMAN.kinds[person.kind].size));
    }
  }
}

describe('how people move their bodies (drawing only)', { timeout: 60000 }, () => {
  test('drawing the gait changes no result', () => {
    const plain = festival();
    const drawn = festival();
    play(drawn, createGait(), 3600);
    plain.runTo(3600);
    expect(drawn.summary()).toEqual(plain.summary());
  });

  test('people walk, wait, sit at the picnic area and play, with the right poses', () => {
    const simulation = festival();
    const seen = new Map();
    play(simulation, createGait(), 2 * 3600, (person, motion) => {
      const station = simulation.stations[person.group.stop];
      const key = `${person.state}:${motion.pose}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if (motion.pose === 'sit') expect(station.category).toBe('seating');
      if (motion.pose === 'play') expect(HUMAN.kinds[person.kind].size).toBeLessThan(0.85);
      expect(Number.isFinite(motion.phase) && Number.isFinite(motion.sway)).toBe(true);
    });
    expect(seen.get('walking:walk')).toBeGreaterThan(0);
    expect(seen.get('served:sit')).toBeGreaterThan(0);
    const resting = ['hang', 'crossed', 'phone', 'behind'].filter((pose) => seen.get(`waiting:${pose}`) > 0);
    expect(resting.length).toBeGreaterThanOrEqual(3);
  });

  test('nothing moves while paused, and fast playback never speeds up the legs past real time', () => {
    const simulation = festival();
    simulation.runTo(1800);
    const gait = createGait();
    gait.frame(simulation, 0, 0);
    const walker = simulation.people.find((p) => p.state === 'walking' && p.body);
    gait.of(walker, null, 1);
    // Paused: time passes on the clock but not in the event.
    gait.frame(simulation, 0, 1000);
    expect(gait.clock).toBe(0);
    // 60× playback: a tenth of a second of real time covers six seconds of event time.
    simulation.runTo(simulation.time + 6);
    gait.frame(simulation, 0, 1100);
    expect(gait.clock).toBeCloseTo(0.1, 5);
    // Jumping back along the progress bar moves nothing either.
    const earlier = festival();
    earlier.runTo(600);
    gait.frame(earlier, 0, 1200);
    expect(gait.clock).toBeCloseTo(0.1, 5);
  });

  test('the same person always gets the same poses', () => {
    const poses = () => {
      const simulation = festival(4);
      const out = [];
      play(simulation, createGait(), 1800, (person, motion) => person.id % 50 === 0 && out.push(`${person.id}:${motion.pose}:${motion.sway.toFixed(4)}`));
      return out;
    };
    expect(poses()).toEqual(poses());
  });

  test('reduced motion keeps the poses but stills the fidgeting', () => {
    const simulation = festival();
    let moved = 0;
    play(simulation, createGait({ reducedMotion: true }), 1800, (_, motion) => {
      if (motion.sway || motion.look || motion.hop) moved++;
    });
    expect(moved).toBe(0);
  });
});
