import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  DirectionalLight,
  Fog,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GRAY_HAIR, HAIR, OBJECT_STYLE, PERSON_COLORS, SHOWN_AS } from '../canvas/draw';
import { HUMAN } from '../sim/people';
import { TIME_STEP } from '../sim/simulation';

/**
 * The venue and crowd in 3D. It only reads the simulation, exactly like the
 * 2D canvas, so both views always show the same run. Meters throughout:
 * the plan's x stays x, the plan's y becomes z, and height is y.
 */

const HEIGHTS = { wall: 2.4, booth: 2.2, station: 1.05, table: 0.75 };
const ADULT_HEIGHT = 1.7;
const BODY = { radius: 0.2, length: 1.02 }; // a capsule from the feet to the shoulders
const HEAD = 0.12;

const material = (color, extra) => new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

function box(w, h, d, mat) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A furniture piece for each kind of object, with its footprint matching the plan. */
function buildObject(object, style) {
  const { w, h } = object;
  const piece = new Group();
  const fill = material(style.fill);
  const edge = material(style.stroke);
  if (object.type === 'wall') {
    const wall = box(w, HEIGHTS.wall, h, fill);
    wall.position.y = HEIGHTS.wall / 2;
    piece.add(wall);
  } else if (object.type === 'table') {
    const top = box(w, 0.05, h, fill);
    top.position.y = HEIGHTS.table;
    piece.add(top);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = box(0.05, HEIGHTS.table, 0.05, edge);
      leg.position.set(sx * (w / 2 - 0.08), HEIGHTS.table / 2, sz * (h / 2 - 0.08));
      piece.add(leg);
    }
  } else if (object.type === 'station') {
    const counter = box(w, HEIGHTS.station, h, fill);
    counter.position.y = HEIGHTS.station / 2;
    const top = box(w + 0.06, 0.04, h + 0.06, material('#f5f5f7'));
    top.position.y = HEIGHTS.station + 0.02;
    piece.add(counter, top);
  } else if (object.type === 'booth') {
    // A counter at the front and a back panel, like an exhibitor stand.
    const counter = box(w, 0.95, Math.min(0.6, h / 2), fill);
    counter.position.set(0, 0.475, h / 2 - Math.min(0.3, h / 4));
    const back = box(w, HEIGHTS.booth, 0.08, edge);
    back.position.set(0, HEIGHTS.booth / 2, -h / 2 + 0.04);
    const floor = new Mesh(new PlaneGeometry(w, h), material(style.fill));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.006;
    floor.receiveShadow = true;
    piece.add(counter, back, floor);
  } else {
    // Entrances and exits: a mat on the floor under a door frame.
    const mat = new Mesh(new PlaneGeometry(w, h), material(style.fill));
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = 0.006;
    mat.receiveShadow = true;
    piece.add(mat);
    const span = w >= h ? 'x' : 'z';
    const long = Math.max(w, h);
    for (const side of [-1, 1]) {
      const post = box(0.1, 2.2, 0.1, edge);
      post.position.y = 1.1;
      post.position[span] = side * (long / 2 - 0.05);
      piece.add(post);
    }
    const lintel = box(span === 'x' ? long : 0.1, 0.12, span === 'x' ? 0.1 : long, edge);
    lintel.position.y = 2.2;
    piece.add(lintel);
  }
  piece.position.set(object.x + w / 2, 0, object.y + h / 2);
  return piece;
}

/** A label that always faces the camera. Its height in the scene is `size` meters. */
function makeLabel(text, { background = '#ffffff', color = '#1d1d1f', size = 0.8 } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '600 48px system-ui, sans-serif';
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 40;
  canvas.width = width;
  canvas.height = 72;
  ctx.font = font;
  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 72, 18);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, 38);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set((size * width) / 72, size, 1);
  return sprite;
}

function gridLines(width, depth) {
  const points = [];
  for (let x = 1; x < width; x++) points.push(x, 0.003, 0, x, 0.003, depth);
  for (let z = 1; z < depth; z++) points.push(0, 0.003, z, width, 0.003, z);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  return new LineSegments(geometry, new LineBasicMaterial({ color: '#e4e4e7' }));
}

function dispose(root) {
  root.traverse((node) => {
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
  });
}

export function createScene(canvas, { reducedMotion = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const sky = new Color('#e6e9ee');
  scene.background = sky;
  scene.fog = new Fog(sky, 60, 200);
  const camera = new PerspectiveCamera(45, 1, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.maxPolarAngle = Math.PI * 0.47; // never go under the floor
  controls.minDistance = 3;
  controls.screenSpacePanning = false;

  scene.add(new HemisphereLight('#ffffff', '#b8bcc6', 1.6), new AmbientLight('#ffffff', 0.35));
  const sun = new DirectionalLight('#ffffff', 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  let venueRoot = null;
  let size = { width: 30, height: 20 };
  let dirty = true;
  let disposed = false;
  let userMoved = false; // keep the default framing on resize until someone moves the camera

  // Everyone is drawn with two instanced meshes, so 500 people cost two draw calls.
  let bodies = null;
  let heads = null;
  let lineLabels = [];

  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const place = new Vector3();
  const scale = new Vector3();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const stateColors = Object.fromEntries(Object.entries(PERSON_COLORS).map(([k, v]) => [k, new Color(v.color)]));
  const hairColors = HAIR.map((c) => new Color(c));
  const grayHair = new Color(GRAY_HAIR);

  /** Look at the whole venue from the front, close enough to fill the view on any screen shape. */
  function frameCamera() {
    const { width, height } = size;
    const reach = Math.max(width, height);
    const across = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const view = new Vector3(0, 0.67, 0.74).normalize(); // about 42 degrees above the floor
    // The front edge is nearest the camera and looks widest, so fit that edge with a small margin.
    const distance = Math.max(reach * 0.9, width / 2 / (across * 0.92) + (height / 2) * view.z);
    controls.target.set(width / 2, 0, height / 2);
    camera.position.copy(controls.target).addScaledVector(view, distance);
    controls.maxDistance = Math.max(reach * 3, distance * 1.5);
    controls.update();
    userMoved = false;
    dirty = true;
  }

  function setVenue(venue, names) {
    if (venueRoot) {
      scene.remove(venueRoot);
      dispose(venueRoot);
    }
    size = { width: venue.width, height: venue.height };
    venueRoot = new Group();
    const floor = new Mesh(new PlaneGeometry(venue.width, venue.height), material('#ffffff'));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(venue.width / 2, 0, venue.height / 2);
    floor.receiveShadow = true;
    const ground = new Mesh(new PlaneGeometry(400, 400), material('#dde1e7'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(venue.width / 2, -0.01, venue.height / 2);
    venueRoot.add(ground, floor, gridLines(venue.width, venue.height));

    for (const object of venue.objects) {
      const style = OBJECT_STYLE[object.type];
      if (!style) continue;
      venueRoot.add(buildObject(object, style));
      if (!style.text) continue;
      const label = makeLabel(names.get(object.id) ?? '', { color: style.text === '#ffffff' ? style.fill : style.text });
      label.position.set(object.x + object.w / 2, (HEIGHTS[object.type] ?? 2.2) + 0.55, object.y + object.h / 2);
      venueRoot.add(label);
    }
    scene.add(venueRoot);

    const reach = Math.max(venue.width, venue.height);
    // High and slightly behind the camera, so shadows are short and fall away from the viewer.
    sun.position.set(venue.width * 0.35, reach * 1.5, venue.height * 0.5 + reach * 0.35);
    sun.target.position.set(venue.width / 2, 0, venue.height / 2);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: reach * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    dirty = true;
  }

  function setSimulation(simulation) {
    for (const mesh of [bodies, heads]) {
      if (!mesh) continue;
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const { sprite } of lineLabels) {
      if (!sprite) continue;
      scene.remove(sprite);
      dispose(sprite);
    }
    bodies = heads = null;
    lineLabels = [];
    if (!simulation?.network) {
      dirty = true;
      return;
    }
    const count = Math.max(1, simulation.people.length);
    const bodyShape = new CapsuleGeometry(BODY.radius, BODY.length, 4, 10);
    bodyShape.translate(0, BODY.radius + BODY.length / 2, 0);
    bodies = new InstancedMesh(bodyShape, material('#ffffff'), count);
    heads = new InstancedMesh(new SphereGeometry(HEAD, 12, 8), material('#ffffff'), count);
    for (const mesh of [bodies, heads]) {
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
    lineLabels = simulation.stations.map(() => ({ text: '', sprite: null }));
    dirty = true;
  }

  /** Put everyone where the 2D view would draw them, `ahead` seconds after the last step. */
  function placePeople(simulation, ahead) {
    if (!bodies || !simulation?.network) return;
    const share = Math.min(1, ahead / TIME_STEP);
    const clock = simulation.time + ahead;
    let shown = 0;
    for (const person of simulation.people) {
      if (person.state === 'coming') break; // People are sorted by arrival.
      const i = shown++;
      if (!person.body) {
        bodies.setMatrixAt(i, hidden);
        heads.setMatrixAt(i, hidden);
        continue;
      }
      const { x, y, angle, fromX, fromY, fromAngle } = person.body;
      const facing = fromAngle + (angle - fromAngle) * share;
      const px = fromX + (x - fromX) * share;
      const pz = fromY + (y - fromY) * share;
      const tall = HUMAN.kinds[person.kind].size;
      const moving = person.state === 'walking' || person.state === 'leaving';
      const bob = moving && !reducedMotion ? Math.abs(Math.sin(clock * person.speed * 4.5 + person.id)) * 0.035 : 0;

      // Shoulders are wider than they are deep, so people visibly face where they go.
      turn.setFromAxisAngle(up, -facing);
      place.set(px, bob, pz);
      scale.set(0.72 * tall, tall, 1.08 * tall);
      bodies.setMatrixAt(i, matrix.compose(place, turn, scale));
      place.set(
        px + Math.cos(facing) * 0.03 * tall,
        bob + (ADULT_HEIGHT - HEAD) * tall,
        pz + Math.sin(facing) * 0.03 * tall,
      );
      scale.setScalar(tall);
      heads.setMatrixAt(i, matrix.compose(place, turn, scale));

      bodies.setColorAt(i, stateColors[SHOWN_AS[person.state] ?? person.state] ?? stateColors.walking);
      const hair = person.kind === 'older' ? grayHair : hairColors[Math.floor(person.look * hairColors.length)];
      heads.setColorAt(i, hair);
    }
    for (const mesh of [bodies, heads]) {
      mesh.count = shown;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }

    // Lines too long for their space show the rest as a number, as in 2D.
    simulation.stations.forEach((station, i) => {
      const { slots } = station.network;
      const extra = station.line.length - slots.length;
      const text = extra > 0 ? `+${extra} more` : '';
      const label = lineLabels[i];
      if (text === label.text) return;
      if (label.sprite) {
        scene.remove(label.sprite);
        dispose(label.sprite);
        label.sprite = null;
      }
      label.text = text;
      if (!text) return;
      const [lx, lz] = simulation.network.point(slots[slots.length - 1]);
      label.sprite = makeLabel(text, { background: PERSON_COLORS.waiting.color, color: '#ffffff', size: 0.7 });
      label.sprite.position.set(lx, 2.3, lz);
      scene.add(label.sprite);
    });
  }

  controls.addEventListener('change', () => {
    dirty = true;
  });
  controls.addEventListener('start', () => {
    userMoved = true;
  });

  return {
    setVenue,
    setSimulation,
    frameCamera,
    /** Draw if anything changed. Call every animation frame. */
    render(simulation, ahead, playing) {
      if (disposed) return;
      const moved = controls.enableDamping ? controls.update() : false;
      if (!playing && !dirty && !moved) return;
      placePeople(simulation, ahead);
      renderer.render(scene, camera);
      dirty = false;
    },
    invalidate() {
      dirty = true;
    },
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!userMoved) frameCamera();
      dirty = true;
    },
    /** Turn around the middle of the venue, in radians, or move closer (below 1) and further (above 1). */
    orbit(angle) {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(up, angle);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      userMoved = true;
      dirty = true;
    },
    zoom(factor) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length()));
      camera.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
      userMoved = true;
      dirty = true;
    },
    dispose() {
      disposed = true;
      setSimulation(null);
      if (venueRoot) dispose(venueRoot);
      controls.dispose();
      renderer.dispose();
    },
  };
}
