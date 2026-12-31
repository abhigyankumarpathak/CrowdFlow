import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { OBJECT_STYLE } from '../canvas/draw';
import { OUTDOOR, ROOM, doorGaps, tint, wallStretches } from '../canvas/looks';

/** The room and its furniture, built from the plan. Meters; the plan's y is z here. */

export const WALL_HEIGHT = 3.2;
export const HEIGHTS = { wall: 2.4, booth: 2.2, station: 1.05, table: 0.75 };
/** Heights of places that are not counters, for their labels. */
const PLACE_HEIGHTS = { booth: 2.2, stage: 0.6, room: 2.3, area: 0.5 };
const DOOR_HEIGHT = 2.3;

const lit = (color, extra) => new MeshLambertMaterial({ color, ...extra });

function box(w, h, d, material) {
  return new Mesh(new BoxGeometry(w, h, d), material);
}

function flat(w, d, material, y = 0.004) {
  const mesh = new Mesh(new PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Repeatable speckled floor. A fixed pattern, not random, so it looks the same every time. */
function floorTexture(outdoor) {
  const texture = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = outdoor ? OUTDOOR.ground : ROOM.floor;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < (outdoor ? 5200 : 2600); i++) {
      const v = Math.sin(i * 91.7) * 43758.5453;
      const r = v - Math.floor(v);
      const x = (i * 37.3) % w;
      const y = (r * h * 7.1) % h;
      if (outdoor) c.fillStyle = i % 3 ? 'rgba(52,84,36,0.16)' : 'rgba(235,245,210,0.22)';
      else c.fillStyle = i % 2 ? 'rgba(70,58,44,0.07)' : 'rgba(255,250,240,0.18)';
      c.fillRect(x, y, outdoor ? 1.5 : 2, outdoor ? 4 : 2);
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function ceilingTexture(width, depth) {
  const texture = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#b9b5ad';
    c.fillRect(0, 0, w, h);
    const tile = w / 4;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        c.fillStyle = (i + j) % 5 === 2 ? '#fffdf6' : '#e2ded6';
        c.fillRect(i * tile + 2, j * tile + 2, tile - 4, tile - 4);
      }
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(width / 4, depth / 4);
  return texture;
}

/** A label that always faces the camera. Its height in the scene is `size` meters. */
export function makeLabel(text, { background = '#ffffff', color = '#1d1d1f', size = 0.8 } = {}) {
  const font = '600 48px system-ui, sans-serif';
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const width = Math.ceil(measure.measureText(text).width) + 40;
  const texture = canvasTexture(width, 72, (c) => {
    c.fillStyle = background;
    c.beginPath();
    c.roundRect(0, 0, width, 72, 18);
    c.fill();
    c.font = font;
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, width / 2, 38);
  });
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set((size * width) / 72, size, 1);
  return sprite;
}

/** A printed sign for the front of a counter. */
function signTexture(text, background) {
  return canvasTexture(512, 160, (c, w, h) => {
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ROOM.sign;
    c.fillRect(w / 2 - 40, 26, 80, 6);
    c.fillStyle = '#ffffff';
    c.font = '700 64px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, 92, w - 40);
  });
}

function gridLines(width, depth) {
  const points = [];
  for (let x = 1; x < width; x++) points.push(x, 0.006, 0, x, 0.006, depth);
  for (let z = 1; z < depth; z++) points.push(0, 0.006, z, width, 0.006, z);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  return new LineSegments(geometry, new LineBasicMaterial({ color: '#4b4f55', transparent: true, opacity: 0.09 }));
}

function buildObject(object, style, name, shadow, look) {
  const { w, h } = object;
  const piece = new Group();
  const fill = lit(style.fill);
  const edge = lit(style.stroke);
  const ground = (sx, sz) => {
    const blob = flat(sx, sz, shadow, 0.005);
    blob.renderOrder = 1;
    piece.add(blob);
  };
  if (object.type === 'wall') {
    const wall = box(w, HEIGHTS.wall, h, lit(ROOM.divider));
    wall.position.y = HEIGHTS.wall / 2;
    ground(w + 0.8, h + 0.8);
    piece.add(wall);
  } else if (object.type === 'table') {
    ground(w * 1.3, h * 1.4);
    const top = box(w, 0.05, h, lit(ROOM.tableTop));
    top.position.y = HEIGHTS.table;
    piece.add(top);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = box(0.05, HEIGHTS.table, 0.05, lit(ROOM.tableLeg));
      leg.position.set(sx * (w / 2 - 0.08), HEIGHTS.table / 2, sz * (h / 2 - 0.08));
      piece.add(leg);
    }
  } else if (object.type === 'station' && look && look.style !== 'counter') {
    buildPlace(piece, object, look, ground);
  } else if (object.type === 'station') {
    ground(w + 0.9, h + 0.9);
    // The sign goes on the two long sides; the ends and top stay plain.
    const color = look?.color ?? style.fill;
    const sign = new MeshBasicMaterial({ map: signTexture(name, color) });
    const side = lit(color);
    const top = lit(ROOM.counterTop);
    const faces = w >= h ? [side, side, top, side, sign, sign] : [sign, sign, top, side, side, side];
    const counter = new Mesh(new BoxGeometry(w, HEIGHTS.station, h), faces);
    counter.position.y = HEIGHTS.station / 2;
    piece.add(counter);
  } else if (object.type === 'booth') {
    ground(w + 0.6, h + 0.6);
    const counter = box(w, 0.95, Math.min(0.6, h / 2), fill);
    counter.position.set(0, 0.475, h / 2 - Math.min(0.3, h / 4));
    const back = box(w, HEIGHTS.booth, 0.08, edge);
    back.position.set(0, HEIGHTS.booth / 2, -h / 2 + 0.04);
    piece.add(counter, back, flat(w, h, lit(style.fill)));
  } else {
    // Entrances and exits: a mat on the floor under a door frame.
    piece.add(flat(w, h, lit(style.fill)));
    const span = w >= h ? 'x' : 'z';
    const long = Math.max(w, h);
    for (const end of [-1, 1]) {
      const post = box(0.12, DOOR_HEIGHT, 0.12, edge);
      post.position.y = DOOR_HEIGHT / 2;
      post.position[span] = end * (long / 2 - 0.06);
      piece.add(post);
    }
    const lintel = box(span === 'x' ? long : 0.12, 0.14, span === 'x' ? 0.12 : long, edge);
    lintel.position.y = DOOR_HEIGHT;
    piece.add(lintel);
  }
  piece.position.set(object.x + w / 2, 0, object.y + h / 2);
  return piece;
}

/** A stand, a stage, a small building such as restrooms, or an area people use from inside. */
function buildPlace(piece, { w, h }, { color, style, category }, ground) {
  if (style === 'booth') {
    ground(w + 0.6, h + 0.6);
    const front = Math.min(0.6, h / 2);
    const counter = box(w, 0.95, front, lit(tint(color, 0.85)));
    counter.position.set(0, 0.475, h / 2 - front / 2);
    const back = box(w, HEIGHTS.booth, 0.08, lit(color));
    back.position.set(0, HEIGHTS.booth / 2, -h / 2 + 0.04);
    piece.add(counter, back, flat(w, h, lit(tint(color, 0.8))));
  } else if (style === 'stage') {
    ground(w + 1, h + 1);
    const platform = box(w, PLACE_HEIGHTS.stage, h, [lit(color), lit(color), lit(tint(color, 0.25)), lit(color), lit(color), lit(color)]);
    platform.position.y = PLACE_HEIGHTS.stage / 2;
    const backdrop = box(w, 2.4, 0.1, lit(tint(color, 0.1)));
    backdrop.position.set(0, PLACE_HEIGHTS.stage + 1.2, -h / 2 + 0.05);
    piece.add(platform, backdrop);
  } else if (style === 'room') {
    ground(w + 0.8, h + 0.8);
    const walls = box(w, PLACE_HEIGHTS.room, h, [lit(tint(color, 0.6)), lit(tint(color, 0.6)), lit(color), lit(tint(color, 0.6)), lit(tint(color, 0.45)), lit(tint(color, 0.45))]);
    walls.position.y = PLACE_HEIGHTS.room / 2;
    piece.add(walls);
  } else {
    piece.add(flat(w, h, lit(tint(color, 0.75))));
    if (category === 'seating') {
      const seat = lit(tint(color, 0.3));
      for (let z = -h / 2 + 0.45; z < h / 2 - 0.3; z += 0.6) {
        for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += 0.6) {
          const chair = box(0.36, 0.45, 0.36, seat);
          chair.position.set(x, 0.225, z);
          piece.add(chair);
        }
      }
    }
  }
}

/**
 * The room, with each outer wall in its own group so the walls nearest the
 * camera can be lowered to show the inside, like a dollhouse.
 */
export function buildRoom(venue, names, shadow, looks = new Map()) {
  const { width, height } = venue;
  const root = new Group();

  const { outdoor } = venue;
  const floorMap = floorTexture(outdoor);
  floorMap.repeat.set(width / 6, height / 6);
  const floor = flat(width, height, lit('#ffffff', { map: floorMap }), 0);
  floor.position.set(width / 2, 0, height / 2);
  const outside = flat(400, 400, lit(outdoor ? OUTDOOR.outside : ROOM.outside), -0.02);
  outside.position.set(width / 2, -0.02, height / 2);
  root.add(outside, floor, gridLines(width, height));
  // Outdoors, a low fence stands in for the walls; there is no ceiling or wall over the gates.
  const wallHeight = outdoor ? 1.1 : WALL_HEIGHT;

  // Far, near, left and right walls, with the outward direction of each.
  const sides = [
    { name: 'top', normal: new Vector3(0, 0, -1), length: width, place: (a, b) => [(a + b) / 2, -0.1, b - a, 0.2] },
    { name: 'bottom', normal: new Vector3(0, 0, 1), length: width, place: (a, b) => [(a + b) / 2, height + 0.1, b - a, 0.2] },
    { name: 'left', normal: new Vector3(-1, 0, 0), length: height, place: (a, b) => [-0.1, (a + b) / 2, 0.2, b - a] },
    { name: 'right', normal: new Vector3(1, 0, 0), length: height, place: (a, b) => [width + 0.1, (a + b) / 2, 0.2, b - a] },
  ].map((side) => {
    const tall = new Group();
    const low = new Group();
    const paint = lit(outdoor ? OUTDOOR.fence : ROOM.wall);
    const trim = lit(outdoor ? OUTDOOR.fenceTop : ROOM.trim);
    // Stretches that reach a corner run on past it, so the corners close.
    const stretches = wallStretches(venue, side.name).map(([a, b]) => [
      a <= 0 ? -0.2 : a,
      b >= side.length ? side.length + 0.2 : b,
    ]);
    for (const [a, b] of stretches) {
      const [x, z, w, d] = side.place(a, b);
      const wall = outdoor ? box(w, 0.12, d * 0.4, paint) : box(w, wallHeight, d, paint);
      wall.position.set(x, outdoor ? 0.95 : wallHeight / 2, z);
      if (outdoor) {
        const lower = box(w, 0.1, d * 0.4, paint);
        lower.position.set(x, 0.45, z);
        tall.add(lower);
        const along = w > d ? 'x' : 'z';
        const long = Math.max(w, d);
        for (let p = -long / 2; p <= long / 2 + 0.01; p += 2.5) {
          const post = box(0.12, wallHeight, 0.12, trim);
          post.position.set(x, wallHeight / 2, z);
          post.position[along] += p;
          tall.add(post);
        }
      }
      const base = box(w + 0.02, 0.12, d + 0.02, trim);
      base.position.set(x, 0.06, z);
      tall.add(wall, base);
      const curb = box(w, 0.35, d, paint);
      curb.position.set(x, 0.175, z);
      low.add(curb);
    }
    // Over each doorway, the wall continues above the door.
    for (const [a, b] of outdoor ? [] : doorGaps(venue, side.name)) {
      const [x, z, w, d] = side.place(a, b);
      const header = box(w, WALL_HEIGHT - DOOR_HEIGHT, d, paint);
      header.position.set(x, (WALL_HEIGHT + DOOR_HEIGHT) / 2, z);
      tall.add(header);
    }
    low.visible = false;
    root.add(tall, low);
    return { ...side, tall, low };
  });

  const ceiling = flat(width, height, new MeshBasicMaterial({ map: ceilingTexture(width, height) }), 0);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(width / 2, WALL_HEIGHT, height / 2);
  ceiling.visible = false;
  if (!outdoor) root.add(ceiling);

  const labels = [];
  for (const object of venue.objects) {
    const style = OBJECT_STYLE_3D[object.type];
    if (!style) continue;
    const name = names.get(object.id) ?? '';
    const look = looks.get(object.id);
    root.add(buildObject(object, style, name, shadow, look));
    if (object.type === 'wall' || object.type === 'table') continue;
    const label = makeLabel(name, { color: look?.color ?? style.text });
    const top = (look && PLACE_HEIGHTS[look.style]) ?? HEIGHTS[object.type] ?? DOOR_HEIGHT;
    label.position.set(object.x + object.w / 2, top + 0.6, object.y + object.h / 2);
    labels.push(label);
    root.add(label);
  }
  return { root, sides, ceiling, labels };
}

// The same colors as the top view, so both views read as one product.
const OBJECT_STYLE_3D = Object.fromEntries(
  Object.entries(OBJECT_STYLE).map(([type, style]) => [
    type,
    { ...style, text: style.text === '#ffffff' || !style.text ? style.fill : style.text },
  ]),
);

export function disposeTree(root) {
  root.traverse((node) => {
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
  });
}
