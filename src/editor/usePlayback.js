import { useCallback, useEffect, useRef, useState } from 'react';
import { TIME_STEP } from '../sim/simulation';

/** Fastest and slowest speeds someone can type in, as event seconds per real second. */
export const SPEED_RANGE = [0.1, 1000];

// Time the engine may use each frame, so drawing and input stay smooth.
const FRAME_BUDGET_MS = 10;
// Steps between clock checks while jumping. Small enough to stay inside the budget.
const JUMP_CHUNK = 40;

export const readOut = (simulation) => ({
  simulation,
  time: simulation.time,
  lines: simulation.stations.map((s) => (s.kind === 'scheduled' ? s.inside : s.line.length)),
  finished: simulation.people.filter((p) => p.finishedAt !== null).length,
  gaveUp: simulation.people.filter((p) => p.group.gaveUp).length,
});

/**
 * Playing, pausing, speed and jumping along the progress bar for one
 * simulation. The engine only runs forward, so jumping back starts the same
 * plan and seed again (`restart`) and runs forward to that moment. Long jumps
 * are spread over frames, so input is never blocked. None of this changes
 * results: the same plan and seed always give the same event.
 */
export function usePlayback(simulation, restart) {
  const [speed, setSpeed] = useState(10);
  const [playingFor, setPlayingFor] = useState(null);
  const [reading, setReading] = useState(null);
  const [goal, setGoal] = useState(null); // event seconds being jumped to
  const [shownSpeed, setShownSpeed] = useState(null); // set when the device can't keep up
  const clock = useRef({ ahead: 0 });
  const resume = useRef(false); // play again once the jump is done
  const holding = useRef(false); // the progress bar is being dragged

  const playing = simulation !== null && playingFor === simulation;
  const seeking = goal !== null;
  const now = reading?.simulation === simulation ? reading : null;

  useEffect(() => {
    clock.current.ahead = 0;
  }, [simulation]);

  useEffect(() => {
    if (!simulation || (!playing && !seeking)) return undefined;
    let frame;
    let last = performance.now();
    let lastReading = 0;
    let span = { start: last, from: simulation.time };
    const tick = (t) => {
      const start = performance.now();
      if (seeking) {
        if (goal < simulation.time) {
          // Back in time: a fresh run of the same plan and seed arrives with the next render.
          restart();
          return;
        }
        let reached = simulation.runTo(goal, JUMP_CHUNK);
        while (!reached && performance.now() - start < FRAME_BUDGET_MS) reached = simulation.runTo(goal, JUMP_CHUNK);
        if (reached) {
          clock.current.ahead = 0;
          setReading(readOut(simulation));
          setGoal(null);
          if (resume.current && !holding.current && !simulation.done) setPlayingFor(simulation);
          if (!holding.current) resume.current = false;
          return;
        }
        if (t - lastReading > 100) {
          lastReading = t;
          setReading(readOut(simulation));
        }
        frame = requestAnimationFrame(tick);
        return;
      }

      // Cap long gaps, such as after switching tabs.
      let ahead = clock.current.ahead + (Math.min(100, t - last) / 1000) * speed;
      last = t;
      while (ahead >= TIME_STEP && !simulation.done) {
        simulation.step();
        ahead -= TIME_STEP;
        if (performance.now() - start > FRAME_BUDGET_MS) {
          // Too much to show this frame: drop the backlog instead of freezing.
          ahead %= TIME_STEP;
          break;
        }
      }
      clock.current.ahead = simulation.done ? 0 : ahead;

      // Every second, check whether the device kept up with the chosen speed.
      if (t - span.start >= 1000) {
        const actual = (simulation.time - span.from) / ((t - span.start) / 1000);
        setShownSpeed(!simulation.done && actual < speed * 0.85 ? actual : null);
        span = { start: t, from: simulation.time };
      }
      if (t - lastReading > 200 || simulation.done) {
        lastReading = t;
        setReading(readOut(simulation));
      }
      if (simulation.done) {
        setPlayingFor(null);
        setShownSpeed(null);
      } else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, seeking, goal, simulation, speed, restart]);

  const play = useCallback(() => setPlayingFor(simulation), [simulation]);

  const pause = useCallback(() => {
    setPlayingFor(null);
    setShownSpeed(null);
    resume.current = false;
    if (simulation) setReading(readOut(simulation));
  }, [simulation]);

  /** Jump to a moment. `hold` is true while the progress bar is being dragged. */
  const seek = useCallback(
    (seconds, hold = false) => {
      if (!simulation) return;
      holding.current = hold;
      if (playing) resume.current = true;
      setPlayingFor(null);
      setShownSpeed(null);
      setGoal(Math.max(0, Math.min(seconds, simulation.end)));
    },
    [simulation, playing],
  );

  /** The progress bar was let go: carry on playing if it was playing before. */
  const release = useCallback(() => {
    holding.current = false;
    if (!resume.current || seeking) return;
    resume.current = false;
    if (simulation && !simulation.done) setPlayingFor(simulation);
  }, [simulation, seeking]);

  const stop = useCallback(() => {
    setPlayingFor(null);
    setGoal(null);
    setShownSpeed(null);
    resume.current = false;
    holding.current = false;
  }, []);

  return {
    speed,
    setSpeed,
    playing,
    seeking,
    now,
    clock,
    shownSpeed,
    // While jumping, show where the jump is going, so the bar doesn't spring back.
    shownTime: seeking ? goal : (now?.time ?? 0),
    play,
    pause,
    seek,
    release,
    stop,
  };
}
