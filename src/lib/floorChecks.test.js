import { describe, expect, it } from 'vitest';
import { ICON_NAMES, THEME_NAMES, checkVenue } from '../../convex/checks';
import { ICONS } from '../canvas/icons';
import { THEMES } from '../canvas/looks';
import { exampleVenue } from './defaults';

const withObjects = (...objects) => {
  const venue = exampleVenue();
  return { ...venue, objects: [...venue.objects, ...objects] };
};

describe('saving floors and walkways', () => {
  it('is accepted by the database, with unknown kinds refused', () => {
    const ok = withObjects(
      { id: 'f', type: 'floor', material: 'grass', walk: 'slow', x: 1, y: 1, w: 4, h: 4 },
      { id: 'w', type: 'walkway', oneWay: 'up', x: 6, y: 6, w: 1.5, h: 6 },
    );
    expect(() => checkVenue(ok)).not.toThrow();
    expect(() => checkVenue(withObjects({ id: 'f', type: 'floor', material: 'lava', x: 1, y: 1, w: 4, h: 4 }))).toThrow();
    expect(() => checkVenue(withObjects({ id: 'f', type: 'floor', material: 'grass', walk: 'fast', x: 1, y: 1, w: 4, h: 4 }))).toThrow();
    expect(() => checkVenue(withObjects({ id: 't', type: 'table', oneWay: 'up', x: 1, y: 1, w: 2, h: 1 }))).toThrow();
  });
});

describe('color themes', () => {
  it('are the same ones the database accepts', () => {
    expect(Object.keys(THEMES)).toEqual(THEME_NAMES);
    expect(() => checkVenue({ ...exampleVenue(), theme: 'warm' })).not.toThrow();
    expect(() => checkVenue({ ...exampleVenue(), theme: 'neon' })).toThrow();
  });
});

describe('icons', () => {
  it('are the same ones the database accepts', () => {
    expect(Object.keys(ICONS)).toEqual(ICON_NAMES);
    expect(() => checkVenue(withObjects({ id: 't', type: 'table', icon: 'food', x: 1, y: 1, w: 2, h: 1 }))).not.toThrow();
    expect(() => checkVenue(withObjects({ id: 't', type: 'table', icon: 'rocket', x: 1, y: 1, w: 2, h: 1 }))).toThrow();
  });
});
