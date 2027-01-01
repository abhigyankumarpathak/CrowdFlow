/**
 * The kinds of places people visit, and the catalog organizers pick from.
 * A place is one entry in `settings.stations`. Plans from the prototype have
 * no `kind`, and are staffed stations, exactly as before.
 */

export const PLACE_KINDS = {
  staffed: { label: 'Served by staff', hint: 'A line, staff and a service time, like check-in.' },
  self: { label: 'Self-service', hint: 'A line and a number of spots with no staff, like restrooms.' },
  stay: { label: 'Stay a while', hint: 'Room for a number of people who stay for a time, like a booth.' },
  scheduled: { label: 'Scheduled', hint: 'Open between two times. Everyone leaves when it ends, like a talk.' },
};

/**
 * What can be placed, grouped so the list is easy to scan. Sizes are meters.
 * Service times and shares are starting values to change, not measurements.
 */
export const CATALOG = [
  {
    group: 'Arrival',
    items: [
      { category: 'registration', label: 'Registration', kind: 'staffed', w: 3, h: 1, serviceSeconds: 60, visitPercent: 100 },
      { category: 'security', label: 'Security check', kind: 'staffed', w: 2, h: 1, serviceSeconds: 20, visitPercent: 100 },
      { category: 'tickets', label: 'Ticket scan', kind: 'staffed', w: 2, h: 1, serviceSeconds: 8, visitPercent: 100 },
    ],
  },
  {
    group: 'Service',
    items: [
      { category: 'food', label: 'Food and drink', kind: 'staffed', w: 3, h: 1.5, serviceSeconds: 90, visitPercent: 60 },
      { category: 'pickup', label: 'Supply pickup', kind: 'staffed', w: 3, h: 1, serviceSeconds: 30, visitPercent: 90 },
      { category: 'info', label: 'Information desk', kind: 'staffed', w: 2, h: 1, serviceSeconds: 45, visitPercent: 15 },
      { category: 'merch', label: 'Merchandise', kind: 'staffed', w: 3, h: 1.5, serviceSeconds: 75, visitPercent: 20 },
      { category: 'firstaid', label: 'First aid', kind: 'staffed', w: 2, h: 2, serviceSeconds: 300, visitPercent: 2 },
    ],
  },
  {
    group: 'Activities',
    items: [
      { category: 'stage', label: 'Stage or talk', kind: 'scheduled', w: 6, h: 3, spots: 150, startMinute: 30, endMinute: 60, visitPercent: 50 },
      { category: 'booth', label: 'Exhibitor booth', kind: 'stay', w: 3, h: 2, spots: 4, serviceSeconds: 240, visitPercent: 50 },
      { category: 'activity', label: 'Game or activity', kind: 'stay', w: 3, h: 3, spots: 8, serviceSeconds: 300, visitPercent: 30 },
      { category: 'photo', label: 'Photo spot', kind: 'self', w: 2, h: 2, spots: 1, serviceSeconds: 45, visitPercent: 20 },
      { category: 'seating', label: 'Seating area', kind: 'stay', w: 4, h: 3, spots: 30, serviceSeconds: 900, visitPercent: 25 },
    ],
  },
  {
    group: 'Comfort',
    items: [
      { category: 'restroom', label: 'Restrooms', kind: 'self', w: 3, h: 2, spots: 4, serviceSeconds: 150, visitPercent: 30 },
      { category: 'water', label: 'Water station', kind: 'self', w: 1, h: 1, spots: 2, serviceSeconds: 20, visitPercent: 25 },
    ],
  },
];

export const CATALOG_ITEMS = CATALOG.flatMap((g) => g.items);
export const categoryItem = (category) => CATALOG_ITEMS.find((i) => i.category === category) ?? null;

/** Colors for each kind of place, used on the floor plan and in 3D. Text is white on every fill. */
export const CATEGORY_COLORS = {
  registration: '#1e3a8a',
  security: '#374151',
  tickets: '#1e40af',
  food: '#9a3412',
  pickup: '#1e3a8a',
  info: '#0e7490',
  merch: '#6b21a8',
  firstaid: '#b91c1c',
  stage: '#7c2d12',
  booth: '#5b21b6',
  activity: '#a16207',
  photo: '#be185d',
  seating: '#3f6212',
  restroom: '#155e75',
  water: '#0369a1',
};
/** A place's color: the organizer's own, or the color for its kind. */
export const placeColor = (station) => station?.color ?? CATEGORY_COLORS[station?.category] ?? '#1e3a8a';

export const kindOf = (station) => station.kind ?? 'staffed';
export const isStaffed = (station) => kindOf(station) === 'staffed';

/** How many people a place serves or holds at once. */
export function serversOf(station) {
  return isStaffed(station) ? station.staff : station.spots ?? 1;
}

/** A new place from the catalog, with its starting settings. */
export function newPlace(item, id, name) {
  const place = { id, name, category: item.category, staff: 0, serviceSeconds: item.serviceSeconds ?? 60 };
  if (item.kind !== 'staffed') place.kind = item.kind;
  if (item.spots) place.spots = item.spots;
  if (item.kind === 'scheduled') Object.assign(place, { startMinute: item.startMinute, endMinute: item.endMinute });
  place.visitPercent = item.visitPercent;
  return place;
}

/** The catalog's starting values for a place, keeping its name, staff and identity. */
export function defaultsFor(station) {
  const item = categoryItem(station.category);
  if (!item) return station;
  const fresh = newPlace(item, station.id, station.name);
  return { ...fresh, staff: isStaffed(fresh) ? Math.max(1, station.staff) : 0 };
}

const clockOf = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** One short line about a place, for lists: who serves it and how long people take. */
export function placeSummary(station) {
  const kind = kindOf(station);
  const spots = station.spots ?? 1;
  if (kind === 'staffed') {
    return `${station.staff} staff · ${station.serviceSeconds} s per ${station.groupsTogether ? 'group' : 'visitor'}`;
  }
  if (kind === 'self') return `${spots} at once · ${station.serviceSeconds} s each`;
  if (kind === 'stay') return `Room for ${spots} · about ${Math.max(1, Math.round(station.serviceSeconds / 60))} min`;
  if (kind === 'scheduled') return `${clockOf(station.startMinute ?? 0)} to ${clockOf(station.endMinute ?? 0)} · room for ${spots}`;
  return '';
}
