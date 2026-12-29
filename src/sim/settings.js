export const RANGES = {
  attendance: [1, 5000],
  durationMinutes: [15, 720],
  totalStaff: [1, 30],
  staff: [1, 30],
  serviceSeconds: [5, 1800],
  visitPercent: [1, 100],
  arrivals: [0, 5000],
};

export const MAX_STATIONS = 3;

/** Problems that involve more than one field. */
export function settingsProblems(settings) {
  const problems = [];
  const assigned = settings.stations.reduce((sum, s) => sum + s.staff, 0);
  if (assigned !== settings.totalStaff) {
    problems.push(
      `Your stations use ${assigned} staff, but the total is ${settings.totalStaff}. Change one so they match.`,
    );
  }
  if (settings.arrivalPattern === 'custom') {
    const total = settings.customArrivals.reduce((sum, n) => sum + n, 0);
    if (total < 1) problems.push('Enter at least one arrival.');
    if (total > RANGES.attendance[1]) problems.push('Arrivals add up to more than 5,000 people.');
  }
  return problems;
}

/** People per hour a station can serve when it is always busy. */
export function capacityPerHour(station) {
  return (station.staff * 3600) / station.serviceSeconds;
}

/** Share of people who choose a station. Plans saved before this setting existed send everyone. */
export function visitChance(station) {
  return (station.visitPercent ?? 100) / 100;
}

/** Stations one person goes to, as positions in the list. Everyone goes to at least one. */
export function chooseStations(stations, random) {
  const chosen = stations.map((s) => random() < visitChance(s));
  let pick = random() * stations.reduce((sum, s) => sum + visitChance(s), 0);
  if (!chosen.includes(true)) {
    const index = stations.findIndex((s) => (pick -= visitChance(s)) < 0);
    chosen[index === -1 ? stations.length - 1 : index] = true;
  }
  return chosen.flatMap((goes, i) => (goes ? [i] : []));
}

/** Arrivals per hour a station can keep up with, when some people skip it. */
export function arrivalsPerHour(station, stations) {
  const nobody = stations.reduce((share, s) => share * (1 - visitChance(s)), 1);
  const total = stations.reduce((sum, s) => sum + visitChance(s), 0);
  return capacityPerHour(station) / (visitChance(station) * (1 + nobody / total));
}

/** The station that falls behind first, or null when the slowest ones are equal. */
export function limitingStation(stations) {
  if (stations.length === 1) return stations[0];
  const pace = (s) => arrivalsPerHour(s, stations);
  const ranked = [...stations].sort((a, b) => pace(a) - pace(b));
  return Math.abs(pace(ranked[0]) - pace(ranked[1])) < 1e-6 ? null : ranked[0];
}
