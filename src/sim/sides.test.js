import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../lib/scenarios';
import { rotateObject } from '../editor/objects';
import { laneDividers } from '../canvas/looks';
import { buildVenue, FRONTS } from './venue';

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

  it('every example place with a chosen side is served from that side, with Lifelike visitors on or off', () => {
    for (const { key } of SCENARIOS) {
      const { settings, venue } = make(key);
      for (const avoidLines of [true, false]) {
        const network = buildVenue(venue, settings.stations, { avoidLines });
        settings.stations.forEach((station, i) => {
          const object = venue.objects.find((o) => o.stationId === station.id);
          if (!object?.front || !network.lines[i]) return;
          expect(network.lines[i].out, `${key} ${station.name}`).toEqual(FRONTS[object.front]);
        });
      }
    }
  });

  it('a quarter turn turns the side people come to', () => {
    const venue = { width: 30, height: 20, objects: [] };
    const object = { id: 'a', type: 'station', stationId: 's', x: 5, y: 5, w: 3, h: 1, front: 'down' };
    const sides = [object.front];
    let turned = object;
    for (let k = 0; k < 4; k++) sides.push((turned = rotateObject(turned, venue)).front);
    expect(sides).toEqual(['down', 'left', 'up', 'right', 'down']);
  });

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
