import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { lookOf } from '../canvas/looks';
import { FLOOR_LAYER, onFloor } from './room';

/**
 * Simple jointed people, drawn with a handful of instanced meshes so a crowd
 * of 500 costs only a few draw calls. Arms and legs swing at the hips and
 * shoulders while walking, and people stand, sit, glance around and fidget
 * while they wait. Sizes are meters for an adult; children are scaled.
 *
 * Looks come from a hash of each person's id, so they never touch the
 * simulation's random numbers and never change results.
 */

const WHITE = new Color('#ffffff');
const PER_PERSON = { round: 6, limb: 8, block: 3 };
const PHONE = new Color('#1f2937');
/** Standing still, for staff and anyone drawn without a gait. */
const STILL = { stride: 0, phase: 0, pose: 'hang', sway: 0, look: 0, hop: 0, clapping: false, clock: 0 };

// three.js colors for the shared hex looks, made once each.
const colors = new Map();
const color = (hex) => {
  if (!colors.has(hex)) colors.set(hex, new Color(hex));
  return colors.get(hex);
};

/** A soft round shadow, so people and furniture sit on the floor without a shadow map. */
export function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(20,24,28,0.42)');
  g.addColorStop(0.6, 'rgba(20,24,28,0.16)');
  g.addColorStop(1, 'rgba(20,24,28,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function instanced(geometry, material, count) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

export function createFigures(capacity) {
  const limbShape = new CylinderGeometry(0.5, 0.5, 1, 6, 1, true);
  limbShape.translate(0, -0.5, 0); // hangs down from its joint
  const flat = (geometry) => geometry.rotateX(-Math.PI / 2);

  const lit = () => new MeshLambertMaterial({ color: '#ffffff' });
  const round = instanced(new SphereGeometry(0.5, 10, 6), lit(), capacity * PER_PERSON.round);
  const limb = instanced(limbShape, lit(), capacity * PER_PERSON.limb);
  const block = instanced(new BoxGeometry(1, 1, 1), lit(), capacity * PER_PERSON.block);
  const shadowMap = shadowTexture();
  const shadow = instanced(
    flat(new CircleGeometry(0.5, 20)),
    new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
    capacity,
  );
  const ring = instanced(
    flat(new RingGeometry(0.27, 0.36, 24)),
    new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }),
    capacity,
  );
  onFloor(shadow, FLOOR_LAYER.person);
  onFloor(ring, FLOOR_LAYER.ring);
  const meshes = [shadow, ring, round, limb, block];

  const root = new Matrix4();
  const local = new Matrix4();
  const out = new Matrix4();
  const turn = new Quaternion();
  const bend = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const side = new Vector3(0, 0, 1);
  const at = new Vector3();
  const size = new Vector3();
  const none = new Quaternion();

  function part(mesh, x, y, z, angle, sx, sy, sz, color) {
    const i = mesh.count++;
    at.set(x, y, z);
    size.set(sx, sy, sz);
    local.compose(at, angle ? bend.setFromAxisAngle(side, angle) : none, size);
    mesh.setMatrixAt(i, out.multiplyMatrices(root, local));
    mesh.setColorAt(i, color);
  }

  return {
    meshes,
    begin() {
      for (const mesh of meshes) mesh.count = 0;
    },
    /**
     * One person. `facing` is the angle on the floor plan. `motion` comes from
     * the shared gait (canvas/gait.js): stride and phase for walking, a resting
     * pose, weight shifting from foot to foot and glances. `working` puts a
     * staff member's hands on the counter.
     */
    add({ id, x, z, facing, tall, motion = STILL, staff = false, working = false, older = false, status = null }) {
      if (shadow.count >= capacity) return;
      const look = lookOf(id, { older, staff });
      const wide = look.build;
      turn.setFromAxisAngle(up, -facing);
      root.compose(at.set(x, 0, z), turn, size.set(tall * wide, tall, tall * wide));

      const { stride, phase, pose, sway, look: glance, hop, clapping, clock = 0 } = motion;
      const sitting = pose === 'sit';
      part(shadow, 0.02 + (sitting ? 0.15 : 0), 0.006, 0, 0, sitting ? 1.1 : 0.9, 1, 0.75, WHITE);
      if (status) part(ring, 0, 0.01, 0, 0, 1, 1, 1, status);

      const [skin, shirt, pants, hair, shoes, sleeves] = [
        look.skin,
        look.shirt,
        look.pants,
        look.hair,
        look.shoes,
        look.sleeves,
      ].map(color);
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const walking = stride > 0.02;
      // Each step lifts the body a little; sitting lowers it onto a seat about 45 cm high.
      const lift = hop + (walking ? Math.abs(s) * 0.03 * stride : 0);
      const hipY = sitting ? 0.47 / tall : 0.88 + lift;
      const drop = sitting ? 0.88 - hipY : -lift;

      // Legs: the hip swings, the knee bends as the leg comes forward. Standing people rest on one leg.
      for (const k of [-1, 1]) {
        let a = 0;
        let knee = -0.02;
        if (sitting) [a, knee] = [1.45, 0.12];
        else if (pose === 'play') [a, knee] = [2.5 * hop, -2.5 * hop];
        else if (walking) {
          a = 0.42 * stride * s * k;
          knee = a - 0.55 * stride * Math.max(0, k * c);
        } else if (sway * k < 0) knee = 0.1 * Math.min(1, Math.abs(sway) / 0.015);
        part(limb, 0, hipY, 0.095 * k, a, 0.13, 0.44, 0.13, pants);
        const kx = 0.44 * Math.sin(a);
        const ky = hipY - 0.44 * Math.cos(a);
        part(limb, kx, ky, 0.095 * k, knee, 0.105, 0.4, 0.105, pants);
        const ax = kx + 0.4 * Math.sin(knee);
        const ay = ky - 0.4 * Math.cos(knee);
        part(block, ax + 0.05, Math.max(0.04, ay), 0.095 * k, 0, 0.25, 0.08, 0.11, shoes);
      }

      // The upper body shifts over the standing leg.
      const w = sway;
      const phone = pose === 'phone';
      const headDown = phone ? 0.03 : 0;
      part(round, sitting ? -0.03 : 0, 1.16 - drop, w, 0, 0.25, 0.62, 0.4, shirt); // body
      const hx = 0.01 + headDown;
      const hy = 1.585 - drop - headDown * 0.6;
      part(round, hx, hy, w, 0, 0.22, 0.22, 0.22, skin); // head
      // Hair sits back from the face and the nose points where they look, so a glance to the side shows.
      part(round, hx - 0.03 * Math.cos(glance), hy + 0.025, w + 0.03 * Math.sin(glance), 0, 0.235, 0.22, 0.235, hair);
      part(round, hx + 0.105 * Math.cos(glance), hy - 0.01 - headDown, w - 0.105 * Math.sin(glance), 0, 0.045, 0.05, 0.045, skin);

      // Arms swing against the legs while walking; at rest each pose places them differently.
      for (const k of [-1, 1]) {
        const shoulderY = 1.4 - drop;
        let u = 0.06;
        let f = 0.21;
        if (working) [u, f] = [0.55, 1.4];
        else if (walking) [u, f] = [-0.38 * stride * s * k, -0.38 * stride * s * k + 0.25 * stride + 0.15];
        else if (sitting) [u, f] = [0.35, 1.3];
        else if (pose === 'counter') [u, f] = [0.35, 1.05];
        else if (pose === 'crossed') [u, f] = [0.3, 1.85];
        else if (pose === 'behind') [u, f] = [-0.3, -0.6];
        else if (phone && k === 1) [u, f] = [0.32, 2.2];
        else if (pose === 'play') [u, f] = [2.3 + 0.4 * Math.sin(clock * 5 + id), 2.6];
        else if (pose === 'cheer' && clapping) [u, f] = [0.9, 1.75 + 0.35 * Math.sin(clock * 14 + id)];
        part(limb, 0, shoulderY, w + 0.215 * k, u, 0.085, 0.29, 0.085, shirt);
        const ex = 0.29 * Math.sin(u);
        const ey = shoulderY - 0.29 * Math.cos(u);
        part(limb, ex, ey, w + 0.215 * k, f, 0.075, 0.26, 0.075, sleeves);
        const handX = ex + 0.27 * Math.sin(f);
        const handY = ey - 0.27 * Math.cos(f);
        part(round, handX, handY, w + 0.215 * k, 0, 0.085, 0.09, 0.08, skin);
        if (phone && k === 1) part(block, handX + 0.03, handY + 0.05, w + 0.17, 0, 0.02, 0.14, 0.075, PHONE);
      }
    },
    end() {
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      shadowMap.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}
