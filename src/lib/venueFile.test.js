import { describe, expect, test } from 'vitest';
import { checkSettings, checkVenue } from '../../convex/checks';
import { buildVenue } from '../sim/venue';
import { runSimulation } from '../sim/simulation';
import { IMPORT_PROMPT } from './importPrompt';
import { EXAMPLE_FILE, FILE_KINDS, VENUE_FILE, fixRequest, planFromFile, readVenueFile } from './venueFile';

const example = () => JSON.parse(EXAMPLE_FILE);
const read = (data) => readVenueFile(typeof data === 'string' ? data : JSON.stringify(data));

describe('reading a venue file', () => {
  test('a valid file becomes a plan that runs and passes the server checks', () => {
    const result = read(example());
    expect(result.ok).toBe(true);
    expect(result.fixes).toEqual([]);
    const plan = planFromFile(result.file);
    expect(plan.venue.width).toBe(24);
    expect(plan.settings.stations.map((s) => s.name)).toEqual(['Check-in', 'Food pickup', 'Restrooms']);
    expect(plan.settings.totalStaff).toBe(2); // one each at the two staffed places, for the organizer to set
    expect(() => checkSettings(plan.settings)).not.toThrow();
    expect(() => checkVenue(plan.venue)).not.toThrow();
    const network = buildVenue(plan.venue, plan.settings.stations);
    expect(network.problems).toEqual([]);
    expect(runSimulation(plan.settings, { seed: 1, network }).finished).toBeGreaterThan(0);
  });

  test('a file inside a code block, with words around it, is read', () => {
    const text = `Here is your file:\n\n\`\`\`json\n${EXAMPLE_FILE}\n\`\`\`\nLet me know if you want changes.`;
    expect(read(text).ok).toBe(true);
  });

  test('broken JSON is explained, not thrown', () => {
    const result = read('{ "format": "crowdflow-venue", "version": 1, ');
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/isn’t valid JSON/);
  });

  test('a wrong or newer version is refused', () => {
    expect(read({ ...example(), version: 2 }).problems[0]).toMatch(/newer CrowdFlow/);
    expect(read({ ...example(), version: '1' }).problems[0]).toMatch(/"version" should be 1/);
  });

  test('an oversized file is refused before it is parsed', () => {
    const result = read(' '.repeat(VENUE_FILE.maxBytes + 1) + EXAMPLE_FILE);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/larger than/);
  });

  test('objects partly outside are moved in; objects fully outside are refused', () => {
    const partly = example();
    partly.objects[3] = { type: 'table', x: 23, y: 3, w: 2, h: 1 };
    const moved = read(partly);
    expect(moved.ok).toBe(true);
    expect(moved.fixes[0]).toMatch(/moved inside/);
    expect(moved.file.objects[3].x).toBe(22);

    const outside = example();
    outside.objects[3] = { type: 'table', x: 40, y: 3, w: 2, h: 1 };
    expect(read(outside).problems[0]).toMatch(/outside the 24 × 16 m venue/);
  });

  test('too many places are refused with a way to fix it', () => {
    const data = example();
    data.venue = { width: 100, height: 50 };
    data.objects = data.objects.concat(
      Array.from({ length: 12 }, (_, i) => ({ type: 'place', kind: 'booth', name: `Booth ${i + 1}`, x: 5 + i * 6, y: 30, w: 3, h: 2 })),
    );
    const result = read(data);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/15 places .* up to 12/);
  });

  test('an unknown kind of place lists the kinds it can use', () => {
    const data = example();
    data.objects.push({ type: 'place', kind: 'karaoke', name: 'Karaoke', x: 1, y: 12, w: 3, h: 2 });
    const result = read(data);
    expect(result.problems[0]).toMatch(/kind "karaoke"/);
    expect(result.problems[0]).toMatch(/registration/);
  });

  test('a venue with no exit is read, and the preview reports the missing exit', () => {
    const data = example();
    data.objects = data.objects.filter((o) => o.type !== 'exit');
    const result = read(data);
    expect(result.ok).toBe(true);
    const plan = planFromFile(result.file);
    expect(buildVenue(plan.venue, plan.settings.stations).problems).toContain('Add an exit so people can leave.');
  });

  test('every problem is listed at once, and a fix request quotes them', () => {
    const result = read({ format: 'other', version: 1, venue: { width: 3 }, objects: [{ type: 'sofa', x: 0, y: 0, w: 1, h: 1 }] });
    expect(result.problems.length).toBeGreaterThanOrEqual(4);
    const request = fixRequest(result.problems);
    expect(request).toMatch(/^CrowdFlow couldn’t read/);
    expect(request).toMatch(/1\. "format" should be/);
  });

  test('names are plain text, unknown fields are ignored and duplicate names are told apart', () => {
    const data = example();
    data.objects[5].name = '<img src=x onerror=alert(1)>Check-in';
    data.objects[6].name = data.objects[5].name;
    data.objects[5].script = 'alert(1)';
    data.extra = { anything: true };
    const result = read(data);
    expect(result.ok).toBe(true);
    const names = result.file.objects.filter((o) => o.type === 'place').map((o) => o.name);
    expect(names[0]).not.toMatch(/[<>]/);
    expect(names[0]).not.toBe(names[1]);
    expect(result.file.objects[5]).not.toHaveProperty('script');
  });

  test('event numbers are used only if valid, and staff only when given', () => {
    const data = example();
    data.event = { attendance: 350, durationMinutes: 5 };
    data.objects[5].staff = 3;
    const result = read(data);
    const plan = planFromFile(result.file);
    expect(plan.settings.attendance).toBe(350);
    expect(plan.settings.durationMinutes).toBe(120);
    expect(result.fixes.some((f) => /Event length/.test(f))).toBe(true);
    expect(plan.settings.stations[0].staff).toBe(3);
  });

  test('visitor paths name places by name and become visitor groups', () => {
    const data = example();
    data.visitorPaths = [
      { name: 'Households', share: 70, stops: [{ places: ['Check-in'], percent: 100 }, { places: ['Food pickup'], percent: 100 }] },
      { name: 'Volunteers', share: 20, stops: [{ places: ['Nowhere'], percent: 100 }, { places: ['restrooms'], percent: 50 }] },
    ];
    const result = read(data);
    const plan = planFromFile(result.file);
    expect(plan.settings.visitorGroups.map((g) => g.share)).toEqual([78, 22]);
    expect(plan.settings.visitorGroups[1].stops).toHaveLength(1);
    const ids = new Set(plan.settings.stations.map((s) => s.id));
    for (const g of plan.settings.visitorGroups) for (const stop of g.stops) for (const id of stop.places) expect(ids.has(id)).toBe(true);
    expect(() => checkSettings(plan.settings)).not.toThrow();
  });

  test('correcting the real width rescales everything', () => {
    const { file } = read(example());
    const plan = planFromFile(file, { width: 36 });
    expect(plan.venue.width).toBe(36);
    expect(plan.venue.height).toBe(24);
    const checkIn = plan.venue.objects.find((o) => o.type === 'station');
    expect([checkIn.x, checkIn.y, checkIn.w, checkIn.h]).toEqual([7.5, 9, 4.5, 1.5]);
    expect(() => checkVenue(plan.venue)).not.toThrow();
  });
});

describe('the prompt', () => {
  test('explains every kind of place and the limits, and forbids inventing numbers', () => {
    for (const kind of Object.keys(FILE_KINDS)) expect(IMPORT_PROMPT).toContain(`"${kind}"`);
    expect(IMPORT_PROMPT).toContain('crowdflow-venue.json');
    expect(IMPORT_PROMPT).toMatch(/ask me for one real measurement/);
    expect(IMPORT_PROMPT).toMatch(/Do not invent staff numbers, service times or attendance/);
    expect(IMPORT_PROMPT).toContain('"notes"');
  });

  test('its example is a valid file', () => {
    const example = IMPORT_PROMPT.slice(IMPORT_PROMPT.indexOf('COMPLETE EXAMPLE'));
    expect(readVenueFile(example).ok).toBe(true);
  });
});
