import { CATALOG_ITEMS, categoryItem, isStaffed, newPlace } from '../sim/places';
import { MAX_STATIONS, RANGES } from '../sim/settings';
import { VENUE_SIZE } from '../editor/objects';

/**
 * The CrowdFlow venue file: what someone's own AI chat returns after reading a
 * picture of their venue. Defined only here. Files are untrusted: everything is
 * checked, unknown fields are ignored, and nothing in them is ever run or shown
 * as anything but plain text.
 */
export const VENUE_FILE = {
  format: 'crowdflow-venue',
  version: 1,
  maxBytes: 200_000,
  size: VENUE_SIZE, // meters, for width and height
  maxObjects: 200,
  maxPlaces: MAX_STATIONS,
  minSide: 0.5, // meters
  maxName: 40,
  maxNotes: 20,
  maxNoteLength: 300,
};

/** Layout pieces nobody visits, as the file names them, and what they become. */
export const FILE_PIECES = {
  entrance: { type: 'entrance', label: 'Entrance', about: 'a door or gate where people come in' },
  exit: { type: 'exit', label: 'Exit', about: 'a door or gate where people leave (it can be the same opening as an entrance, drawn twice side by side)' },
  wall: { type: 'wall', label: 'Wall', about: 'a wall, fence, pillar, rope line or anything people cannot walk through' },
  table: { type: 'table', label: 'Table', about: 'a table, counter or bench that nobody is served at' },
  // Saved plans call this type "booth", from before booths were places people visit.
  display: { type: 'booth', label: 'Display', about: 'any other furniture people walk around, such as a stand, rack, plant or stage platform nobody visits' },
};

/** Kinds of place people visit, from the catalog. */
export const FILE_KINDS = Object.fromEntries(CATALOG_ITEMS.map((item) => [item.category, item]));

const EXAMPLE = {
  format: VENUE_FILE.format,
  version: VENUE_FILE.version,
  name: 'Church hall food distribution',
  venue: { width: 24, height: 16, outdoor: false },
  objects: [
    { type: 'entrance', x: 0, y: 7, w: 1, h: 2 },
    { type: 'exit', x: 23, y: 7, w: 1, h: 2 },
    { type: 'wall', x: 10, y: 0, w: 0.5, h: 6 },
    { type: 'table', x: 4, y: 3, w: 2, h: 1 },
    { type: 'display', x: 15, y: 12, w: 2, h: 2 },
    { type: 'place', kind: 'registration', name: 'Check-in', x: 5, y: 6, w: 3, h: 1 },
    { type: 'place', kind: 'pickup', name: 'Food pickup', x: 15, y: 6, w: 3, h: 1 },
    { type: 'place', kind: 'restroom', name: 'Restrooms', x: 20, y: 0, w: 4, h: 3 },
  ],
  notes: [
    'The room width (24 m) was given by the user. Everything else is scaled from it.',
    'The restrooms are behind a door in the photo, so their size is a guess.',
  ],
};
export const EXAMPLE_FILE = JSON.stringify(EXAMPLE, null, 2);

// Control characters and markup characters have no place in a name or note.
const plain = (value, max) =>
  [...String(value)]
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 || c === '<' || c === '>' ? ' ' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const round = (n) => Math.round(n * 100) / 100;

/** Take the JSON out of what an AI chat returned: bare, in a code block, or with words around it. */
export function extractJson(text) {
  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  const inside = fenced ? fenced[1] : text;
  const start = inside.indexOf('{');
  const end = inside.lastIndexOf('}');
  return start >= 0 && end > start ? inside.slice(start, end + 1) : inside.trim();
}

/**
 * Read and check a venue file. Returns `{ ok: true, file, fixes }`, where
 * `fixes` lists small things that were corrected, or `{ ok: false, problems }`
 * with every problem found, in plain words.
 */
export function readVenueFile(text) {
  if (typeof text !== 'string' || !text.trim()) return fail(['The file is empty.']);
  if (new Blob([text]).size > VENUE_FILE.maxBytes) {
    return fail([`The file is larger than ${VENUE_FILE.maxBytes / 1000} KB. A venue file is usually under 20 KB, so this is probably not one.`]);
  }
  let data;
  try {
    data = JSON.parse(extractJson(text));
  } catch (e) {
    return fail([`This isn’t valid JSON, so it can’t be read (${plain(e.message, 120)}). Ask for the file again, as JSON only.`]);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(['The file should be one JSON object, starting with {.']);

  const problems = [];
  const fixes = [];
  if (data.format !== VENUE_FILE.format) problems.push(`"format" should be "${VENUE_FILE.format}".`);
  if (data.version !== VENUE_FILE.version) {
    problems.push(
      typeof data.version === 'number' && data.version > VENUE_FILE.version
        ? `This file is version ${data.version}, made for a newer CrowdFlow. This site reads version ${VENUE_FILE.version}.`
        : `"version" should be ${VENUE_FILE.version}.`,
    );
  }

  const venue = data.venue && typeof data.venue === 'object' ? data.venue : null;
  const [minSize, maxSize] = VENUE_FILE.size;
  const side = (value, label) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      problems.push(`The venue’s ${label} is missing. Give it in meters.`);
      return null;
    }
    if (value < minSize || value > maxSize) {
      problems.push(`The venue’s ${label} is ${value} m. It must be from ${minSize} to ${maxSize} m.`);
      return null;
    }
    return value;
  };
  const width = venue ? side(venue.width, 'width') : null;
  const height = venue ? side(venue.height, 'length (height)') : null;
  if (!venue) problems.push('The file has no "venue" with a width and height.');

  const list = Array.isArray(data.objects) ? data.objects : null;
  if (!list) problems.push('The file has no "objects" list.');
  else if (list.length > VENUE_FILE.maxObjects) problems.push(`The file has ${list.length} objects. CrowdFlow handles up to ${VENUE_FILE.maxObjects}.`);

  const objects = [];
  if (list && list.length <= VENUE_FILE.maxObjects) {
    list.forEach((raw, i) => {
      const where = `Object ${i + 1}`;
      if (!raw || typeof raw !== 'object') {
        problems.push(`${where} isn’t an object.`);
        return;
      }
      const type = typeof raw.type === 'string' ? raw.type.toLowerCase() : '';
      const isPlace = type === 'place';
      if (!isPlace && !FILE_PIECES[type]) {
        problems.push(`${where} has type "${plain(raw.type ?? '', 30)}". Use one of: ${[...Object.keys(FILE_PIECES), 'place'].join(', ')}.`);
        return;
      }
      const label = isPlace ? `${where} (${plain(raw.name ?? raw.kind ?? 'place', 40)})` : `${where} (${FILE_PIECES[type].label})`;
      const numbers = ['x', 'y', 'w', 'h'].map((k) => raw[k]);
      if (numbers.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
        problems.push(`${label} needs x, y, w and h as numbers in meters.`);
        return;
      }
      let [x, y, w, h] = numbers;
      if (w < VENUE_FILE.minSide || h < VENUE_FILE.minSide) {
        if (w <= 0 || h <= 0) {
          problems.push(`${label} has no size. w and h must be at least ${VENUE_FILE.minSide} m.`);
          return;
        }
        w = Math.max(w, VENUE_FILE.minSide);
        h = Math.max(h, VENUE_FILE.minSide);
        fixes.push(`${label} was thinner than ${VENUE_FILE.minSide} m, so it was made ${VENUE_FILE.minSide} m.`);
      }
      let kind = null;
      if (isPlace) {
        kind = typeof raw.kind === 'string' ? raw.kind.toLowerCase() : '';
        if (!FILE_KINDS[kind]) {
          problems.push(`${label} has kind "${plain(raw.kind ?? '', 30)}". Use one of: ${Object.keys(FILE_KINDS).join(', ')}.`);
          return;
        }
      }
      const object = { type: isPlace ? 'place' : type, x, y, w, h, label };
      if (isPlace) {
        object.kind = kind;
        object.name = plain(raw.name ?? '', VENUE_FILE.maxName) || FILE_KINDS[kind].label;
        if (raw.staff !== undefined) {
          if (Number.isInteger(raw.staff) && raw.staff >= 1 && raw.staff <= RANGES.staff[1]) object.staff = raw.staff;
          else fixes.push(`${label}: staff must be a whole number from 1 to ${RANGES.staff[1]}, so it was left for you to set.`);
        }
      }
      objects.push(object);
    });
  }

  const places = objects.filter((o) => o.type === 'place');
  if (places.length > VENUE_FILE.maxPlaces) {
    problems.push(`The file has ${places.length} places people visit. CrowdFlow handles up to ${VENUE_FILE.maxPlaces}. Merge similar ones, such as a row of booths, or leave some out.`);
  }

  // Keep everything inside the venue: pull in what pokes out a little, refuse what is outside.
  if (width && height) {
    for (const o of objects) {
      if (o.x >= width || o.y >= height || o.x + o.w <= 0 || o.y + o.h <= 0) {
        problems.push(`${o.label} is outside the ${width} × ${height} m venue (x ${o.x}, y ${o.y}).`);
        continue;
      }
      const before = [o.x, o.y, o.w, o.h].join();
      o.w = Math.min(o.w, width);
      o.h = Math.min(o.h, height);
      o.x = Math.min(Math.max(0, o.x), width - o.w);
      o.y = Math.min(Math.max(0, o.y), height - o.h);
      if ([o.x, o.y, o.w, o.h].join() !== before) fixes.push(`${o.label} went past the edge of the venue, so it was moved inside.`);
    }
  }

  // Names must be different, so visitor paths and results can tell places apart.
  const used = new Set();
  for (const place of places) {
    let name = place.name;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${place.name.slice(0, VENUE_FILE.maxName - 3)} ${n}`;
    if (name !== place.name) fixes.push(`Two places were called "${place.name}", so one is now "${name}".`);
    place.name = name;
    used.add(name.toLowerCase());
  }

  const notes = (Array.isArray(data.notes) ? data.notes : typeof data.notes === 'string' ? [data.notes] : [])
    .filter((n) => typeof n === 'string' && n.trim())
    .slice(0, VENUE_FILE.maxNotes)
    .map((n) => plain(n, VENUE_FILE.maxNoteLength));

  const event = readEvent(data.event, fixes);
  const paths = readPaths(data.visitorPaths, places, fixes);

  if (problems.length) return fail(problems);
  for (const o of objects) delete o.label;
  return {
    ok: true,
    fixes,
    file: {
      name: plain(data.name ?? '', 80) || 'Imported venue',
      width,
      height,
      outdoor: data.venue.outdoor === true,
      objects,
      notes,
      event,
      paths,
    },
  };
}

function fail(problems) {
  return { ok: false, problems };
}

/** Optional event numbers, only if the person gave them. Out-of-range values are dropped, not guessed. */
function readEvent(raw, fixes) {
  if (!raw || typeof raw !== 'object') return {};
  const event = {};
  const take = (key, min, max, label) => {
    if (raw[key] === undefined) return;
    if (Number.isInteger(raw[key]) && raw[key] >= min && raw[key] <= max) event[key] = raw[key];
    else fixes.push(`${label} must be a whole number from ${min} to ${max}, so it was left for you to set.`);
  };
  take('attendance', 1, 5000, 'Attendance');
  take('durationMinutes', 15, 720, 'Event length');
  return event;
}

/** Optional visitor paths, naming places by name. Stops that name no place are dropped. */
function readPaths(raw, places, fixes) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const byName = new Map(places.map((p) => [p.name.toLowerCase(), p]));
  const paths = [];
  for (const path of raw.slice(0, 8)) {
    if (!path || typeof path !== 'object' || !Array.isArray(path.stops)) continue;
    const stops = [];
    for (const stop of path.stops.slice(0, 20)) {
      const names = Array.isArray(stop?.places) ? stop.places : [];
      const found = names.map((n) => byName.get(String(n).toLowerCase())).filter(Boolean);
      if (!found.length) {
        fixes.push(`A visitor path stop named ${names.map((n) => `"${plain(n, 40)}"`).join(', ') || 'no place'}, which isn’t in the file, so it was left out.`);
        continue;
      }
      const percent = Number.isFinite(stop.percent) ? Math.round(Math.min(100, Math.max(1, stop.percent))) : 100;
      stops.push({ places: [...new Set(found)], percent });
    }
    if (stops.length) {
      paths.push({
        name: plain(path.name ?? '', VENUE_FILE.maxName) || `Visitor group ${paths.length + 1}`,
        share: Number.isFinite(path.share) ? Math.min(100, Math.max(0, path.share)) : 100,
        stops,
      });
    }
  }
  if (!paths.length) return null;
  // Shares must add up to 100.
  const total = paths.reduce((s, p) => s + p.share, 0);
  if (Math.round(total) !== 100) {
    fixes.push('The visitor groups’ shares didn’t add up to 100%, so they were scaled to fit.');
    let given = 0;
    paths.forEach((p, i) => {
      p.share = i === paths.length - 1 ? 100 - given : Math.round(total ? (p.share / total) * 100 : 100 / paths.length);
      given += p.share;
    });
  }
  return paths;
}

/**
 * A new plan from a checked file. `width` rescales everything to the real
 * width of the venue. Staff numbers, service times and attendance the file
 * didn't give are starting values from the catalog, for the organizer to set.
 */
export function planFromFile(file, { width = file.width, base } = {}) {
  const scale = width / file.width;
  const sized = (n) => round(n * scale);
  const [minSize, maxSize] = VENUE_FILE.size;
  const venueWidth = Math.min(maxSize, Math.max(minSize, round(width)));
  const venueHeight = Math.min(maxSize, Math.max(minSize, sized(file.height)));
  const stations = [];
  const objects = [];
  const idFor = new Map();
  for (const o of file.objects) {
    const id = crypto.randomUUID();
    const box = {
      x: Math.min(sized(o.x), venueWidth - VENUE_FILE.minSide),
      y: Math.min(sized(o.y), venueHeight - VENUE_FILE.minSide),
      w: Math.max(VENUE_FILE.minSide, sized(o.w)),
      h: Math.max(VENUE_FILE.minSide, sized(o.h)),
    };
    box.w = Math.min(box.w, venueWidth - box.x);
    box.h = Math.min(box.h, venueHeight - box.y);
    if (o.type === 'place') {
      const item = categoryItem(o.kind);
      const place = newPlace(item, id, o.name);
      if (isStaffed(place)) place.staff = o.staff ?? 1;
      stations.push(place);
      idFor.set(o, id);
      objects.push({ id, type: 'station', ...box, stationId: id });
    } else {
      objects.push({ id, type: FILE_PIECES[o.type].type, ...box });
    }
  }
  const defaults = base ?? {};
  const settings = {
    attendance: file.event.attendance ?? defaults.attendance ?? 200,
    durationMinutes: file.event.durationMinutes ?? defaults.durationMinutes ?? 120,
    arrivalPattern: defaults.arrivalPattern ?? 'steady',
    customArrivals: defaults.arrivalPattern === 'custom' ? defaults.customArrivals : [],
    totalStaff: stations.filter(isStaffed).reduce((s, p) => s + p.staff, 0),
    stations,
    lifelike: defaults.lifelike ?? true,
    needs: defaults.needs ?? true,
    ...(defaults.crowd && { crowd: defaults.crowd }),
  };
  if (file.paths) {
    settings.visitorGroups = file.paths.map((p) => ({
      id: crypto.randomUUID(),
      name: p.name,
      share: p.share,
      stops: p.stops.map((stop) => ({ places: stop.places.map((place) => idFor.get(place)), percent: stop.percent })),
    }));
  }
  return {
    name: file.name.slice(0, 80),
    settings,
    venue: { width: venueWidth, height: venueHeight, ...(file.outdoor && { outdoor: true }), objects },
  };
}

/** A message to paste back into the AI chat, asking it to fix the file. */
export function fixRequest(problems) {
  return [
    'CrowdFlow couldn’t read the venue file you made. Please fix these problems and send the whole file again, as JSON only:',
    ...problems.map((p, i) => `${i + 1}. ${p}`),
  ].join('\n');
}
