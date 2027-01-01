import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { buildVenue } from '../sim/venue';
import { laneDividers } from './looks';

const make = (key) => SCENARIOS.find((s) => s.key === key).make();

describe('line dividers', () => {
  it('dividers run only between the lanes of a folded line', () => {
    const { settings, venue } = make('food');
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    const checkIn = network.lines[settings.stations.findIndex((s) => s.name === 'Check-in')];
    const dividers = laneDividers(checkIn);
    expect(dividers.length).toBeGreaterThan(0);
    expect(dividers.length).toBeLessThan(checkIn.lanes.runs.length);
    // Each appears only once the line is long enough to reach past the first lane.
    for (const d of dividers) expect(d.need).toBeGreaterThan(checkIn.lanes.runs[0].to - checkIn.lanes.runs[0].from);
  });
});
