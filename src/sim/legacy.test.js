import { describe, expect, test } from 'vitest';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { runSimulation } from './simulation';
import { buildVenue } from './venue';

// Results from the prototype engine (model version 3), before places and visitor paths
// were added. Plans saved then must still give exactly these numbers.
const BEFORE = {
  "walk-1": { meanWait: 817.811040789471, medianWait: 904.6687027998798, p95Wait: 1180.6975825875556, peakQueue: 72, peakQueues: [72, 4], perHour: 180, finished: 360, unfinished: 40, gaveUp: 0 },
  "walk-2": { meanWait: 873.1676118274653, medianWait: 989.100317752672, p95Wait: 1393.0775346677228, peakQueue: 85, peakQueues: [85, 4], perHour: 176, finished: 352, unfinished: 48, gaveUp: 0 },
  "walk-7": { meanWait: 577.0671160933674, medianWait: 458.0381842072834, p95Wait: 1413.5490380204556, peakQueue: 87, peakQueues: [87, 3], perHour: 171, finished: 342, unfinished: 58, gaveUp: 0 },
  "patient": { meanWait: 217.44199451758257, medianWait: 225.74910502371495, p95Wait: 405.18970202893706, peakQueue: 26, peakQueues: [26, 4], perHour: 165, finished: 330, unfinished: 70, gaveUp: 70 },
  "nowalk": { meanWait: 1115.3594533863857, medianWait: 1186.9685818389203, p95Wait: 1870.701352129519, peakQueue: 103, peakQueues: [103, 4], perHour: 175.5, finished: 351, unfinished: 49, gaveUp: 0 },
};

function runs() {
  const settings = exampleSettings();
  const network = buildVenue(exampleVenue(), settings.stations);
  const patient = {
    ...settings,
    patienceMinutes: 8,
    stations: settings.stations.map((s, i) => ({ ...s, groupsTogether: i === 1 })),
  };
  return {
    'walk-1': () => runSimulation(settings, { seed: 1, network }),
    'walk-2': () => runSimulation(settings, { seed: 2, network }),
    'walk-7': () => runSimulation(settings, { seed: 7, network }),
    patient: () => runSimulation(patient, { seed: 3, network }),
    nowalk: () => runSimulation({ ...settings, arrivalPattern: 'waves' }, { seed: 5 }),
  };
}

describe('plans from the prototype give the same results', () => {
  for (const [name, run] of Object.entries(runs())) {
    test(name, () => {
      const result = run();
      const expected = BEFORE[name];
      for (const key of ['peakQueue', 'peakQueues', 'perHour', 'finished', 'unfinished', 'gaveUp']) {
        expect(result[key]).toEqual(expected[key]);
      }
      for (const key of ['meanWait', 'medianWait', 'p95Wait']) expect(result[key]).toBeCloseTo(expected[key], 6);
    });
  }
});
