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

/** The room and its furniture, built from the plan. Meters; the plan's y is z here. */

export const WALL_HEIGHT = 3.2;
export const HEIGHTS = { wall: 2.4, booth: 2.2, station: 1.05, table: 0.75 };
const DOOR_HEIGHT = 2.3;
const EDGE = 0.6; // how close to the edge an entrance or exit must be to open the outer wall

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
function floorTexture() {
  const texture = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#d6d2ca';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.sin(i * 91.7) * 43758.5453;
      const r = v - Math.floor(v);
      const x = (i * 37.3) % w;
      const y = (r * h * 7.1) % h;
      c.fillStyle = i % 2 ? 'rgba(70,58,44,0.07)' : 'rgba(255,250,240,0.18)';
      c.fillRect(x, y, 2, 2);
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
    c.fillStyle = '#f5d28a';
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

function buildObject(object, style, name, shadow) {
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
    const wall = box(w, HEIGHTS.wall, h, lit('#c9c4bb'));
    wall.position.y = HEIGHTS.wall / 2;
    ground(w + 0.8, h + 0.8);
    piece.add(wall);
  } else if (object.type === 'table') {
    ground(w * 1.3, h * 1.4);
    const top = box(w, 0.05, h, lit('#d8cdbb'));
    top.position.y = HEIGHTS.table;
    piece.add(top);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = box(0.05, HEIGHTS.table, 0.05, lit('#55504d'));
      leg.position.set(sx * (w / 2 - 0.08), HEIGHTS.table / 2, sz * (h / 2 - 0.08));
      piece.add(leg);
    }
  } else if (object.type === 'station') {
    ground(w + 0.9, h + 0.9);
    // The sign goes on the two long sides; the ends and top stay plain.
    const sign = new MeshBasicMaterial({ map: signTexture(name, style.fill) });
    const side = lit(style.fill);
    const top = lit('#eeeae0');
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

/** Gaps in one outer wall where an entrance or exit meets it, as [start, end] along the wall. */
function openings(venue, sideIndex) {
  const doors = venue.objects.filter((o) => o.type === 'entrance' || o.type === 'exit');
  const gaps = [];
  for (const o of doors) {
    const touches = [o.y <= EDGE, o.y + o.h >= venue.height - EDGE, o.x <= EDGE, o.x + o.w >= venue.width - EDGE];
    if (!touches[sideIndex]) continue;
    gaps.push(sideIndex < 2 ? [o.x, o.x + o.w] : [o.y, o.y + o.h]);
  }
  return gaps.sort((a, b) => a[0] - b[0]);
}

/**
 * The room, with each outer wall in its own group so the walls nearest the
 * camera can be lowered to show the inside, like a dollhouse.
 */
export function buildRoom(venue, names, shadow) {
  const { width, height } = venue;
  const root = new Group();

  const floorMap = floorTexture();
  floorMap.repeat.set(width / 6, height / 6);
  const floor = flat(width, height, lit('#ffffff', { map: floorMap }), 0);
  floor.position.set(width / 2, 0, height / 2);
  const outside = flat(400, 400, lit('#e3e5e8'), -0.02);
  outside.position.set(width / 2, -0.02, height / 2);
  root.add(outside, floor, gridLines(width, height));

  // Far, near, left and right walls, with the outward direction of each.
  const sides = [
    { normal: new Vector3(0, 0, -1), length: width, place: (a, b) => [(a + b) / 2, -0.1, b - a, 0.2] },
    { normal: new Vector3(0, 0, 1), length: width, place: (a, b) => [(a + b) / 2, height + 0.1, b - a, 0.2] },
    { normal: new Vector3(-1, 0, 0), length: height, place: (a, b) => [-0.1, (a + b) / 2, 0.2, b - a] },
    { normal: new Vector3(1, 0, 0), length: height, place: (a, b) => [width + 0.1, (a + b) / 2, 0.2, b - a] },
  ].map((side, index) => {
    const tall = new Group();
    const low = new Group();
    const paint = lit('#e9e5dd');
    const trim = lit('#6f6861');
    let from = -0.2;
    const stretches = [];
    for (const [a, b] of [...openings(venue, index), [side.length + 0.2, side.length + 0.2]]) {
      if (a > from) stretches.push([from, a]);
      from = Math.max(from, b);
    }
    for (const [a, b] of stretches) {
      const [x, z, w, d] = side.place(a, b);
      const wall = box(w, WALL_HEIGHT, d, paint);
      wall.position.set(x, WALL_HEIGHT / 2, z);
      const base = box(w + 0.02, 0.12, d + 0.02, trim);
      base.position.set(x, 0.06, z);
      tall.add(wall, base);
      const curb = box(w, 0.35, d, paint);
      curb.position.set(x, 0.175, z);
      low.add(curb);
    }
    // Over each doorway, the wall continues above the door.
    for (const [a, b] of openings(venue, index)) {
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
  root.add(ceiling);

  const labels = [];
  for (const object of venue.objects) {
    const style = OBJECT_STYLE_3D[object.type];
    if (!style) continue;
    const name = names.get(object.id) ?? '';
    root.add(buildObject(object, style, name, shadow));
    if (object.type === 'wall' || object.type === 'table') continue;
    const label = makeLabel(name, { color: style.text });
    label.position.set(object.x + object.w / 2, (HEIGHTS[object.type] ?? DOOR_HEIGHT) + 0.6, object.y + object.h / 2);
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
