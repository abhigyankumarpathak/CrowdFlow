export const RANGES = {
  attendance: [1, 5000],
  durationMinutes: [15, 720],
  totalStaff: [1, 30],
  staff: [1, 30],
  serviceSeconds: [5, 1800],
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

/** The station with the lowest capacity, or null when the slowest ones are equal. */
export function limitingStation(stations) {
  if (stations.length === 1) return stations[0];
  const ranked = [...stations].sort((a, b) => capacityPerHour(a) - capacityPerHour(b));
  return Math.abs(capacityPerHour(ranked[0]) - capacityPerHour(ranked[1])) < 1e-6 ? null : ranked[0];
}
