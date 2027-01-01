import { describe, expect, it } from 'vitest';
import { checkSettings, checkVenue } from '../../convex/checks';
import { insertPiece, placement } from '../editor/objects';
import { settingsProblems } from '../sim/settings';
import { buildVenue } from '../sim/venue';
import { makePiece, placesIn } from './pieces';
import { SCENARIOS, blankEvent } from './scenarios';

const food = () => SCENARIOS.find((s) => s.key === 'food').make();

describe('saved pieces', () => {
  it('keep a check-in area with its settings, its line and its group', () => {
    const plan = food();
    const station = plan.venue.objects.find((o) => o.type === 'station');
    const place = plan.settings.stations.find((s) => s.id === station.stationId);
    plan.venue.objects = plan.venue.objects.map((o) =>
      o.id === station.id ? { ...o, group: 'g', queue: [[station.x + 1, station.y + station.h + 3]] } : o,
    );
    plan.venue.objects.push({ id: 'sign', type: 'scenery', item: 'sign', label: 'Check in here', group: 'g', x: station.x, y: station.y + station.h + 1, w: 1, h: 0.5 });
    const piece = makePiece(plan, [station.id, 'sign'], '  Check-in area ');
    expect(piece.name).toBe('Check-in area');
    expect(placesIn(piece)).toBe(1);
    expect(Math.min(...piece.objects.map((o) => o.x))).toBe(0);
    expect(Math.min(...piece.objects.map((o) => o.y))).toBe(0);
    expect(piece.places[station.stationId]).toMatchObject({ name: place.name, serviceSeconds: place.serviceSeconds });

    // Into a different plan.
    const other = blankEvent();
    const at = { x: 10, y: 6 };
    const next = insertPiece(other, piece, at);
    expect(next.settings.stations).toHaveLength(other.settings.stations.length + 1);
    expect(next.settings.totalStaff).toBe(other.settings.totalStaff);
    const added = next.venue.objects.filter((o) => next.ids.includes(o.id));
    expect(added).toHaveLength(2);
    const counter = added.find((o) => o.type === 'station');
    const sign = added.find((o) => o.type === 'scenery');
    expect(sign).toMatchObject({ item: 'sign', label: 'Check in here' });
    expect(sign.group).toBe(counter.group);
    expect(sign.group).not.toBe('g');
    expect(counter.queue[0][1]).toBeGreaterThan(counter.y + counter.h);
    const copy = next.settings.stations.find((s) => s.id === counter.stationId);
    expect(copy.serviceSeconds).toBe(place.serviceSeconds);
    expect(settingsProblems(next.settings)).toEqual([]);
    expect(() => checkSettings(next.settings)).not.toThrow();
    expect(() => checkVenue(next.venue)).not.toThrow();
    expect(buildVenue(next.venue, next.settings.stations).problems).toEqual([]);
  });

  it('is refused when the plan has no room for its places', () => {
    const plan = food();
    const ids = plan.venue.objects.filter((o) => o.type === 'station').map((o) => o.id);
    const piece = makePiece(plan, ids, 'Everything');
    const full = { ...plan, settings: { ...plan.settings, stations: Array.from({ length: 11 }, (_, i) => ({ ...plan.settings.stations[0], id: `s${i}` })) } };
    expect(insertPiece(full, piece, { x: 0, y: 0 })).toBeNull();
  });

  it('fits only where none of its objects collides with anything', () => {
    const plan = food();
    const station = plan.venue.objects.find((o) => o.type === 'station');
    const piece = makePiece(plan, [station.id], 'Desk');
    const item = { type: 'piece', piece, w: piece.w, h: piece.h };
    // Right on top of the original counter: no.
    expect(placement(plan.venue, item, [station.x + station.w / 2, station.y + station.h / 2]).fits).toBe(false);
  });
});
