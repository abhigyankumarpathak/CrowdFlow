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

/**
 * Simple jointed people, drawn with a handful of instanced meshes so a crowd
 * of 500 costs only a few draw calls. Arms and legs swing at the hips and
 * shoulders while walking. Sizes are meters for an adult; children are scaled.
 *
 * Looks come from a hash of each person's id, so they never touch the
 * simulation's random numbers and never change results.
 */

const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#a5694f', '#8d5524', '#5c3a21', '#ffdbac'].map((c) => new Color(c));
const SHIRTS = ['#3f5a7a', '#7a3f55', '#4f6b4a', '#8a6d3b', '#5b4f7a', '#2f4858', '#9b5d4a', '#6d6f73', '#b08b5a', '#3d6e6e'].map(
  (c) => new Color(c),
);
const PANTS = ['#282629', '#354a60', '#232c3b', '#86745e', '#42464a'].map((c) => new Color(c));
const HAIR = ['#231915', '#372720', '#161316', '#795540', '#4b3526', '#a68d69'].map((c) => new Color(c));
const GRAY_HAIR = new Color('#b9b4ad');
const SHOES = [new Color('#211e20'), new Color('#ddd8cb')];
const STAFF_SHIRT = new Color('#0f766e');
const WHITE = new Color('#ffffff');

const PER_PERSON = { round: 5, limb: 8, block: 2 };

const hash = (n, k) => {
  const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const pick = (list, n, k) => list[Math.floor(hash(n, k) * list.length)];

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
  shadow.renderOrder = ring.renderOrder = 1;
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
     * One person. `facing` is the angle on the floor plan, `phase` drives the
     * walk cycle, and `working` puts a staff member's hands on the counter.
     */
    add({ id, x, z, facing, tall, phase, moving, staff = false, working = false, older = false, status = null, bob = 0 }) {
      if (shadow.count >= capacity) return;
      const wide = staff ? 1 : 0.92 + hash(id, 9) * 0.18;
      turn.setFromAxisAngle(up, -facing);
      root.compose(at.set(x, 0, z), turn, size.set(tall * wide, tall, tall * wide));

      part(shadow, 0.02, 0.006, 0, 0, 0.9, 1, 0.75, WHITE);
      if (status) part(ring, 0, 0.01, 0, 0, 1, 1, 1, status);

      const skin = pick(SKIN, id, 1);
      const shirt = staff ? STAFF_SHIRT : pick(SHIRTS, id, 2);
      const pants = pick(PANTS, id, 3);
      const hair = older ? GRAY_HAIR : pick(HAIR, id, 4);
      const shoes = hash(id, 5) < 0.25 ? SHOES[1] : SHOES[0];
      const sleeves = staff || hash(id, 6) < 0.45 ? shirt : skin;
      const s = moving ? Math.sin(phase) : 0;
      const c = moving ? Math.cos(phase) : 0;

      // Legs: the hip swings, the knee bends as the leg comes forward.
      for (const k of [-1, 1]) {
        const hipY = 0.88 + bob;
        const a = 0.42 * s * k;
        const knee = a - (moving ? 0.55 * Math.max(0, k * c) : 0.02);
        part(limb, 0, hipY, 0.095 * k, a, 0.13, 0.44, 0.13, pants);
        const kx = 0.44 * Math.sin(a);
        const ky = hipY - 0.44 * Math.cos(a);
        part(limb, kx, ky, 0.095 * k, knee, 0.105, 0.4, 0.105, pants);
        const ax = kx + 0.4 * Math.sin(knee);
        const ay = ky - 0.4 * Math.cos(knee);
        part(block, ax + 0.05, Math.max(0.04, ay), 0.095 * k, 0, 0.25, 0.08, 0.11, shoes);
      }

      part(round, 0, 1.16 + bob, 0, 0, 0.25, 0.62, 0.4, shirt); // body
      part(round, 0.01, 1.585 + bob, 0, 0, 0.22, 0.22, 0.22, skin); // head
      part(round, -0.02, 1.61 + bob, 0, 0, 0.235, 0.22, 0.235, hair); // hair, set back to leave the face

      // Arms swing against the legs. Staff reach forward to the counter while serving.
      for (const k of [-1, 1]) {
        const shoulderY = 1.4 + bob;
        const u = working ? 0.55 : moving ? -0.38 * s * k : 0.06;
        const f = u + (working ? 0.85 : moving ? 0.25 : 0.15);
        part(limb, 0, shoulderY, 0.215 * k, u, 0.085, 0.29, 0.085, shirt);
        const ex = 0.29 * Math.sin(u);
        const ey = shoulderY - 0.29 * Math.cos(u);
        part(limb, ex, ey, 0.215 * k, f, 0.075, 0.26, 0.075, sleeves);
        part(round, ex + 0.27 * Math.sin(f), ey - 0.27 * Math.cos(f), 0.215 * k, 0, 0.085, 0.09, 0.08, skin);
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
