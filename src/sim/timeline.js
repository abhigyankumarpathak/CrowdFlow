/** How often the timeline is recorded, in simulated seconds. */
export const TIMELINE_SECONDS = 60;

/**
 * Records, every minute of the event, how many people are in each line and
 * how many have arrived, finished or left, by visitor group, for the results
 * charts. It only reads the simulation and changes no result.
 */
export function createTimeline(simulation, groupCount) {
  const { stations, people } = simulation;
  const samples = [];
  const groupOf = (person) => (person.homeGroup ?? person.group).visitorGroup ?? 0;
  const zeros = () => new Array(groupCount).fill(0);

  function record(time) {
    const lines = stations.map((station) => {
      const byGroup = zeros();
      for (const person of station.line) byGroup[groupOf(person)]++;
      return byGroup;
    });
    const arrived = zeros();
    const finished = zeros();
    const leftEarly = zeros();
    for (const person of people) {
      if (person.state === 'coming') continue;
      const g = groupOf(person);
      arrived[g]++;
      if (person.finishedAt !== null && person.finishedAt <= time) finished[g]++;
      else if (person.state === 'gone') leftEarly[g]++;
    }
    samples.push({ time, lines, arrived, finished, leftEarly });
  }

  record(0);
  return { samples, record };
}

/**
 * Each person's total wait in line, by visitor group, counting people still
 * in line with the time they have waited so far (as the results do).
 */
export function waitsByGroup(simulation, groupCount) {
  const waits = Array.from({ length: groupCount }, () => []);
  for (const person of simulation.people) {
    if (person.state === 'coming') continue;
    const wait = person.waited + (person.state === 'waiting' ? simulation.time - person.group.joined : 0);
    waits[(person.homeGroup ?? person.group).visitorGroup ?? 0].push(wait);
  }
  return waits;
}
