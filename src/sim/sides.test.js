import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { buildVenue } from './venue';

const make = (key) => SCENARIOS.find((s) => s.key === key).make();
const sideOf = (network, settings, name) => network.lines[settings.stations.findIndex((s) => s.name === name)];

describe('which side a place is served from', () => {
  it('with Lifelike visitors, the stadium bag checks and gates face the entrances', () => {
    const { settings, venue } = make('stadium');
    const network = buildVenue(venue, settings.stations, { avoidLines: true });
    // The entrances are on the left wall, so every line forms on the left and staff face left.
    for (const name of ['Bag check north', 'Bag check south', 'Gate A', 'Gate B', 'Gate C']) {
      expect(sideOf(network, settings, name).out, name).toEqual([-1, 0]);
    }
  });

  it('with Lifelike visitors, every example restroom has its door on a long wall', () => {
    for (const { key } of SCENARIOS) {
      const { settings, venue } = make(key);
      const network = buildVenue(venue, settings.stations, { avoidLines: true });
      settings.stations.forEach((station, i) => {
        if (station.category !== 'restroom') return;
        const { object, sideLength } = network.lines[i];
        expect(sideLength, `${key} ${station.name}`).toBe(Math.max(object.w, object.h));
      });
    }
  });
});
