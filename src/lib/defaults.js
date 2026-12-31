/** The crowd shown on screen. Comparisons use many more. */
export const SEED = 1;

/** The example every new plan starts from. The layout is an estimate, not a real venue. */
export function exampleSettings() {
  return {
    attendance: 400,
    durationMinutes: 120,
    arrivalPattern: 'steady',
    customArrivals: [],
    totalStaff: 6,
    stations: [
      { id: 'check-in', name: 'Check-in', category: 'registration', staff: 3, serviceSeconds: 60, visitPercent: 100 },
      { id: 'pickup', name: 'Pickup', category: 'pickup', staff: 3, serviceSeconds: 30, visitPercent: 90 },
    ],
  };
}

export function exampleVenue() {
  return {
    width: 30,
    height: 20,
    objects: [
      { id: 'entrance-1', type: 'entrance', x: 0, y: 16, w: 2, h: 1.5 },
      { id: 'exit-1', type: 'exit', x: 28, y: 16, w: 2, h: 1.5 },
      { id: 'station-check-in', type: 'station', stationId: 'check-in', x: 6, y: 2, w: 3, h: 1 },
      { id: 'station-pickup', type: 'station', stationId: 'pickup', x: 19, y: 2, w: 3, h: 1 },
      { id: 'wall-1', type: 'wall', x: 13, y: 0, w: 0.5, h: 8 },
      { id: 'booth-1', type: 'booth', x: 26, y: 4, w: 2, h: 2 },
      { id: 'table-1', type: 'table', x: 13, y: 16, w: 2, h: 1 },
    ],
  };
}
