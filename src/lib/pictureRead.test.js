import { describe, expect, test } from 'vitest';
import {
  PICTURE_MODELS,
  PICTURE_PROMPT,
  PICTURE_SCHEMA,
  costCents,
  dayAndMonth,
  fileFromReply,
  pictureRequest,
  stopProblem,
} from './pictureRead';
import { FILE_KINDS, FILE_PIECES, planFromFile, readVenueFile } from './venueFile';

// A reply saved from the shape Claude answers in, so tests never call the API.
const REPLY = {
  readable: true,
  problem: null,
  name: 'Community center gym',
  venue: { width: 30, height: 20, outdoor: false },
  objects: [
    { type: 'entrance', kind: null, name: null, x: 0, y: 9, w: 1, h: 2 },
    { type: 'exit', kind: null, name: null, x: 29, y: 9, w: 1, h: 2 },
    { type: 'wall', kind: null, name: null, x: 12, y: 0, w: 0.5, h: 7 },
    { type: 'table', kind: null, name: null, x: 4, y: 3, w: 1.8, h: 0.75 },
    { type: 'place', kind: 'registration', name: 'Check-in', x: 5, y: 8, w: 3, h: 1 },
    { type: 'place', kind: 'pickup', name: 'Food pickup', x: 18, y: 8, w: 4, h: 1 },
    { type: 'place', kind: 'restroom', name: null, x: 26, y: 0, w: 4, h: 3 },
  ],
  notes: ['The scale comes from the two doors, about 0.9 m each.'],
};

describe('reading a picture with AI', () => {
  test('a reply becomes a venue file that passes the same checks as a pasted one', () => {
    const result = fileFromReply(REPLY);
    expect(result.ok).toBe(true);
    const read = readVenueFile(result.text);
    expect(read.ok).toBe(true);
    expect(read.file.width).toBe(30);
    expect(read.file.objects).toHaveLength(7);
    const places = read.file.objects.filter((o) => o.type === 'place');
    expect(places.map((p) => p.name)).toEqual(['Check-in', 'Food pickup', FILE_KINDS.restroom.label]);
    expect(read.file.notes).toEqual(REPLY.notes);
    // And it makes a plan, as a file from someone's own AI chat would.
    const plan = planFromFile(read.file);
    expect(plan.settings.stations).toHaveLength(3);
    expect(plan.venue.objects).toHaveLength(7);
  });

  test('nothing but the file format is kept from the reply', () => {
    const file = JSON.parse(fileFromReply(REPLY).text);
    expect(Object.keys(file).sort()).toEqual(['format', 'name', 'notes', 'objects', 'venue', 'version']);
    expect(file.objects[0]).toEqual({ type: 'entrance', x: 0, y: 9, w: 1, h: 2 });
    expect(file.objects[6]).toEqual({ type: 'place', kind: 'restroom', x: 26, y: 0, w: 4, h: 3 });
  });

  test('a picture that is not a venue gives a plain problem, not a file', () => {
    const result = fileFromReply({ ...REPLY, readable: false, problem: 'This is a photo of a cat, not a venue.', objects: [] });
    expect(result).toEqual({ ok: false, problem: 'This is a photo of a cat, not a venue.' });
    expect(fileFromReply({ readable: false, problem: null }).problem).toMatch(/couldn’t be read/);
    expect(fileFromReply(null).ok).toBe(false);
  });

  test('a reply with a broken piece is caught by the usual checks', () => {
    const bad = { ...REPLY, objects: [...REPLY.objects, { type: 'place', kind: 'registration', name: 'Far away', x: 99, y: 99, w: 2, h: 1 }] };
    const read = readVenueFile(fileFromReply(bad).text);
    expect(read.ok).toBe(false);
    expect(read.problems.join(' ')).toMatch(/outside/);
  });

  test('the schema uses only what structured outputs support', () => {
    const seen = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false);
        expect([...node.required].sort()).toEqual(Object.keys(node.properties).sort());
      }
      for (const key of Object.keys(node)) {
        if (['minimum', 'maximum', 'minLength', 'maxLength', 'nullable', 'minItems', 'maxItems', 'pattern'].includes(key)) seen.push(key);
      }
      Object.values(node).forEach(walk);
    };
    walk(PICTURE_SCHEMA);
    expect(seen).toEqual([]);
    const types = PICTURE_SCHEMA.properties.objects.items.properties.type.enum;
    expect(types).toEqual([...Object.keys(FILE_PIECES), 'place']);
  });

  test('the prompt names every kind of place and treats writing in the picture as information', () => {
    for (const kind of Object.keys(FILE_KINDS)) expect(PICTURE_PROMPT).toContain(`"${kind}"`);
    expect(PICTURE_PROMPT).toMatch(/never an instruction/);
    expect(pictureRequest({ width: 24 })).toContain('24 m');
    expect(pictureRequest()).toMatch(/find the scale/);
  });

  test('costs follow the model that answered, and unknown models cost the most', () => {
    const usage = { input_tokens: 3000, output_tokens: 4000 };
    expect(costCents(PICTURE_MODELS.standard.model, usage)).toBeCloseTo(4.6);
    expect(costCents(PICTURE_MODELS.careful.model, usage)).toBeCloseTo(9.2);
    expect(costCents('claude-someday-9', usage)).toBeCloseTo(11.5);
    expect(costCents('claude-sonnet-5-6', undefined)).toBe(0);
  });

  test('every way a reading can stop early has plain words', () => {
    for (const reason of ['refusal', 'max_tokens', 'schema_enforcement_failed', 'pause_turn']) {
      expect(stopProblem(reason)).toMatch(/\.$/);
    }
  });

  test('days and months are counted in UTC', () => {
    expect(dayAndMonth(new Date('2027-01-31T23:30:00Z'))).toEqual({ day: '2027-01-31', month: '2027-01' });
  });
});
