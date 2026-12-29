import { walkedDistance } from '../sim/people';
import { CELL } from '../sim/venue';

const OBJECT_STYLE = {
  entrance: { fill: '#dcfce7', stroke: '#15803d', text: '#14532d' },
  exit: { fill: '#fee2e2', stroke: '#b91c1c', text: '#7f1d1d' },
  wall: { fill: '#404040', stroke: '#404040', text: null },
  table: { fill: '#e7e5e4', stroke: '#a8a29e', text: '#44403c' },
  booth: { fill: '#ede9fe', stroke: '#8b5cf6', text: '#4c1d95' },
  station: { fill: '#1e3a8a', stroke: '#1e3a8a', text: '#ffffff' },
};

export const PERSON_COLORS = {
  walking: { color: '#2563eb', label: 'Walking' },
  waiting: { color: '#c2410c', label: 'In line' },
  served: { color: '#15803d', label: 'Being served' },
  leaving: { color: '#737373', label: 'Leaving' },
};

/** Draw the venue. All positions are in meters; `scale` is pixels per meter. */
export function drawVenue(ctx, venue, names, scale) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, venue.width * scale, venue.height * scale);
  ctx.strokeStyle = '#ececec';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < venue.width; x++) {
    ctx.moveTo(x * scale, 0);
    ctx.lineTo(x * scale, venue.height * scale);
  }
  for (let y = 1; y < venue.height; y++) {
    ctx.moveTo(0, y * scale);
    ctx.lineTo(venue.width * scale, y * scale);
  }
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.max(9, Math.min(13, scale * 0.45))}px system-ui, sans-serif`;
  for (const object of venue.objects) {
    const style = OBJECT_STYLE[object.type];
    const [x, y, w, h] = [object.x, object.y, object.w, object.h].map((v) => v * scale);
    ctx.fillStyle = style.fill;
    ctx.strokeStyle = style.stroke;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (!style.text) continue;
    ctx.fillStyle = style.text;
    ctx.fillText(names.get(object.id), x + w / 2, y + h / 2, w - 4);
  }
}

/** Draw everyone inside. `ahead` is the time in seconds since the last simulation step. */
export function drawPeople(ctx, simulation, scale, ahead) {
  const { network } = simulation;
  if (!network) return;
  const time = simulation.time + ahead;
  const radius = Math.max(2, 0.2 * scale);
  const groups = { walking: [], waiting: [], served: [], leaving: [] };

  for (const person of simulation.people) {
    if (person.state === 'coming') break; // People are sorted by arrival.
    if (person.state === 'walking' || person.state === 'leaving') {
      groups[person.state].push(shifted(walkingPoint(person, time), person.offset));
    } else if (person.state === 'served') {
      groups.served.push(shifted(servicePoint(person, simulation, time), person.offset));
    }
  }
  for (const station of simulation.stations) {
    const { slots } = station.network;
    station.line.forEach((person, i) => {
      const reach = (ahead * person.speed) / CELL;
      const gap = Math.min(i, slots.length - 1) - person.linePosition;
      const position = person.linePosition + Math.max(-reach, Math.min(reach, gap));
      groups.waiting.push(shifted(alongLine(slots, position, network), person.offset));
    });
  }

  for (const [state, points] of Object.entries(groups)) {
    ctx.fillStyle = PERSON_COLORS[state].color;
    ctx.beginPath();
    for (const [x, y] of points) {
      ctx.moveTo(x * scale + radius, y * scale);
      ctx.arc(x * scale, y * scale, radius, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Lines too long for the space are drawn full, with the rest as a number.
  ctx.font = `600 ${Math.max(11, scale * 0.5)}px system-ui, sans-serif`;
  for (const station of simulation.stations) {
    const { slots } = station.network;
    const extra = station.line.length - slots.length;
    if (extra <= 0) continue;
    const [x, y] = network.point(slots[slots.length - 1]);
    const text = `+${extra} more`;
    const width = ctx.measureText(text).width + 10;
    const left = Math.max(0, x * scale - width / 2);
    ctx.fillStyle = PERSON_COLORS.waiting.color;
    ctx.fillRect(left, y * scale - 10, width, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, left + width / 2, y * scale);
  }
}

function between(a, b, share) {
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

function shifted([x, y], [dx, dy]) {
  return [x + dx, y + dy];
}

/**
 * Where a walking person is. They drift a little to each side of their route.
 * With their own offset this stays under half a grid cell, so nobody enters an obstacle.
 */
function walkingPoint(person, time) {
  const { points, distances, length } = person.route;
  const distance = walkedDistance(person, time);
  if (distance >= length) return points[points.length - 1];
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= distance) low = middle;
    else high = middle;
  }
  const step = distances[high] - distances[low];
  const [x, y] = between(points[low], points[high], (distance - distances[low]) / step);
  const drift = 0.12 * Math.sin(distance + person.sway) * Math.min(1, distance, length - distance);
  return [
    x - ((points[high][1] - points[low][1]) / step) * drift,
    y + ((points[high][0] - points[low][0]) / step) * drift,
  ];
}

function alongLine(slots, position, network) {
  const low = Math.max(0, Math.floor(position));
  const high = Math.min(slots.length - 1, low + 1);
  return between(network.point(slots[low]), network.point(slots[high]), position - low);
}

/** People being served stand next to each other along the station. */
function servicePoint(person, simulation, time) {
  const station = simulation.stations[person.stop];
  const { front, out, sideLength, slots } = station.network;
  const [x, y] = simulation.network.point(front);
  const count = station.freeAt.length;
  const offset = (person.server - (count - 1) / 2) * Math.min(0.6, sideLength / count);
  const spot = [x + Math.abs(out[1]) * offset, y + Math.abs(out[0]) * offset];
  const share = Math.min(1, (time - person.from) * person.speed);
  return between(simulation.network.point(slots[0]), spot, share);
}
