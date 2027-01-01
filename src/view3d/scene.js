import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PERSON_COLORS, SHOWN_AS } from '../canvas/draw';
import { createGait } from '../canvas/gait';
import { heatValues, paintHeat } from '../canvas/heat';
import { laneDividers, staffSpots } from '../canvas/looks';
import { HUMAN } from '../sim/people';
import { TIME_STEP } from '../sim/simulation';
import { CELL } from '../sim/venue';
import { createFigures, shadowTexture } from './figures';
import { buildDivider, buildRoom, disposeTree, FLOOR_LAYER, makeLabel, onFloor } from './room';

/**
 * The venue and crowd in 3D. It only reads the simulation, exactly like the
 * 2D canvas, so both views always show the same run. Meters throughout:
 * the plan's x stays x, the plan's y becomes z, and height is y.
 */

const EYE = 1.6;

/** Frames slower than this (about 24 a second) look laggy. */
const SLOW_FRAME_MS = 42;
/** How long frames must stay slow while playing before the view says so. */
const SLOW_FOR_MS = 6000;

/** True when the browser draws 3D without a graphics chip, which is always slow. */
function drawsInSoftware(renderer) {
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

export function createScene(canvas, { reducedMotion = false, onSlow } = {}) {
  // No multisampling: it costs the most on weak graphics chips. Instead, when frames are fast,
  // draw a little above screen resolution, which smooths edges only where there is room for it.
  const screenRatio = Math.min(2, window.devicePixelRatio || 1);
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const quality = { best: Math.max(1.5, screenRatio), ratio: screenRatio, frames: 0, since: 0, width: 0, height: 0 };
  renderer.setPixelRatio(quality.ratio);
  const software = drawsInSoftware(renderer);
  // Time spent playing with frames slower than SLOW_FRAME_MS, measured in two-second windows.
  const lag = { since: 0, last: 0, frames: 0, slowFor: 0, told: false };

  /** Tell the page once if frames stay slow even after the resolution has come down. */
  function watchLag(now) {
    if (lag.told) return;
    // A long gap means the tab was hidden or the page was busy elsewhere, not a slow drawing.
    if (now - lag.last > 1000) lag.frames = 0;
    lag.last = now;
    if (!lag.frames++) lag.since = now;
    const span = now - lag.since;
    if (span < 2000) return;
    const average = span / (lag.frames - 1);
    lag.frames = 0;
    lag.slowFor = average > SLOW_FRAME_MS ? lag.slowFor + span : 0;
    if (lag.slowFor >= SLOW_FOR_MS) {
      lag.told = true;
      onSlow?.();
    }
  }

  /** Lower the resolution when frames come too slowly, and raise it again when there is room. */
  function adaptQuality(now) {
    if (!quality.frames++) quality.since = now;
    if (quality.frames < 60) return;
    const average = (now - quality.since) / (quality.frames - 1);
    quality.frames = 0;
    let next = quality.ratio;
    if (average > 24) next = Math.max(0.75, quality.ratio - 0.25);
    else if (average < 13) next = Math.min(quality.best, quality.ratio + 0.25);
    if (next === quality.ratio) return;
    quality.ratio = next;
    renderer.setPixelRatio(next);
    renderer.setSize(quality.width, quality.height, false);
  }

  const scene = new Scene();
  const sky = new Color('#e6e9ee');
  scene.background = sky;
  scene.fog = new Fog(sky, 60, 220);
  const camera = new PerspectiveCamera(45, 1, 0.05, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.screenSpacePanning = false;

  scene.add(new HemisphereLight('#ffffff', '#a9a49b', 1.9), new AmbientLight('#ffffff', 0.45));
  const sun = new DirectionalLight('#fff6e8', 1.5);
  scene.add(sun, sun.target);

  let room = null;
  let stationObjects = [];
  let doorway = null; // where Walk starts: just inside the first entrance
  let size = { width: 30, height: 20 };
  let figures = null;
  let lineLabels = [];
  let guides = []; // dividers for folded lines
  // The person being followed: a bright ring at their feet, drawn over everything.
  let pickedId = null;
  // The heat map: a transparent picture lying just above the floor, under the people.
  const heatPicture = document.createElement('canvas');
  const heatTexture = new CanvasTexture(heatPicture);
  heatTexture.colorSpace = SRGBColorSpace;
  const heatMaterial = new MeshBasicMaterial({ map: heatTexture, transparent: true, depthWrite: false });
  let heatMesh = null;
  let heatShown = { simulation: null, time: -1, mode: null };
  const placed = []; // where each person was drawn last, for picking
  const marker = new Mesh(
    new RingGeometry(0.4, 0.52, 32),
    new MeshBasicMaterial({ color: '#facc15', depthTest: false, transparent: true }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.renderOrder = 10;
  marker.visible = false;
  scene.add(marker);
  let mode = 'orbit';
  let dirty = true;
  let disposed = false;
  let userMoved = false; // keep the default framing on resize until someone moves the camera
  const gait = createGait({ reducedMotion }); // how people move their bodies, for drawing only
  const walker = { x: 0, z: 0, yaw: 0, pitch: -0.08 };
  let shown = null; // the simulation on screen, to find where the crowd is
  // Follow: where the followed person was drawn last, and a short glide to them after picking someone.
  let followed = null;
  let glide = null;

  const statusColors = Object.fromEntries(Object.entries(PERSON_COLORS).map(([k, v]) => [k, new Color(v.color)]));
  const center = new Vector3();
  const look = new Vector3();

  // ---- cameras ----

  /** Fit the whole venue on screen from the front, or from straight above. */
  function frameCamera() {
    const { width, height } = size;
    const reach = Math.max(width, height);
    const across = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    controls.target.set(width / 2, 0, height / 2);
    if (mode === 'overhead') {
      const distance = Math.max((width / 2) / (across * 0.9), (height / 2) / (tall * 0.9)) + 3;
      camera.position.set(width / 2, distance, height / 2 + 0.001);
    } else {
      const view = new Vector3(0, 0.67, 0.74).normalize(); // about 42 degrees above the floor
      // The front edge is nearest the camera and looks widest, so fit that edge with a small margin.
      const distance = Math.max(reach * 0.9, width / 2 / (across * 0.92) + (height / 2) * view.z);
      camera.position.copy(controls.target).addScaledVector(view, distance);
    }
    controls.maxDistance = reach * 3;
    controls.update();
    userMoved = false;
    dirty = true;
  }

  function placeWalker() {
    walker.x = Math.min(size.width - 0.4, Math.max(0.4, walker.x));
    walker.z = Math.min(size.height - 0.4, Math.max(0.4, walker.z));
    walker.pitch = Math.min(1.1, Math.max(-1.1, walker.pitch));
    camera.position.set(walker.x, EYE, walker.z);
    look.set(
      walker.x + Math.cos(walker.yaw) * Math.cos(walker.pitch),
      EYE + Math.sin(walker.pitch),
      walker.z + Math.sin(walker.yaw) * Math.cos(walker.pitch),
    );
    camera.lookAt(look);
    dirty = true;
  }

  function setMode(next) {
    mode = next;
    const walking = mode === 'walk';
    controls.enabled = !walking;
    controls.enableRotate = mode === 'orbit' || mode === 'follow';
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = mode === 'overhead' ? 0.001 : Math.PI * 0.47;
    controls.minDistance = 3;
    controls.enablePan = mode !== 'follow'; // following keeps the person in the middle
    glide = null;
    if (walking) {
      Object.assign(walker, walkStart());
      placeWalker();
    } else if (mode === 'follow') {
      startFollowing();
    } else {
      camera.up.set(0, 1, 0);
      frameCamera();
    }
    if (room) {
      room.ceiling.visible = walking;
      for (const label of room.labels) label.visible = !walking;
    }
    dirty = true;
  }

  /** Where the crowd is now: the middle of the longest line, else the middle of everyone in the venue, else null. */
  function crowdSpot() {
    const stations = shown?.stations ?? [];
    let best = null;
    for (const station of stations) {
      const slots = station.network?.slots;
      if (!slots?.length || !station.line.length) continue;
      if (best && station.line.length <= best.line.length) continue;
      best = station;
    }
    if (best) {
      const slots = best.network.slots;
      const [x, z] = shown.network.point(slots[Math.floor(Math.min(best.line.length, slots.length) / 2)]);
      return { x, z };
    }
    let count = 0;
    let x = 0;
    let z = 0;
    for (const person of shown?.people ?? []) {
      if (person.state === 'coming') break;
      if (!person.body || person.state === 'gone') continue;
      x += person.body.x;
      z += person.body.y;
      count++;
    }
    return count ? { x: x / count, z: z / count } : null;
  }

  /** Is this spot open floor, not inside a wall or piece of furniture? */
  function openAt(x, z) {
    const grid = shown?.network?.grid;
    if (x < 0.4 || z < 0.4 || x > size.width - 0.4 || z > size.height - 0.4) return false;
    if (!grid) return true;
    const c = Math.floor(x / CELL);
    const r = Math.floor(z / CELL);
    return !grid.blocked[r * grid.cols + c];
  }

  /**
   * Walk starts a few meters back from where the crowd is, between it and the
   * entrance, looking straight at it. With nobody there yet, just inside the
   * first entrance, looking toward the middle of the room.
   */
  function walkStart() {
    const door = doorway ?? { x: size.width / 2, z: size.height - 1 };
    const crowd = crowdSpot();
    if (crowd) {
      const away = Math.atan2(door.z - crowd.z, door.x - crowd.x);
      for (const back of [7, 6, 8, 5, 9, 4, 10, 3]) {
        for (const bend of [0, 0.35, -0.35, 0.7, -0.7]) {
          const x = crowd.x + Math.cos(away + bend) * back;
          const z = crowd.z + Math.sin(away + bend) * back;
          if (openAt(x, z)) return { x, z, yaw: Math.atan2(crowd.z - z, crowd.x - x), pitch: -0.12 };
        }
      }
    }
    const yaw = Math.atan2(size.height / 2 - door.z, size.width / 2 - door.x);
    return { x: door.x + Math.cos(yaw), z: door.z + Math.sin(yaw), yaw, pitch: -0.08 };
  }

  // ---- following one person ----

  const FOLLOW_BACK = 5.5; // meters behind the person
  const FOLLOW_UP = 3.6; // meters above the floor
  const GLIDE_MS = 450;
  const behind = new Vector3();

  /** Glide to just behind the followed person, then keep them in the middle. */
  function startFollowing() {
    if (reducedMotion) glide = { at: -Infinity };
    else glide = { at: performance.now(), from: camera.position.clone(), fromTarget: controls.target.clone() };
    controls.minDistance = 1.5;
    controls.maxDistance = Math.max(size.width, size.height) * 1.5;
    dirty = true;
  }

  /** Move the camera with the followed person. Called each frame after people are placed. */
  function followPerson(now) {
    if (mode !== 'follow' || !followed) return;
    const { x, z, facing } = followed;
    if (glide) {
      behind.set(x - Math.cos(facing) * FOLLOW_BACK, FOLLOW_UP, z - Math.sin(facing) * FOLLOW_BACK);
      const t = Math.min(1, (now - glide.at) / GLIDE_MS);
      const ease = 1 - (1 - t) ** 3;
      if (t >= 1 || !glide.from) {
        camera.position.copy(behind);
        controls.target.set(x, 0.9, z);
        glide = null;
      } else {
        camera.position.lerpVectors(glide.from, behind, ease);
        controls.target.set(
          glide.fromTarget.x + (x - glide.fromTarget.x) * ease,
          glide.fromTarget.y + (0.9 - glide.fromTarget.y) * ease,
          glide.fromTarget.z + (z - glide.fromTarget.z) * ease,
        );
        dirty = true; // keep drawing until the glide ends, even when paused
      }
    } else {
      // Keep the angle the viewer chose; just move along with the person.
      const dx = x - controls.target.x;
      const dz = z - controls.target.z;
      camera.position.x += dx;
      camera.position.z += dz;
      controls.target.set(x, 0.9, z);
    }
    controls.update();
  }

  /** In the orbit view, lower the walls between the camera and the room, like a dollhouse. */
  /**
   * Keep the camera's near plane as far out as the view allows. A very near
   * plane wastes depth precision, and far-off floor layers then flicker.
   */
  function fitNearPlane() {
    const near = mode === 'walk' ? 0.05 : Math.min(1, Math.max(0.1, camera.position.distanceTo(controls.target) * 0.01));
    if (Math.abs(camera.near - near) > near * 0.2) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  function cutAway() {
    if (!room) return;
    center.set(size.width / 2, 0, size.height / 2);
    look.copy(camera.position).sub(center);
    for (const side of room.sides) {
      const open = (mode === 'orbit' || mode === 'follow') && side.normal.dot(look) > 0;
      side.tall.visible = !open;
      side.low.visible = open;
    }
  }

  // Walking: drag to look around, arrow keys or WASD to move, scroll to step.
  let drag = null;
  const onDown = (e) => {
    if (mode !== 'walk') return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, yaw: walker.yaw, pitch: walker.pitch };
  };
  const onMove = (e) => {
    if (!drag) return;
    walker.yaw = drag.yaw + (e.clientX - drag.x) * 0.005;
    walker.pitch = drag.pitch - (e.clientY - drag.y) * 0.005;
    placeWalker();
  };
  const onUp = () => {
    drag = null;
  };
  const onWheel = (e) => {
    if (mode !== 'walk') return;
    e.preventDefault();
    step(Math.max(-1.5, Math.min(1.5, -e.deltaY * 0.01)));
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  function step(meters, sideways = 0) {
    walker.x += Math.cos(walker.yaw) * meters - Math.sin(walker.yaw) * sideways;
    walker.z += Math.sin(walker.yaw) * meters + Math.cos(walker.yaw) * sideways;
    placeWalker();
  }

  controls.addEventListener('change', () => {
    dirty = true;
  });
  controls.addEventListener('start', () => {
    userMoved = true;
    glide = null; // dragging during the glide takes over from where the camera is
  });

  // ---- content ----

  function setVenue(venue, names, stations, looks) {
    if (room) {
      scene.remove(room.root);
      disposeTree(room.root);
    }
    const resized = venue.width !== size.width || venue.height !== size.height;
    size = { width: venue.width, height: venue.height };
    stationObjects = stations;
    const entrance = venue.objects.find((o) => o.type === 'entrance');
    doorway = entrance && { x: entrance.x + entrance.w / 2, z: entrance.y + entrance.h / 2 };
    const shadow = new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    room = buildRoom(venue, names, shadow, looks);
    scene.add(room.root);
    room.ceiling.visible = mode === 'walk';
    for (const label of room.labels) label.visible = mode !== 'walk';
    const reach = Math.max(venue.width, venue.height);
    sun.position.set(venue.width * 0.3, reach * 1.5, venue.height * 0.5 + reach * 0.4);
    sun.target.position.set(venue.width / 2, 0, venue.height / 2);
    if (resized && mode === 'walk') placeWalker();
    dirty = true;
  }

  function clearLineLabels() {
    for (const { sprite } of lineLabels) {
      if (!sprite) continue;
      scene.remove(sprite);
      disposeTree(sprite);
    }
    lineLabels = [];
  }

  function setSimulation(simulation) {
    shown = simulation;
    for (const group of guides) {
      scene.remove(group);
      disposeTree(group);
    }
    guides = [];
    if (figures) {
      for (const mesh of figures.meshes) scene.remove(mesh);
      figures.dispose();
      figures = null;
    }
    clearLineLabels();
    if (simulation?.network) {
      const staff = simulation.stations.reduce((n, s) => n + s.freeAt.length, 0);
      figures = createFigures(simulation.people.length + staff);
      for (const mesh of figures.meshes) scene.add(mesh);
      lineLabels = simulation.stations.map(() => ({ text: '', sprite: null }));
      // Dividers for every folded line, shown lane by lane as each line grows.
      simulation.network.lines.forEach((line, station) => {
        for (const divider of laneDividers(line)) {
          const group = buildDivider(divider);
          group.visible = false;
          group.userData = { station, need: divider.need };
          guides.push(group);
          scene.add(group);
        }
      });
    }
    dirty = true;
  }

  /** Show each divider once its line has grown that far. Returns whether any changed. */
  function updateGuides(simulation) {
    let changed = false;
    for (const group of guides) {
      const shown = (simulation?.stations[group.userData.station]?.peakLine ?? 0) >= group.userData.need;
      if (shown !== group.visible) [group.visible, changed] = [shown, true];
    }
    return changed;
  }

  /** Show, hide or repaint the heat map. Returns whether anything changed. */
  function updateHeat(simulation, heatMode) {
    const values = heatValues(simulation, heatMode);
    const heat = simulation?.heat;
    if (!values) {
      if (!heatMesh?.visible) return false;
      heatMesh.visible = false;
      return true;
    }
    if (heatShown.simulation === simulation && heatShown.time === simulation.time && heatShown.mode === heatMode && heatMesh?.visible) {
      return false;
    }
    const width = heat.cols * heat.cell;
    const depth = heat.rows * heat.cell;
    if (!heatMesh || heatMesh.userData.width !== width || heatMesh.userData.depth !== depth) {
      if (heatMesh) {
        scene.remove(heatMesh);
        heatMesh.geometry.dispose();
      }
      heatMesh = new Mesh(new PlaneGeometry(width, depth), heatMaterial);
      heatMesh.rotation.x = -Math.PI / 2;
      heatMesh.position.set(width / 2, 0.03, depth / 2);
      onFloor(heatMesh, FLOOR_LAYER.heat);
      heatMesh.userData = { width, depth };
      scene.add(heatMesh);
    }
    const resized = heatPicture.width !== heat.cols || heatPicture.height !== heat.rows;
    paintHeat(heatPicture, values, heat.cols, heat.rows);
    if (resized) {
      heatTexture.dispose(); // a new size needs a new texture on the graphics chip
    }
    heatTexture.needsUpdate = true;
    heatMesh.visible = true;
    heatShown = { simulation, time: simulation.time, mode: heatMode };
    return true;
  }

  /** Put everyone where the 2D view would draw them, `ahead` seconds after the last step. */
  function placePeople(simulation, ahead) {
    if (!figures || !simulation?.network) return;
    const share = Math.min(1, ahead / TIME_STEP);
    figures.begin();
    placed.length = 0;
    marker.visible = false;
    followed = null;
    for (const person of simulation.people) {
      if (person.state === 'coming') break; // People are sorted by arrival.
      if (!person.body || person.state === 'gone') continue;
      const { x, y, angle, fromX, fromY, fromAngle } = person.body;
      const tall = HUMAN.kinds[person.kind].size;
      const px = fromX + (x - fromX) * share;
      const pz = fromY + (y - fromY) * share;
      placed.push({ id: person.id, x: px, z: pz });
      const facing = fromAngle + (angle - fromAngle) * share;
      if (person.id === pickedId) {
        marker.position.set(px, 0.03, pz);
        marker.visible = true;
        followed = { x: px, z: pz, facing };
      }
      figures.add({
        id: person.id,
        x: px,
        z: pz,
        facing,
        tall,
        motion: gait.of(person, simulation.stations[person.group.stop], tall),
        older: person.kind === 'older',
        status: statusColors[SHOWN_AS[person.state] ?? person.state] ?? statusColors.walking,
      });
    }

    // Staff stand behind each counter, facing the line, and reach forward while serving.
    for (const spot of staffSpots(simulation, stationObjects)) {
      figures.add({
        id: spot.id,
        x: spot.x,
        z: spot.y,
        facing: spot.facing,
        tall: 1,
        staff: true,
        working: spot.working,
      });
    }
    figures.end();

    // Lines too long for their space show the rest as a number, as in 2D.
    simulation.stations.forEach((station, i) => {
      const { slots } = station.network;
      const extra = station.line.length - slots.length;
      const text = extra > 0 ? `+${extra} more` : '';
      const label = lineLabels[i];
      if (!label || text === label.text) return;
      if (label.sprite) {
        scene.remove(label.sprite);
        disposeTree(label.sprite);
        label.sprite = null;
      }
      label.text = text;
      if (!text) return;
      const [lx, lz] = simulation.network.point(slots[slots.length - 1]);
      label.sprite = makeLabel(text, { background: PERSON_COLORS.waiting.color, color: '#ffffff', size: 0.7 });
      label.sprite.position.set(lx, 2.4, lz);
      scene.add(label.sprite);
    });
  }

  return {
    software,
    setVenue,
    setSimulation,
    setMode,
    frameCamera() {
      if (mode === 'walk' || mode === 'follow') setMode(mode);
      else frameCamera();
    },
    /** Draw if anything changed. Call every animation frame. */
    render(simulation, ahead, playing, heatMode = null) {
      if (disposed) return;
      const now = performance.now();
      if (simulation) gait.frame(simulation, ahead, now);
      if (playing) {
        adaptQuality(now);
        watchLag(now);
      } else {
        quality.frames = 0;
        lag.frames = 0;
      }
      const moved = controls.enabled && controls.enableDamping ? controls.update() : false;
      const heatChanged = updateHeat(simulation, heatMode);
      const guidesChanged = updateGuides(simulation);
      if (!playing && !dirty && !moved && !heatChanged && !guidesChanged) return;
      placePeople(simulation, ahead);
      followPerson(now);
      cutAway();
      fitNearPlane();
      renderer.render(scene, camera);
      dirty = false;
    },
    invalidate() {
      dirty = true;
    },
    setPicked(id) {
      if (id !== pickedId && mode === 'follow') startFollowing();
      pickedId = id;
      dirty = true;
    },
    /** The person drawn nearest a point on the canvas, within a finger's width, or null. */
    pick(x, y) {
      const rect = canvas.getBoundingClientRect();
      const point = new Vector3();
      let best = null;
      let bestDistance = 28;
      for (const p of placed) {
        point.set(p.x, 0.9, p.z).project(camera);
        if (point.z > 1) continue;
        const sx = ((point.x + 1) / 2) * rect.width + rect.left;
        const sy = ((1 - point.y) / 2) * rect.height + rect.top;
        const d = Math.hypot(sx - x, sy - y);
        if (d < bestDistance) [best, bestDistance] = [p.id, d];
      }
      return best;
    },
    resize(width, height) {
      if (!width || !height) return;
      Object.assign(quality, { width, height });
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!userMoved && mode !== 'walk' && mode !== 'follow') frameCamera();
      dirty = true;
    },
    /** Orbit: turn around the middle. Walk: turn on the spot. */
    turn(angle) {
      userMoved = true;
      if (mode === 'walk') {
        walker.yaw -= angle;
        placeWalker();
        return;
      }
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new Vector3(0, 1, 0), angle);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      dirty = true;
    },
    /** Orbit and overhead: move closer (below 1) or farther (above 1). Walk: step forward or back. */
    zoom(factor) {
      userMoved = true;
      if (mode === 'walk') {
        step(factor < 1 ? 1 : -1);
        return;
      }
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length()));
      camera.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
      dirty = true;
    },
    /** Arrow keys and WASD while walking. Returns true when the key was used. */
    key(name) {
      if (mode !== 'walk') return false;
      const moves = {
        ArrowUp: [0.5, 0],
        w: [0.5, 0],
        ArrowDown: [-0.5, 0],
        s: [-0.5, 0],
        a: [0, -0.5],
        d: [0, 0.5],
      };
      if (name === 'ArrowLeft' || name === 'ArrowRight') {
        walker.yaw += name === 'ArrowLeft' ? -0.12 : 0.12;
        placeWalker();
        return true;
      }
      const move = moves[name.length === 1 ? name.toLowerCase() : name];
      if (!move) return false;
      step(...move);
      return true;
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      setSimulation(null);
      if (room) disposeTree(room.root);
      heatMesh?.geometry.dispose();
      heatMaterial.dispose();
      heatTexture.dispose();
      controls.dispose();
      renderer.dispose();
    },
  };
}
