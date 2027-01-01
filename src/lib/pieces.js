/**
 * Saved pieces: a selection of the floor plan, such as a check-in area,
 * kept in this browser to reuse in any plan. A piece holds objects and the
 * settings of any places among them, never anything about a person.
 */
const KEY = 'crowdflow.pieces';
const MAX_PIECES = 40;
const MAX_OBJECTS = 80;

const number = (v) => typeof v === 'number' && Number.isFinite(v);

/** A piece from storage, or null when it doesn't look like one. Plans are checked again when they are saved. */
function clean(piece) {
  if (!piece || typeof piece !== 'object') return null;
  const { id, name, w, h, objects, places } = piece;
  if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || name.length > 40) return null;
  if (!number(w) || !number(h) || w <= 0 || h <= 0 || w > 200 || h > 200) return null;
  if (!Array.isArray(objects) || !objects.length || objects.length > MAX_OBJECTS) return null;
  const ok = objects.every((o) => o && typeof o.type === 'string' && [o.x, o.y, o.w, o.h].every(number));
  if (!ok || !places || typeof places !== 'object') return null;
  return { id, name, w, h, objects, places };
}

export function loadPieces() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.map(clean).filter(Boolean).slice(0, MAX_PIECES) : [];
  } catch {
    return [];
  }
}

function store(pieces) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pieces));
    return true;
  } catch {
    // Private windows may refuse storage.
    return false;
  }
}

/**
 * Make a piece from some objects of a plan: positions measured from the
 * top-left of the selection, and a copy of the settings of every place.
 */
export function makePiece({ settings, venue }, ids, name) {
  const objects = venue.objects.filter((o) => ids.includes(o.id));
  if (!objects.length) return null;
  const left = Math.min(...objects.map((o) => o.x));
  const top = Math.min(...objects.map((o) => o.y));
  const right = Math.max(...objects.map((o) => o.x + o.w));
  const bottom = Math.max(...objects.map((o) => o.y + o.h));
  const places = {};
  for (const o of objects) {
    const station = o.type === 'station' && settings.stations.find((s) => s.id === o.stationId);
    if (station) places[o.stationId] = station;
  }
  return {
    id: crypto.randomUUID(),
    name: name.trim().slice(0, 40),
    w: right - left,
    h: bottom - top,
    objects: objects.map((o) => {
      const copy = { ...o, x: o.x - left, y: o.y - top };
      delete copy.locked;
      if (copy.queue) copy.queue = copy.queue.map(([x, y]) => [x - left, y - top]);
      return copy;
    }),
    places,
  };
}

/** Save a piece first in the list. Returns the new list, or null if this browser refuses storage. */
export function savePiece(pieces, piece) {
  const next = [piece, ...pieces.filter((p) => p.id !== piece.id)].slice(0, MAX_PIECES);
  return store(next) ? next : null;
}

export function removePiece(pieces, id) {
  const next = pieces.filter((p) => p.id !== id);
  store(next);
  return next;
}

/** How many places a piece adds. */
export const placesIn = (piece) => piece.objects.filter((o) => o.type === 'station').length;
