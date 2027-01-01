/**
 * Painted floors and walkways. A floor changes only the look unless the
 * organizer marks it slow to walk on or closed. A walkway is a path people
 * prefer, and can be one-way. Numbers here are our estimates.
 */

/** Floor finishes, with the size a new one starts at, in meters. */
export const FLOORS = {
  grass: { label: 'Grass', w: 4, h: 4 },
  pavement: { label: 'Pavement', w: 4, h: 4 },
  carpet: { label: 'Carpet', w: 4, h: 3 },
  wood: { label: 'Wood floor', w: 4, h: 3 },
  stage: { label: 'Stage floor', w: 4, h: 3 },
  sand: { label: 'Sand or gravel', w: 4, h: 4 },
};

/** How a floor changes walking. Missing means normal. */
export const FLOOR_WALK = {
  normal: 'Normal to walk on',
  slow: 'Slow to walk on',
  closed: 'Closed, nobody walks here',
};

/**
 * Slow floors, such as mud, deep gravel or a packed seating area. People walk
 * at this share of their speed there, and avoid them when the way around is
 * short (our estimate).
 */
export const SLOW_FLOOR = { speed: 0.75, cost: 1.5 };

/** Walkways: extra effort of walking anywhere else, so people keep to them when it is not much longer (our estimate). */
export const WALKWAY_PULL = 0.8;

/** One-way walkways: walking against the arrow costs this many times more, so people only do it when there is no other way. */
export const AGAINST_ONE_WAY = 10;

/** The directions a one-way walkway can point, as steps on the grid. */
export const ONE_WAY = {
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
  up: [0, -1],
};

/** Each direction after a quarter turn clockwise. */
export const TURNED = { right: 'down', down: 'left', left: 'up', up: 'right' };

/** Floors and walkways lie under everything else and never collide with it. */
export const isGround = (object) => object.type === 'floor' || object.type === 'walkway';
