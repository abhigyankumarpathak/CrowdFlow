import { categoryItem, newPlace } from '../sim/places';
import { exampleSettings, exampleVenue } from './defaults';

/**
 * Ready-made plans to start from. Every number is an estimate chosen to look
 * like a typical event of that kind, not a measurement of a real venue.
 */

const place = (category, id, name, changes = {}) => ({ ...newPlace(categoryItem(category), id, name), ...changes });
const at = (stationId, x, y, w, h) => ({ id: `place-${stationId}`, type: 'station', stationId, x, y, w, h });
const door = (type, n, x, y, w, h) => ({ id: `${type}-${n}`, type, x, y, w, h });
const piece = (type, n, x, y, w, h) => ({ id: `${type}-${n}`, type, x, y, w, h });
const stop = (places, percent = 100) => ({ places: [].concat(places), percent });

/**
 * New plans start with Lifelike visitors and needs on (user decision 2026-12-31). Plans saved before then have
 * neither setting, so they keep giving the results they always gave.
 */
const LIFELIKE = { lifelike: true, needs: true };

/** A food distribution: check in, then pick up supplies. The question CrowdFlow answers first. */
function foodDistribution() {
  const settings = exampleSettings();
  settings.arrivalPattern = 'early';
  // People line up before the doors open. Opening at minute 5 leaves about 50 to 70 people in line, close to the
  // average of 56 that the Nutrition Policy Institute (2025) counted at charitable food sites. Doors then stay open
  // for the usual two hours.
  settings.opensAtMinute = 5;
  settings.durationMinutes = 125;
  settings.crowd = 'needs';
  Object.assign(settings, LIFELIKE);
  settings.stations = [
    { ...settings.stations[0] },
    { ...settings.stations[1] },
    place('restroom', 'restrooms', 'Restrooms', { spots: 2, visitPercent: 15 }),
    place('seating', 'seating', 'Rest area', { spots: 16, serviceSeconds: 600, visitPercent: 15 }),
  ];
  settings.visitorGroups = [
    {
      id: 'households',
      name: 'Households picking up food',
      share: 100,
      stops: [stop('check-in'), stop('restrooms', 15), stop('pickup'), stop('seating', 15)],
    },
  ];
  const venue = exampleVenue();
  venue.objects = venue.objects.filter((o) => o.type !== 'booth' && o.type !== 'table');
  venue.objects.push(
    at('restrooms', 26, 0, 4, 2.5),
    at('seating', 22, 13, 4, 3),
    piece('table', 1, 16, 8, 2, 1),
    piece('table', 2, 19, 8, 2, 1),
    piece('table', 3, 22, 8, 2, 1),
  );
  return { name: 'Food distribution', settings, venue };
}

/** A campus career fair: register, then visit employer booths between classes. */
function careerFair() {
  const booths = ['Engineering firm', 'Hospital', 'Bank', 'City services', 'Tech startup', 'Nonprofit'];
  const boothIds = booths.map((_, i) => `employer-${i + 1}`);
  const settings = {
    attendance: 600,
    crowd: 'students',
    ...LIFELIKE,
    durationMinutes: 180,
    arrivalPattern: 'waves',
    customArrivals: [],
    totalStaff: 3,
    stations: [
      place('registration', 'registration', 'Registration', { staff: 2, serviceSeconds: 30, visitPercent: 100 }),
      place('info', 'info', 'Information desk', { staff: 1, serviceSeconds: 45 }),
      ...booths.map((name, i) => place('booth', boothIds[i], name, { spots: 6, serviceSeconds: 180 })),
      place('restroom', 'restrooms', 'Restrooms', { spots: 4 }),
      place('seating', 'seating', 'Seating', { spots: 20, serviceSeconds: 600 }),
    ],
    visitorGroups: [
      {
        id: 'job-seekers',
        name: 'Students looking for jobs',
        share: 60,
        stops: [
          stop('registration'),
          stop('info', 15),
          ...boothIds.map((id, i) => stop(id, [60, 50, 45, 40, 55, 35][i])),
          stop('restrooms', 20),
          stop('seating', 15),
        ],
      },
      {
        id: 'browsers',
        name: 'Students looking around',
        share: 40,
        stops: [stop('registration'), ...boothIds.map((id, i) => stop(id, [25, 20, 15, 15, 30, 20][i])), stop('restrooms', 15)],
      },
    ],
  };
  const boothSpots = [
    [11, 4],
    [18, 4],
    [25, 4],
    [11, 18],
    [18, 18],
    [25, 18],
  ];
  const venue = {
    width: 40,
    height: 25,
    objects: [
      door('entrance', 1, 0, 11, 1.5, 3),
      door('exit', 1, 38.5, 11, 1.5, 3),
      at('registration', 4, 6, 1, 4),
      at('info', 4, 18, 2, 1),
      ...boothIds.map((id, i) => at(id, boothSpots[i][0], boothSpots[i][1], 3, 2)),
      at('restrooms', 34, 0, 4, 2.5),
      at('seating', 33, 20, 5, 4),
      piece('table', 1, 31, 8, 2, 1),
      piece('table', 2, 31, 15, 2, 1),
    ],
  };
  return { name: 'Campus career fair', settings, venue };
}

/** An outdoor festival or charity day: security, food, a stage and plenty to do. */
function festival() {
  const settings = {
    attendance: 1500,
    crowd: 'browsers',
    ...LIFELIKE,
    durationMinutes: 240,
    arrivalPattern: 'steady',
    customArrivals: [],
    totalStaff: 11,
    stations: [
      place('security', 'security', 'Bag check', { staff: 3, serviceSeconds: 20 }),
      place('food', 'food-1', 'Food trucks', { staff: 3, serviceSeconds: 60 }),
      place('food', 'food-2', 'Food stand', { staff: 3, serviceSeconds: 60 }),
      place('water', 'water', 'Water station', { spots: 3 }),
      place('restroom', 'restrooms-1', 'Restrooms west', { spots: 6 }),
      place('restroom', 'restrooms-2', 'Restrooms east', { spots: 6 }),
      place('stage', 'stage', 'Main stage', { spots: 400, startMinute: 60, endMinute: 150 }),
      place('merch', 'merch', 'Merchandise', { staff: 1, serviceSeconds: 60 }),
      place('photo', 'photo', 'Photo spot', { spots: 1 }),
      place('activity', 'games', 'Family games', { spots: 20, serviceSeconds: 600 }),
      place('seating', 'seating', 'Picnic area', { spots: 40, serviceSeconds: 900 }),
      place('firstaid', 'firstaid', 'First aid', { staff: 1 }),
    ],
    visitorGroups: [
      {
        id: 'families',
        name: 'Families',
        share: 40,
        stops: [
          stop('security'),
          stop(['food-1', 'food-2'], 80),
          stop('games', 70),
          stop(['restrooms-1', 'restrooms-2'], 50),
          stop('photo', 35),
          stop('seating', 45),
          stop('firstaid', 2),
        ],
      },
      {
        id: 'fans',
        name: 'Music fans',
        share: 45,
        stops: [
          stop('security'),
          stop('water', 50),
          stop('stage', 90),
          stop(['food-1', 'food-2'], 60),
          stop(['restrooms-1', 'restrooms-2'], 50),
          stop('merch', 30),
          stop('firstaid', 2),
        ],
      },
      {
        id: 'quick',
        name: 'Quick visitors',
        share: 15,
        stops: [stop('security'), stop(['food-1', 'food-2'], 50), stop('water', 30)],
      },
    ],
  };
  const venue = {
    width: 50,
    height: 35,
    outdoor: true,
    objects: [
      door('entrance', 1, 2, 33.5, 4, 1.5),
      door('exit', 1, 44, 33.5, 4, 1.5),
      at('security', 2, 27, 4, 1),
      at('food-1', 4, 12, 3, 1.5),
      at('food-2', 43, 12, 3, 1.5),
      at('water', 24, 22, 1, 1),
      at('restrooms-1', 2, 2, 4, 2.5),
      at('restrooms-2', 44, 2, 4, 2.5),
      at('stage', 18, 1, 14, 4),
      at('merch', 36, 21, 3, 1.5),
      at('photo', 14, 22, 2, 2),
      at('games', 7, 18, 4, 4),
      at('seating', 30, 27, 6, 4),
      at('firstaid', 46, 24, 2, 2),
      piece('table', 1, 20, 28, 2, 1),
      piece('table', 2, 24, 28, 2, 1),
    ],
  };
  return { name: 'Outdoor festival', settings, venue };
}

export const SCENARIOS = [
  {
    key: 'food',
    title: 'Food distribution',
    summary: '400 people, 6 volunteers at check-in and pickup. How should you share them?',
    make: foodDistribution,
  },
  {
    key: 'career',
    title: 'Campus career fair',
    summary: '600 students in waves between classes, registration and six employer booths.',
    make: careerFair,
  },
  {
    key: 'festival',
    title: 'Outdoor festival',
    summary: '1,500 people over four hours: bag check, food, restrooms, a main stage and family games.',
    make: festival,
  },
];

/**
 * An empty room to build your own event in: a door in, a door out and one
 * place, since every plan needs at least one. Change the size, add places and
 * set your own numbers.
 */
export function blankEvent() {
  const checkIn = place('registration', 'check-in', 'Check-in', { staff: 2 });
  return {
    name: 'My event',
    settings: {
      attendance: 200,
      durationMinutes: 120,
      arrivalPattern: 'steady',
      customArrivals: [],
      totalStaff: 2,
      stations: [checkIn],
      ...LIFELIKE,
    },
    venue: {
      width: 30,
      height: 20,
      objects: [door('entrance', 1, 0, 9, 2, 1.5), door('exit', 1, 28, 9, 2, 1.5), at('check-in', 8, 9, 3, 1)],
    },
  };
}
