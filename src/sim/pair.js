/**
 * Two simulations played as one, for side-by-side viewing: one clock, the
 * same steps, so both always show the same moment. Each keeps its own
 * results; pairing changes neither. Both must have the same length.
 */
export function pairSimulations(before, after) {
  if (before.end !== after.end) throw new Error('Paired simulations need the same event length.');
  return {
    before,
    after,
    end: before.end,
    // Playback reads these for its own status line; the views read each side directly.
    stations: before.stations,
    people: before.people,
    get time() {
      return before.time;
    },
    get done() {
      return before.done && after.done;
    },
    step() {
      const a = before.step();
      const b = after.step();
      return a || b;
    },
    runTo(target, maxSteps = Infinity) {
      const a = before.runTo(target, maxSteps);
      const b = after.runTo(target, maxSteps);
      return a && b;
    },
  };
}
