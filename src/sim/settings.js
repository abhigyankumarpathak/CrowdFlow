import { isStaffed, kindOf, serversOf } from './places';

export const RANGES = {
  attendance: [1, 5000],
  durationMinutes: [15, 720],
  totalStaff: [0, 100],
  staff: [1, 100],
  serviceSeconds: [5, 1800],
  staySeconds: [30, 10800], // how long people stay at a "stay a while" place
  spots: [1, 2000],
  visitPercent: [1, 100],
  patienceMinutes: [1, 240],
  arrivals: [0, 5000],
  share: [0, 100],
};

/**
 * Most places a plan can have. Measured: 12 places with 5,000 attendees
 * simulate a two-hour event in well under a second on an ordinary laptop.
 */
export const MAX_STATIONS = 12;
export const MAX_VISITOR_GROUPS = 8;
export const MAX_STOPS = 20;

/** Chance that a group has 1, 2, 3 or 4 people. An assumption, not a measurement. */
export const GROUP_SIZES = [0.55, 0.25, 0.12, 0.08];
const AVERAGE_GROUP = GROUP_SIZES.reduce((sum, chance, i) => sum + chance * (i + 1), 0);

/** Staff assigned to places served by staff. Other places need none. */
export function assignedStaff(settings) {
  return settings.stations.reduce((sum, s) => sum + (isStaffed(s) ? s.staff : 0), 0);
}

/** Problems that involve more than one field. */
export function settingsProblems(settings) {
  const problems = [];
  const assigned = assignedStaff(settings);
  if (assigned !== settings.totalStaff) {
    problems.push(
      `Your places use ${assigned} staff, but the total is ${settings.totalStaff}. Change one so they match.`,
    );
  }
  if (settings.arrivalPattern === 'custom') {
    const total = settings.customArrivals.reduce((sum, n) => sum + n, 0);
    if (total < 1) problems.push('Enter at least one arrival.');
    if (total > RANGES.attendance[1]) problems.push('Arrivals add up to more than 5,000 people.');
  }
  if (settings.opensAtMinute >= settings.durationMinutes) problems.push('Places must open before the event ends.');
  for (const s of settings.stations) {
    if (kindOf(s) !== 'scheduled') continue;
    if (!(s.endMinute > s.startMinute)) problems.push(`${s.name} must end after it starts.`);
    else if (s.endMinute > settings.durationMinutes) problems.push(`${s.name} ends after the event does.`);
  }
  const groups = settings.visitorGroups;
  if (groups?.length) {
    const total = groups.reduce((sum, g) => sum + g.share, 0);
    if (Math.abs(total - 100) > 0.01) problems.push(`Visitor group shares add up to ${total}%. Make them add up to 100%.`);
    for (const g of groups) {
      if (!g.stops.some((stop) => stop.places.length)) problems.push(`Give “${g.name}” at least one stop.`);
    }
  }
  return problems;
}

/** Turns per hour at a place that is always busy. A turn is one person, or one group when groups are served together. */
export function turnsPerHour(station) {
  if (kindOf(station) === 'scheduled') return Infinity;
  return (serversOf(station) * 3600) / station.serviceSeconds;
}

/** People per hour a place can serve when it is always busy. */
export function capacityPerHour(station) {
  return turnsPerHour(station) * (station.groupsTogether ? AVERAGE_GROUP : 1);
}

/** Share of people who choose a station. Plans saved before this setting existed send everyone. */
export function visitChance(station) {
  return (station.visitPercent ?? 100) / 100;
}

/** Stations one group goes to, as positions in the list. Everyone goes to at least one. */
export function chooseStations(stations, random) {
  const chosen = stations.map((s) => random() < visitChance(s));
  let pick = random() * stations.reduce((sum, s) => sum + visitChance(s), 0);
  if (!chosen.includes(true)) {
    const index = stations.findIndex((s) => (pick -= visitChance(s)) < 0);
    chosen[index === -1 ? stations.length - 1 : index] = true;
  }
  return chosen.flatMap((goes, i) => (goes ? [i] : []));
}

/**
 * The stops one group plans to make, in order. Each stop is a list of places
 * that do the same job; the group picks one when it gets there. Plans without
 * visitor groups use the prototype's draws exactly, so their results do not change.
 */
export function choosePath(settings, random) {
  const groups = settings.visitorGroups;
  if (!groups?.length) {
    return { visitorGroup: 0, stops: chooseStations(settings.stations, random).map((i) => ({ options: [i], required: true })) };
  }
  const index = settings.stations.reduce((map, s, i) => map.set(s.id, i), new Map());
  let pick = random() * groups.reduce((sum, g) => sum + g.share, 0);
  let chosen = groups.findIndex((g) => (pick -= g.share) < 0);
  if (chosen === -1) chosen = groups.length - 1;
  const stops = [];
  for (const stop of groups[chosen].stops) {
    const options = stop.places.map((id) => index.get(id)).filter((i) => i !== undefined);
    const percent = stop.percent ?? 100;
    if (options.length && random() < percent / 100) stops.push({ options, required: percent >= 100 });
  }
  return { visitorGroup: chosen, stops };
}

/**
 * For each place, a number shared by every place that does the same job: places
 * offered together as "one of these" in any visitor group's stop. A place on its
 * own gets its own number.
 */
export function sameJob(settings) {
  const { stations } = settings;
  const job = stations.map((_, i) => i);
  const find = (i) => (job[i] === i ? i : (job[i] = find(job[i])));
  const index = new Map(stations.map((s, i) => [s.id, i]));
  for (const g of settings.visitorGroups ?? []) {
    for (const stop of g.stops) {
      const options = stop.places.map((id) => index.get(id)).filter((i) => i !== undefined);
      for (const i of options.slice(1)) job[find(i)] = find(options[0]);
    }
  }
  return stations.map((_, i) => find(i));
}

/** Share of all visitors expected at each place, splitting "one of these" stops evenly. */
export function demandShares(settings) {
  const { stations } = settings;
  if (!settings.visitorGroups?.length) {
    const nobody = stations.reduce((share, s) => share * (1 - visitChance(s)), 1);
    const total = stations.reduce((sum, s) => sum + visitChance(s), 0);
    return stations.map((s) => visitChance(s) * (1 + nobody / total));
  }
  const shares = stations.map(() => 0);
  const index = new Map(stations.map((s, i) => [s.id, i]));
  const total = settings.visitorGroups.reduce((sum, g) => sum + g.share, 0) || 1;
  for (const g of settings.visitorGroups) {
    for (const stop of g.stops) {
      const options = stop.places.map((id) => index.get(id)).filter((i) => i !== undefined);
      for (const i of options) shares[i] += ((g.share / total) * (stop.percent ?? 100)) / 100 / options.length;
    }
  }
  return shares;
}

/** Arrivals per hour a place can keep up with, given how many visitors use it. */
export function arrivalsPerHour(station, stations, settings = { stations }) {
  const share = demandShares(settings)[stations.indexOf(station)];
  return share > 0 ? capacityPerHour(station) / share : Infinity;
}

/** The place that falls behind first, or null when the slowest ones are equal. */
export function limitingStation(stations, settings = { stations }) {
  const candidates = stations.filter((s) => kindOf(s) !== 'scheduled');
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const pace = (s) => arrivalsPerHour(s, stations, settings);
  const ranked = [...candidates].sort((a, b) => pace(a) - pace(b));
  return Math.abs(pace(ranked[0]) - pace(ranked[1])) < 1e-6 ? null : ranked[0];
}
