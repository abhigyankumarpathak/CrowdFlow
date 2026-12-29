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

/** Sorted arrival times in seconds, one per attendee. */
export function arrivalTimes(settings, random) {
  const end = settings.durationMinutes * 60;
  const times = [];
  if (settings.arrivalPattern === 'custom') {
    const step = intervalMinutes(settings.durationMinutes) * 60;
    settings.customArrivals.forEach((count, i) => {
      const from = i * step;
      const to = Math.min(end, from + step);
      for (let n = 0; n < count; n++) times.push(from + random() * (to - from));
    });
  } else {
    const shape = SHAPES[settings.arrivalPattern];
    const bins = 200;
    const cumulative = [0];
    for (let i = 0; i < bins; i++) cumulative.push(cumulative[i] + shape((i + 0.5) / bins));
    for (let n = 0; n < settings.attendance; n++) {
      const target = random() * cumulative[bins];
      let bin = 0;
      while (cumulative[bin + 1] < target) bin++;
      const within = (target - cumulative[bin]) / (cumulative[bin + 1] - cumulative[bin]);
      times.push(((bin + within) / bins) * end * ARRIVAL_SHARE);
    }
  }
  return times.sort((a, b) => a - b);
}
