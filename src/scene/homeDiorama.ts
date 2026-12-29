import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { newRoom, type Room } from '../state/room';
import { createRoom } from './room';
import { registerLiveWindow } from './windowSky';

export interface HomeDiorama {
  group: Group;
  cutaway(angle: number): boolean;
  update(elapsedSec: number): void;
  handleTap(hit: Object3D): { mood?: Room['lighting']; sfx: 'click' | 'pop' } | null;
  getMood(): Room['lighting'];
}

const MOOD_ORDER: readonly Room['lighting'][] = ['sunset', 'day', 'night'];

export function createHomeDiorama(): HomeDiorama {
  const group = new Group();
  let mood: Room['lighting'] = 'sunset';

  const baseRoom: Room = {
    ...newRoom(),
    size: 'small',
    floorColor: '#c98e5b',
    floorTexture: 'wood',
    wallColor: '#8aa899',
    wallTexture: 'matte',
    lighting: mood,
  };

  const roomShell = createRoom(baseRoom, [5.2, 4.4]);
  roomShell.cutaway(Math.PI / 4);
  group.add(roomShell.model);

  const cube = new BoxGeometry();
  const sphere = new SphereGeometry(1, 14, 10);
  const cyl = new CylinderGeometry(1, 0.74, 1, 16);
  const mats = new Map<string, MeshStandardMaterial>();

  function getMat(hex: number, roughness = 0.86, emissive = 0x000000, emissiveIntensity = 0) {
    const key = `${hex}:${roughness}:${emissive}:${emissiveIntensity}`;
    let m = mats.get(key);
    if (!m) {
      m = new MeshStandardMaterial({ color: hex, roughness, emissive, emissiveIntensity });
      mats.set(key, m);
    }
    return m;
  }

  function addBox(
    parent: Group,
    color: number,
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    r = 0,
  ) {
    const geom = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)) : cube;
    const mesh = new Mesh(geom, getMat(color));
    if (r === 0) mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function tagInteractive(obj: Object3D, kind: 'lamp' | 'window' | 'sofa' | 'plant') {
    obj.traverse(child => {
      child.userData.homeInteract = kind;
    });
  }

  // --- Floating cozy garden island base beneath the room ---
  const island = new Group();
  addBox(island, 0x4f6d52, 6.4, 0.24, 5.6, 0, -0.36, 0, 0.12);
  addBox(island, 0x5c4738, 5.9, 0.44, 5.1, 0, -0.68, 0, 0.16);
  // Stepping stones & little outer bushes
  for (const [bx, bz, br] of [[-2.95, 2.2, 0.34], [2.88, -1.9, 0.38], [2.95, 2.1, 0.28], [-2.9, -2.0, 0.32]] as const) {
    const bush = new Mesh(sphere, getMat(0x5c8a5e, 0.92));
    bush.scale.set(br, br * 0.78, br);
    bush.position.set(bx, -0.14, bz);
    bush.castShadow = bush.receiveShadow = true;
    island.add(bush);
  }
  group.add(island);

  // --- Interactive Window on left wall (live animated sky + interior glow) ---
  const winGroup = new Group();
  winGroup.position.set(-2.55, 0.92, 0.1);
  winGroup.rotation.y = Math.PI / 2;
  addBox(winGroup, 0xf7eedc, 1.86, 1.48, 0.1, 0, 0.74, 0.04, 0.025);
  const skyMat = new MeshStandardMaterial({ roughness: 0.15, metalness: 0.06, emissive: '#ffbe82', emissiveIntensity: 0.72 });
  const winGlow = new PointLight(0xffb574, 1.8, 5.8, 1.4);
  winGlow.position.set(0, 0.7, 0.72);
  winGroup.add(winGlow);
  const beamMat = new MeshBasicMaterial({ color: 0xffc68f, transparent: true, opacity: 0.2, depthWrite: false });
  const beam = new Mesh(new PlaneGeometry(1.72, 2.0), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, -0.905, 1.15);
  winGroup.add(beam);
  registerLiveWindow(skyMat, winGlow, beamMat, mood);

  const pane = new Mesh(new PlaneGeometry(1.66, 1.28), skyMat);
  pane.position.set(0, 0.74, 0.095);
  pane.userData.sharedMap = true;
  winGroup.add(pane);
  addBox(winGroup, 0xf7eedc, 0.06, 1.32, 0.06, 0, 0.74, 0.1, 0.01);
  addBox(winGroup, 0xf7eedc, 1.7, 0.06, 0.06, 0, 0.74, 0.1, 0.01);
  addBox(winGroup, 0xa86842, 1.98, 0.08, 0.24, 0, 0.02, 0.12, 0.02);
  tagInteractive(winGroup, 'window');
  group.add(winGroup);

  // --- Cozy Rug ---
  addBox(group, 0xce6844, 3.2, 0.035, 2.15, 0.05, 0.018, 0.45, 0.015);
  addBox(group, 0xf6ead6, 2.9, 0.04, 1.86, 0.05, 0.02, 0.45, 0.01);
  addBox(group, 0xce6844, 2.74, 0.044, 1.7, 0.05, 0.022, 0.45, 0.01);

  // --- Interactive Sofa ---
  const sofaGroup = new Group();
  sofaGroup.position.set(-0.25, 0, -1.25);
  addBox(sofaGroup, 0x6e4730, 2.34, 0.18, 0.92, 0, 0.14, 0, 0.03);
  addBox(sofaGroup, 0x3f6e5c, 2.48, 0.94, 0.34, 0, 0.62, -0.34, 0.12);
  for (const s of [-1, 1]) {
    addBox(sofaGroup, 0x3f6e5c, 0.28, 0.62, 0.96, s * 1.12, 0.44, 0.02, 0.1);
    addBox(sofaGroup, 0x6fa188, 0.96, 0.26, 0.82, s * 0.49, 0.36, 0.06, 0.09);
    const pillow = addBox(sofaGroup, s === 1 ? 0xf2b969 : 0xf7eedc, 0.48, 0.44, 0.2, s * 0.72, 0.72, -0.1, 0.08);
    pillow.rotation.set(-0.22, -s * 0.3, -s * 0.15);
  }
  tagInteractive(sofaGroup, 'sofa');
  group.add(sofaGroup);

  // --- Coffee Table + Mug + Stacked Books ---
  const table = new Group();
  table.position.set(-0.15, 0, 0.45);
  addBox(table, 0xc78954, 1.38, 0.09, 0.76, 0, 0.44, 0, 0.035);
  for (const sx of [-0.54, 0.54]) {
    for (const sz of [-0.26, 0.26]) addBox(table, 0x6e4730, 0.08, 0.42, 0.08, sx, 0.21, sz, 0.02);
  }
  // Books & warm mug
  addBox(table, 0x3f6e5c, 0.34, 0.07, 0.24, -0.32, 0.52, 0.04, 0.015);
  addBox(table, 0xf7eedc, 0.28, 0.06, 0.21, -0.3, 0.58, 0.02, 0.015).rotation.y = 0.18;
  const mug = new Mesh(cyl, getMat(0xe59a59, 0.6));
  mug.scale.set(0.065, 0.13, 0.065);
  mug.position.set(0.3, 0.55, -0.06);
  mug.castShadow = true;
  table.add(mug);
  group.add(table);

  // --- Bookshelf on Back Wall ---
  const shelf = new Group();
  shelf.position.set(1.7, 0, -1.82);
  addBox(shelf, 0x9c623e, 1.1, 1.62, 0.38, 0, 0.81, 0, 0.025);
  for (const sy of [0.38, 0.78, 1.18]) addBox(shelf, 0x6e4730, 0.98, 0.05, 0.34, 0, sy, 0.03, 0.01);
  addBox(shelf, 0x497766, 0.16, 0.26, 0.22, -0.3, 0.54, 0.06, 0.015);
  addBox(shelf, 0xce6542, 0.14, 0.28, 0.22, -0.1, 0.55, 0.06, 0.015);
  addBox(shelf, 0xf2bb84, 0.15, 0.24, 0.22, 0.22, 0.93, 0.06, 0.015);
  group.add(shelf);

  // --- Framed Wall Art ---
  for (const [ax, artCol] of [[-0.78, 0xe89a66], [0.18, 0x5c8a72]] as const) {
    addBox(group, 0x7d4f32, 0.68, 0.82, 0.06, ax, 1.92, -2.16, 0.02);
    addBox(group, 0xfbf4e4, 0.56, 0.7, 0.04, ax, 1.92, -2.14, 0.01);
    const dot = new Mesh(sphere, getMat(artCol, 0.85));
    dot.scale.set(0.18, 0.2, 0.02);
    dot.position.set(ax, 1.92, -2.11);
    group.add(dot);
  }

  // --- Interactive Floor Lamp (click to toggle warm golden glow!) ---
  const lampGroup = new Group();
  lampGroup.position.set(-1.95, 0, -1.55);
  let lampOn = true;
  const base = new Mesh(cyl, getMat(0x5c3c28, 0.7));
  base.scale.set(0.18, 0.05, 0.18);
  base.position.y = 0.025;
  lampGroup.add(base);
  const pole = new Mesh(new CylinderGeometry(0.026, 0.03, 1.48, 12), getMat(0x6d757a, 0.45));
  pole.position.y = 0.76;
  pole.castShadow = true;
  lampGroup.add(pole);
  const shadeMat = new MeshStandardMaterial({
    color: 0xf5c478,
    roughness: 0.55,
    emissive: 0xffb357,
    emissiveIntensity: 0.95,
  });
  const shade = new Mesh(new CylinderGeometry(0.16, 0.26, 0.34, 18), shadeMat);
  shade.position.y = 1.56;
  lampGroup.add(shade);
  const lampLight = new PointLight(0xffb969, 2.8, 6.2, 1.4);
  lampLight.position.set(0, 1.5, 0);
  lampGroup.add(lampLight);
  tagInteractive(lampGroup, 'lamp');
  group.add(lampGroup);

  // --- Interactive Potted Plant ---
  const plantGroup = new Group();
  plantGroup.position.set(1.92, 0, 1.25);
  const pot = new Mesh(cyl, getMat(0xcd603d, 0.85));
  pot.scale.set(0.32, 0.5, 0.32);
  pot.position.y = 0.25;
  pot.castShadow = pot.receiveShadow = true;
  plantGroup.add(pot);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const blade = new Mesh(sphere, getMat(i % 2 ? 0x4b7d5c : 0x7ea858, 0.82));
    blade.scale.set(0.14, 0.42, 0.09);
    blade.position.set(Math.sin(a) * 0.19, 0.74 + (i % 3) * 0.1, Math.cos(a) * 0.19);
    blade.rotation.set(0.54, a, 0, 'YXZ');
    blade.castShadow = true;
    plantGroup.add(blade);
  }
  tagInteractive(plantGroup, 'plant');
  group.add(plantGroup);

  // --- Floating 3D Golden Fireflies orbiting the diorama ---
  const fireflyMat = new MeshBasicMaterial({ color: 0xfff1a8 });
  const fireflies: { mesh: Mesh; angle: number; radius: number; baseY: number; speed: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const f = new Mesh(new SphereGeometry(0.036, 8, 8), fireflyMat);
    group.add(f);
    fireflies.push({
      mesh: f,
      angle: (i / 8) * Math.PI * 2,
      radius: 2.9 + (i % 3) * 0.45,
      baseY: 0.7 + (i % 4) * 0.55,
      speed: 0.22 + (i % 3) * 0.08,
    });
  }

  // Playful spring bounce timers
  let sofaBounce = 0;
  let plantBounce = 0;
  let lampBounce = 0;

  function update(elapsedSec: number) {
    // Gentle floating breath on the whole island
    group.position.y = Math.sin(elapsedSec * 0.9) * 0.045;

    for (const f of fireflies) {
      const a = f.angle + elapsedSec * f.speed;
      f.mesh.position.set(
        Math.cos(a) * f.radius,
        f.baseY + Math.sin(elapsedSec * 1.8 + f.angle * 2) * 0.22,
        Math.sin(a) * f.radius,
      );
    }

    if (sofaBounce > 0) {
      sofaBounce = Math.max(0, sofaBounce - 0.06);
      const s = 1 + Math.sin(sofaBounce * Math.PI) * 0.08;
      sofaGroup.scale.set(s, 2 - s, s);
    } else {
      sofaGroup.scale.set(1, 1, 1);
    }

    if (plantBounce > 0) {
      plantBounce = Math.max(0, plantBounce - 0.05);
      plantGroup.rotation.z = Math.sin(plantBounce * Math.PI * 3) * 0.14 * plantBounce;
    } else {
      plantGroup.rotation.z = Math.sin(elapsedSec * 1.1) * 0.015;
    }

    if (lampBounce > 0) {
      lampBounce = Math.max(0, lampBounce - 0.08);
      const s = 1 + Math.sin(lampBounce * Math.PI) * 0.09;
      lampGroup.scale.set(s, s, s);
    } else {
      lampGroup.scale.set(1, 1, 1);
    }
  }

  function handleTap(hit: Object3D): { mood?: Room['lighting']; sfx: 'click' | 'pop' } | null {
    const kind = hit.userData.homeInteract as 'lamp' | 'window' | 'sofa' | 'plant' | undefined;
    if (!kind) return null;
    if (kind === 'lamp') {
      lampOn = !lampOn;
      lampLight.intensity = lampOn ? 2.8 : 0;
      shadeMat.emissiveIntensity = lampOn ? 0.95 : 0;
      lampBounce = 1;
      return { sfx: 'pop' };
    }
    if (kind === 'window') {
      mood = MOOD_ORDER[(MOOD_ORDER.indexOf(mood) + 1) % MOOD_ORDER.length];
      // Sync in-app clock so the live sky texture immediately shifts to the chosen mood
      const minute = mood === 'day' ? 10 * 60 : mood === 'sunset' ? 17 * 60 + 45 : 22 * 60;
      try { localStorage.setItem('cozy-room:app-clock', String(minute)); } catch { /* ignore */ }
      return { mood, sfx: 'click' };
    }
    if (kind === 'sofa') {
      sofaBounce = 1;
      return { sfx: 'pop' };
    }
    if (kind === 'plant') {
      plantBounce = 1;
      return { sfx: 'click' };
    }
    return null;
  }

  return {
    group,
    cutaway: roomShell.cutaway,
    update,
    handleTap,
    getMood: () => mood,
  };
}
