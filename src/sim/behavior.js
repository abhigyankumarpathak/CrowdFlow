/**
 * Every number behind Lifelike visitors, in one table. Each has a default, the
 * range an organizer may set it to, and where it comes from. "Our estimate"
 * means nobody measured it for events; treat it as a starting point to change.
 *
 * These only matter when Lifelike visitors is on. With it off, the engine never
 * reads them, so results stay exactly as they were.
 */

const MILGRAM = 'Milgram, Bickman and Berkowitz (1969): 1 person looking up made 42% of passersby look, 15 people made 86% look. Fitted curve.';

export const BEHAVIOR_GROUPS = {
  lines: 'Lines',
  booths: 'Booths and detours',
  plans: 'Plans and choices',
  needs: 'Needs and energy',
  groups: 'Groups',
  sessions: 'Talks and leaving',
};

export const BEHAVIOR = {
  // ---- Lines ----
  patienceMinutes: {
    value: 12, range: [2, 60], step: 1, unit: 'min', group: 'lines',
    label: 'Patience for an ordinary line',
    source: 'Our estimate. People wait longer for things they value more; see the next setting.',
  },
  needWeight: {
    value: 2.2, range: [0.5, 6], step: 0.1, unit: '×', group: 'lines',
    label: 'Extra patience for something they really need',
    source: 'Our estimate. Someone who needs food at a distribution waits far longer than someone at a festival booth.',
  },
  overestimate: {
    value: 1.36, range: [0.8, 2], step: 0.01, unit: '×', group: 'lines',
    label: 'How long a wait looks, compared with how long it is',
    source: 'Our estimate. Summaries of Hornik (1984) report waits overestimated by about 36%; we could not check this in the original paper, and other studies vary.',
  },
  guessSpread: {
    value: 0.35, range: [0, 1], step: 0.05, unit: '', group: 'lines',
    label: 'How much people’s guesses of the wait vary',
    source: 'Our estimate.',
  },
  serverAwareness: {
    value: 0.6, range: [0, 1], step: 0.05, unit: '', group: 'lines',
    label: 'How much people count the staff when judging a line (0 = not at all)',
    source: 'Our estimate, after Lu, Musalem, Olivares and Schilkrut (2013): visible line length, not expected wait, drove what shoppers did, and more servers changed little.',
  },
  headingSeen: {
    value: 0.5, range: [0, 1], step: 0.05, unit: '', group: 'lines',
    label: 'How much people count others walking toward a place when choosing between the same kind of place (0 = not at all)',
    source: 'Our estimate. When a show ends and everyone heads for the restrooms at once, people see the crowd going one way and pick the other. Each person seen heading there counts as this much of a person in line.',
  },
  balkSoftness: {
    value: 0.15, range: [0.05, 1], step: 0.05, unit: '', group: 'lines',
    label: 'How gradually the chance of skipping a long line rises',
    source: 'Our estimate. The chance rises smoothly with the length of the line, never as a coin flip.',
  },
  renegeRate: {
    value: 0.25, range: [0, 2], step: 0.05, unit: 'per min', group: 'lines',
    label: 'How readily people leave a line they have joined',
    source: 'Our estimate. Leaving is most likely partway through a wait and least likely near the front, after Janakiraman, Meyer and Hoch (2011).',
  },
  behindEffect: {
    value: 0.15, range: [0, 1], step: 0.05, unit: '', group: 'lines',
    label: 'How much each person behind makes people stay',
    source: 'Direction from Zhou and Soman (2003); the size is our estimate.',
  },
  lastPlace: {
    value: 2, range: [1, 5], step: 0.1, unit: '×', group: 'lines',
    label: 'More likely to leave or switch when last in line',
    source: 'Our estimate. Summaries of Buell (2021) report about twice as likely; press coverage reports more. Not checked in the paper.',
  },
  aloneDrain: {
    value: 1.3, range: [1, 2], step: 0.05, unit: '×', group: 'lines',
    label: 'Waiting alone feels longer',
    source: 'Direction from Maister (1985); the size is our estimate.',
  },
  stalledDrain: {
    value: 1.5, range: [1, 3], step: 0.1, unit: '×', group: 'lines',
    label: 'Waiting feels longer when the line has stopped',
    source: 'Direction from Maister (1985); the size is our estimate.',
  },
  movingDrain: {
    value: 0.8, range: [0.3, 1], step: 0.05, unit: '×', group: 'lines',
    label: 'Waiting feels shorter while the line moves',
    source: 'Direction from Maister (1985); the size is our estimate.',
  },
  switchMargin: {
    value: 3, range: [1, 15], step: 1, unit: 'people', group: 'lines',
    label: 'How much shorter another line must look before people switch',
    source: 'Our estimate. Buell (2021) found switchers waited about 57 seconds longer on average.',
  },
  switchCooldown: {
    value: 3, range: [0.5, 15], step: 0.5, unit: 'min', group: 'lines',
    label: 'Least time between two line switches',
    source: 'Our estimate, so nobody flip-flops.',
  },
  lookSeconds: {
    value: 30, range: [10, 120], step: 5, unit: 's', group: 'lines',
    label: 'How often people in line think again',
    source: 'Our estimate.',
  },
  comeBackMinutes: {
    value: 15, range: [3, 60], step: 1, unit: 'min', group: 'lines',
    label: 'Wait before trying a line again after giving up',
    source: 'Our estimate.',
  },
  standMinutes: {
    value: 3, range: [1, 15], step: 1, unit: 'min', group: 'lines',
    label: 'Longest time standing in one spot before moving on',
    source: 'Our estimate, so people waiting for something drift and browse instead of standing still.',
  },
  frustrationLimit: {
    value: 2, range: [1, 6], step: 1, unit: 'waits', group: 'lines',
    label: 'Bad waits before people leave the event',
    source: 'Our estimate.',
  },
  holdSpot: {
    value: 0.6, range: [0, 1], step: 0.05, unit: '', group: 'lines',
    label: 'Chance a group keeps its place in line while some go elsewhere',
    source: 'Our estimate.',
  },

  // ---- Booths ----
  noticeMeters: {
    value: 8, range: [3, 20], step: 1, unit: 'm', group: 'booths',
    label: 'How far away people notice a booth',
    source: 'Our estimate.',
  },
  baseLook: {
    value: 0.36, range: [0, 1], step: 0.01, unit: '', group: 'booths',
    label: 'Chance of looking at a booth with nobody at it',
    source: MILGRAM,
  },
  crowdLook: {
    value: 0.1, range: [0, 0.5], step: 0.01, unit: '', group: 'booths',
    label: 'How quickly a crowd draws more looks',
    source: MILGRAM,
  },
  crowdLimit: {
    value: 12, range: [3, 60], step: 1, unit: 'people', group: 'booths',
    label: 'Crowd at a booth beyond which people avoid it',
    source: 'Our estimate.',
  },
  stopChance: {
    value: 0.45, range: [0, 1], step: 0.05, unit: '', group: 'booths',
    label: 'Chance of stopping at a booth that fully interests them',
    source: 'Our estimate, tuned so about 30% of visitors stop at more than half the booths, as in museum tracking studies (Serrell 1998; pooled reanalysis by Asensio et al.).',
  },
  glanceSeconds: {
    value: 3, range: [0, 10], step: 1, unit: 's', group: 'booths',
    label: 'Slowing down to glance at a booth',
    source: 'Our estimate.',
  },
  shortStopMinutes: {
    value: 2, range: [0.5, 5], step: 0.5, unit: 'min', group: 'booths',
    label: 'A short stop at a booth',
    source: 'Our estimate (about 1 to 3 minutes). A real engagement uses the stay you set for the booth.',
  },
  fatigueRate: {
    value: 0.12, range: [0, 0.5], step: 0.01, unit: '', group: 'booths',
    label: 'Less interest after each booth visited',
    source: 'Museum fatigue (Bitgood): interest falls with each stop and with time. The size is our estimate.',
  },
  fatigueMinutes: {
    value: 90, range: [20, 300], step: 5, unit: 'min', group: 'booths',
    label: 'Time at the event after which interest has halved',
    source: 'Museum fatigue (Bitgood). The size is our estimate.',
  },
  entranceMeters: {
    value: 4, range: [0, 10], step: 0.5, unit: 'm', group: 'booths',
    label: 'Area just inside a door where people don’t notice booths',
    source: 'Our estimate. Underhill describes a 3 to 5 meter “decompression zone” in stores; not checked for events.',
  },

  // ---- Plans ----
  sharpness: {
    value: 3, range: [0.5, 10], step: 0.5, unit: '', group: 'plans',
    label: 'How firmly people pick the best-looking option',
    source: 'Our estimate. Choices are weighted at random (a logit choice), so the best option usually but not always wins.',
  },
  commitment: {
    value: 0.6, range: [0, 3], step: 0.1, unit: '', group: 'plans',
    label: 'How strongly people stick with a plan once made',
    source: 'Our estimate.',
  },
  walkCost: {
    value: 1, range: [0, 3], step: 0.1, unit: '', group: 'plans',
    label: 'How much walking distance puts people off',
    source: 'Our estimate.',
  },
  orientationSeconds: {
    value: 4, range: [0, 15], step: 1, unit: 's', group: 'plans',
    label: 'Pause to look around after coming in',
    source: 'Our estimate.',
  },
  timeBudgetMinutes: {
    value: 90, range: [15, 600], step: 5, unit: 'min', group: 'plans',
    label: 'Time people plan to spend, on average',
    source: 'Our estimate. Each group’s time varies around this.',
  },

  // ---- Needs and energy ----
  restroomHours: {
    value: 3.5, range: [1.5, 6], step: 0.5, unit: 'h', group: 'needs',
    label: 'Adults go to the restroom about every',
    source: 'MyHealth Alberta: a normal bladder is emptied about every 3 to 4 hours during the day.',
  },
  childRestroomHours: {
    value: 2, range: [1, 4], step: 0.5, unit: 'h', group: 'needs',
    label: 'Children go to the restroom about every',
    source: 'Our estimate.',
  },
  restroomWomenSeconds: {
    value: 165, range: [60, 400], step: 5, unit: 's', group: 'needs',
    label: 'Restroom visit, women',
    source: 'Rawls (1988), Virginia Tech: women averaged 153 to 181 seconds at four sites.',
  },
  restroomMenSeconds: {
    value: 98, range: [40, 300], step: 5, unit: 's', group: 'needs',
    label: 'Restroom visit, men',
    source: 'Rawls (1988), Virginia Tech: men averaged 84 to 113 seconds at four sites.',
  },
  hungerHours: {
    value: 4, range: [1, 8], step: 0.5, unit: 'h', group: 'needs',
    label: 'Hunger builds to a meal about every',
    source: 'Our estimate. It peaks around meal times.',
  },
  thirstHours: {
    value: 2, range: [0.5, 6], step: 0.5, unit: 'h', group: 'needs',
    label: 'Thirst builds to a drink about every',
    source: 'Our estimate. Outdoors it builds 1.5 times faster (our estimate).',
  },
  energyPerKm: {
    value: 0.3, range: [0, 1], step: 0.05, unit: 'per km', group: 'needs',
    label: 'Energy used per kilometer walked',
    source: 'Our estimate. Energy runs from 1 (fresh) to 0 (worn out).',
  },
  energyPerHourStanding: {
    value: 0.3, range: [0, 1], step: 0.05, unit: 'per h', group: 'needs',
    label: 'Energy used per hour standing in line',
    source: 'Our estimate.',
  },
  restPerMinute: {
    value: 0.04, range: [0, 0.2], step: 0.01, unit: 'per min', group: 'needs',
    label: 'Energy regained per minute sitting',
    source: 'Our estimate.',
  },
  tiredSpeed: {
    value: 0.8, range: [0.5, 1], step: 0.05, unit: '×', group: 'needs',
    label: 'Walking speed when worn out, as a share of normal',
    source: 'Our estimate.',
  },
  restEnergy: {
    value: 0.45, range: [0, 1], step: 0.05, unit: '', group: 'needs',
    label: 'Energy below which people look for a seat',
    source: 'Our estimate.',
  },
  leaveEnergy: {
    value: 0.15, range: [0, 0.6], step: 0.05, unit: '', group: 'needs',
    label: 'Energy below which people go home',
    source: 'Our estimate.',
  },

  // ---- Groups ----
  sizeSlowdown: {
    value: 0.033, range: [0, 0.07], step: 0.001, unit: 'per person', group: 'groups',
    label: 'Slower walking for each extra person in a group',
    source: 'Moussaïd et al. (2010): speed fell linearly with group size, about 1.26 − 0.04 × size m/s in light crowds, which is about 3% per extra person.',
  },
  childPatience: {
    value: 0.7, range: [0.3, 1], step: 0.05, unit: '×', group: 'groups',
    label: 'Patience of a group with children, as a share',
    source: 'Our estimate.',
  },
  childEnergy: {
    value: 0.75, range: [0.3, 1], step: 0.05, unit: '×', group: 'groups',
    label: 'Energy of a group with children, as a share',
    source: 'Our estimate. Children make a group stop to rest more often.',
  },

  // ---- Talks and leaving ----
  arriveBeforeMinutes: {
    value: 8, range: [0, 30], step: 1, unit: 'min', group: 'sessions',
    label: 'People head to a talk this long before it starts',
    source: 'Our estimate. Each group varies around this.',
  },
  leaveEarlyShare: {
    value: 0.15, range: [0, 0.6], step: 0.05, unit: '', group: 'sessions',
    label: 'Share of the audience who leave a talk early',
    source: 'Our estimate.',
  },
};

/** The numbers in use: the defaults, with any the organizer changed. Out-of-range values are clamped. */
export function behaviorValues(changes = {}) {
  const values = {};
  for (const [key, { value, range }] of Object.entries(BEHAVIOR)) {
    const changed = changes[key];
    values[key] = Number.isFinite(changed) ? Math.min(range[1], Math.max(range[0], changed)) : value;
  }
  return values;
}

/**
 * Ready-made crowds. Each changes who comes and what they want; every other
 * number comes from the table above. All are our estimates.
 */
export const CROWDS = {
  mixed: {
    label: 'A mix of people',
    hint: 'Adults, some families and some older visitors.',
    sizes: [0.55, 0.25, 0.12, 0.08],
    childChance: 0.4,
    olderChance: 0.13,
    patience: 1,
    energy: 1,
    time: 1,
    wander: 0.5,
    crowdPull: 1,
    need: 0.85,
    interest: {},
  },
  families: {
    label: 'Families',
    hint: 'Larger groups with children: less patient, tire sooner, love games and photos.',
    sizes: [0.15, 0.3, 0.3, 0.25],
    childChance: 0.65,
    olderChance: 0.08,
    patience: 0.85,
    energy: 0.85,
    time: 1,
    wander: 0.6,
    crowdPull: 1,
    need: 0.85,
    interest: { activity: 0.9, photo: 0.75, food: 0.8, seating: 0.6, restroom: 0.7, booth: 0.4, merch: 0.45 },
  },
  students: {
    label: 'Students',
    hint: 'Alone or with friends, quick walkers, drawn to crowds and booths, short on patience.',
    sizes: [0.45, 0.35, 0.13, 0.07],
    childChance: 0,
    olderChance: 0.01,
    patience: 0.8,
    energy: 1.1,
    time: 0.9,
    wander: 0.55,
    crowdPull: 1.4,
    need: 0.8,
    interest: { booth: 0.7, food: 0.7, activity: 0.6, photo: 0.6, info: 0.35 },
  },
  needs: {
    label: 'People who need the service',
    hint: 'For a food distribution: very patient for what they came for, little browsing, more older visitors.',
    sizes: [0.55, 0.28, 0.11, 0.06],
    childChance: 0.35,
    olderChance: 0.25,
    patience: 3,
    energy: 0.9,
    time: 1.8,
    wander: 0.2,
    crowdPull: 0.6,
    need: 0.98,
    interest: { booth: 0.25, info: 0.5, seating: 0.6, restroom: 0.6 },
  },
  browsers: {
    label: 'Browsers',
    hint: 'For a fair or festival: in no hurry, wander and stop often, but give up on long lines.',
    sizes: [0.35, 0.4, 0.15, 0.1],
    childChance: 0.3,
    olderChance: 0.12,
    patience: 0.7,
    energy: 1,
    time: 1.2,
    wander: 0.8,
    crowdPull: 1.2,
    need: 0.75,
    interest: { booth: 0.6, activity: 0.6, photo: 0.55, food: 0.75, merch: 0.5, stage: 0.65 },
  },
};

/** How interesting each kind of place is to an average visitor, before a crowd's tastes. Our estimates. */
export const BASE_INTEREST = {
  booth: 0.5,
  activity: 0.5,
  photo: 0.45,
  merch: 0.35,
  food: 0.65,
  water: 0.4,
  info: 0.25,
  seating: 0.4,
  restroom: 0.5,
  stage: 0.6,
  firstaid: 0.2,
  registration: 0.5,
  security: 0.5,
  tickets: 0.5,
  pickup: 0.6,
};

/** Kinds of place people notice and may stop at while walking past. */
export const NOTICED = new Set(['booth', 'activity', 'photo', 'merch', 'food', 'water', 'info']);
