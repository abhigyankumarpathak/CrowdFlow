/** Value below which a share `p` of the sorted list falls. */
export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const position = (sorted.length - 1) * p;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

/**
 * Results for everyone expected. People still in line when the event ends
 * count with the time they have waited so far, so long lines are not hidden.
 */
export function summarize(people, stations, time, end) {
  const waits = [];
  let finished = 0;
  for (const person of people) {
    if (person.finishedAt !== null) finished++;
    if (person.state === 'coming') continue;
    waits.push(person.waited + (person.state === 'waiting' ? time - person.joined : 0));
  }
  waits.sort((a, b) => a - b);
  const peakQueues = stations.map((s) => s.peakLine);
  return {
    meanWait: waits.length ? waits.reduce((sum, w) => sum + w, 0) / waits.length : 0,
    medianWait: percentile(waits, 0.5),
    p95Wait: percentile(waits, 0.95),
    peakQueue: Math.max(...peakQueues),
    peakQueues,
    perHour: finished / (end / 3600),
    finished,
    unfinished: people.length - finished,
  };
}
