/**
 * Turn a simulated event's timeline into what the results charts plot.
 * `group` is a visitor group's index, or null for everyone.
 */

const pick = (byGroup, group) => (group === null ? byGroup.reduce((a, b) => a + b, 0) : byGroup[group] ?? 0);

/** People in line at one place at each recorded minute: [{ x: minutes, y: people }]. */
export function lineSeries(samples, stationIndex, group = null) {
  return samples.map((s) => ({ x: s.time / 60, y: pick(s.lines[stationIndex], group) }));
}

/** People who had arrived, finished and left early by each minute. */
export function peopleSeries(samples, group = null) {
  const series = (key) => samples.map((s) => ({ x: s.time / 60, y: pick(s[key], group) }));
  return { arrived: series('arrived'), finished: series('finished'), leftEarly: series('leftEarly') };
}

/** A bin width in minutes that gives about 6 to 15 bars for waits up to `longest` seconds. */
export function binMinutes(longest) {
  const minutes = longest / 60;
  for (const width of [1, 2, 5, 10, 15, 30]) if (minutes / width <= 15) return width;
  return 60;
}

/**
 * How many people waited how long, in bins of whole minutes. The last bin
 * holds everyone beyond the 99th percentile, so one extreme wait doesn't
 * stretch the chart: [{ from, to, count, open }] in minutes.
 */
export function waitBins(waitsByGroup, group = null) {
  const waits = group === null ? waitsByGroup.flat() : (waitsByGroup[group] ?? []);
  if (!waits.length) return { width: 1, bins: [] };
  const sorted = [...waits].sort((a, b) => a - b);
  const cap = sorted[Math.floor((sorted.length - 1) * 0.99)];
  const width = binMinutes(Math.max(cap, 60));
  const count = Math.max(1, Math.ceil(cap / 60 / width + 1e-9));
  const bins = Array.from({ length: count }, (_, i) => ({ from: i * width, to: (i + 1) * width, count: 0, open: false }));
  for (const wait of sorted) {
    const i = Math.min(count - 1, Math.floor(wait / 60 / width));
    bins[i].count++;
  }
  if (sorted.at(-1) / 60 >= count * width) bins[count - 1].open = true;
  return { width, bins };
}

/** The busiest spot's one-minute density, taking the highest reading in each minute. */
export function busiestByMinute(timeline) {
  const minutes = new Map();
  for (const { time, density } of timeline) {
    const minute = Math.ceil(time / 60);
    minutes.set(minute, Math.max(minutes.get(minute) ?? 0, density));
  }
  return [{ x: 0, y: 0 }, ...[...minutes].map(([x, y]) => ({ x, y }))];
}

/** "1:05" for minutes since the start. */
export function minuteText(minutes) {
  const whole = Math.round(minutes);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
