import {
  BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PointLight, SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { newRoom } from '../state/room';
import { createRoom } from './room';
import { registerLiveWindow } from './windowSky';

// Living 3D Cozy Diorama Island for the Login Screen.
export function readingNook() {
  const baseRoom = newRoom();
  baseRoom.lighting = 'sunset';
  baseRoom.floorColor = '#d2955e';
  baseRoom.wallColor = '#b4c9a8';
  const { model, cutaway } = createRoom(baseRoom, [5.4, 4.4]);
  cutaway(Math.PI / 4);

  const cube = new BoxGeometry();
  const leaf = new SphereGeometry(1, 12, 10);
  const pot = new CylinderGeometry(1, 0.72, 1, 16);
  const materials = new Map<number, MeshStandardMaterial>();

  function getMat(color: number, roughness = 0.88) {
    if (!materials.has(color)) {
      materials.set(color, new MeshStandardMaterial({ color, roughness }));
    }
    return materials.get(color)!;
  }

  function piece(
    geometry: BoxGeometry | SphereGeometry | CylinderGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new Mesh(geometry, getMat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  }

  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    radius = 0,
  ) {
    if (radius) {
      const shape = new RoundedBoxGeometry(width, height, depth, 2, radius);
      return piece(shape, color, x, y, z);
    }
    const mesh = piece(cube, color, x, y, z);
    mesh.scale.set(width, height, depth);
    return mesh;
  }

  const oak = 0xad6943;
  const darkWood = 0x6e4730;
  const cream = 0xffedce;
  const pine = 0x3f6e5c;

  // ── 1. Floating Meadow Island Base Surrounding the Room ───────────────
  const islandGrass = new Mesh(
    new CylinderGeometry(5.3, 4.6, 0.44, 36),
    new MeshStandardMaterial({ color: 0x5c8f56, roughness: 0.94 }),
  );
  islandGrass.position.set(-0.25, -0.44, 0.15);
  islandGrass.receiveShadow = true;
  model.add(islandGrass);

  const islandEarth = new Mesh(
    new CylinderGeometry(4.55, 2.75, 1.05, 28),
    new MeshStandardMaterial({ color: 0x6d523d, roughness: 0.96 }),
  );
  islandEarth.position.set(-0.25, -1.16, 0.15);
  model.add(islandEarth);

  // Stepping stones leading up to the room
  for (const [sx, sz, r] of [[0.6, 2.8, 0.34], [1.25, 3.35, 0.28], [2.1, 3.65, 0.24], [-1.3, 2.95, 0.26]] as const) {
    const st = new Mesh(new CylinderGeometry(r, r * 1.06, 0.08, 12), getMat(0xc9c2b2));
    st.position.set(sx, -0.2, sz);
    st.receiveShadow = true;
    model.add(st);
  }

  // Surrounding pine trees & cozy meadow bushes
  function addPineTree(x: number, z: number, scale = 1) {
    const trunk = new Mesh(new CylinderGeometry(0.11 * scale, 0.15 * scale, 0.7 * scale, 8), getMat(darkWood));
    trunk.position.set(x, -0.22 + 0.35 * scale, z);
    trunk.castShadow = true;
    model.add(trunk);
    for (const [ly, r, h, col] of [
      [0.85, 0.72, 0.95, 0x3c7056],
      [1.45, 0.56, 0.86, 0x4b8566],
      [1.98, 0.38, 0.74, 0x629e78],
    ] as const) {
      const cone = new Mesh(new CylinderGeometry(0.05, r * scale, h * scale, 9), getMat(col));
      cone.position.set(x, -0.22 + ly * scale, z);
      cone.castShadow = true;
      model.add(cone);
    }
  }
  addPineTree(-3.8, -1.8, 1.15);
  addPineTree(-3.4, 0.7, 0.82);
  addPineTree(-1.8, -3.5, 1.05);
  addPineTree(1.8, -3.4, 0.92);
  addPineTree(3.6, -1.2, 1.0);

  // Meadow bushes & tiny wildflowers
  for (const [bx, bz, r, col] of [
    [-3.1, 1.9, 0.42, 0x4e8554], [-2.5, 2.5, 0.3, 0x6aa362],
    [3.3, 0.9, 0.45, 0x4e8554], [3.0, 1.65, 0.32, 0x6aa362],
    [-0.4, -3.4, 0.4, 0x4e8554],
  ] as const) {
    const bush = piece(leaf, col, bx, -0.04, bz);
    bush.scale.set(r * 1.15, r * 0.85, r);
  }
  for (const [fx, fz, col] of [
    [-2.1, 2.75, 0xffd275], [-1.75, 2.5, 0xf28f6b], [2.75, 2.1, 0xffd275], [3.2, 2.35, 0xf7e8d0],
  ] as const) {
    const fl = piece(leaf, col, fx, -0.15, fz);
    fl.scale.setScalar(0.09);
  }

  // Glowing outdoor garden lantern post
  const post = new Mesh(new CylinderGeometry(0.045, 0.055, 1.55, 8), getMat(0x2c3632));
  post.position.set(-2.95, 0.52, 2.15);
  post.castShadow = true;
  model.add(post);
  const lanternBulb = new Mesh(
    new SphereGeometry(0.14, 12, 10),
    new MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffae4a, emissiveIntensity: 1.5 }),
  );
  lanternBulb.position.set(-2.95, 1.34, 2.15);
  model.add(lanternBulb);
  const lanternLight = new PointLight(0xffb662, 1.6, 5.5, 1.5);
  lanternLight.position.set(-2.95, 1.38, 2.15);
  model.add(lanternLight);

  // ── 2. Live Golden-Hour Window & Sunlight Pool ────────────────────────
  box(cream, -2.66, 1.62, 0.12, 0.1, 1.72, 2.04);
  const skyMat = new MeshStandardMaterial({ roughness: 0.15, metalness: 0.08, emissive: '#ffd296', emissiveIntensity: 0.65 });
  const winGlow = new PointLight(0xffb870, 2.1, 6.2, 1.4);
  winGlow.position.set(-1.95, 1.55, 0.12);
  model.add(winGlow);
  const beamMat = new MeshBasicMaterial({ color: 0xffc685, transparent: true, opacity: 0.28, depthWrite: false });
  const beam = new Mesh(new PlaneGeometry(2.0, 2.3), beamMat);
  beam.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  beam.position.set(-1.35, 0.015, 0.12);
  model.add(beam);
  registerLiveWindow(skyMat, winGlow, beamMat, 'sunset');

  const pane = new Mesh(new PlaneGeometry(1.84, 1.52), skyMat);
  pane.rotation.y = Math.PI / 2;
  pane.position.set(-2.59, 1.62, 0.12);
  pane.userData.sharedMap = true;
  model.add(pane);
  box(cream, -2.56, 1.62, 0.12, 0.06, 1.52, 0.06);
  box(cream, -2.56, 1.62, 0.12, 0.06, 0.06, 1.84);
  box(oak, -2.56, 0.78, 0.12, 0.34, 0.09, 2.18, 0.03);

  // ── 3. Cozy Furnished Living Room Interior ────────────────────────────
  // Woven terracotta rug
  box(0xce6542, 0, 0.025, 0.44, 3.5, 0.05, 2.35, 0.025);
  for (const x of [-1.52, -1.38, 1.38, 1.52]) {
    box(cream, x, 0.052, 0.44, 0.06, 0.008, 2.33);
  }

  // Plush pine sofa with cushions
  box(oak, 0, 0.14, -1.25, 2.66, 0.28, 1);
  box(pine, 0, 0.7, -1.65, 2.9, 1.08, 0.38, 0.16);
  for (const side of [-1, 1]) {
    box(pine, side * 1.3, 0.5, -1.2, 0.34, 0.7, 1.16, 0.13);
    box(0x76a78a, side * 0.56, 0.42, -1.05, 1.1, 0.34, 0.92, 0.12);
    const cushion = box(side === 1 ? 0xffb642 : cream, side * 0.82, 0.84, -1.24, 0.56, 0.56, 0.24, 0.1);
    cushion.rotation.set(-0.24, -side * 0.34, -side * 0.18);
  }

  // Warm glowing floor lamp in the left corner
  const lampBase = new Mesh(new CylinderGeometry(0.18, 0.22, 0.06, 14), getMat(darkWood));
  lampBase.position.set(-1.95, 0.03, -1.55);
  model.add(lampBase);
  const lampPole = new Mesh(new CylinderGeometry(0.025, 0.03, 1.72, 10), getMat(0xc8a46b));
  lampPole.position.set(-1.95, 0.88, -1.55);
  model.add(lampPole);
  const lampShade = new Mesh(
    new CylinderGeometry(0.18, 0.28, 0.34, 16),
    new MeshStandardMaterial({ color: 0xffd594, emissive: 0xffa64d, emissiveIntensity: 1.15, roughness: 0.6 }),
  );
  lampShade.position.set(-1.95, 1.78, -1.55);
  model.add(lampShade);
  const lampLight = new PointLight(0xffb562, 2.2, 5.2, 1.5);
  lampLight.position.set(-1.95, 1.72, -1.55);
  model.add(lampLight);

  // Framed wall art
  for (const x of [-0.55, 0.55]) {
    box(oak, x, 2.02, -2.14, 0.74, 0.88, 0.09);
    box(cream, x, 2.02, -2.08, 0.64, 0.78, 0.04);
    piece(leaf, x < 0 ? 0xec854f : pine, x, 2.02, -2.05).scale.set(0.22, 0.24, 0.02);
  }

  // Coffee table with books & warm tea mug
  for (const x of [-0.52, 0.52]) box(oak, x, 0.26, 0.45, 0.12, 0.42, 0.54);
  box(0xd8955c, 0, 0.49, 0.45, 1.56, 0.14, 0.84, 0.07);
  box(pine, -0.32, 0.61, 0.48, 0.44, 0.1, 0.34);
  box(cream, -0.3, 0.7, 0.48, 0.36, 0.08, 0.31).rotation.y = 0.24;
  const mug = new Mesh(new CylinderGeometry(0.065, 0.055, 0.12, 12), getMat(0xe59a59));
  mug.position.set(0.36, 0.62, 0.42);
  model.add(mug);

  // Lush potted corner plant
  piece(pot, 0xcd603d, 2.08, 0.31, -1.25).scale.set(0.4, 0.62, 0.4);
  for (let i = 0; i < 9; i++) {
    const angle = (i * Math.PI * 2) / 9;
    const blade = piece(
      leaf,
      i % 2 ? pine : 0x86ae55,
      2.08 + Math.sin(angle) * 0.25,
      0.95 + (i % 3) * 0.13,
      -1.25 + Math.cos(angle) * 0.25,
    );
    blade.scale.set(0.18, 0.58, 0.12);
    blade.rotation.set(0.58, angle, 0, 'YXZ');
  }

  // Floating golden firefly motes around the cozy island
  const moteMat = new MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 0.78 });
  for (const [mx, my, mz, s] of [
    [-3.1, 1.9, 1.2, 0.045], [-2.2, 2.6, -2.5, 0.04], [2.9, 2.2, -1.6, 0.05],
    [3.1, 1.2, 1.4, 0.04], [0.4, 2.9, -2.8, 0.045], [-1.2, 0.9, 2.9, 0.038],
  ] as const) {
    const mote = new Mesh(new SphereGeometry(s, 8, 8), moteMat);
    mote.position.set(mx, my, mz);
    model.add(mote);
  }

  return model;
}
