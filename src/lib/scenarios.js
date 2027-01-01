import { categoryItem, newPlace } from '../sim/places';
import { exampleSettings, exampleVenue } from './defaults';

/**
 * Ready-made plans to start from. Every number is an estimate chosen to look
 * like a typical event of that kind, not a measurement of a real venue.
 */

const place = (category, id, name, changes = {}) => ({ ...newPlace(categoryItem(category), id, name), ...changes });
/**
 * A place on the floor plan. `front` is the side people come to and line up at
 * ('up', 'down', 'left' or 'right'); staff stand on the opposite side, usually
 * with their backs to the nearest wall, facing the people coming in.
 */
const at = (stationId, x, y, w, h, front) => ({ id: `place-${stationId}`, type: 'station', stationId, x, y, w, h, ...(front && { front }) });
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
    place('restroom', 'restrooms', 'Restrooms', { spots: 4, visitPercent: 15 }),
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
  venue.objects = venue.objects
    .filter((o) => o.type !== 'booth' && o.type !== 'table')
    // Volunteers stand with their backs to the wall, facing the line.
    .map((o) => (o.type === 'station' ? { ...o, front: 'down' } : o));
  venue.objects.push(
    at('restrooms', 26, 0, 4, 2.5, 'down'),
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
      // Registration volunteers face the entrance; the line runs back toward the wall below the doors, clear of the booths.
      at('registration', 8, 16, 1, 3, 'left'),
      at('info', 3, 4, 1, 2, 'right'),
      // Booths face the aisle between the two rows.
      ...boothIds.map((id, i) => at(id, boothSpots[i][0], boothSpots[i][1], 3, 2, i < 3 ? 'down' : 'up')),
      at('restrooms', 34, 0, 4, 2.5, 'down'),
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
      place('restroom', 'restrooms-1', 'Restrooms west', { spots: 10 }),
      place('restroom', 'restrooms-2', 'Restrooms east', { spots: 10 }),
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
      // Bag check faces the gate, with room for its line in front.
      at('security', 2, 24, 4, 1, 'down'),
      at('food-1', 4, 12, 3, 1.5, 'down'),
      at('food-2', 43, 12, 3, 1.5, 'down'),
      at('water', 24, 22, 1, 1, 'down'),
      at('restrooms-1', 2, 2, 4, 2.5, 'down'),
      at('restrooms-2', 44, 2, 4, 2.5, 'down'),
      at('stage', 18, 1, 14, 4, 'down'),
      at('merch', 36, 21, 3, 1.5, 'down'),
      at('photo', 14, 22, 2, 2, 'down'),
      at('games', 26, 14, 5, 4),
      at('seating', 30, 27, 6, 4),
      at('firstaid', 46, 24, 2, 2, 'left'),
      piece('table', 1, 20, 28, 2, 1),
      piece('table', 2, 24, 28, 2, 1),
    ],
  };
  return { name: 'Outdoor festival', settings, venue };
}

/** A scenery piece or floor, with what the organizer set on it. */
const decor = (type, n, x, y, w, h, own = {}) => ({ id: `${type}-${own.item ?? own.material ?? 'piece'}-${n}`, type, x, y, w, h, ...own });

/**
 * A stadium entrance before a game: bag check, then ticket scan, on a paved
 * plaza. Most fans arrive in the last half hour before kickoff.
 */
function stadiumEntrance() {
  const settings = {
    attendance: 2000,
    crowd: 'mixed',
    ...LIFELIKE,
    durationMinutes: 90,
    // Fans come closer to kickoff, in 15-minute counts (our estimate).
    arrivalPattern: 'custom',
    customArrivals: [150, 250, 350, 450, 500, 300],
    totalStaff: 16,
    stations: [
      place('security', 'security-1', 'Bag check north', { staff: 4, serviceSeconds: 20 }),
      place('security', 'security-2', 'Bag check south', { staff: 4, serviceSeconds: 20 }),
      place('tickets', 'tickets-1', 'Gate A', { staff: 1 }),
      place('tickets', 'tickets-2', 'Gate B', { staff: 1 }),
      place('tickets', 'tickets-3', 'Gate C', { staff: 1 }),
      place('food', 'food', 'Concessions', { staff: 3, serviceSeconds: 60 }),
      place('merch', 'merch', 'Team store', { staff: 1 }),
      place('info', 'info', 'Guest services', { staff: 1 }),
      place('restroom', 'restrooms', 'Restrooms', { spots: 8 }),
    ],
    visitorGroups: [
      {
        id: 'fans',
        name: 'Fans',
        share: 85,
        stops: [
          stop(['security-1', 'security-2']),
          stop(['tickets-1', 'tickets-2', 'tickets-3']),
          stop('food', 35),
          stop('restrooms', 20),
          stop('merch', 10),
          stop('info', 4),
        ],
      },
      {
        id: 'regulars',
        name: 'Season ticket holders',
        share: 15,
        stops: [stop(['security-1', 'security-2']), stop(['tickets-1', 'tickets-2', 'tickets-3']), stop('food', 20)],
      },
    ],
  };
  const venue = {
    width: 60,
    height: 30,
    outdoor: true,
    theme: 'cool',
    objects: [
      decor('floor', 1, 0, 0, 60, 30, { material: 'pavement' }),
      door('entrance', 1, 0, 6, 1.5, 4),
      door('entrance', 2, 0, 20, 1.5, 4),
      door('exit', 1, 58.5, 6, 1.5, 4),
      door('exit', 2, 58.5, 20, 1.5, 4),
      // Bag checks and gates face the entrances.
      at('security-1', 14, 5, 1, 4, 'left'),
      at('security-2', 14, 21, 1, 4, 'left'),
      at('tickets-1', 32, 4, 1, 3, 'left'),
      at('tickets-2', 32, 13.5, 1, 3, 'left'),
      at('tickets-3', 32, 23, 1, 3, 'left'),
      at('food', 46, 1, 3, 1.5, 'down'),
      at('merch', 46, 27.5, 3, 1.5, 'up'),
      at('info', 40, 14.5, 2, 1, 'down'),
      at('restrooms', 53, 0, 5, 2.5, 'down'),
      decor('scenery', 1, 20, 14.75, 4, 0.5, { item: 'fence' }),
      decor('scenery', 2, 25, 14.75, 4, 0.5, { item: 'fence' }),
      decor('scenery', 1, 8, 2, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 2, 8, 27.5, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 3, 40, 8, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 4, 40, 21.5, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 1, 36, 13.5, 3, 0.5, { item: 'banner', label: 'Welcome, fans' }),
      decor('scenery', 1, 50, 10, 0.5, 0.5, { item: 'bin' }),
      decor('scenery', 2, 50, 19.5, 0.5, 0.5, { item: 'bin' }),
    ],
  };
  return { name: 'Stadium entrance', settings, venue };
}

/**
 * A school orientation: families check in, pick up student ID cards, hear a
 * welcome talk, then walk the club fair.
 */
function schoolOrientation() {
  const clubs = ['Clubs and sports', 'Tutoring center', 'Library', 'Student council'];
  const clubIds = clubs.map((_, i) => `club-${i + 1}`);
  const settings = {
    attendance: 500,
    crowd: 'families',
    ...LIFELIKE,
    durationMinutes: 150,
    arrivalPattern: 'early',
    customArrivals: [],
    totalStaff: 6,
    stations: [
      // A family checks in, and picks up its student's card, in one turn.
      place('registration', 'check-in', 'Check-in', { staff: 3, serviceSeconds: 45, groupsTogether: true }),
      place('info', 'id-cards', 'Student ID cards', { staff: 2, serviceSeconds: 60, groupsTogether: true }),
      place('stage', 'talk', 'Welcome talk', { spots: 260, startMinute: 30, endMinute: 60 }),
      ...clubs.map((name, i) => place('booth', clubIds[i], name, { spots: 6, serviceSeconds: 180 })),
      place('merch', 'store', 'School store', { staff: 1 }),
      // Everyone leaves the talk at once, so the restrooms get a rush; two sets of 4 stalls.
      place('restroom', 'restrooms', 'Restrooms', { spots: 14 }),
      place('restroom', 'restrooms-2', 'Restrooms by the store', { spots: 10 }),
      place('seating', 'cafeteria', 'Cafeteria tables', { spots: 30, serviceSeconds: 600 }),
    ],
    visitorGroups: [
      {
        id: 'new',
        name: 'New students and families',
        share: 80,
        stops: [
          stop('check-in'),
          stop('id-cards', 90),
          stop('talk', 85),
          ...clubIds.map((id, i) => stop(id, [50, 40, 35, 30][i])),
          stop('store', 30),
          stop(['restrooms', 'restrooms-2'], 30),
          stop('cafeteria', 25),
        ],
      },
      {
        id: 'returning',
        name: 'Returning students',
        share: 20,
        stops: [stop('check-in'), stop('id-cards', 40), ...clubIds.map((id, i) => stop(id, [35, 25, 20, 30][i])), stop('store', 15)],
      },
    ],
  };
  const venue = {
    width: 40,
    height: 28,
    theme: 'bright',
    objects: [
      decor('floor', 1, 0, 0, 40, 10, { material: 'carpet', label: 'Auditorium' }),
      door('entrance', 1, 0, 20, 1.5, 3),
      door('exit', 1, 38.5, 20, 1.5, 3),
      piece('wall', 1, 0, 10, 12, 0.5),
      piece('wall', 2, 16, 10, 8, 0.5),
      piece('wall', 3, 28, 10, 12, 0.5),
      // The audience stands in the auditorium in front of the stage.
      at('talk', 13, 1, 14, 4, 'down'),
      // Check-in volunteers face the entrance; the line runs back toward the wall above the doors.
      at('check-in', 9, 17, 1, 2.5, 'left'),
      at('id-cards', 5, 25, 2, 1, 'up'),
      ...clubIds.map((id, i) => at(id, 11 + 6 * i, 14, 3, 2, 'down')),
      at('store', 12, 24.5, 3, 1.5, 'up'),
      at('restrooms', 37.5, 11, 2.5, 5, 'left'),
      at('restrooms-2', 16, 26, 4, 2, 'up'),
      at('cafeteria', 20, 21, 6, 4),
      decor('scenery', 1, 2.5, 12, 1, 0.5, { item: 'sign', label: 'Check in here', icon: 'info' }),
      decor('scenery', 1, 30, 25, 0.5, 0.5, { item: 'plant' }),
      decor('scenery', 2, 9, 11.5, 0.5, 0.5, { item: 'plant' }),
    ],
  };
  return { name: 'School orientation', settings, venue };
}

/** A one-day conference: badge pickup, coffee, a keynote and an exhibit hall. */
function conference() {
  const exhibitors = ['Software sponsor', 'Hardware demo', 'Recruiting booth', 'Book signing'];
  const exhibitorIds = exhibitors.map((_, i) => `exhibitor-${i + 1}`);
  const settings = {
    attendance: 800,
    crowd: 'mixed',
    ...LIFELIKE,
    durationMinutes: 240,
    arrivalPattern: 'early',
    customArrivals: [],
    totalStaff: 10,
    stations: [
      place('registration', 'badges-1', 'Badges A to L', { staff: 3, serviceSeconds: 30 }),
      place('registration', 'badges-2', 'Badges M to Z', { staff: 3, serviceSeconds: 30 }),
      place('food', 'coffee', 'Coffee bar', { staff: 3, serviceSeconds: 40 }),
      place('stage', 'keynote', 'Keynote', { spots: 500, startMinute: 30, endMinute: 90 }),
      ...exhibitors.map((name, i) => place('booth', exhibitorIds[i], name, { spots: 5, serviceSeconds: 240 })),
      place('info', 'help', 'Help desk', { staff: 1 }),
      place('restroom', 'restrooms', 'Restrooms', { spots: 10 }),
      place('restroom', 'restrooms-2', 'Restrooms north', { spots: 8 }),
      place('seating', 'lounge', 'Lounge', { spots: 30, serviceSeconds: 900 }),
    ],
    visitorGroups: [
      {
        id: 'attendees',
        name: 'Full-day attendees',
        share: 75,
        stops: [
          stop(['badges-1', 'badges-2']),
          stop('coffee', 70),
          stop('keynote', 80),
          ...exhibitorIds.map((id, i) => stop(id, [45, 40, 35, 25][i])),
          stop(['restrooms', 'restrooms-2'], 35),
          stop('lounge', 30),
          stop('help', 10),
        ],
      },
      {
        id: 'visitors',
        name: 'Exhibit hall visitors',
        share: 25,
        stops: [stop(['badges-1', 'badges-2']), ...exhibitorIds.map((id, i) => stop(id, [60, 50, 40, 30][i])), stop('coffee', 40), stop(['restrooms', 'restrooms-2'], 20)],
      },
    ],
  };
  const venue = {
    width: 45,
    height: 30,
    theme: 'warm',
    objects: [
      decor('floor', 1, 10, 8, 20, 18, { material: 'carpet', label: 'Exhibit hall' }),
      decor('floor', 2, 31, 1, 12, 6, { material: 'stage' }),
      door('entrance', 1, 0, 13, 1.5, 4),
      door('exit', 1, 43.5, 13, 1.5, 4),
      // Badge volunteers face the entrance, one desk on each side of the way in.
      at('badges-1', 8, 8, 1, 3, 'left'),
      at('badges-2', 8, 19, 1, 3, 'left'),
      at('coffee', 18, 1, 4, 1.5, 'down'),
      at('keynote', 32, 2, 10, 4, 'down'),
      // Exhibitors face the aisle between the two rows.
      ...exhibitorIds.map((id, i) => at(id, [12, 24, 12, 24][i], [10, 10, 20, 20][i], 3, 2, i < 2 ? 'down' : 'up')),
      at('help', 8, 27, 2, 1, 'up'),
      at('restrooms', 39, 26, 5, 2.5, 'up'),
      at('restrooms-2', 26, 0, 5, 2.5, 'down'),
      at('lounge', 33, 18, 6, 4),
      piece('table', 1, 23, 1.25, 2, 1),
      decor('scenery', 1, 17, 15, 3, 0.5, { item: 'banner', label: 'Exhibit hall' }),
      decor('scenery', 1, 2, 11, 1, 0.5, { item: 'sign', label: 'Badges', icon: 'arrow' }),
      decor('scenery', 1, 31, 25, 0.5, 0.5, { item: 'plant' }),
      decor('scenery', 2, 40, 17, 0.5, 0.5, { item: 'plant' }),
    ],
  };
  return { name: 'Conference', settings, venue };
}

/**
 * A spring fair in a small park: paths people keep to, a one-way loop, craft
 * booths under shade tents, a playground and a picnic lawn. It shows what the
 * builder can do; every number is an estimate.
 */
function parkFair() {
  const crafts = ['Pottery', 'Local honey', 'Handmade jewelry'];
  const craftIds = crafts.map((_, i) => `craft-${i + 1}`);
  const settings = {
    attendance: 1200,
    crowd: 'families',
    ...LIFELIKE,
    durationMinutes: 240,
    arrivalPattern: 'steady',
    customArrivals: [],
    totalStaff: 5,
    stations: [
      place('food', 'tacos', 'Taco stand', { staff: 2, serviceSeconds: 60 }),
      place('food', 'lemonade', 'Lemonade', { staff: 2, serviceSeconds: 40 }),
      ...crafts.map((name, i) => place('booth', craftIds[i], name, { spots: 4, serviceSeconds: 180 })),
      place('activity', 'playground', 'Playground', { spots: 25, serviceSeconds: 600 }),
      place('photo', 'photo', 'Photo frame', { spots: 1 }),
      place('water', 'water', 'Water fountain', { spots: 2 }),
      place('restroom', 'restrooms', 'Restrooms', { spots: 6 }),
      place('info', 'welcome', 'Welcome tent', { staff: 1, serviceSeconds: 30 }),
      place('seating', 'picnic', 'Picnic lawn', { spots: 50, serviceSeconds: 900 }),
    ],
    visitorGroups: [
      {
        id: 'families',
        name: 'Families',
        share: 55,
        stops: [
          stop('welcome', 10),
          stop(['tacos', 'lemonade'], 75),
          stop('playground', 70),
          ...craftIds.map((id, i) => stop(id, [40, 35, 30][i])),
          stop('photo', 30),
          stop('water', 40),
          stop('restrooms', 40),
          stop('picnic', 45),
        ],
      },
      {
        id: 'neighbors',
        name: 'Neighbors out for a walk',
        share: 45,
        stops: [
          ...craftIds.map((id, i) => stop(id, [50, 45, 40][i])),
          stop(['tacos', 'lemonade'], 50),
          stop('water', 30),
          stop('restrooms', 25),
          stop('picnic', 20),
          stop('photo', 15),
        ],
      },
    ],
  };
  const trees = [[6, 3], [10, 12], [4, 30], [11, 36], [20, 14], [38, 14], [52, 12], [55, 34], [26, 37], [35, 37], [48, 3]];
  const venue = {
    width: 60,
    height: 40,
    outdoor: true,
    theme: 'warm',
    objects: [
      // Paths people prefer, with a one-way loop around the fair.
      decor('walkway', 1, 1.5, 19, 12.5, 2),
      decor('walkway', 2, 46, 19, 12.5, 2),
      { ...decor('walkway', 3, 14, 5, 32, 2), oneWay: 'right' },
      { ...decor('walkway', 4, 44, 7, 2, 26), oneWay: 'down' },
      { ...decor('walkway', 5, 14, 33, 32, 2), oneWay: 'left' },
      { ...decor('walkway', 6, 14, 7, 2, 26), oneWay: 'up' },
      decor('floor', 1, 22, 9, 16, 7, { material: 'pavement' }),
      decor('floor', 2, 47, 23, 9, 9, { material: 'sand' }),
      door('entrance', 1, 0, 18, 1.5, 4),
      door('exit', 1, 58.5, 18, 1.5, 4),
      // Both food stands face the lawn, and the craft tents face the middle of the fair.
      at('tacos', 24, 10, 3, 1.5, 'down'),
      at('lemonade', 33, 10, 3, 1.5, 'down'),
      ...craftIds.map((id, i) => at(id, 19 + 8 * i, 26, 3, 2, 'up')),
      at('playground', 48.5, 24.5, 6, 6),
      at('photo', 7, 7, 2, 2, 'down'),
      at('water', 39, 21, 1, 1, 'left'),
      at('restrooms', 53, 0, 5, 2.5, 'down'),
      // The welcome tent faces the path from the entrance.
      at('welcome', 5, 23, 2, 1, 'up'),
      at('picnic', 24, 17, 10, 6),
      ...craftIds.map((_, i) => decor('scenery', i + 1, 19 + 8 * i, 25.5, 3, 3, { item: 'tent' })),
      ...trees.map(([x, y], i) => decor('scenery', i + 1, x, y, 1, 1, { item: 'tree' })),
      decor('scenery', 1, 18, 22, 1.5, 0.5, { item: 'bench' }),
      decor('scenery', 2, 38, 24, 1.5, 0.5, { item: 'bench' }),
      decor('scenery', 1, 17, 17, 0.5, 0.5, { item: 'bin' }),
      decor('scenery', 2, 41, 17, 0.5, 0.5, { item: 'bin' }),
      decor('scenery', 1, 13, 17.5, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 2, 47, 17.5, 0.5, 0.5, { item: 'light' }),
      decor('scenery', 1, 2, 16.5, 3, 0.5, { item: 'banner', label: 'Spring fair' }),
    ],
  };
  return { name: 'Spring fair in the park', settings, venue };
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
  {
    key: 'stadium',
    title: 'Stadium entrance',
    summary: '2,000 fans in the 90 minutes before kickoff: two bag checks, three gates and a busy plaza.',
    make: stadiumEntrance,
  },
  {
    key: 'orientation',
    title: 'School orientation',
    summary: '500 students and families: check-in, ID cards, a welcome talk and a club fair.',
    make: schoolOrientation,
  },
  {
    key: 'conference',
    title: 'Conference',
    summary: '800 attendees: two badge desks, coffee, a keynote and an exhibit hall.',
    make: conference,
  },
  {
    key: 'park',
    title: 'Spring fair in the park',
    summary: 'Paths, a one-way loop, craft tents, a playground and a picnic lawn. Built to show off the builder.',
    make: parkFair,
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
