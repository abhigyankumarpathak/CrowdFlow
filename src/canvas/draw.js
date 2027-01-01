import { HUMAN } from '../sim/people';
import { TIME_STEP } from '../sim/simulation';
import { isGround } from '../sim/floors';
import { drawIcon } from './icons';
import { FLOOR_LOOK, OUTDOOR, ROOM, ROOM_WALL, ROPE_LOOK, dividerPosts, laneDividers, venueLook, SCENERY_LOOK, WALKWAY_LOOK, lookOf, ropeLines, onWhite, frontStrips, placeLook, readableText, staffSpots, tint, wallStretches } from './looks';

/** Colors of each kind of object, shared with the 3D view. */
export const OBJECT_STYLE = {
  entrance: { fill: '#dcfce7', stroke: '#15803d', text: '#14532d' },
  exit: { fill: '#fee2e2', stroke: '#b91c1c', text: '#7f1d1d' },
  wall: { fill: '#404040', stroke: '#404040', text: null },
  table: { fill: '#e7e5e4', stroke: '#a8a29e', text: '#44403c' },
  booth: { fill: '#ede9fe', stroke: '#8b5cf6', text: '#4c1d95' },
  station: { fill: '#1e3a8a', stroke: '#1e3a8a', text: '#ffffff' },
  scenery: { fill: '#4d8b3a', stroke: '#3b7030', text: '#1d1d1f' },
  floor: { fill: '#b9b6b0', stroke: '#8f8778', text: '#1d1d1f' },
  walkway: { fill: WALKWAY_LOOK.path, stroke: WALKWAY_LOOK.edge, text: '#1d1d1f' },
};

/** The ring under each person shows what they are doing, in both views. */
export const PERSON_COLORS = {
  walking: { color: '#2563eb', label: 'Walking' },
  waiting: { color: '#c2410c', label: 'In line' },
  served: { color: '#15803d', label: 'Being served' },
  leaving: { color: '#737373', label: 'Leaving' },
};

/** What people look like they are doing. Someone waiting for their group is about to walk. */
export const SHOWN_AS = { gathering: 'walking' };

const FONT = 'system-ui, sans-serif';
const SHADOW = 'rgba(20, 24, 28, 0.28)';

const speckles = {};
// The colors of the venue being painted, from its theme. Previews use the classic colors.
let room = ROOM;
let yard = OUTDOOR;
/** The same speckled floor, or grass, as the 3D view, as a repeating pattern. */
function floorPattern(ctx, outdoor) {
  const base = outdoor ? yard.groundFromAbove : room.floorFromAbove;
  const key = `${outdoor ? 'grass' : 'floor'}${base}`;
  if (!speckles[key]) {
    const speckle = document.createElement('canvas');
    speckle.width = speckle.height = 128;
    const c = speckle.getContext('2d');
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < (outdoor ? 1400 : 650); i++) {
      const v = Math.sin(i * 91.7) * 43758.5453;
      if (outdoor) c.fillStyle = i % 3 ? 'rgba(52,84,36,0.13)' : 'rgba(235,245,210,0.2)';
      else c.fillStyle = i % 2 ? 'rgba(70,58,44,0.08)' : 'rgba(255,250,240,0.22)';
      c.fillRect((i * 37.3) % 128, ((v - Math.floor(v)) * 128 * 7.1) % 128, outdoor ? 1 : 1.5, outdoor ? 2.5 : 1.5);
    }
    speckles[key] = speckle;
  }
  return ctx.createPattern(speckles[key], 'repeat');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** Raised things cast a soft shadow, as in the 3D view. */
function raised(ctx, scale, paint) {
  ctx.save();
  ctx.shadowColor = SHADOW;
  ctx.shadowBlur = Math.max(3, scale * 0.35);
  ctx.shadowOffsetY = Math.max(1, scale * 0.06);
  paint();
  ctx.restore();
}

/** A white name tag, like the labels floating in the 3D view. */
/** The plan's width in pixels while a venue is painted, so tags stay on it when zoomed in. */
let tagRoom = null;
let tagRoomDown = null;
/** While the venue is painted, name tags wait here and go on last, so a tent or banner never covers a name. */
let laterTags = null;

function nameTag(ctx, text, x, y, color, scale) {
  if (!text) return; // Small previews leave names out.
  if (laterTags) return void laterTags.push([text, x, y, color, scale]);
  const size = Math.max(10, Math.min(14, scale * 0.42));
  ctx.font = `600 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width + size;
  const height = size * 1.6;
  // Keep the whole tag on the plan, even for doors at the edge.
  const room = tagRoom ?? ctx.canvas.width / (ctx.getTransform().a || 1);
  x = Math.min(room - width / 2 - 2, Math.max(width / 2 + 2, x));
  if (tagRoomDown) y = Math.min(tagRoomDown - height / 2 - 2, Math.max(height / 2 + 2, y));
  raised(ctx, scale * 0.5, () => {
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x - width / 2, y - height / 2, width, height, height * 0.3);
    ctx.fill();
  });
  ctx.fillStyle = onWhite(color);
  ctx.fillText(text, x, y + 0.5);
}

function drawObject(ctx, object, name, scale, look) {
  const style = OBJECT_STYLE[object.type];
  if (object.type === 'scenery') return drawScenery(ctx, object, name, scale);
  if (isGround(object)) return drawGround(ctx, object, name, scale);
  if (object.type === 'station' && look && look.style !== 'counter') return drawPlace(ctx, object, name, scale, look);
  const [x, y, w, h] = [object.x, object.y, object.w, object.h].map((v) => v * scale);
  const m = (meters) => Math.max(1.5, meters * scale);

  const own = object.color;
  if (object.type === 'wall') {
    raised(ctx, scale, () => {
      ctx.fillStyle = own ?? room.divider;
      ctx.fillRect(x, y, w, h);
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  } else if (object.type === 'table') {
    raised(ctx, scale, () => {
      ctx.fillStyle = own ?? room.tableTop;
      roundRect(ctx, x, y, w, h, m(0.04));
      ctx.fill();
    });
    ctx.strokeStyle = 'rgba(85,80,77,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (object.label) nameTag(ctx, name, x + w / 2, y + h / 2, '#1d1d1f', scale);
  } else if (object.type === 'station') {
    // The counter with its printed sign, as it looks on the front of the 3D counter.
    raised(ctx, scale, () => {
      ctx.fillStyle = look?.color ?? style.fill;
      roundRect(ctx, x, y, w, h, m(0.05));
      ctx.fill();
    });
    ctx.strokeStyle = ROOM.counterTop;
    ctx.lineWidth = m(0.06);
    roundRect(ctx, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth, m(0.05));
    ctx.stroke();
    const size = Math.max(9, Math.min(15, Math.min(h * 0.42, w * 0.22)));
    ctx.fillStyle = ROOM.sign;
    ctx.fillRect(x + w / 2 - size * 0.6, y + h / 2 - size * 0.95, size * 1.2, Math.max(1.5, size * 0.1));
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillStyle = readableText(look?.color ?? style.fill);
    ctx.fillText(name, x + w / 2, y + h / 2 + size * 0.15, w - 8);
  } else if (object.type === 'booth') {
    // A stand: a mat, a back panel along the top and a counter along the front.
    const edge = own ?? style.stroke;
    ctx.fillStyle = own ? tint(own, 0.85) : style.fill;
    ctx.fillRect(x, y, w, h);
    const front = Math.min(0.6, object.h / 2) * scale;
    raised(ctx, scale, () => {
      ctx.fillStyle = edge;
      ctx.fillRect(x, y, w, m(0.08));
      ctx.fillStyle = own ? tint(own, 0.93) : '#f5f3ff';
      ctx.fillRect(x, y + h - front, w, front);
    });
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + h - front + 0.5, w - 1, front - 1);
    nameTag(ctx, name, x + w / 2, y + h / 2 - front / 4, own ?? style.text, scale);
  } else {
    // Entrances and exits: a mat under a door frame.
    ctx.fillStyle = own ? tint(own, 0.8) : style.fill;
    ctx.fillRect(x, y, w, h);
    const across = w >= h;
    const post = m(0.14);
    raised(ctx, scale, () => {
      ctx.fillStyle = own ?? style.stroke;
      if (across) {
        ctx.fillRect(x, y + h / 2 - post / 2, w, post);
      } else {
        ctx.fillRect(x + w / 2 - post / 2, y, post, h);
      }
    });
    nameTag(ctx, name, x + w / 2, y + h / 2 + (across ? -post * 2.4 : 0), own ?? style.text, scale);
  }
}

/** Ropes and posts along a hand-shaped line. */
function drawRopes(ctx, object, scale) {
  const lines = ropeLines(object);
  if (!lines) return;
  ctx.save();
  ctx.strokeStyle = ROPE_LOOK.rope;
  ctx.lineWidth = Math.max(1.5, scale * 0.06);
  ctx.lineJoin = 'round';
  for (const rope of lines.ropes) {
    ctx.beginPath();
    rope.forEach(([x, y], i) => (i ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale)));
    ctx.stroke();
  }
  const radius = Math.max(2, scale * 0.08);
  for (const [x, y] of lines.posts) {
    ctx.beginPath();
    ctx.arc(x * scale, y * scale, radius, 0, Math.PI * 2);
    ctx.fillStyle = ROPE_LOOK.post;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x * scale - radius * 0.3, y * scale - radius * 0.3, radius * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = ROPE_LOOK.top;
    ctx.fill();
  }
  ctx.restore();
}

/** The color of a painted floor or walkway. */
export const groundColor = (object) =>
  object.color ?? (object.type === 'walkway' ? WALKWAY_LOOK.path : (FLOOR_LOOK[object.material] ?? FLOOR_LOOK.pavement));

/**
 * A painted floor or a walkway, flat on the ground. Slow floors get a dashed
 * edge and closed ones a hatch, so the way they change walking shows.
 */
function drawGround(ctx, object, name, scale) {
  const [x, y, w, h] = [object.x, object.y, object.w, object.h].map((v) => v * scale);
  const color = groundColor(object);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  const line = (x1, y1, x2, y2) => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (object.type === 'floor') {
    const material = object.material;
    if (material === 'wood' || material === 'stage') {
      // Planks along the longer side.
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      const across = w >= h;
      for (let d = 0.25 * scale; d < (across ? h : w); d += 0.25 * scale) {
        if (across) line(x, y + d, x + w, y + d);
        else line(x + d, y, x + d, y + h);
      }
    } else if (material === 'pavement') {
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let d = scale; d < w; d += scale) line(x + d, y, x + d, y + h);
      for (let d = scale; d < h; d += scale) line(x, y + d, x + w, y + d);
    } else if (material === 'grass' || material === 'sand') {
      ctx.fillStyle = material === 'grass' ? 'rgba(40,80,30,0.18)' : 'rgba(110,90,50,0.18)';
      for (let i = 0; i < (w * h) / (scale * scale) * 6; i++) {
        const a = Math.sin((i + 1) * 91.7 + object.x) * 43758.5453;
        const b = Math.sin((i + 1) * 17.3 + object.y) * 24634.6345;
        ctx.fillRect(x + (a - Math.floor(a)) * w, y + (b - Math.floor(b)) * h, 1.5, material === 'grass' ? 2.5 : 1.5);
      }
    }
    ctx.stroke();
    if (object.walk === 'closed') {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(60,20,20,0.45)';
      ctx.lineWidth = Math.max(1.5, scale * 0.08);
      for (let d = -h; d < w; d += scale * 0.6) line(x + d, y + h, x + d + h, y);
      ctx.stroke();
    }
  } else {
    // A walkway: edges along the long sides, and arrows if it is one-way.
    const across = w >= h;
    ctx.fillStyle = object.color ? tint(object.color, -0.25) : WALKWAY_LOOK.edge;
    const edge = Math.max(1.5, scale * 0.08);
    if (across) {
      ctx.fillRect(x, y, w, edge);
      ctx.fillRect(x, y + h - edge, w, edge);
    } else {
      ctx.fillRect(x, y, edge, h);
      ctx.fillRect(x + w - edge, y, edge, h);
    }
    const arrow = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[object.oneWay];
    if (arrow) {
      ctx.fillStyle = readableText(color) === '#ffffff' ? 'rgba(255,255,255,0.85)' : 'rgba(30,30,30,0.55)';
      const size = Math.min(w, h) * 0.32;
      const length = arrow[0] ? w : h;
      for (let d = size * 1.5; d < length - size; d += Math.max(size * 3, 1.5 * scale)) {
        const cx = arrow[0] ? (arrow[0] > 0 ? x + d : x + w - d) : x + w / 2;
        const cy = arrow[1] ? (arrow[1] > 0 ? y + d : y + h - d) : y + h / 2;
        const [ax, ay] = arrow;
        ctx.beginPath();
        ctx.moveTo(cx + ax * size, cy + ay * size);
        ctx.lineTo(cx - ax * size + ay * size, cy - ay * size - ax * size);
        ctx.lineTo(cx - ax * size * 0.4, cy - ay * size * 0.4);
        ctx.lineTo(cx - ax * size - ay * size, cy - ay * size + ax * size);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.restore();
  if (object.type === 'floor' && object.walk === 'slow') {
    ctx.save();
    ctx.setLineDash([Math.max(4, scale * 0.3), Math.max(3, scale * 0.2)]);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.5, scale * 0.07);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
    ctx.restore();
  }
  if (object.label) nameTag(ctx, name, x + w / 2, y + h / 2, '#1d1d1f', scale);
}

/**
 * A floor or walkway painted on its own canvas, for the 3D view, so both
 * views show the same pattern. At most `pixels` per side.
 */
export function paintGround(object, pixels = 512) {
  const scale = Math.max(8, Math.min(48, pixels / Math.max(object.w, object.h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(object.w * scale));
  canvas.height = Math.max(2, Math.round(object.h * scale));
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Names float above in 3D, so the painted copy leaves them out.
  drawGround(ctx, { ...object, x: 0, y: 0, label: undefined }, '', scale);
  return canvas;
}

/**
 * A small picture of a catalog item, drawn exactly as it looks on the plan,
 * on a patch of floor. `canvas` is sized in CSS pixels times the screen's ratio.
 */
export function drawThumb(canvas, item, { outdoor = false } = {}) {
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const [width, height] = [canvas.width / ratio, canvas.height / ratio];
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = floorPattern(ctx, outdoor);
  ctx.fillRect(0, 0, width, height);
  if (item.type === 'piece') {
    // A saved piece: all of its objects, fitted into the picture.
    const scale = Math.min(width / (item.w * 1.1), height / (item.h * 1.1), 28);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawPiece(ctx, item.piece, (width / scale - item.w) / 2, (height / scale - item.h) / 2, scale, false);
    return;
  }
  // Trees spread past their trunk, so leave room around them.
  const spread = item.type === 'scenery' && item.item === 'tree' ? 1.6 : 1.15;
  const scale = Math.min(width / (item.w * spread), height / (item.h * spread), 28);
  const object = { ...item, x: (width / scale - item.w) / 2, y: (height / scale - item.h) / 2 };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  tagRoom = width;
  drawObject(ctx, object, item.type === 'station' ? item.label : '', scale, item.type === 'station' ? placeLook(item) : null);
  tagRoom = null;
}

/** Every object of a saved piece, with its top-left corner at (x, y) meters. Floors first. */
function drawPiece(ctx, piece, x, y, scale, named) {
  const objects = [...piece.objects].sort((a, b) => isGround(b) - isGround(a));
  for (const o of objects) {
    const place = o.type === 'station' ? piece.places[o.stationId] : null;
    const name = named ? (place?.name ?? o.label ?? '') : '';
    drawObject(ctx, { ...o, x: o.x + x, y: o.y + y }, name, scale, place ? placeLook(place) : null);
  }
}

/** A piece being placed from the catalog, see-through so what is underneath still shows. */
export function drawGhost(ctx, item, spot, scale) {
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (item.type === 'piece') {
    drawPiece(ctx, item.piece, spot.x, spot.y, scale, true);
    ctx.restore();
    return;
  }
  drawObject(ctx, { ...item, x: spot.x, y: spot.y }, item.type === 'station' ? item.label : '', scale, item.type === 'station' ? placeLook(item) : null);
  ctx.restore();
}

/** A label printed on a sign or banner, in black or white to read on its color. */
function printed(ctx, text, x, y, width, height, background) {
  if (!text) return;
  const size = Math.max(8, Math.min(14, height * 0.55));
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.fillStyle = readableText(background);
  ctx.fillText(text, x, y + 0.5, width - 4);
}

/** Trees, benches, signs and other scenery, seen from above. */
function drawScenery(ctx, object, name, scale) {
  const look = SCENERY_LOOK[object.item] ?? SCENERY_LOOK.plant;
  const main = object.color ?? look.main;
  const [x, y, w, h] = [object.x, object.y, object.w, object.h].map((v) => v * scale);
  const [cx, cy] = [x + w / 2, y + h / 2];
  const m = (meters) => Math.max(1, meters * scale);
  const circle = (px, py, r, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const along = w >= h;
  switch (object.item) {
    case 'tree': {
      // The branches spread wider than the trunk that blocks the way.
      const r = Math.max(w, h) * 0.75;
      raised(ctx, scale * 1.6, () => circle(cx, cy, r, look.dark));
      circle(cx - r * 0.12, cy - r * 0.12, r * 0.78, main);
      circle(cx - r * 0.3, cy - r * 0.3, r * 0.32, tint(main, 0.25));
      break;
    }
    case 'plant': {
      const r = Math.min(w, h) / 2;
      raised(ctx, scale, () => circle(cx, cy, r, look.pot));
      circle(cx, cy, r * 0.78, main);
      circle(cx - r * 0.2, cy - r * 0.2, r * 0.35, tint(main, 0.3));
      break;
    }
    case 'bench': {
      raised(ctx, scale, () => {
        ctx.fillStyle = main;
        roundRect(ctx, x, y, w, h, m(0.05));
        ctx.fill();
      });
      ctx.strokeStyle = look.dark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 3; i++) {
        if (along) {
          ctx.moveTo(x + 2, y + (h * i) / 3);
          ctx.lineTo(x + w - 2, y + (h * i) / 3);
        } else {
          ctx.moveTo(x + (w * i) / 3, y + 2);
          ctx.lineTo(x + (w * i) / 3, y + h - 2);
        }
      }
      ctx.stroke();
      break;
    }
    case 'bin': {
      const r = Math.min(w, h) / 2;
      raised(ctx, scale, () => circle(cx, cy, r, main));
      circle(cx, cy, r * 0.62, look.dark);
      break;
    }
    case 'light': {
      const r = Math.min(w, h) / 2;
      ctx.fillStyle = 'rgba(253, 230, 138, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 3, 0, Math.PI * 2);
      ctx.fill();
      raised(ctx, scale, () => circle(cx, cy, r * 0.6, main));
      circle(cx, cy, r * 0.3, look.lamp);
      break;
    }
    case 'sign': {
      raised(ctx, scale, () => {
        ctx.fillStyle = main;
        roundRect(ctx, x, y, w, h, m(0.04));
        ctx.fill();
      });
      ctx.strokeStyle = look.dark;
      ctx.lineWidth = m(0.04);
      ctx.stroke();
      printed(ctx, object.label, cx, cy, w, h, main);
      break;
    }
    case 'fence': {
      const rail = Math.max(2, m(0.08));
      ctx.fillStyle = main;
      if (along) ctx.fillRect(x, cy - rail / 2, w, rail);
      else ctx.fillRect(cx - rail / 2, y, rail, h);
      ctx.fillStyle = look.dark;
      const length = along ? w : h;
      const posts = Math.max(1, Math.round(length / scale));
      for (let i = 0; i <= posts; i++) {
        const d = (length * i) / posts;
        const p = Math.max(3, m(0.12));
        if (along) ctx.fillRect(x + d - p / 2, cy - p / 2, p, p);
        else ctx.fillRect(cx - p / 2, y + d - p / 2, p, p);
      }
      break;
    }
    case 'banner': {
      // Overhead, so only an outline on the floor and the cloth itself.
      ctx.setLineDash([m(0.15), m(0.12)]);
      ctx.strokeStyle = look.dark;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.setLineDash([]);
      const cloth = Math.min(h, w) * 0.6;
      ctx.fillStyle = main;
      if (along) ctx.fillRect(x + m(0.1), cy - cloth / 2, w - m(0.2), cloth);
      else ctx.fillRect(cx - cloth / 2, y + m(0.1), cloth, h - m(0.2));
      if (along) printed(ctx, object.label, cx, cy, w, cloth, main);
      break;
    }
    case 'tent': {
      // A four-sided roof seen from above: see-through, so the people underneath still show.
      const trim = main === look.main ? look.dark : main;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.fillRect(x, y, w, h);
      // Two of the four roof panels tinted, like a striped canopy, with faint ridges between them.
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(30, 30, 30, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
      ctx.strokeStyle = trim;
      ctx.lineWidth = Math.max(1.5, m(0.06));
      ctx.strokeRect(x, y, w, h);
      break;
    }
    default:
      ctx.fillStyle = main;
      ctx.fillRect(x, y, w, h);
  }
  if (object.label && !['sign', 'banner'].includes(object.item)) nameTag(ctx, name, cx, y - m(0.35), '#1d1d1f', scale);
}

/** Places that are not counters: a stand, a stage, an area people use from inside, or a small building. */
function drawPlace(ctx, object, name, scale, { color, style, category, front: side = null }) {
  const [x, y, w, h] = [object.x, object.y, object.w, object.h].map((v) => v * scale);
  const m = (meters) => Math.max(1.5, meters * scale);
  const [sx, sy] = side ?? [0, 1];
  if (style === 'booth') {
    // The counter runs along the side people are served from, with the back wall opposite.
    ctx.fillStyle = tint(color, 0.85);
    ctx.fillRect(x, y, w, h);
    const depth = Math.min(0.6, (sx ? object.w : object.h) / 2) * scale;
    const strips = frontStrips({ x, y, w, h }, side, depth, m(0.1));
    raised(ctx, scale, () => {
      ctx.fillStyle = color;
      ctx.fillRect(...strips.back);
      ctx.fillStyle = tint(color, 0.93);
      ctx.fillRect(...strips.front);
    });
    const [fx, fy, fw, fh] = strips.front;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
    nameTag(ctx, name, x + w / 2 - (sx * depth) / 4, y + h / 2 - (sy * depth) / 4, color, scale);
  } else if (style === 'stage') {
    raised(ctx, scale * 1.4, () => {
      ctx.fillStyle = color;
      roundRect(ctx, x, y, w, h, m(0.08));
      ctx.fill();
    });
    ctx.fillStyle = tint(color, 0.25);
    ctx.fillRect(x + m(0.25), y + m(0.25), w - m(0.5), h - m(0.5));
    nameTag(ctx, name, x + w / 2, y + h / 2, color, scale);
  } else if (style === 'room') {
    raised(ctx, scale, () => {
      ctx.fillStyle = tint(color, 0.7);
      ctx.fillRect(x, y, w, h);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = m(0.15);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
    // A doorway in the wall people come in through, with a dark threshold so it reads as an opening.
    const along = sx ? object.h : object.w;
    const door = Math.min(1.2, along * 0.4) * scale;
    const wall = m(0.15);
    const [doorX, doorY, doorW, doorH] = sx
      ? [sx > 0 ? x + w - wall : x, y + (h - door) / 2, wall, door]
      : [x + (w - door) / 2, sy > 0 ? y + h - wall : y, door, wall];
    ctx.fillStyle = tint(color, 0.92);
    ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.fillStyle = color;
    if (sx) {
      ctx.fillRect(doorX, doorY - m(0.05), doorW, m(0.1));
      ctx.fillRect(doorX, doorY + doorH - m(0.05), doorW, m(0.1));
    } else {
      ctx.fillRect(doorX - m(0.05), doorY, m(0.1), doorH);
      ctx.fillRect(doorX + doorW - m(0.05), doorY, m(0.1), doorH);
    }
    nameTag(ctx, name, x + w / 2, y + h / 2, color, scale);
  } else {
    // An area people use from inside, such as seating.
    ctx.fillStyle = tint(color, 0.82);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, scale * 0.05);
    ctx.setLineDash([m(0.3), m(0.2)]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    if (category === 'seating') {
      ctx.fillStyle = tint(color, 0.45);
      for (let cy = object.y + 0.45; cy < object.y + object.h - 0.3; cy += 0.6) {
        for (let cx = object.x + 0.45; cx < object.x + object.w - 0.3; cx += 0.6) {
          ctx.fillRect((cx - 0.17) * scale, (cy - 0.17) * scale, 0.34 * scale, 0.34 * scale);
        }
      }
    }
    nameTag(ctx, name, x + w / 2, y + h / 2, color, scale);
  }
}

let cache = null;

/**
 * Draw the venue. All positions are in meters; `scale` is pixels per meter.
 * The picture is kept and reused until the venue, its names or the size change.
 */
export function drawVenue(ctx, venue, names, scale, looks = new Map()) {
  const { canvas } = ctx;
  const t = ctx.getTransform();
  // Zooming and panning move the view, so they are part of what the picture shows.
  const key =
    [...names.values()].join('|') + [...looks.values()].map((l) => l.color + l.style + (l.front ?? '')).join('|') + `|${t.a},${t.e},${t.f}`;
  if (
    !cache ||
    cache.venue !== venue ||
    cache.key !== key ||
    cache.scale !== scale ||
    cache.canvas.width !== canvas.width ||
    cache.canvas.height !== canvas.height
  ) {
    const picture = cache?.canvas ?? document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    const c = picture.getContext('2d');
    c.setTransform(ctx.getTransform());
    paintVenue(c, venue, names, scale, looks);
    cache = { venue, key, scale, canvas: picture };
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cache.canvas, 0, 0);
  ctx.restore();
}

function paintVenue(ctx, venue, names, scale, looks) {
  ({ room, outdoor: yard } = venueLook(venue));
  try {
    paintVenueIn(ctx, venue, names, scale, looks);
  } finally {
    room = ROOM;
    yard = OUTDOOR;
  }
}

function paintVenueIn(ctx, venue, names, scale, looks) {
  const width = venue.width * scale;
  tagRoom = width;
  const height = venue.height * scale;
  tagRoomDown = height;
  ctx.fillStyle = floorPattern(ctx, venue.outdoor);
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Painted floors, then walkways, under the grid so the plan stays easy to measure.
  const grounds = venue.objects.filter(isGround).sort((a, b) => (a.type === 'walkway') - (b.type === 'walkway'));
  for (const object of grounds) drawGround(ctx, object, names.get(object.id) ?? '', scale);

  ctx.strokeStyle = room.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < venue.width; x++) {
    ctx.moveTo(x * scale, 0);
    ctx.lineTo(x * scale, height);
  }
  for (let y = 1; y < venue.height; y++) {
    ctx.moveTo(0, y * scale);
    ctx.lineTo(width, y * scale);
  }
  ctx.stroke();

  // The outer walls, open where an entrance or exit meets them, as in the 3D room.
  const t = Math.max(3, ROOM_WALL * scale);
  const sides = {
    top: (a, b) => [a, 0, b - a, t],
    bottom: (a, b) => [a, height - t, b - a, t],
    left: (a, b) => [0, a, t, b - a],
    right: (a, b) => [width - t, a, t, b - a],
  };
  for (const [side, place] of Object.entries(sides)) {
    for (const [a, b] of wallStretches(venue, side)) {
      const [x, y, w, h] = place(a * scale, b * scale);
      if (venue.outdoor) {
        // A fence: a rail with posts every 2.5 meters.
        const across = side === 'top' || side === 'bottom';
        const rail = Math.max(2, t * 0.45);
        ctx.fillStyle = yard.fence;
        if (across) ctx.fillRect(x, y + (h - rail) / 2, w, rail);
        else ctx.fillRect(x + (w - rail) / 2, y, rail, h);
        ctx.fillStyle = yard.fenceTop;
        for (let d = 0; d <= (across ? w : h); d += 2.5 * scale) {
          if (across) ctx.fillRect(x + d - rail, y, rail * 2, h);
          else ctx.fillRect(x, y + d - rail, w, rail * 2);
        }
        continue;
      }
      ctx.fillStyle = room.wall;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = room.trim;
      const edge = Math.max(1, t * 0.22);
      if (side === 'top') ctx.fillRect(x, y + h - edge, w, edge);
      if (side === 'bottom') ctx.fillRect(x, y, w, edge);
      if (side === 'left') ctx.fillRect(x + w - edge, y, edge, h);
      if (side === 'right') ctx.fillRect(x, y, edge, h);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Flat things first, so tables and counters sit on top of mats and floors.
  const order = { entrance: 0, exit: 0, booth: 1, table: 2, wall: 3, station: 4, scenery: 5 };
  // Overhead scenery (tents, banners) is see-through and goes on top; trees spread over what is near them.
  const rank = (o) => order[o.type] + (o.type === 'scenery' && (o.item === 'tent' || o.item === 'banner') ? 1 : 0);
  const objects = venue.objects.filter((o) => !isGround(o)).sort((a, b) => rank(a) - rank(b));
  // Rope posts along lines shaped by hand, on the floor under everything that stands.
  for (const object of venue.objects) if (object.queue) drawRopes(ctx, object, scale);
  laterTags = [];
  try {
    for (const object of objects) {
      if (OBJECT_STYLE[object.type]) drawObject(ctx, object, names.get(object.id) ?? '', scale, looks.get(object.id));
    }
  } finally {
    const tags = laterTags;
    laterTags = null;
    for (const tag of tags) nameTag(ctx, ...tag);
  }
  // The organizer's icons, in a corner of each object so they never cover its name.
  const size = Math.max(14, Math.min(22, scale * 0.6));
  for (const object of venue.objects) {
    if (!object.icon) continue;
    const color = onWhite(object.color ?? looks.get(object.id)?.color ?? '#1d1d1f');
    drawIcon(ctx, object.icon, object.x * scale + size / 2 + 1, object.y * scale + size / 2 + 1, size, color);
  }
}

/**
 * One person seen from above: the status ring, shoulders and a head with hair,
 * facing `turn`. `motion` (from canvas/gait.js) adds steps, a shift of weight,
 * a phone in hand and a hop at play.
 */
function drawFigure(ctx, x, y, turn, look, tall, unit, ring, motion = null) {
  const r = unit * tall * (1 + (motion?.hop ?? 0));
  ctx.fillStyle = 'rgba(20, 24, 28, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.03, y + r * 0.05, r * 0.42, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  if (ring) {
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.33, 0, Math.PI * 2);
    ctx.stroke();
  }
  const build = look.build;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  if (motion) {
    // Feet step out from under the body while walking.
    if (motion.stride > 0.02) {
      ctx.fillStyle = look.shoes;
      for (const k of [-1, 1]) {
        const ahead = k * Math.sin(motion.phase) * motion.stride * r * 0.14;
        const across = k * r * 0.07;
        ctx.beginPath();
        ctx.ellipse(x + cos * ahead - sin * across, y + sin * ahead + cos * across, r * 0.055, r * 0.035, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Weight shifts from foot to foot while standing.
    x -= sin * motion.sway * unit * 1.5;
    y += cos * motion.sway * unit * 1.5;
  }
  ctx.fillStyle = look.shirt;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.14 * build, r * 0.22 * build, turn, 0, Math.PI * 2);
  ctx.fill();
  if (motion?.pose === 'phone') {
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(x + cos * r * 0.16 + -sin * r * 0.07, y + sin * r * 0.16 + cos * r * 0.07, r * 0.035, r * 0.05, turn, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(x + cos * r * 0.02, y + sin * r * 0.02, r * 0.11, 0, Math.PI * 2);
  ctx.fill();
  // Hair sits a little behind the head, so the face shows on the side they face.
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  ctx.arc(x - cos * r * 0.025, y - sin * r * 0.025, r * 0.105, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw everyone inside, seen from above, plus the staff behind each counter.
 * `ahead` is the time in seconds since the last simulation step.
 */
/** Dividers guiding each folded line, set out lane by lane as the line has grown so far. */
function drawLineGuides(ctx, simulation, scale) {
  const radius = Math.max(2, scale * 0.07);
  ctx.save();
  ctx.lineCap = 'round';
  simulation.network.lines.forEach((line, i) => {
    const peak = simulation.stations[i]?.peakLine ?? 0;
    for (const divider of laneDividers(line)) {
      if (divider.need > peak) break;
      ctx.strokeStyle = ROPE_LOOK.rope;
      ctx.lineWidth = Math.max(1.5, scale * 0.06);
      ctx.beginPath();
      ctx.moveTo(divider.from[0] * scale, divider.from[1] * scale);
      ctx.lineTo(divider.to[0] * scale, divider.to[1] * scale);
      ctx.stroke();
      ctx.fillStyle = ROPE_LOOK.post;
      for (const [x, y] of dividerPosts(divider)) {
        ctx.beginPath();
        ctx.arc(x * scale, y * scale, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  ctx.restore();
}

export function drawPeople(ctx, simulation, scale, ahead, counters = [], pickedId = null, gait = null) {
  const { network } = simulation;
  if (!network) return;
  drawLineGuides(ctx, simulation, scale);
  gait?.frame(simulation, ahead);
  const share = Math.min(1, ahead / TIME_STEP);
  // People are drawn at least as big as on a fairly zoomed-in plan, so they stay visible on small screens.
  const unit = Math.max(scale, 18);

  for (const spot of staffSpots(simulation, counters)) {
    drawFigure(ctx, spot.x * scale, spot.y * scale, spot.facing, lookOf(spot.id, { staff: true }), 1, unit, null);
  }

  let picked = null;
  for (const person of simulation.people) {
    if (person.state === 'coming') break; // People are sorted by arrival.
    if (!person.body || person.state === 'gone') continue;
    const { x, y, angle, fromX, fromY, fromAngle } = person.body;
    const ring = (PERSON_COLORS[SHOWN_AS[person.state] ?? person.state] ?? PERSON_COLORS.walking).color;
    const [px, py] = [(fromX + (x - fromX) * share) * scale, (fromY + (y - fromY) * share) * scale];
    if (person.id === pickedId) picked = [px, py];
    drawFigure(
      ctx,
      px,
      py,
      fromAngle + (angle - fromAngle) * share,
      lookOf(person.id, { older: person.kind === 'older' }),
      HUMAN.kinds[person.kind].size,
      unit,
      ring,
      gait?.of(person, simulation.stations[person.group.stop], HUMAN.kinds[person.kind].size),
    );
  }

  // The person being followed gets a ring and a soft halo, so they are easy to find in a crowd.
  if (picked) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(picked[0], picked[1], unit * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(picked[0], picked[1], unit * 0.62 + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Lines too long for the space are drawn full, with the rest as a number.
  ctx.font = `600 ${Math.max(11, scale * 0.5)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const station of simulation.stations) {
    const { slots } = station.network;
    const extra = station.line.length - slots.length;
    if (extra <= 0) continue;
    const [x, y] = network.point(slots[slots.length - 1]);
    const text = `+${extra} more`;
    const width = ctx.measureText(text).width + 14;
    const left = Math.max(0, x * scale - width / 2);
    ctx.fillStyle = PERSON_COLORS.waiting.color;
    roundRect(ctx, left, y * scale - 11, width, 22, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, left + width / 2, y * scale + 0.5);
  }
}
