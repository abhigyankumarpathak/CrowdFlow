import { describe, expect, it } from 'vitest';
import { nearestPlace } from './heatBands';

describe('naming the busiest spot', () => {
  it('names the nearest place, never a painted floor, walkway or decoration', () => {
    const venue = {
      objects: [
        { id: 'floor', type: 'floor', x: 0, y: 0, w: 60, h: 30 },
        { id: 'path', type: 'walkway', x: 10, y: 10, w: 10, h: 2 },
        { id: 'lamp', type: 'scenery', x: 12, y: 11, w: 0.5, h: 0.5 },
        { id: 'bag', type: 'station', x: 15, y: 5, w: 1, h: 4 },
      ],
    };
    const names = new Map([
      ['floor', 'Pavement'],
      ['path', 'Walkway'],
      ['lamp', 'Light'],
      ['bag', 'Bag check'],
    ]);
    expect(nearestPlace(venue, names, { x: 12, y: 11 })).toBe('Bag check');
    expect(nearestPlace(venue, names, { x: 50, y: 25 })).toBeNull();
  });
});
