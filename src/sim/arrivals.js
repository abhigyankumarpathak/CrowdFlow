/** Share of the event during which people arrive, so late arrivals can still be served. */
export const ARRIVAL_SHARE = 0.9;

export const ARRIVAL_PATTERNS = {
  steady: 'Steady',
  early: 'Early rush',
  waves: 'Waves',
  custom: 'Custom counts',
};

const SHAPES = {
  steady: () => 1,
  early: (u) => Math.exp(-3 * u),
  waves: (u) => 0.08 + [0.15, 0.5, 0.85].reduce((sum, peak) => sum + Math.exp(-(((u - peak) / 0.07) ** 2)), 0),
};

export function intervalMinutes(durationMinutes) {
  if (durationMinutes <= 120) return 15;
  return durationMinutes <= 240 ? 30 : 60;
}

export function intervalCount(durationMinutes) {
  return Math.ceil(durationMinutes / intervalMinutes(durationMinutes));
}

/** Change the number of intervals, keeping existing counts where they still fit. */
export function resizeCounts(counts, durationMinutes) {
  return Array.from({ length: intervalCount(durationMinutes) }, (_, i) => counts[i] ?? 0);
}

export function evenCounts(total, durationMinutes) {
  const n = intervalCount(durationMinutes);
  return Array.from({ length: n }, (_, i) => Math.floor(((i + 1) * total) / n) - Math.floor((i * total) / n));
}

/** Chance that a group has 1, 2, 3 or 4 people. */
const GROUP_SIZES = [0.55, 0.25, 0.12, 0.08];

function groupSize(random) {
  let left = random();
  const index = GROUP_SIZES.findIndex((chance) => (left -= chance) < 0);
  return index === -1 ? GROUP_SIZES.length : index + 1;
}

/** One entry per attendee, in order of arrival: a time in seconds and a group number. */
export function arrivals(settings, random) {
  const end = settings.durationMinutes * 60;
  const people = [];
  let group = 0;

  /** Add exactly `count` people in groups that come through the door one after another. */
  function add(count, pickTime, latest) {
    for (let left = count; left > 0; group++) {
      const size = Math.min(left, groupSize(random));
      let time = pickTime();
      for (let i = 0; i < size; i++) {
        people.push({ time, group });
        time = Math.min(latest, time + 0.4 + random());
      }
      left -= size;
    }
  }

  if (settings.arrivalPattern === 'custom') {
    const step = intervalMinutes(settings.durationMinutes) * 60;
    settings.customArrivals.forEach((count, i) => {
      const from = i * step;
      const to = Math.min(end, from + step);
      add(count, () => from + random() * (to - from), to - 0.001);
    });
  } else {
    const shape = SHAPES[settings.arrivalPattern];
    const bins = 200;
    const cumulative = [0];
    for (let i = 0; i < bins; i++) cumulative.push(cumulative[i] + shape((i + 0.5) / bins));
    const pickTime = () => {
      const target = random() * cumulative[bins];
      let bin = 0;
      while (cumulative[bin + 1] < target) bin++;
      const within = (target - cumulative[bin]) / (cumulative[bin + 1] - cumulative[bin]);
      return ((bin + within) / bins) * end * ARRIVAL_SHARE;
    };
    add(settings.attendance, pickTime, end * ARRIVAL_SHARE);
  }
  return people.sort((a, b) => a.time - b.time);
}
