import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
  RepeatWrapping,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { OBJECT_STYLE, paintGround } from '../canvas/draw';
import { drawIcon } from '../canvas/icons';
import { isGround } from '../sim/floors';
import { OUTDOOR, ROOM, ROPE_LOOK, SCENERY_LOOK, dividerPosts, doorGaps, onWhite, readableText, ropeLines, tint, venueLook, wallStretches } from '../canvas/looks';

/** The room and its furniture, built from the plan. Meters; the plan's y is z here. */

export const WALL_HEIGHT = 3.2;
export const HEIGHTS = { wall: 2.4, booth: 2.2, station: 1.05, table: 0.75 };
/** Heights of places that are not counters, for their labels. */
const PLACE_HEIGHTS = { booth: 2.2, stage: 0.6, room: 2.3, area: 0.5 };
const DOOR_COLOR = '#3b3f46';
/** The top of a shade tent's roof, in meters. */
const TENT_TOP = 3.2;
const DOOR_HEIGHT = 2.3;

const lit = (color, extra) => new MeshLambertMaterial({ color, ...extra });
// The colors of the venue being built, from its theme.
let room = ROOM;
let yard = OUTDOOR;

function box(w, h, d, material) {
  return new Mesh(new BoxGeometry(w, h, d), material);
}

/**
 * Things lying on the floor, in drawing order. Each is drawn over the floor
 * without writing depth and pulled a little toward the camera, so no two of them
 * fight over the same depth, which showed as flickering streaks while the
 * camera or people moved.
 */
export const FLOOR_LAYER = { painted: 1, grid: 2, place: 3, shade: 4, person: 5, heat: 6, ring: 7 };

/** Puts a mesh with its own material into a floor layer. */
export function onFloor(mesh, layer) {
  const { material } = mesh;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -2 * layer;
  mesh.renderOrder = layer;
  return mesh;
}

/** A flat rectangle on the floor. With a layer it gets its own copy of the material. */
function flat(w, d, material, y = 0.004, layer = FLOOR_LAYER.place) {
  const mesh = new Mesh(new PlaneGeometry(w, d), layer ? material.clone() : material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return layer ? onFloor(mesh, layer) : mesh;
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8; // keeps the floor from shimmering at low angles; capped by the graphics chip
  return texture;
}

/** Repeatable speckled floor. A fixed pattern, not random, so it looks the same every time. */
function floorTexture(outdoor) {
  const texture = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = outdoor ? yard.ground : room.floor;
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

/** An organizer's icon on a round badge that always faces the camera, `size` meters across. */
function makeIcon(key, color, size = 0.8) {
  const texture = canvasTexture(128, 128, (c) => drawIcon(c, key, 64, 64, 120, color));
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(size, size, 1);
  return sprite;
}

/** A label that always faces the camera. Its height in the scene is `size` meters. */
export function makeLabel(text, { background = '#ffffff', color: ink = '#1d1d1f', size = 0.8 } = {}) {
  const color = background === '#ffffff' ? onWhite(ink) : ink;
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

/** A printed sign for the front of a counter, or for a sign or banner. */
function signTexture(text, background, { stripe = true } = {}) {
  return canvasTexture(512, 160, (c, w, h) => {
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ROOM.sign;
    if (stripe) c.fillRect(w / 2 - 40, 26, 80, 6);
    c.fillStyle = background.startsWith('#') && background.length === 7 ? readableText(background) : '#ffffff';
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
  const lines = new LineSegments(geometry, new LineBasicMaterial({ color: '#4b4f55', transparent: true, opacity: 0.09 }));
  return onFloor(lines, FLOOR_LAYER.grid);
}

function buildObject(object, style, name, shadow, look) {
  const { w, h } = object;
  const piece = new Group();
  const own = object.color;
  const fill = lit(own ? tint(own, 0.85) : style.fill);
  const edge = lit(own ?? style.stroke);
  const ground = (sx, sz) => {
    piece.add(flat(sx, sz, shadow, 0.005, FLOOR_LAYER.shade));
  };
  if (object.type === 'wall') {
    const wall = box(w, HEIGHTS.wall, h, lit(own ?? room.divider));
    wall.position.y = HEIGHTS.wall / 2;
    ground(w + 0.8, h + 0.8);
    piece.add(wall);
  } else if (object.type === 'table') {
    ground(w * 1.3, h * 1.4);
    const top = box(w, 0.05, h, lit(own ?? room.tableTop));
    top.position.y = HEIGHTS.table;
    piece.add(top);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = box(0.05, HEIGHTS.table, 0.05, lit(room.tableLeg));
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
    const top = lit(room.counterTop);
    const faces = w >= h ? [side, side, top, side, sign, sign] : [sign, sign, top, side, side, side];
    const counter = new Mesh(new BoxGeometry(w, HEIGHTS.station, h), faces);
    counter.position.y = HEIGHTS.station / 2;
    piece.add(counter);
  } else if (object.type === 'scenery') {
    buildScenery(piece, object, ground);
  } else if (object.type === 'booth') {
    ground(w + 0.6, h + 0.6);
    const counter = box(w, 0.95, Math.min(0.6, h / 2), fill);
    counter.position.set(0, 0.475, h / 2 - Math.min(0.3, h / 4));
    const back = box(w, HEIGHTS.booth, 0.08, edge);
    back.position.set(0, HEIGHTS.booth / 2, -h / 2 + 0.04);
    piece.add(counter, back, flat(w, h, fill));
  } else {
    // Entrances and exits: a mat on the floor under a door frame.
    piece.add(flat(w, h, lit(own ? tint(own, 0.8) : style.fill)));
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

const round = (radius, height, material, sides = 10) => new Mesh(new CylinderGeometry(radius, radius, height, sides), material);

/** Trees, benches, signs and other scenery, in the same colors as the top view. */
function buildScenery(piece, object, ground) {
  const { w, h } = object;
  const look = SCENERY_LOOK[object.item] ?? SCENERY_LOOK.plant;
  const main = object.color ?? look.main;
  const along = w >= h ? 'x' : 'z';
  const long = Math.max(w, h);
  const add = (mesh, x, y, z) => {
    mesh.position.set(x, y, z);
    piece.add(mesh);
    return mesh;
  };
  switch (object.item) {
    case 'tree': {
      const r = Math.max(w, h) * 0.75;
      ground(r * 2.2, r * 2.2);
      add(round(Math.min(w, h) * 0.18, 1.7, lit(look.trunk), 8), 0, 0.85, 0);
      add(new Mesh(new SphereGeometry(r, 12, 8), lit(main)), 0, 2.3, 0);
      add(new Mesh(new SphereGeometry(r * 0.7, 10, 7), lit(look.dark)), r * 0.35, 1.95, r * 0.25);
      break;
    }
    case 'plant': {
      const r = Math.min(w, h) / 2;
      ground(r * 2.4, r * 2.4);
      add(new Mesh(new CylinderGeometry(r * 0.8, r * 0.6, 0.4, 10), lit(look.pot)), 0, 0.2, 0);
      add(new Mesh(new SphereGeometry(r * 0.9, 10, 7), lit(main)), 0, 0.65, 0);
      break;
    }
    case 'bench': {
      ground(w + 0.3, h + 0.3);
      add(box(w, 0.06, h, lit(main)), 0, 0.45, 0);
      const back = box(along === 'x' ? w : 0.06, 0.35, along === 'x' ? 0.06 : h, lit(main));
      add(back, along === 'x' ? 0 : -w / 2 + 0.03, 0.68, along === 'x' ? -h / 2 + 0.03 : 0);
      for (const end of [-1, 1]) {
        const leg = box(along === 'x' ? 0.06 : w * 0.9, 0.45, along === 'x' ? h * 0.9 : 0.06, lit(look.metal));
        add(leg, along === 'x' ? end * (w / 2 - 0.1) : 0, 0.225, along === 'x' ? 0 : end * (h / 2 - 0.1));
      }
      break;
    }
    case 'bin': {
      const r = Math.min(w, h) / 2;
      ground(r * 2.4, r * 2.4);
      add(new Mesh(new CylinderGeometry(r * 0.85, r * 0.75, 0.9, 12), lit(main)), 0, 0.45, 0);
      add(round(r * 0.9, 0.06, lit(look.dark), 12), 0, 0.93, 0);
      break;
    }
    case 'light': {
      ground(0.8, 0.8);
      add(round(0.05, 3.6, lit(main), 8), 0, 1.8, 0);
      add(new Mesh(new SphereGeometry(0.18, 10, 8), new MeshBasicMaterial({ color: look.lamp })), 0, 3.65, 0);
      break;
    }
    case 'sign': {
      ground(w + 0.2, h + 0.4);
      const board = new MeshBasicMaterial({ map: signTexture(object.label ?? '', main, { stripe: false }) });
      const edge = lit(look.dark);
      const panel = new Mesh(new BoxGeometry(along === 'x' ? w : 0.05, 0.7, along === 'x' ? 0.05 : h), along === 'x' ? [edge, edge, edge, edge, board, board] : [board, board, edge, edge, edge, edge]);
      add(panel, 0, 1.35, 0);
      for (const end of [-1, 1]) {
        const post = box(0.05, 1.0, 0.05, edge);
        post.position[along] = end * (long / 2 - 0.05);
        post.position.y = 0.5;
        piece.add(post);
      }
      break;
    }
    case 'fence': {
      ground(w + 0.2, h + 0.2);
      for (const y of [0.45, 0.95]) {
        add(box(along === 'x' ? w : 0.06, 0.08, along === 'x' ? 0.06 : h, lit(main)), 0, y, 0);
      }
      const posts = Math.max(1, Math.round(long));
      for (let i = 0; i <= posts; i++) {
        const post = box(0.1, 1.1, 0.1, lit(look.dark));
        post.position[along] = -long / 2 + (long * i) / posts;
        post.position.y = 0.55;
        piece.add(post);
      }
      break;
    }
    case 'banner': {
      const cloth = new MeshBasicMaterial({ map: signTexture(object.label ?? '', main, { stripe: false }) });
      const edge = lit(main);
      const panel = new Mesh(new BoxGeometry(along === 'x' ? long : 0.03, 0.8, along === 'x' ? 0.03 : long), along === 'x' ? [edge, edge, edge, edge, cloth, cloth] : [cloth, cloth, edge, edge, edge, edge]);
      add(panel, 0, 2.75, 0);
      for (const end of [-1, 1]) {
        const pole = round(0.04, 3.2, lit(look.dark), 6);
        pole.position[along] = end * (long / 2);
        pole.position.y = 1.6;
        piece.add(pole);
      }
      break;
    }
    case 'tent': {
      const roof = new Mesh(new ConeGeometry(Math.SQRT1_2, 0.9, 4, 1, true), lit(main, { side: 2 }));
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w, 1, h);
      add(roof, 0, 2.75, 0);
      const trim = lit(look.dark);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        add(round(0.04, 2.3, trim, 6), sx * (w / 2 - 0.05), 1.15, sz * (h / 2 - 0.05));
      }
      // A colored edge around the roof, like the valance on a real shade tent.
      for (const [bw, bd, x, z] of [[w, 0.04, 0, -h / 2], [w, 0.04, 0, h / 2], [0.04, h, -w / 2, 0], [0.04, h, w / 2, 0]]) {
        add(box(bw, 0.25, bd, trim), x, 2.2, z);
      }
      break;
    }
    default:
      add(box(w, 0.5, h, lit(main)), 0, 0.25, 0);
  }
}

/** A stand, a stage, a small building such as restrooms, or an area people use from inside. */
function buildPlace(piece, { w, h }, { color, style, category, front: side = null }, ground) {
  // The side people are served from, in the piece's own x and z (the plan's y).
  const [sx, sz] = side ?? [0, 1];
  if (style === 'booth') {
    ground(w + 0.6, h + 0.6);
    const front = Math.min(0.6, (sx ? w : h) / 2);
    const counter = sx ? box(front, 0.95, h, lit(tint(color, 0.85))) : box(w, 0.95, front, lit(tint(color, 0.85)));
    counter.position.set(sx * (w / 2 - front / 2), 0.475, sz * (h / 2 - front / 2));
    const back = sx ? box(0.08, HEIGHTS.booth, h, lit(color)) : box(w, HEIGHTS.booth, 0.08, lit(color));
    back.position.set(-sx * (w / 2 - 0.04), HEIGHTS.booth / 2, -sz * (h / 2 - 0.04));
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
    // A door on the wall people come in through.
    const doorWidth = Math.min(1.1, (sx ? h : w) * 0.4);
    const door = sx ? box(0.06, 2.05, doorWidth, lit(DOOR_COLOR)) : box(doorWidth, 2.05, 0.06, lit(DOOR_COLOR));
    door.position.set(sx * (w / 2 + 0.02), 1.025, sz * (h / 2 + 0.02));
    piece.add(walls, door);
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
  ({ room, outdoor: yard } = venueLook(venue));
  try {
    return buildRoomIn(venue, names, shadow, looks);
  } finally {
    room = ROOM;
    yard = OUTDOOR;
  }
}

function buildRoomIn(venue, names, shadow, looks) {
  const { width, height } = venue;
  const root = new Group();

  const { outdoor } = venue;
  const floorMap = floorTexture(outdoor);
  floorMap.repeat.set(width / 6, height / 6);
  const floor = flat(width, height, lit('#ffffff', { map: floorMap }), 0, 0);
  floor.position.set(width / 2, 0, height / 2);
  const outside = flat(400, 400, lit(outdoor ? yard.outside : room.outside), -0.02, 0);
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
    const paint = lit(outdoor ? yard.fence : room.wall);
    const trim = lit(outdoor ? yard.fenceTop : room.trim);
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

  const ceiling = flat(width, height, new MeshBasicMaterial({ map: ceilingTexture(width, height) }), 0, 0);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(width / 2, WALL_HEIGHT, height / 2);
  ceiling.visible = false;
  if (!outdoor) root.add(ceiling);

  const labels = [];
  // Painted floors, then walkways, just above the floor and under the grid lines.
  const grounds = venue.objects.filter(isGround).sort((a, b) => (a.type === 'walkway') - (b.type === 'walkway'));
  grounds.forEach((object, i) => {
    const texture = new CanvasTexture(paintGround(object));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    // Later patches draw over earlier ones by order, not by height.
    const patch = flat(object.w, object.h, lit('#ffffff', { map: texture }), 0.002, FLOOR_LAYER.painted);
    patch.renderOrder += i / (grounds.length + 1);
    patch.position.x = object.x + object.w / 2;
    patch.position.z = object.y + object.h / 2;
    root.add(patch);
    if (object.icon) {
      const icon = makeIcon(object.icon, onWhite(object.color ?? '#1d1d1f'));
      icon.position.set(object.x + object.w / 2, 0.35, object.y + object.h / 2);
      labels.push(icon);
      root.add(icon);
    }
    if (!object.label) return;
    const label = makeLabel(names.get(object.id) ?? object.label);
    label.position.set(object.x + object.w / 2, object.icon ? 1.2 : 0.9, object.y + object.h / 2);
    labels.push(label);
    root.add(label);
  });
  for (const object of venue.objects) if (object.queue) root.add(buildRopes(object));
  for (const object of venue.objects) {
    const style = OBJECT_STYLE_3D[object.type];
    if (!style || isGround(object)) continue;
    const name = names.get(object.id) ?? '';
    const look = looks.get(object.id);
    root.add(buildObject(object, style, name, shadow, look));
    if (object.icon) {
      const icon = makeIcon(object.icon, onWhite(object.color ?? look?.color ?? '#1d1d1f'));
      const top = (look && PLACE_HEIGHTS[look.style]) ?? HEIGHTS[object.type] ?? 1;
      icon.position.set(object.x + object.w / 2, top + 0.15, object.y + object.h / 2);
      labels.push(icon);
      root.add(icon);
    }
    if (object.type === 'wall' || (object.type === 'table' && !object.label) || object.type === 'scenery') continue;
    const label = makeLabel(name, { color: look?.color ?? object.color ?? style.text });
    // Above a shade tent over the place, if there is one, so the roof never hides the name.
    const covered = venue.objects.some((o) => o.item === 'tent' && o.x < object.x + object.w && object.x < o.x + o.w && o.y < object.y + object.h && object.y < o.y + o.h);
    const top = covered ? TENT_TOP : ((look && PLACE_HEIGHTS[look.style]) ?? HEIGHTS[object.type] ?? DOOR_HEIGHT);
    // With an icon, the name floats above it.
    label.position.set(object.x + object.w / 2, top + 0.6 + (object.icon ? 0.45 : 0), object.y + object.h / 2);
    labels.push(label);
    root.add(label);
  }
  return { root, sides, ceiling, labels };
}

/** A divider guiding a folded line: posts with a rope between them, as in buildRopes. */
export function buildDivider(divider) {
  const group = new Group();
  const height = 0.95;
  const post = lit(ROPE_LOOK.post);
  for (const [x, z] of dividerPosts(divider)) {
    const pole = round(0.03, height, post, 8);
    pole.position.set(x, height / 2, z);
    const base = round(0.14, 0.03, post, 12);
    base.position.set(x, 0.015, z);
    group.add(pole, base);
  }
  const [a, b] = [divider.from, divider.to];
  const piece = box(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.035, 0.035, lit(ROPE_LOOK.rope));
  piece.position.set((a[0] + b[0]) / 2, height - 0.1, (a[1] + b[1]) / 2);
  piece.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  group.add(piece);
  return group;
}

/** Rope posts along a hand-shaped line, with the rope hanging between them. */
function buildRopes(object) {
  const group = new Group();
  const lines = ropeLines(object);
  if (!lines) return group;
  const post = lit(ROPE_LOOK.post);
  const top = lit(ROPE_LOOK.top);
  const rope = lit(ROPE_LOOK.rope);
  const height = 0.95;
  for (const [x, z] of lines.posts) {
    const pole = round(0.03, height, post, 8);
    pole.position.set(x, height / 2, z);
    const base = round(0.14, 0.03, post, 12);
    base.position.set(x, 0.015, z);
    const cap = round(0.045, 0.05, top, 8);
    cap.position.set(x, height, z);
    group.add(pole, base, cap);
  }
  for (const line of lines.ropes) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.01) continue;
      const piece = box(length, 0.035, 0.035, rope);
      piece.position.set((a[0] + b[0]) / 2, height - 0.1, (a[1] + b[1]) / 2);
      piece.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      group.add(piece);
    }
  }
  return group;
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
