/** Value below which a share `p` of the sorted list falls. */
export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const position = (sorted.length - 1) * p;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

const mean = (list) => (list.length ? list.reduce((sum, w) => sum + w, 0) / list.length : 0);

/**
 * Results for everyone expected. People still in line when the event ends
 * count with the time they have waited so far, so long lines are not hidden.
 *
 * Everyone ends in exactly one outcome: finished, left early, or still there
 * when the event ended. Not finished is the last two together.
 */
export function summarize(people, time, end, stations, groupCount = 1, lifelike = null) {
  const waits = [];
  const byGroup = Array.from({ length: groupCount }, () => ({ waits: [], people: 0, finished: 0 }));
  let finished = 0;
  let gaveUp = 0;
  let leftEarly = 0;
  const spent = { waited: 0, inService: 0, atPlaces: 0, walking: 0, booths: 0, resting: 0, talks: 0, comfort: 0, people: 0 };
  for (const person of people) {
    const done = person.finishedAt !== null;
    const home = person.homeGroup ?? person.group;
    const tally = byGroup[home.visitorGroup ?? 0];
    tally.people++;
    if (done) {
      finished++;
      tally.finished++;
    } else if (person.state === 'gone') leftEarly++;
    if (home.gaveUp) gaveUp++;
    if (person.state === 'coming') continue;
    const wait = person.waited + (person.state === 'waiting' ? time - person.group.joined : 0);
    // Time still to come at a place is not counted yet.
    const inside = (person.leftAt ?? time) - person.group.arrival;
    const atPlaces = Math.min(person.atPlaces, inside);
    spent.waited += wait;
    spent.inService += person.inService;
    spent.atPlaces += atPlaces;
    // Scale the parts down the same way when time still to come was counted in advance.
    const share = person.atPlaces > 0 ? atPlaces / person.atPlaces : 0;
    for (const k of ['booths', 'resting', 'talks', 'comfort']) spent[k] += person.timeAt[k] * share;
    spent.walking += Math.max(0, inside - wait - person.inService - atPlaces);
    spent.people++;
    waits.push(wait);
    tally.waits.push(wait);
  }
  waits.sort((a, b) => a - b);
  const peakQueues = stations.map((s) => s.peakLine);
  const places = stations.map((s) => {
    const list = [...s.waits];
    for (const person of s.line) list.push(time - person.group.joined);
    list.sort((a, b) => a - b);
    return {
      visits: s.kind === 'scheduled' ? s.attended : list.length,
      served: s.kind === 'scheduled' ? s.attended : s.served,
      meanWait: mean(list),
      p95Wait: percentile(list, 0.95),
      peakLine: s.peakLine,
      balked: s.balked,
      peakInside: s.peakInside,
      missed: s.missed,
    };
  });
  const groups = byGroup.map((g) => {
    g.waits.sort((a, b) => a - b);
    return {
      people: g.people,
      meanWait: mean(g.waits),
      medianWait: percentile(g.waits, 0.5),
      p95Wait: percentile(g.waits, 0.95),
      finished: g.finished,
      unfinished: g.people - g.finished,
    };
  });
  return {
    meanWait: mean(waits),
    medianWait: percentile(waits, 0.5),
    p95Wait: percentile(waits, 0.95),
    peakQueue: Math.max(...peakQueues),
    peakQueues,
    perHour: finished / (end / 3600),
    finished,
    unfinished: people.length - finished,
    leftEarly,
    stillThere: people.length - finished - leftEarly,
    gaveUp, // also counted as unfinished
    // Average seconds per person who came in, by what they were doing.
    timeSpent: Object.fromEntries(
      ['waited', 'inService', 'atPlaces', 'walking', 'booths', 'resting', 'talks', 'comfort'].map((k) => [
        k,
        spent.people ? spent[k] / spent.people : 0,
      ]),
    ),
    places,
    groups,
    ...(lifelike && { lifelike }),
  };
}
