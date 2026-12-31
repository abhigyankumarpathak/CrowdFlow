import { HUMAN } from '../sim/people';
import { TIME_STEP } from '../sim/simulation';

export const OBJECT_STYLE = {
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

export const HAIR = ['#1c1917', '#3b2a20', '#5b4030', '#8a6a48', '#57534e'];
export const GRAY_HAIR = '#a8a29e';
/** What people look like they are doing. Someone waiting for their group is about to walk. */
export const SHOWN_AS = { gathering: 'walking' };

/**
 * Draw everyone inside, seen from above. `ahead` is the time in seconds since
 * the last simulation step.
 */
export function drawPeople(ctx, simulation, scale, ahead) {
  const { network } = simulation;
  if (!network) return;
  const share = Math.min(1, ahead / TIME_STEP);

  for (const person of simulation.people) {
    if (person.state === 'coming') break; // People are sorted by arrival.
    if (!person.body) continue;
    const { x, y, angle, fromX, fromY, fromAngle } = person.body;
    const size = Math.max(9, 0.5 * scale) * HUMAN.kinds[person.kind].size;
    const turn = fromAngle + (angle - fromAngle) * share;
    const cx = (fromX + (x - fromX) * share) * scale;
    const cy = (fromY + (y - fromY) * share) * scale;
    // Shoulders in the status color, across the way they face.
    ctx.fillStyle = PERSON_COLORS[SHOWN_AS[person.state] ?? person.state].color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.3, size * 0.5, turn, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = person.kind === 'older' ? GRAY_HAIR : HAIR[Math.floor(person.look * HAIR.length)];
    ctx.beginPath();
    ctx.arc(cx + Math.cos(turn) * size * 0.06, cy + Math.sin(turn) * size * 0.06, size * 0.22, 0, Math.PI * 2);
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
