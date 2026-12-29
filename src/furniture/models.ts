import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PointLight, SphereGeometry, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { registerDivisionDoor } from '../scene/divisionDoors';
import { buildGenericPlant, soilTexture } from '../scene/gardenPlant';
import { registerLiveWindow } from '../scene/windowSky';
import { getCatalogItem } from './catalog';
import type { Room, RoomItem } from '../state/room';

const WOOD = '#9c623e';
const DARK_WOOD = '#65402a';
const CREAM = '#f7eedc';
const METAL = '#6c757d';
const BRASS = '#d9b160';
const LEAF = '#568859';

export function buildFurnitureMesh(
  item: RoomItem,
  photoTexture?: Texture | null,
  lighting: Room['lighting'] = 'day',
): Group {
  const group = new Group();
  group.name = item.id;
  const def = getCatalogItem(item.type);
  if (!def) return group;

  const mats = new Map<string, MeshStandardMaterial>();
  function mat(hex: string, roughness = 0.85, emissive = '#000000', emissiveIntensity = 0) {
    const key = `${hex}:${roughness}:${emissive}:${emissiveIntensity}`;
    let m = mats.get(key);
    if (!m) {
      m = new MeshStandardMaterial({ color: hex, roughness, emissive, emissiveIntensity });
      mats.set(key, m);
    }
    return m;
  }

  function box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.025) {
    const geom = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)) : new BoxGeometry(w, h, d);
    const mesh = new Mesh(geom, mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = !def?.isRug;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function cyl(color: string, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 14) {
    const mesh = new Mesh(new CylinderGeometry(rt, rb, h, seg), mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function legs(color: string, w: number, d: number, h: number, thick = 0.06) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(color, thick, h, thick, sx * (w / 2 - thick), h / 2, sz * (d / 2 - thick), 0.015);
      }
    }
  }

  const c = item.color;
  const lampOn = Boolean(item.lampOn);
  const { width: w, height: h, depth: d } = def;

  switch (item.type) {
    case 'sofa':
      legs(DARK_WOOD, w, d, 0.14);
      box(c, w, 0.22, d, 0, 0.24, 0, 0.06);
      box(c, w, 0.54, 0.22, 0, 0.58, -d / 2 + 0.11, 0.08);
      for (const s of [-1, 1]) {
        box(c, 0.2, 0.44, d - 0.04, s * (w / 2 - 0.1), 0.48, 0.02, 0.07);
        box(CREAM, (w - 0.46) / 2, 0.12, d - 0.26, s * ((w - 0.44) / 4), 0.39, 0.08, 0.04);
      }
      break;
    case 'armchair':
      legs(DARK_WOOD, w, d, 0.14);
      box(c, w, 0.22, d, 0, 0.24, 0, 0.06);
      box(c, w, 0.54, 0.22, 0, 0.58, -d / 2 + 0.11, 0.08);
      for (const s of [-1, 1]) box(c, 0.18, 0.42, d - 0.04, s * (w / 2 - 0.09), 0.47, 0.02, 0.06);
      box(CREAM, w - 0.38, 0.12, d - 0.26, 0, 0.39, 0.08, 0.04);
      break;
    case 'dining_chair':
      legs(WOOD, w, d, 0.42, 0.05);
      box(c, w, 0.06, d, 0, 0.44, 0, 0.02);
      box(c, w - 0.04, 0.4, 0.06, 0, 0.65, -d / 2 + 0.04, 0.025);
      break;
    case 'coffee_table':
      legs(DARK_WOOD, w, d, h - 0.07, 0.06);
      box(c, w, 0.07, d, 0, h - 0.035, 0, 0.025);
      box(WOOD, w - 0.18, 0.04, d - 0.18, 0, 0.16, 0, 0.015);
      break;
    case 'desk':
      legs(DARK_WOOD, w, d, h - 0.07, 0.06);
      box(c, w, 0.07, d, 0, h - 0.035, 0, 0.025);
      box(CREAM, 0.38, 0.26, d - 0.12, w / 2 - 0.25, h - 0.2, 0, 0.02);
      box(METAL, 0.12, 0.02, 0.03, w / 2 - 0.25, h - 0.19, d / 2 - 0.05, 0);
      break;
    case 'single_bed':
    case 'double_bed': {
      legs(DARK_WOOD, w, d, 0.16, 0.07);
      box(WOOD, w, 0.18, d, 0, 0.24, 0, 0.03);
      box(WOOD, w, h, 0.1, 0, h / 2, -d / 2 + 0.05, 0.03);
      box(CREAM, w - 0.08, 0.18, d - 0.16, 0, 0.4, 0.03, 0.06);
      box(c, w - 0.06, 0.16, d * 0.62, 0, 0.43, d * 0.16, 0.06);
      const pillows = item.type === 'double_bed' ? [-w * 0.23, w * 0.23] : [0];
      for (const px of pillows) box(CREAM, 0.42, 0.11, 0.28, px, 0.52, -d / 2 + 0.28, 0.05);
      break;
    }
    case 'nightstand':
      legs(DARK_WOOD, w, d, 0.12, 0.05);
      box(c, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0, 0.025);
      box(CREAM, w - 0.1, 0.16, 0.03, 0, h - 0.18, d / 2, 0.01);
      break;
    case 'wardrobe':
      box(c, w, h, d, 0, h / 2, 0, 0.03);
      for (const s of [-1, 1]) {
        box(CREAM, w / 2 - 0.06, h - 0.14, 0.03, s * (w / 4 - 0.01), h / 2, d / 2, 0.015);
        box(METAL, 0.03, 0.16, 0.04, s * 0.06, h * 0.52, d / 2 + 0.02, 0.01);
      }
      break;
    case 'area_rug':
    case 'runner_rug':
      box(c, w, h, d, 0, h / 2, 0, 0.015);
      box(CREAM, w - 0.18, h + 0.004, d - 0.18, 0, h / 2 + 0.002, 0, 0.01);
      box(c, w - 0.28, h + 0.008, d - 0.28, 0, h / 2 + 0.004, 0, 0.01);
      break;
    case 'counter':
      box(c, w, h - 0.06, d - 0.04, 0, (h - 0.06) / 2, -0.01, 0.02);
      box(WOOD, w, 0.06, d, 0, h - 0.03, 0, 0.02);
      for (const s of [-0.33, 0.33]) box(METAL, 0.14, 0.02, 0.03, s * w, h - 0.18, d / 2, 0);
      break;
    case 'fridge':
      box(c, w, h, d, 0, h / 2, 0, 0.04);
      box(METAL, w - 0.06, 0.02, 0.03, 0, h * 0.62, d / 2, 0);
      box(METAL, 0.03, 0.26, 0.04, w / 2 - 0.1, h * 0.76, d / 2 + 0.02, 0.01);
      box(METAL, 0.03, 0.34, 0.04, w / 2 - 0.1, h * 0.42, d / 2 + 0.02, 0.01);
      break;
    case 'kettle':
      cyl(c, 0.07, 0.095, 0.18, 0, 0.09, 0);
      cyl(METAL, 0.055, 0.065, 0.03, 0, 0.19, 0);
      box(DARK_WOOD, 0.03, 0.12, 0.06, -0.09, 0.11, 0, 0.01);
      cyl(c, 0.016, 0.024, 0.11, 0.08, 0.12, 0, 8).rotation.z = -0.5;
      break;
    case 'mug':
      cyl(c, 0.055, 0.048, h, 0, h / 2, 0);
      cyl('#5a3826', 0.046, 0.046, 0.01, 0, h - 0.015, 0);
      box(c, 0.025, 0.08, 0.04, 0.062, h / 2, 0, 0.01);
      break;
    case 'books':
      box(c, 0.28, 0.055, 0.2, 0, 0.028, 0, 0.01);
      box(CREAM, 0.25, 0.05, 0.18, 0.01, 0.08, 0, 0.01).rotation.y = 0.08;
      box('#d9a441', 0.23, 0.05, 0.17, -0.01, 0.13, 0, 0.01).rotation.y = -0.06;
      break;
    case 'window': {
      // Hollow 4-sided 3D window casing extending through wall depth so you see straight outside
      const ft = 0.085;
      const jambD = 0.21;
      const jambZ = -0.055;
      box(c, w, ft, jambD, 0, h - ft / 2, jambZ, 0.015);
      box(c, w, ft, jambD, 0, ft / 2, jambZ, 0.015);
      box(c, ft, h - ft * 2, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.015);
      box(c, ft, h - ft * 2, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.015);

      // Real transparent glass pane (subtle atmospheric tint & sheen, full 3D visibility through it)
      const skyMat = new MeshStandardMaterial({
        color: '#b8e0f5',
        roughness: 0.08,
        metalness: 0.16,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        emissive: '#ffd296',
        emissiveIntensity: 0.14,
      });
      const glow = new PointLight(0xffb878, 1.5, 5.4, 1.4);
      glow.position.set(0, h * 0.45, 0.72);
      group.add(glow);

      const beamMat = new MeshBasicMaterial({
        color: 0xffc890,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const beam = new Mesh(new PlaneGeometry(w * 1.15, 2.05), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, -item.position[1] + 0.012, 1.12);
      group.add(beam);

      registerLiveWindow(skyMat, glow, beamMat, lighting, true);

      const pane = new Mesh(new PlaneGeometry(w - ft * 1.8, h - ft * 1.8), skyMat);
      pane.position.set(0, h / 2, -0.02);
      pane.userData.sharedMap = true;
      group.add(pane);

      // Mullion dividers & sill
      box(c, 0.045, h - ft * 1.6, 0.045, 0, h / 2, -0.01, 0.01);
      box(c, w - ft * 1.6, 0.045, 0.045, 0, h / 2, -0.01, 0.01);
      box(WOOD, w + 0.08, 0.06, d + 0.06, 0, 0.03, 0.02, 0.02);
      break;
    }
    case 'door': {
      // Hollow outer doorframe extending through wall cutout
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      box(CREAM, w + 0.08, ft, jambD, 0, h - ft / 2, jambZ, 0.014);
      box(CREAM, ft, h, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.014);
      box(CREAM, ft, h, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.014);
      box(DARK_WOOD, w + 0.14, 0.04, d + 0.04, 0, 0.02, 0.02, 0.01);

      // Hinged wooden door leaf
      const leafW = w - ft * 2;
      const leafH = h - ft - 0.03;
      const pivot = new Group();
      pivot.position.set(-w / 2 + ft, 0.03, 0.01);
      group.add(pivot);

      const leafMesh = new Mesh(new RoundedBoxGeometry(leafW, leafH, 0.055, 2, 0.012), mat(c, 0.85));
      leafMesh.position.set(leafW / 2, leafH / 2, 0);
      leafMesh.castShadow = leafMesh.receiveShadow = true;
      pivot.add(leafMesh);
      for (const py of [0.72, 0.3]) {
        const panel = new Mesh(new RoundedBoxGeometry(leafW * 0.64, leafH * 0.3, 0.068, 2, 0.008), mat(DARK_WOOD, 0.85));
        panel.position.set(leafW / 2, leafH * py, 0);
        pivot.add(panel);
      }
      const knob = new Mesh(new SphereGeometry(0.034, 12, 10), mat(BRASS, 0.3));
      knob.position.set(leafW - 0.1, leafH * 0.48, 0.045);
      pivot.add(knob);
      const knobOut = new Mesh(new SphereGeometry(0.034, 12, 10), mat(BRASS, 0.3));
      knobOut.position.set(leafW - 0.1, leafH * 0.48, -0.045);
      pivot.add(knobOut);
      registerDivisionDoor(`item:${item.id}`, 'swing', pivot, h);
      break;
    }
    case 'wall_shelf':
      box(c, w, 0.06, d, 0, h - 0.03, d / 2, 0.02);
      for (const s of [-0.34, 0.34]) box(DARK_WOOD, 0.05, h - 0.05, d * 0.72, s * w, (h - 0.05) / 2, d * 0.36, 0.01);
      break;
    case 'photo_frame': {
      box(c, w, h, d * 0.85, 0, h / 2, d * 0.42, 0.02);
      const backingDepth = 0.02;
      const backingCenter = d * 0.8;
      box(CREAM, w - 0.1, h - 0.1, backingDepth, 0, h / 2, backingCenter, 0);
      const artMat = photoTexture
        ? new MeshStandardMaterial({ map: photoTexture, roughness: 0.7 })
        : mat('#e6b88a', 0.8);
      const art = new Mesh(new PlaneGeometry(w - 0.15, h - 0.15), artMat);
      art.position.set(0, h / 2, backingCenter + backingDepth / 2 + 0.001);
      art.userData.sharedMap = Boolean(photoTexture);
      group.add(art);
      break;
    }
    case 'plant': {
      cyl(c, 0.16, 0.12, 0.28, 0, 0.14, 0);
      const leafGeom = new SphereGeometry(1, 10, 8);
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        const leaf = new Mesh(leafGeom, mat(i % 2 ? LEAF : '#74a358'));
        leaf.scale.set(0.09, 0.24, 0.06);
        leaf.position.set(Math.sin(angle) * 0.11, 0.44 + (i % 3) * 0.07, Math.cos(angle) * 0.11);
        leaf.rotation.set(0.42, angle, 0, 'YXZ');
        leaf.castShadow = true;
        group.add(leaf);
      }
      break;
    }
    case 'floor_lamp':
    case 'table_lamp': {
      const tall = item.type === 'floor_lamp';
      cyl(DARK_WOOD, tall ? 0.16 : 0.09, tall ? 0.18 : 0.11, 0.04, 0, 0.02, 0);
      cyl(METAL, 0.022, 0.026, h - 0.24, 0, (h - 0.24) / 2 + 0.02, 0, 10);
      const shadeMat = item.lampOn
        ? mat(c, 0.6, '#ffb258', 0.9)
        : mat(c, 0.85);
      const shade = new Mesh(
        new CylinderGeometry(tall ? 0.14 : 0.08, tall ? 0.22 : 0.13, tall ? 0.28 : 0.18, 16),
        shadeMat,
      );
      shade.position.set(0, h - (tall ? 0.14 : 0.1), 0);
      shade.castShadow = !item.lampOn;
      group.add(shade);
      if (item.lampOn) {
        const light = new PointLight(0xffb86c, tall ? 2.2 : 1.4, tall ? 5.4 : 3.6, 1.5);
        light.position.set(0, h - (tall ? 0.18 : 0.12), 0);
        group.add(light);
      }
      break;
    }
    case 'bookshelf':
      box(c, w, h, d, 0, h / 2, -d / 2 + 0.02, 0.02);
      for (const s of [-1, 1]) box(c, 0.05, h, d, s * (w / 2 - 0.025), h / 2, 0, 0.015);
      for (const sy of [0.04, 0.42, 0.8, 1.18, h - 0.03]) {
        box(c, w - 0.04, 0.05, d, 0, sy, 0, 0.015);
      }
      box('#497766', 0.18, 0.24, 0.2, -0.22, 0.56, 0.02, 0.01);
      box('#ce6542', 0.15, 0.26, 0.2, 0.18, 0.95, 0.02, 0.01);
      break;
    case 'wall_divider':
      // Baseboard & top cap trim
      box(CREAM, w + 0.01, 0.12, d + 0.015, 0, 0.06, 0, 0.012);
      box(WOOD, w + 0.02, 0.055, d + 0.02, 0, h - 0.0275, 0, 0.015);
      // Main partition panel
      box(c, w - 0.04, h - 0.16, d - 0.015, 0, 0.12 + (h - 0.16) / 2, 0, 0.012);
      // End pilasters for crisp framed silhouette
      for (const s of [-1, 1]) {
        box(DARK_WOOD, 0.045, h - 0.04, d + 0.008, s * (w / 2 - 0.0225), h / 2, 0, 0.01);
      }
      break;
    case 'slat_divider': {
      // Bottom plinth & top rail
      box(DARK_WOOD, w, 0.08, d, 0, 0.04, 0, 0.012);
      box(DARK_WOOD, w, 0.065, d, 0, h - 0.0325, 0, 0.012);
      // Outer stiles
      for (const s of [-1, 1]) {
        box(DARK_WOOD, 0.06, h, d, s * (w / 2 - 0.03), h / 2, 0, 0.01);
      }
      // Vertical architectural slats casting warm shadow stripes
      const slatCount = 11;
      const innerW = w - 0.18;
      for (let i = 0; i < slatCount; i++) {
        const sx = -innerW / 2 + (i / (slatCount - 1)) * innerW;
        box(c, 0.045, h - 0.145, d * 0.68, sx, 0.08 + (h - 0.145) / 2, 0, 0.01);
      }
      break;
    }
    case 'balloon': {
      cyl(CREAM, 0.004, 0.004, h - 0.34, 0, (h - 0.34) / 2, 0, 6);
      const b = new Mesh(new SphereGeometry(0.16, 16, 14), mat(c, 0.35));
      b.scale.set(1, 1.18, 1);
      b.position.set(0, h - 0.19, 0);
      b.castShadow = true;
      group.add(b);
      cyl(c, 0.02, 0.01, 0.04, 0, h - 0.37, 0, 8);
      break;
    }
    case 'open_book':
      box(c, w, 0.02, d, 0, 0.01, 0, 0.008);
      box(CREAM, w * 0.45, 0.03, d * 0.9, -w * 0.23, 0.03, 0, 0.01).rotation.z = 0.08;
      box(CREAM, w * 0.45, 0.03, d * 0.9, w * 0.23, 0.03, 0, 0.01).rotation.z = -0.08;
      break;
    case 'book_row':
      box(c, 0.08, h * 0.95, d, -0.1, h * 0.475, 0, 0.015);
      box('#ce6542', 0.08, h, d * 0.96, 0, h / 2, 0, 0.015);
      box('#d9a441', 0.08, h * 0.88, d * 0.92, 0.1, h * 0.44, 0, 0.015);
      break;
    case 'cardboard_box':
      box(c, w, h, d, 0, h / 2, 0, 0.02);
      box('#e5cda8', w * 0.24, 0.008, d + 0.006, 0, h + 0.002, 0, 0);
      box('#e5cda8', w * 0.24, h * 0.36, 0.008, 0, h * 0.82, d / 2 + 0.003, 0);
      break;
    case 'chalkboard_sign':
      for (const s of [-1, 1]) {
        const leg = box(c, w, h, 0.04, 0, h / 2, s * 0.12, 0.012);
        leg.rotation.x = s * 0.18;
      }
      box('#2f353b', w - 0.1, h * 0.62, 0.03, 0, h * 0.56, 0.14, 0.01).rotation.x = 0.18;
      break;
    case 'crystal_cluster': {
      cyl(DARK_WOOD, 0.14, 0.16, 0.04, 0, 0.02, 0, 14);
      const specs: [number, number, number, number, number, number][] = [
        [0, 0.19, 0, 0.065, 0.3, 0],
        [-0.08, 0.12, 0.04, 0.048, 0.18, 0.24],
        [0.08, 0.13, -0.03, 0.05, 0.2, -0.22],
        [0.03, 0.11, 0.07, 0.04, 0.15, -0.14],
      ];
      for (const [cx, cy, cz, cr, ch, rotZ] of specs) {
        const crystal = cyl(c, cr * 0.55, cr, ch, cx, cy, cz, 6);
        crystal.rotation.z = rotZ;
      }
      break;
    }
    case 'art_easel':
      box(c, 0.04, h, 0.04, -0.16, h / 2, 0.08, 0.01).rotation.z = -0.12;
      box(c, 0.04, h, 0.04, 0.16, h / 2, 0.08, 0.01).rotation.z = 0.12;
      box(c, 0.04, h * 0.94, 0.04, 0, h * 0.46, -0.18, 0.01).rotation.x = 0.28;
      box(c, w * 0.85, 0.04, 0.08, 0, h * 0.42, 0.12, 0.01);
      box(CREAM, w * 0.72, h * 0.4, 0.035, 0, h * 0.65, 0.1, 0.012);
      break;
    case 'bunting_flags': {
      box(DARK_WOOD, w, 0.018, 0.018, 0, h - 0.02, 0.02, 0);
      const flagColors = [c, '#7f6bb3', '#76a78a', '#ce6542', '#d9a441'];
      for (let i = 0; i < 5; i++) {
        const fx = -w * 0.38 + i * (w * 0.19);
        const flag = new Mesh(new CylinderGeometry(0.08, 0.004, 0.18, 3), mat(flagColors[i % flagColors.length]));
        flag.position.set(fx, h - 0.12, 0.03);
        flag.castShadow = true;
        group.add(flag);
      }
      break;
    }
    case 'acoustic_guitar': {
      const lower = new Mesh(new SphereGeometry(0.18, 16, 12), mat(c, 0.65));
      lower.scale.set(1, 1.05, 0.45);
      lower.position.set(0, 0.22, 0);
      lower.castShadow = true;
      group.add(lower);
      const upper = new Mesh(new SphereGeometry(0.13, 14, 10), mat(c, 0.65));
      upper.scale.set(1, 1, 0.44);
      upper.position.set(0, 0.44, 0);
      upper.castShadow = true;
      group.add(upper);
      cyl(DARK_WOOD, 0.055, 0.055, 0.02, 0, 0.36, 0.075, 14).rotation.x = Math.PI / 2;
      box(DARK_WOOD, 0.055, 0.52, 0.035, 0, 0.76, 0, 0.01);
      break;
    }
    case 'standing_mirror':
      box(c, w, h, 0.06, 0, h / 2, 0, 0.025).rotation.x = -0.1;
      box('#d8eef6', w - 0.12, h - 0.14, 0.02, 0, h / 2, 0.035, 0.015).rotation.x = -0.1;
      box(DARK_WOOD, 0.05, h * 0.72, 0.05, 0, h * 0.36, -0.15, 0.01).rotation.x = 0.22;
      break;
    case 'pencil_cup':
      cyl(c, 0.065, 0.055, 0.13, 0, 0.065, 0, 14);
      cyl('#e5a844', 0.012, 0.012, 0.18, -0.02, 0.14, 0, 8).rotation.z = 0.18;
      cyl('#e88fa3', 0.012, 0.012, 0.18, 0.022, 0.14, 0.01, 8).rotation.z = -0.16;
      break;
    case 'desk_tray':
      for (const ty of [0.03, 0.11, 0.19]) {
        box(c, w, 0.04, d, 0, ty, 0, 0.01);
        box(CREAM, w - 0.06, 0.018, d - 0.06, 0, ty + 0.024, 0, 0.004);
      }
      break;
    case 'folded_blanket':
      box(c, w, h * 0.46, d, 0, h * 0.24, 0, 0.035);
      box(c, w * 0.96, h * 0.46, d * 0.95, 0, h * 0.7, 0, 0.035);
      break;
    case 'bear_plush': {
      // Plump sitting teddy bear body + cream belly patch
      const torso = new Mesh(new SphereGeometry(0.115, 16, 14), mat(c, 0.92));
      torso.scale.set(1.02, 0.98, 0.92);
      torso.position.set(0, 0.105, -0.01);
      torso.castShadow = true;
      group.add(torso);
      const belly = new Mesh(new SphereGeometry(0.078, 12, 10), mat(CREAM, 0.92));
      belly.scale.set(0.95, 0.95, 0.55);
      belly.position.set(0, 0.102, 0.068);
      group.add(belly);

      // Cute round head
      const head = new Mesh(new SphereGeometry(0.1, 16, 14), mat(c, 0.92));
      head.scale.set(1.08, 0.96, 0.96);
      head.position.set(0, 0.245, 0.01);
      head.castShadow = true;
      group.add(head);

      // Snout & button nose
      const snout = new Mesh(new SphereGeometry(0.044, 12, 10), mat(CREAM, 0.9));
      snout.scale.set(1.18, 0.82, 0.78);
      snout.position.set(0, 0.222, 0.095);
      group.add(snout);
      const nose = new Mesh(new SphereGeometry(0.016, 10, 8), mat('#2b201a', 0.25));
      nose.scale.set(1.2, 0.85, 0.7);
      nose.position.set(0, 0.236, 0.126);
      group.add(nose);

      // Ears, glossy eyes with catchlights, stubby arms & seated feet
      for (const s of [-1, 1]) {
        const ear = new Mesh(new SphereGeometry(0.042, 12, 10), mat(c, 0.92));
        ear.position.set(s * 0.088, 0.325, 0);
        group.add(ear);
        const innerEar = new Mesh(new SphereGeometry(0.024, 10, 8), mat(CREAM, 0.92));
        innerEar.position.set(s * 0.088, 0.325, 0.024);
        group.add(innerEar);

        const eye = new Mesh(new SphereGeometry(0.014, 10, 8), mat('#1f1916', 0.15));
        eye.position.set(s * 0.042, 0.262, 0.092);
        group.add(eye);
        const glint = new Mesh(new SphereGeometry(0.005, 6, 6), mat('#ffffff', 0.1));
        glint.position.set(s * 0.046, 0.267, 0.104);
        group.add(glint);

        const arm = new Mesh(new SphereGeometry(0.042, 10, 8), mat(c, 0.92));
        arm.scale.set(0.85, 0.75, 1.35);
        arm.position.set(s * 0.112, 0.135, 0.035);
        arm.rotation.y = s * 0.32;
        group.add(arm);

        const foot = new Mesh(new SphereGeometry(0.046, 12, 10), mat(c, 0.92));
        foot.scale.set(0.88, 0.78, 1.3);
        foot.position.set(s * 0.072, 0.042, 0.082);
        group.add(foot);
        const pad = new Mesh(new SphereGeometry(0.026, 8, 8), mat(CREAM, 0.92));
        pad.scale.set(0.85, 0.85, 0.35);
        pad.position.set(s * 0.072, 0.042, 0.132);
        group.add(pad);
      }
      break;
    }
    case 'cat_plush': {
      // Plump chubby sitting cat plush body + head
      const torso = new Mesh(new SphereGeometry(0.118, 16, 14), mat(c, 0.92));
      torso.scale.set(1.04, 0.92, 0.98);
      torso.position.set(0, 0.102, -0.01);
      torso.castShadow = true;
      group.add(torso);

      const head = new Mesh(new SphereGeometry(0.098, 16, 14), mat(c, 0.92));
      head.scale.set(1.12, 0.94, 0.94);
      head.position.set(0, 0.228, 0.015);
      head.castShadow = true;
      group.add(head);

      // Cute pink nose & cheek puffs
      const nose = new Mesh(new SphereGeometry(0.013, 8, 8), mat('#f29ca8', 0.45));
      nose.scale.set(1.2, 0.8, 0.7);
      nose.position.set(0, 0.214, 0.105);
      group.add(nose);

      // Pointed ears with pink inner pads, golden-ringed dark eyes with catchlights, front paws
      for (const s of [-1, 1]) {
        const ear = new Mesh(new CylinderGeometry(0.005, 0.044, 0.082, 4), mat(c, 0.92));
        ear.position.set(s * 0.072, 0.315, 0.01);
        ear.rotation.z = -s * 0.24;
        ear.rotation.y = Math.PI / 4;
        group.add(ear);
        const innerEar = new Mesh(new CylinderGeometry(0.003, 0.026, 0.052, 4), mat('#f2a5b2', 0.85));
        innerEar.position.set(s * 0.072, 0.31, 0.028);
        innerEar.rotation.z = -s * 0.24;
        innerEar.rotation.y = Math.PI / 4;
        group.add(innerEar);

        const iris = new Mesh(new SphereGeometry(0.02, 10, 8), mat('#ffd97d', 0.25));
        iris.scale.set(1, 1, 0.55);
        iris.position.set(s * 0.046, 0.236, 0.096);
        group.add(iris);
        const pupil = new Mesh(new SphereGeometry(0.013, 8, 8), mat('#1c1924', 0.15));
        pupil.scale.set(0.85, 1.05, 0.55);
        pupil.position.set(s * 0.046, 0.236, 0.103);
        group.add(pupil);
        const glint = new Mesh(new SphereGeometry(0.0045, 6, 6), mat('#ffffff', 0.1));
        glint.position.set(s * 0.051, 0.242, 0.109);
        group.add(glint);

        const paw = new Mesh(new SphereGeometry(0.036, 10, 8), mat(c, 0.92));
        paw.scale.set(0.95, 0.72, 1.25);
        paw.position.set(s * 0.055, 0.034, 0.092);
        group.add(paw);
      }

      // Curled plush tail wrapping neatly around the side
      const tail = new Mesh(new CylinderGeometry(0.022, 0.028, 0.16, 10), mat(c, 0.92));
      tail.position.set(0.115, 0.055, -0.045);
      tail.rotation.set(0.4, 0.3, -1.25);
      group.add(tail);
      break;
    }
    case 'mushroom_plush': {
      cyl('#e8cbb3', 0.075, 0.09, 0.14, 0, 0.07, 0, 14);
      const cap = new Mesh(new SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), mat(c, 0.85));
      cap.position.set(0, 0.13, 0);
      cap.castShadow = true;
      group.add(cap);
      for (const [sx, sy, sz] of [[-0.07, 0.23, 0.08], [0.08, 0.22, 0.06], [0, 0.26, -0.07]] as const) {
        const spot = new Mesh(new SphereGeometry(0.028, 8, 8), mat(CREAM, 0.85));
        spot.position.set(sx, sy, sz);
        group.add(spot);
      }
      break;
    }
    case 'slippers':
      for (const s of [-1, 1]) {
        box(CREAM, 0.11, 0.03, d, s * 0.09, 0.015, 0, 0.012);
        box(c, 0.11, 0.075, d * 0.65, s * 0.09, 0.06, 0.03, 0.032);
      }
      break;
    case 'storage_bin':
      box('#e4e8ee', w - 0.04, h - 0.05, d - 0.04, 0, (h - 0.05) / 2, 0, 0.025);
      box(c, w, 0.06, d, 0, h - 0.03, 0, 0.02);
      break;
    case 'skateboard':
      box(c, w, 0.03, d, 0, 0.095, 0, 0.015);
      for (const sx of [-w * 0.28, w * 0.28]) {
        box(METAL, 0.05, 0.04, d * 0.72, sx, 0.06, 0, 0.01);
        for (const sz of [-d * 0.36, d * 0.36]) {
          cyl('#343942', 0.035, 0.035, 0.028, sx, 0.035, sz, 12).rotation.x = Math.PI / 2;
        }
      }
      break;
    case 'toy_train':
      box(DARK_WOOD, w * 0.42, 0.15, d * 0.78, -w * 0.2, 0.125, 0, 0.02);
      box(c, w * 0.44, 0.1, d * 0.72, w * 0.18, 0.1, 0, 0.02);
      cyl(DARK_WOOD, 0.028, 0.024, 0.08, w * 0.26, 0.18, 0, 10);
      for (const sx of [-w * 0.24, 0.02, w * 0.26]) {
        for (const sz of [-d * 0.42, d * 0.42]) {
          cyl('#d15a4a', 0.045, 0.045, 0.024, sx, 0.045, sz, 12).rotation.x = Math.PI / 2;
        }
      }
      break;
    // ── Bathroom ────────────────────────────────────────────────────────
    case 'bathtub':
      box(c, w, 0.1, d, 0, 0.05, 0, 0.04);
      box(c, w, h - 0.1, 0.09, 0, h / 2 + 0.05, -d / 2 + 0.045, 0.03);
      box(c, w, h - 0.1, 0.09, 0, h / 2 + 0.05, d / 2 - 0.045, 0.03);
      box(c, 0.09, h - 0.1, d - 0.14, -w / 2 + 0.045, h / 2 + 0.05, 0, 0.03);
      box(c, 0.09, h - 0.1, d - 0.14, w / 2 - 0.045, h / 2 + 0.05, 0, 0.03);
      box('#b9e1f0', w - 0.2, 0.03, d - 0.2, 0, h * 0.62, 0, 0.01);
      cyl(METAL, 0.022, 0.026, 0.16, -w / 2 + 0.08, h + 0.05, 0, 10);
      box(METAL, 0.12, 0.024, 0.03, -w / 2 + 0.13, h + 0.12, 0, 0.01);
      break;
    case 'clawfoot_tub':
      box(c, w - 0.06, 0.09, d - 0.06, 0, 0.14, 0, 0.04);
      box(c, w - 0.04, h - 0.18, 0.08, 0, 0.18 + (h - 0.18) / 2, -d / 2 + 0.05, 0.03);
      box(c, w - 0.04, h - 0.18, 0.08, 0, 0.18 + (h - 0.18) / 2, d / 2 - 0.05, 0.03);
      box(c, 0.08, h - 0.18, d - 0.14, -w / 2 + 0.05, 0.18 + (h - 0.18) / 2, 0, 0.03);
      box(c, 0.08, h - 0.18, d - 0.14, w / 2 - 0.05, 0.18 + (h - 0.18) / 2, 0, 0.03);
      box('#b9e1f0', w - 0.22, 0.03, d - 0.22, 0, h * 0.66, 0, 0.01);
      for (const [fx, fz] of [[-w * 0.34, -d * 0.3], [w * 0.34, -d * 0.3], [-w * 0.34, d * 0.3], [w * 0.34, d * 0.3]] as const) {
        cyl(METAL, 0.03, 0.045, 0.12, fx, 0.06, fz, 10);
      }
      cyl(METAL, 0.02, 0.024, 0.18, -w / 2 + 0.08, h + 0.06, 0, 10);
      break;
    case 'shower_stall': {
      box('#eef3f8', w, 0.1, d, 0, 0.05, 0, 0.02);
      const glassMat = new MeshStandardMaterial({ color: c, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.34 });
      const backG = new Mesh(new BoxGeometry(w - 0.08, h - 0.16, 0.02), glassMat);
      backG.position.set(0, h / 2 + 0.04, -d / 2 + 0.04);
      group.add(backG);
      const sideG = new Mesh(new BoxGeometry(0.02, h - 0.16, d - 0.08), glassMat);
      sideG.position.set(-w / 2 + 0.04, h / 2 + 0.04, 0);
      group.add(sideG);
      const frontG = new Mesh(new BoxGeometry(w * 0.56, h - 0.16, 0.02), glassMat);
      frontG.position.set(-w * 0.18, h / 2 + 0.04, d / 2 - 0.04);
      group.add(frontG);
      for (const [px, pz] of [[-w / 2 + 0.03, -d / 2 + 0.03], [w / 2 - 0.03, -d / 2 + 0.03], [-w / 2 + 0.03, d / 2 - 0.03], [w / 2 - 0.03, d / 2 - 0.03]] as const) {
        box(METAL, 0.035, h - 0.1, 0.035, px, h / 2 + 0.05, pz, 0.008);
      }
      box(METAL, w, 0.035, 0.035, 0, h - 0.02, -d / 2 + 0.03, 0.008);
      box(METAL, w, 0.035, 0.035, 0, h - 0.02, d / 2 - 0.03, 0.008);
      cyl(METAL, 0.018, 0.018, 1.32, 0, 1.24, -d / 2 + 0.1, 10);
      cyl(METAL, 0.085, 0.025, 0.04, 0, 1.88, -d / 2 + 0.24, 14);
      break;
    }
    case 'bath_caddy':
      box(c, w, 0.032, d, 0, 0.04, 0, 0.01);
      box(DARK_WOOD, 0.03, 0.04, d * 0.86, -w * 0.32, 0.02, 0, 0.008);
      box(DARK_WOOD, 0.03, 0.04, d * 0.86, w * 0.32, 0.02, 0, 0.008);
      break;
    case 'bath_rack':
      for (const [lx, lz] of [[-w / 2 + 0.025, -d / 2 + 0.025], [w / 2 - 0.025, -d / 2 + 0.025], [-w / 2 + 0.025, d / 2 - 0.025], [w / 2 - 0.025, d / 2 - 0.025]] as const) {
        box(c, 0.04, h, 0.04, lx, h / 2, lz, 0.01);
      }
      for (const sy of [0.16, 0.68, h - 0.03]) {
        box(c, w - 0.02, 0.035, d - 0.02, 0, sy, 0, 0.01);
      }
      break;
    case 'towel_bar':
      box(WOOD, 0.04, 0.04, 0.09, -w / 2 + 0.05, 0.16, 0.045, 0.01);
      box(WOOD, 0.04, 0.04, 0.09, w / 2 - 0.05, 0.16, 0.045, 0.01);
      cyl(WOOD, 0.018, 0.018, w, 0, 0.16, 0.085, 10).rotation.z = Math.PI / 2;
      box(c, w * 0.62, 0.38, 0.045, 0, -0.02, 0.095, 0.018);
      break;
    case 'toilet':
      box('#f3f5f8', w * 0.86, 0.42, 0.2, 0, 0.61, -d / 2 + 0.11, 0.025);
      cyl('#f3f5f8', 0.15, 0.12, 0.34, 0, 0.17, 0.04, 16);
      cyl('#f3f5f8', 0.21, 0.16, 0.14, 0, 0.37, 0.08, 16);
      cyl(c, 0.21, 0.21, 0.035, 0, 0.45, 0.08, 16);
      cyl(METAL, 0.022, 0.022, 0.02, 0, 0.825, -d / 2 + 0.11, 10);
      break;
    case 'toilet_brush':
      cyl(c, 0.075, 0.068, 0.18, 0, 0.09, 0, 14);
      cyl(METAL, 0.014, 0.014, 0.32, 0, 0.28, 0, 10);
      cyl('#5b6374', 0.022, 0.018, 0.08, 0, 0.4, 0, 10);
      break;
    case 'toilet_paper':
      box(c, 0.03, 0.03, 0.08, -0.09, 0, 0.04, 0.008);
      cyl(c, 0.014, 0.014, 0.18, 0, 0, 0.075, 10).rotation.z = Math.PI / 2;
      cyl('#fffcf6', 0.058, 0.058, 0.12, 0, 0, 0.075, 16).rotation.z = Math.PI / 2;
      box('#fffcf6', 0.11, 0.12, 0.008, 0, -0.06, 0.125, 0.003);
      break;
    case 'bathroom_vanity':
      box(c, w, h - 0.12, d, 0, (h - 0.12) / 2, 0, 0.025);
      box('#f3f5f8', w + 0.02, 0.12, d + 0.02, 0, h - 0.06, 0, 0.025);
      box('#d8e2ec', w * 0.56, 0.02, d * 0.58, 0, h - 0.002, 0.02, 0.01);
      cyl(METAL, 0.016, 0.02, 0.12, 0, h + 0.05, -d * 0.34, 10);
      box(METAL, 0.026, 0.02, 0.09, 0, h + 0.1, -d * 0.28, 0.008);
      box(DARK_WOOD, 0.08, 0.024, 0.025, 0, h * 0.56, d / 2 + 0.012, 0.008);
      break;
    case 'pedestal_sink':
      cyl(c, 0.095, 0.12, h - 0.14, 0, (h - 0.14) / 2, -0.02, 16);
      box(c, w, 0.15, d, 0, h - 0.075, 0, 0.04);
      box('#d8e2ec', w * 0.72, 0.02, d * 0.62, 0, h - 0.002, 0.02, 0.01);
      cyl(METAL, 0.015, 0.018, 0.11, 0, h + 0.05, -d * 0.32, 10);
      break;
    case 'hairdryer':
      cyl(c, 0.048, 0.055, 0.18, 0, 0.16, 0, 14).rotation.z = Math.PI / 2;
      cyl('#e8ecf2', 0.036, 0.044, 0.05, -0.1, 0.16, 0, 12).rotation.z = Math.PI / 2;
      box(c, 0.045, 0.13, 0.04, 0.04, 0.065, 0, 0.014);
      break;
    case 'vanity_mirror':
      cyl(c, 0.065, 0.07, 0.02, 0, 0.01, 0, 14);
      cyl(c, 0.014, 0.016, 0.14, 0, 0.08, 0, 10);
      cyl(c, 0.105, 0.105, 0.022, 0, 0.22, 0, 20).rotation.x = Math.PI / 2;
      cyl('#d8edf5', 0.09, 0.09, 0.025, 0, 0.22, 0.002, 20).rotation.x = Math.PI / 2;
      break;
    case 'makeup_palette': {
      box(c, w, 0.032, d, 0, 0.016, 0, 0.01);
      for (const [px, col] of [[-0.06, '#e58ca8'], [0, '#b584d6'], [0.06, '#e5a87a']] as const) {
        box(col, 0.048, 0.012, 0.08, px, 0.036, 0.01, 0.004);
      }
      const lid = box(c, w, 0.02, d, 0, 0.08, -d * 0.42, 0.008);
      lid.rotation.x = -1.15;
      break;
    }
    case 'lipstick':
      cyl('#3e394d', 0.024, 0.024, 0.09, 0, 0.045, 0, 12);
      cyl('#c9ced6', 0.02, 0.02, 0.04, 0, 0.105, 0, 12);
      cyl(c, 0.016, 0.018, 0.05, 0, 0.145, 0, 12);
      break;
    case 'soap_dispenser':
      cyl(c, 0.052, 0.055, 0.16, 0, 0.08, 0, 14);
      cyl(METAL, 0.014, 0.018, 0.06, 0, 0.185, 0, 10);
      box(METAL, 0.06, 0.018, 0.02, 0.024, 0.215, 0, 0.006);
      break;
    case 'rubber_duck': {
      const body = new Mesh(new SphereGeometry(0.075, 14, 12), mat(c, 0.35));
      body.scale.set(1.15, 0.85, 1.0);
      body.position.set(0, 0.065, 0);
      body.castShadow = true;
      group.add(body);
      const head = new Mesh(new SphereGeometry(0.05, 14, 12), mat(c, 0.35));
      head.position.set(0.045, 0.135, 0);
      group.add(head);
      box('#e57c3b', 0.045, 0.022, 0.036, 0.095, 0.125, 0, 0.008);
      break;
    }
    case 'toothbrush_cup':
      cyl(c, 0.052, 0.044, 0.13, 0, 0.065, 0, 14);
      for (const [bx, col, rz] of [[-0.02, '#e57a9a', 0.16], [0.02, '#6bb8b2', -0.14]] as const) {
        const handle = cyl(col, 0.009, 0.009, 0.19, bx, 0.13, 0, 8);
        handle.rotation.z = rz;
        box(CREAM, 0.022, 0.032, 0.016, bx * 1.6, 0.22, 0, 0.006);
      }
      break;
    // ── Beds & Bedding ──────────────────────────────────────────────────
    case 'bunk_bed':
      for (const [px, pz] of [[-w / 2 + 0.04, -d / 2 + 0.04], [w / 2 - 0.04, -d / 2 + 0.04], [-w / 2 + 0.04, d / 2 - 0.04], [w / 2 - 0.04, d / 2 - 0.04]] as const) {
        box(c, 0.07, h, 0.07, px, h / 2, pz, 0.015);
      }
      for (const by of [0.3, 1.24]) {
        box(c, w, 0.08, d, 0, by, 0, 0.02);
        box(CREAM, w - 0.1, 0.16, d - 0.12, 0, by + 0.12, 0, 0.035);
        box('#fffcf6', w * 0.62, 0.08, 0.34, 0, by + 0.23, -d / 2 + 0.28, 0.03);
      }
      box(c, w, 0.22, 0.05, 0, 1.56, -d / 2 + 0.04, 0.012);
      box(c, 0.05, 0.22, d, -w / 2 + 0.04, 1.56, 0, 0.012);
      box(c, 0.05, 0.22, d * 0.66, w / 2 - 0.04, 1.56, -d * 0.14, 0.012);
      for (const ry of [0.42, 0.72, 1.02, 1.32]) {
        box(DARK_WOOD, 0.035, 0.035, 0.36, w / 2 - 0.01, ry, d * 0.32, 0.008);
      }
      break;
    case 'loft_bed':
      for (const [px, pz] of [[-w / 2 + 0.045, -d / 2 + 0.045], [w / 2 - 0.045, -d / 2 + 0.045], [-w / 2 + 0.045, d / 2 - 0.045], [w / 2 - 0.045, d / 2 - 0.045]] as const) {
        box(c, 0.075, h, 0.075, px, h / 2, pz, 0.015);
      }
      box(c, w, 0.1, d, 0, 1.32, 0, 0.02);
      box(CREAM, w - 0.1, 0.17, d - 0.12, 0, 1.45, 0, 0.035);
      box('#fffcf6', w * 0.62, 0.08, 0.34, 0, 1.56, -d / 2 + 0.28, 0.03);
      box(c, w, 0.22, 0.05, 0, 1.66, -d / 2 + 0.04, 0.012);
      box(c, 0.05, 0.22, d, -w / 2 + 0.04, 1.66, 0, 0.012);
      box(c, 0.05, 0.22, d * 0.66, w / 2 - 0.04, 1.66, -d * 0.14, 0.012);
      break;
    case 'floor_mattress':
      box(WOOD, w, 0.06, d, 0, 0.03, 0, 0.02);
      box(c, w - 0.04, 0.16, d - 0.04, 0, 0.14, 0, 0.045);
      box('#fffcf6', w * 0.38, 0.08, 0.34, -w * 0.22, 0.24, -d / 2 + 0.28, 0.035);
      box('#fffcf6', w * 0.38, 0.08, 0.34, w * 0.22, 0.24, -d / 2 + 0.28, 0.035);
      break;
    case 'bed_headboard':
      box(WOOD, w, h * 0.32, d, 0, h * 0.16, 0, 0.02);
      box(c, w, h * 0.68, d * 0.92, 0, h * 0.66, 0, 0.04);
      break;
    case 'bed_throw':
      box(c, w, 0.06, d, 0, h - 0.03, 0, 0.025);
      box(c, 0.07, h, d, -w / 2 + 0.035, h / 2, 0, 0.025);
      box(c, 0.07, h, d, w / 2 - 0.035, h / 2, 0, 0.025);
      box('#7f6bb3', w + 0.01, 0.065, d * 0.28, 0, h - 0.028, -d * 0.26, 0.02);
      break;
    case 'hammock': {
      for (const sx of [-w * 0.44, w * 0.44]) {
        const post = cyl(DARK_WOOD, 0.035, 0.04, 1.02, sx, 0.46, 0, 10);
        post.rotation.z = sx < 0 ? 0.28 : -0.28;
        box(DARK_WOOD, 0.12, 0.05, d * 0.78, sx * 0.88, 0.025, 0, 0.015);
      }
      box(DARK_WOOD, w * 0.82, 0.05, 0.07, 0, 0.035, 0, 0.015);
      box(c, w * 0.66, 0.06, d * 0.72, 0, 0.42, 0, 0.03);
      for (const sx of [-1, 1]) {
        const sling = box(c, w * 0.22, 0.045, d * 0.56, sx * w * 0.34, 0.62, 0, 0.02);
        sling.rotation.z = sx * 0.58;
      }
      break;
    }
    case 'throw_pillow':
      box(c, w, h, d, 0, h / 2, 0, 0.085);
      break;
    case 'bolster_pillow':
      cyl(c, h / 2, h / 2, w - 0.06, 0, h / 2, 0, 16).rotation.z = Math.PI / 2;
      for (const sx of [-(w - 0.06) / 2, (w - 0.06) / 2]) {
        const cap = new Mesh(new SphereGeometry(h / 2, 12, 10), mat(c, 0.85));
        cap.position.set(sx, h / 2, 0);
        group.add(cap);
      }
      break;
    // ── Cabinets ────────────────────────────────────────────────────────
    case 'arched_bookcase':
      box(c, w, h - 0.32, d, 0, (h - 0.32) / 2, 0, 0.02);
      cyl(c, w / 2, w / 2, d, 0, h - w / 2, 0, 20).rotation.x = Math.PI / 2;
      box('#d8e6e2', w - 0.12, h - 0.66, 0.03, 0, h * 0.52, -d / 2 + 0.05, 0.01);
      for (const sy of [0.46, 0.86, 1.26, 1.62]) {
        box(c, w - 0.06, 0.035, d - 0.04, 0, sy, 0.01, 0.01);
      }
      box(CREAM, w - 0.14, 0.26, 0.03, 0, 0.22, d / 2 - 0.01, 0.01);
      break;
    case 'sideboard':
      box(WOOD, w, 0.06, d, 0, h - 0.03, 0, 0.015);
      box(c, w - 0.04, h - 0.18, d - 0.04, 0, 0.12 + (h - 0.18) / 2, 0, 0.02);
      for (const [lx, lz] of [[-w / 2 + 0.08, -d / 2 + 0.08], [w / 2 - 0.08, -d / 2 + 0.08], [-w / 2 + 0.08, d / 2 - 0.08], [w / 2 - 0.08, d / 2 - 0.08]] as const) {
        box(DARK_WOOD, 0.05, 0.14, 0.05, lx, 0.07, lz, 0.01);
      }
      box(DARK_WOOD, 0.02, h - 0.24, 0.02, 0, 0.12 + (h - 0.18) / 2, d / 2 - 0.01, 0.005);
      for (const sx of [-0.08, 0.08]) {
        cyl(METAL, 0.018, 0.018, 0.03, sx, h * 0.56, d / 2, 10).rotation.x = Math.PI / 2;
      }
      break;
    case 'tall_cabinet':
      box(WOOD, w, h, d, 0, h / 2, 0, 0.02);
      box(c, w - 0.1, h - 0.16, 0.03, 0, h / 2, d / 2 - 0.005, 0.012);
      cyl(METAL, 0.018, 0.018, 0.03, -w * 0.26, h * 0.52, d / 2 + 0.015, 10).rotation.x = Math.PI / 2;
      break;
    case 'mirror_wardrobe':
      box(c, w, h, d, 0, h / 2, 0, 0.025);
      for (const sx of [-w * 0.23, w * 0.23]) {
        box('#d8edf5', w * 0.4, h - 0.24, 0.025, sx, h * 0.52, d / 2 - 0.005, 0.01);
        cyl(METAL, 0.016, 0.016, 0.03, sx > 0 ? 0.06 : -0.06, h * 0.5, d / 2 + 0.015, 10).rotation.x = Math.PI / 2;
      }
      break;
    case 'chest_drawers':
      box(c, w, h - 0.06, d, 0, 0.06 + (h - 0.06) / 2, 0, 0.02);
      for (let i = 0; i < 4; i++) {
        const dy = 0.18 + i * 0.22;
        box('#eef1f5', w - 0.08, 0.18, 0.025, 0, dy, d / 2 - 0.005, 0.01);
        box(METAL, 0.14, 0.02, 0.025, 0, dy, d / 2 + 0.012, 0.006);
      }
      break;
    case 'rolling_drawers':
      box(c, w, h - 0.08, d, 0, 0.08 + (h - 0.08) / 2, 0, 0.025);
      for (const dy of [0.2, 0.36, 0.52]) {
        box('#f6f8fa', w - 0.08, 0.13, 0.02, 0, dy, d / 2 - 0.005, 0.008);
        box(METAL, 0.12, 0.018, 0.02, 0, dy + 0.02, d / 2 + 0.01, 0.005);
      }
      for (const [cx, cz] of [[-w * 0.34, -d * 0.34], [w * 0.34, -d * 0.34], [-w * 0.34, d * 0.34], [w * 0.34, d * 0.34]] as const) {
        cyl('#3a404a', 0.035, 0.035, 0.04, cx, 0.035, cz, 10).rotation.z = Math.PI / 2;
      }
      break;
    case 'cube_shelf':
      box(c, w, 0.05, d, 0, 0.025, 0, 0.01);
      box(c, w, 0.05, d, 0, h - 0.025, 0, 0.01);
      for (const sx of [-w / 2 + 0.025, -w / 6, w / 6, w / 2 - 0.025]) {
        box(c, 0.045, h, d, sx, h / 2, 0, 0.01);
      }
      for (const sy of [h * 0.34, h * 0.67]) {
        box(WOOD, w - 0.04, 0.035, d - 0.02, 0, sy, 0, 0.008);
      }
      box(c, w - 0.06, h * 0.3, 0.025, 0, h * 0.17, d / 2 - 0.01, 0.008);
      break;
    case 'display_case': {
      box(c, w, h * 0.44, d, 0, h * 0.22, 0, 0.025);
      const glassMat = new MeshStandardMaterial({ color: '#d8edf5', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.38 });
      const topG = new Mesh(new BoxGeometry(w - 0.06, h * 0.52, d - 0.08), glassMat);
      topG.position.set(0, h * 0.7, -0.02);
      group.add(topG);
      box(WOOD, w - 0.1, 0.03, d * 0.62, 0, h * 0.68, -0.02, 0.01);
      box(WOOD, w, 0.045, d * 0.38, 0, h - 0.022, -d * 0.28, 0.01);
      break;
    }
    case 'console_table':
      box(c, w, 0.2, d, 0, h - 0.1, 0, 0.02);
      for (const sx of [-w * 0.24, w * 0.24]) {
        box(CREAM, w * 0.42, 0.13, 0.025, sx, h - 0.1, d / 2 - 0.005, 0.008);
        box(DARK_WOOD, 0.08, 0.018, 0.02, sx, h - 0.1, d / 2 + 0.01, 0.005);
      }
      for (const [lx, lz] of [[-w / 2 + 0.08, -d / 2 + 0.07], [w / 2 - 0.08, -d / 2 + 0.07], [-w / 2 + 0.08, d / 2 - 0.07], [w / 2 - 0.08, d / 2 - 0.07]] as const) {
        cyl(DARK_WOOD, 0.022, 0.016, h - 0.18, lx, (h - 0.18) / 2, lz, 10);
      }
      break;
    case 'tv_stand':
      box(c, w, h - 0.14, d, 0, 0.14 + (h - 0.14) / 2, 0, 0.05);
      box('#dde2ea', w * 0.44, h - 0.24, 0.03, 0, 0.14 + (h - 0.14) / 2, d / 2 - 0.005, 0.012);
      for (const [lx, lz] of [[-w * 0.38, -d * 0.34], [w * 0.38, -d * 0.34], [-w * 0.38, d * 0.34], [w * 0.38, d * 0.34]] as const) {
        cyl(DARK_WOOD, 0.022, 0.016, 0.15, lx, 0.075, lz, 10);
      }
      break;
    case 'metal_nightstand':
      box(c, w, 0.24, d, 0, h - 0.12, 0, 0.02);
      box(CREAM, w - 0.1, 0.15, 0.025, 0, h - 0.12, d / 2 - 0.005, 0.008);
      for (const sx of [-w / 2 + 0.02, w / 2 - 0.02]) {
        box(METAL, 0.028, h - 0.02, 0.028, sx, (h - 0.02) / 2, -d / 2 + 0.02, 0.006);
        box(METAL, 0.028, h - 0.02, 0.028, sx, (h - 0.02) / 2, d / 2 - 0.02, 0.006);
        box(METAL, 0.028, 0.028, d, sx, 0.014, 0, 0.006);
      }
      break;
    case 'clothing_rack':
      for (const sx of [-w / 2 + 0.04, w / 2 - 0.04]) {
        cyl(c, 0.018, 0.018, h, sx, h / 2, 0, 10);
        box(c, 0.036, 0.03, d, sx, 0.015, 0, 0.008);
      }
      cyl(c, 0.018, 0.018, w - 0.04, 0, h - 0.02, 0, 10).rotation.z = Math.PI / 2;
      box(c, w - 0.06, 0.028, 0.03, 0, 0.06, 0, 0.008);
      break;
    // ── Rugs ────────────────────────────────────────────────────────────
    case 'heart_rug':
      cyl(c, w * 0.28, w * 0.28, 0.024, -w * 0.19, 0.012, -d * 0.14, 18);
      cyl(c, w * 0.28, w * 0.28, 0.024, w * 0.19, 0.012, -d * 0.14, 18);
      box(c, w * 0.56, 0.024, d * 0.56, 0, 0.012, d * 0.08, 0.01).rotation.y = Math.PI / 4;
      break;
    case 'cloud_rug':
      for (const [cx, cz, r] of [[-0.42, 0.08, 0.36], [0, -0.1, 0.44], [0.42, 0.06, 0.36], [-0.16, 0.18, 0.34], [0.22, 0.16, 0.34]] as const) {
        cyl(c, r, r, 0.024, cx, 0.012, cz, 16);
      }
      break;
    case 'paw_rug':
      cyl(c, 0.38, 0.38, 0.024, 0, 0.012, 0.18, 18);
      for (const [tx, tz] of [[-0.38, -0.18], [-0.14, -0.34], [0.14, -0.34], [0.38, -0.18]] as const) {
        cyl(c, 0.16, 0.16, 0.024, tx, 0.012, tz, 14);
      }
      break;
    case 'plaid_rug':
      box(c, w, 0.022, d, 0, 0.011, 0, 0.01);
      for (const sx of [-w * 0.32, 0, w * 0.32]) box(CREAM, 0.08, 0.026, d - 0.08, sx, 0.013, 0, 0.005);
      for (const sz of [-d * 0.26, d * 0.26]) box(CREAM, w - 0.08, 0.026, 0.08, 0, 0.013, sz, 0.005);
      break;
    case 'puzzle_mat':
      box('#76a78a', w / 2 - 0.01, 0.026, d / 2 - 0.01, -w / 4, 0.013, -d / 4, 0.01);
      box('#ebc13b', w / 2 - 0.01, 0.026, d / 2 - 0.01, w / 4, 0.013, -d / 4, 0.01);
      box(c, w / 2 - 0.01, 0.026, d / 2 - 0.01, -w / 4, 0.013, d / 4, 0.01);
      box('#d95b5b', w / 2 - 0.01, 0.026, d / 2 - 0.01, w / 4, 0.013, d / 4, 0.01);
      break;
    case 'striped_rug':
      box(c, w, 0.022, d, 0, 0.011, 0, 0.01);
      for (const sx of [-w * 0.3, 0, w * 0.3]) {
        box('#a8c2f0', w * 0.14, 0.026, d - 0.04, sx, 0.013, 0, 0.005);
      }
      break;
    case 'daisy_rug':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        cyl(c, 0.28, 0.28, 0.022, Math.cos(a) * 0.36, 0.011, Math.sin(a) * 0.36, 14);
      }
      cyl('#ebc13b', 0.26, 0.26, 0.028, 0, 0.014, 0, 18);
      break;
    case 'round_rug':
      cyl(c, w / 2, w / 2, 0.022, 0, 0.011, 0, 28);
      cyl('#9cb4e8', w * 0.34, w * 0.34, 0.026, 0, 0.013, 0, 24);
      break;
    case 'moon_rug':
      for (let i = 0; i < 7; i++) {
        const t = -1.15 + (i / 6) * 2.3;
        const r = 0.14 + (1 - Math.abs(t) / 1.3) * 0.14;
        cyl(c, r, r, 0.024, Math.sin(t) * 0.56, 0.012, -Math.cos(t) * 0.38 + 0.18, 14);
      }
      break;
    case 'checker_rug':
      for (let ix = 0; ix < 2; ix++) {
        for (let iz = 0; iz < 2; iz++) {
          const col = (ix + iz) % 2 === 0 ? c : '#f3f5f8';
          box(col, w / 2 - 0.006, 0.024, d / 2 - 0.006, (ix - 0.5) * (w / 2), 0.012, (iz - 0.5) * (d / 2), 0.006);
        }
      }
      break;
    case 'stepping_stones':
      for (const [sx, sz, rx, rz] of [[-0.36, -0.18, 0.28, 0.22], [0.22, -0.24, 0.22, 0.18], [0.34, 0.18, 0.3, 0.24], [-0.18, 0.26, 0.2, 0.16], [0.02, 0.02, 0.16, 0.14]] as const) {
        const st = cyl(c, rx, rx * 1.05, 0.04, sx, 0.02, sz, 12);
        st.scale.set(1, 1, rz / rx);
      }
      break;
    // ── Chairs ──────────────────────────────────────────────────────────
    case 'bar_stool':
      cyl(c, w / 2, w / 2, 0.07, 0, h - 0.035, 0, 18);
      for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]] as const) {
        cyl(DARK_WOOD, 0.024, 0.02, h - 0.06, lx, (h - 0.06) / 2, lz, 10);
      }
      box(DARK_WOOD, 0.28, 0.03, 0.03, 0, 0.22, 0.14, 0.008);
      box(DARK_WOOD, 0.28, 0.03, 0.03, 0, 0.22, -0.14, 0.008);
      break;
    case 'pedestal_stool':
      cyl(c, w / 2, w / 2, 0.08, 0, h - 0.04, 0, 18);
      cyl(METAL, 0.032, 0.036, h - 0.1, 0, (h - 0.1) / 2 + 0.02, 0, 12);
      cyl(METAL, 0.18, 0.2, 0.035, 0, 0.018, 0, 18);
      break;
    case 'park_bench':
      box(c, w, 0.06, d * 0.72, 0, 0.44, 0.05, 0.015);
      box(c, w, 0.34, 0.055, 0, 0.67, -d * 0.34, 0.015);
      for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
        box(DARK_WOOD, 0.055, 0.46, 0.055, sx, 0.23, d * 0.32, 0.012);
        box(DARK_WOOD, 0.055, 0.84, 0.055, sx, 0.42, -d * 0.34, 0.012);
        box(DARK_WOOD, 0.055, 0.05, d * 0.74, sx, 0.62, 0, 0.012);
      }
      break;
    case 'rocking_chair':
      box(c, w - 0.12, 0.12, d * 0.66, 0, 0.44, 0.02, 0.035);
      box(c, w - 0.12, 0.52, 0.12, 0, 0.7, -d * 0.28, 0.035);
      for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
        box(c, 0.1, 0.22, d * 0.64, sx, 0.56, 0.02, 0.028);
        box(DARK_WOOD, 0.045, 0.36, 0.045, sx, 0.22, -d * 0.22, 0.01);
        box(DARK_WOOD, 0.045, 0.36, 0.045, sx, 0.22, d * 0.22, 0.01);
        box(DARK_WOOD, 0.045, 0.045, d, sx, 0.03, 0, 0.015);
      }
      break;
    case 'floor_chair':
      box(c, w, 0.14, d * 0.86, 0, 0.07, 0.04, 0.045);
      box(c, w, 0.38, 0.13, 0, 0.29, -d * 0.34, 0.045);
      break;
    case 'office_chair':
      box(c, w - 0.12, 0.09, d * 0.76, 0, 0.48, 0.02, 0.03);
      box(c, w - 0.16, 0.44, 0.08, 0, 0.76, -d * 0.34, 0.03);
      cyl(METAL, 0.03, 0.03, 0.38, 0, 0.25, 0, 10);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leg = box(METAL, 0.26, 0.03, 0.035, Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13, 0.008);
        leg.rotation.y = -a;
      }
      for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
        box(METAL, 0.05, 0.035, 0.26, sx, 0.64, 0, 0.01);
      }
      break;
    case 'gaming_chair':
      box('#f3f5f8', w - 0.12, 0.1, d * 0.78, 0, 0.48, 0.02, 0.03);
      box(c, w - 0.14, 0.66, 0.1, 0, 0.85, -d * 0.34, 0.035);
      box('#f3f5f8', w - 0.28, 0.56, 0.04, 0, 0.85, -d * 0.29, 0.02);
      cyl(METAL, 0.032, 0.032, 0.38, 0, 0.25, 0, 10);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leg = box(METAL, 0.28, 0.032, 0.038, Math.cos(a) * 0.14, 0.06, Math.sin(a) * 0.14, 0.008);
        leg.rotation.y = -a;
      }
      break;
    case 'folding_chair':
      box(c, w - 0.04, 0.045, d * 0.82, 0, 0.44, 0.02, 0.015);
      box(c, w - 0.04, 0.22, 0.04, 0, 0.71, -d * 0.36, 0.015);
      for (const sx of [-w / 2 + 0.03, w / 2 - 0.03]) {
        const f1 = box(METAL, 0.025, 0.86, 0.025, sx, 0.42, -0.02, 0.006);
        f1.rotation.x = 0.34;
        const f2 = box(METAL, 0.025, 0.52, 0.025, sx, 0.25, 0.04, 0.006);
        f2.rotation.x = -0.34;
      }
      break;
    case 'cat_chair': {
      box(c, w, 0.06, d, 0, 0.44, 0, 0.02);
      box(c, w, 0.36, 0.06, 0, 0.65, -d / 2 + 0.03, 0.02);
      for (const sx of [-w / 2 + 0.04, w / 2 - 0.04]) {
        box(c, 0.05, 0.44, 0.05, sx, 0.22, -d / 2 + 0.04, 0.01);
        box(c, 0.05, 0.44, 0.05, sx, 0.22, d / 2 - 0.04, 0.01);
      }
      for (const s of [-1, 1]) {
        const ear = new Mesh(new CylinderGeometry(0.005, 0.055, 0.1, 4), mat(c, 0.85));
        ear.position.set(s * 0.15, 0.86, -d / 2 + 0.03);
        group.add(ear);
        const eye = new Mesh(new SphereGeometry(0.026, 8, 8), mat('#ffd97d', 0.2));
        eye.position.set(s * 0.09, 0.7, -d / 2 + 0.065);
        group.add(eye);
      }
      break;
    }
    case 'ottoman_stool':
      box(c, w, 0.2, d, 0, h - 0.1, 0, 0.065);
      for (const [lx, lz] of [[-w * 0.32, -d * 0.32], [w * 0.32, -d * 0.32], [-w * 0.32, d * 0.32], [w * 0.32, d * 0.32]] as const) {
        cyl(DARK_WOOD, 0.026, 0.018, h - 0.16, lx, (h - 0.16) / 2, lz, 10);
      }
      break;
    // ── Tables & Desks ──────────────────────────────────────────────────
    case 'dining_table':
      box(c, w, 0.065, d, 0, h - 0.032, 0, 0.018);
      for (const [lx, lz] of [[-w / 2 + 0.08, -d / 2 + 0.08], [w / 2 - 0.08, -d / 2 + 0.08], [-w / 2 + 0.08, d / 2 - 0.08], [w / 2 - 0.08, d / 2 - 0.08]] as const) {
        box(DARK_WOOD, 0.065, h - 0.05, 0.065, lx, (h - 0.05) / 2, lz, 0.015);
      }
      break;
    case 'executive_desk':
      box(c, w, 0.065, d, 0, h - 0.032, 0, 0.018);
      for (const sx of [-w / 2 + 0.24, w / 2 - 0.24]) {
        box(c, 0.42, h - 0.06, d - 0.06, sx, (h - 0.06) / 2, 0, 0.018);
        for (const dy of [0.22, 0.48]) {
          box(DARK_WOOD, 0.34, 0.16, 0.025, sx, dy, d / 2 - 0.02, 0.008);
          box(METAL, 0.08, 0.018, 0.02, sx, dy, d / 2, 0.005);
        }
      }
      break;
    case 'standing_desk':
      box(c, w, 0.055, d, 0, h - 0.028, 0, 0.018);
      for (const sx of [-w * 0.38, w * 0.38]) {
        box(METAL, 0.055, h - 0.05, 0.065, sx, (h - 0.05) / 2, 0, 0.01);
        box(METAL, 0.06, 0.035, d * 0.84, sx, 0.018, 0, 0.01);
      }
      break;
    case 'l_desk':
      box(c, w, 0.055, 0.68, 0, h - 0.028, -d / 2 + 0.34, 0.015);
      box(c, 0.68, 0.055, d, -w / 2 + 0.34, h - 0.028, 0, 0.015);
      for (const [lx, lz] of [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.62], [-w / 2 + 0.06, d / 2 - 0.06], [-w / 2 + 0.62, d / 2 - 0.06]] as const) {
        cyl(METAL, 0.024, 0.02, h - 0.04, lx, (h - 0.04) / 2, lz, 10);
      }
      break;
    case 'vanity_table':
      box(c, w, 0.14, d, 0, 0.69, 0, 0.02);
      for (const sx of [-w * 0.24, w * 0.24]) {
        box(CREAM, w * 0.4, 0.09, 0.02, sx, 0.69, d / 2 - 0.005, 0.006);
      }
      for (const [lx, lz] of [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, d / 2 - 0.06]] as const) {
        box(DARK_WOOD, 0.05, 0.65, 0.05, lx, 0.325, lz, 0.01);
      }
      cyl(c, 0.24, 0.24, 0.04, 0, 1.08, -d / 2 + 0.06, 20).rotation.x = Math.PI / 2;
      cyl('#d8edf5', 0.2, 0.2, 0.045, 0, 1.08, -d / 2 + 0.065, 20).rotation.x = Math.PI / 2;
      break;
    // ── Doors ───────────────────────────────────────────────────────────
    case 'double_door': {
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      box(DARK_WOOD, w, ft, jambD, 0, h - ft / 2, jambZ, 0.012);
      box(DARK_WOOD, ft, h, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.012);
      box(DARK_WOOD, ft, h, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.012);
      const leafW = (w - ft * 2) / 2 - 0.01;
      const leafH = h - ft - 0.02;
      const leftPivot = new Group();
      leftPivot.position.set(-w / 2 + ft, 0.02, 0.01);
      const rightPivot = new Group();
      rightPivot.position.set(w / 2 - ft, 0.02, 0.01);
      group.add(leftPivot, rightPivot);
      for (const [piv, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
        const lf = new Mesh(new RoundedBoxGeometry(leafW, leafH, 0.055, 2, 0.012), mat(c, 0.85));
        lf.position.set(dir * (leafW / 2), leafH / 2, 0);
        lf.castShadow = lf.receiveShadow = true;
        piv.add(lf);
        const knob = new Mesh(new SphereGeometry(0.03, 10, 8), mat(BRASS, 0.3));
        knob.position.set(dir * (leafW - 0.08), leafH * 0.48, 0.04);
        piv.add(knob);
      }
      registerDivisionDoor(`item:${item.id}`, 'double', leftPivot, h, rightPivot);
      break;
    }
    case 'glass_door': {
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      box(c, w, ft, jambD, 0, h - ft / 2, jambZ, 0.012);
      box(c, ft, h, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.012);
      box(c, ft, h, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.012);
      const leafW = w - ft * 2;
      const leafH = h - ft - 0.02;
      const pivot = new Group();
      pivot.position.set(-w / 2 + ft, 0.02, 0.01);
      group.add(pivot);
      const rail = 0.08;
      for (const [rw, rh, rx, ry] of [
        [leafW, rail, leafW / 2, leafH - rail / 2],
        [leafW, rail * 1.4, leafW / 2, rail * 0.7],
        [rail, leafH, rail / 2, leafH / 2],
        [rail, leafH, leafW - rail / 2, leafH / 2],
      ] as const) {
        const m = new Mesh(new RoundedBoxGeometry(rw, rh, 0.05, 2, 0.008), mat(c, 0.85));
        m.position.set(rx, ry, 0);
        pivot.add(m);
      }
      const gm = new MeshStandardMaterial({ color: '#9ad8eb', roughness: 0.12, metalness: 0.12, transparent: true, opacity: 0.32, depthWrite: false });
      const pane = new Mesh(new PlaneGeometry(leafW - rail * 1.8, leafH - rail * 2.2), gm);
      pane.position.set(leafW / 2, leafH * 0.52, 0);
      pivot.add(pane);
      const handle = new Mesh(new CylinderGeometry(0.018, 0.018, 0.14, 10), mat(METAL, 0.4));
      handle.position.set(leafW - 0.08, leafH * 0.48, 0.04);
      pivot.add(handle);
      registerDivisionDoor(`item:${item.id}`, 'swing', pivot, h);
      break;
    }
    case 'french_door': {
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      box(c, w, ft, jambD, 0, h - ft / 2, jambZ, 0.012);
      box(c, ft, h, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.012);
      box(c, ft, h, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.012);
      const leafW = (w - ft * 2) / 2 - 0.01;
      const leafH = h - ft - 0.02;
      const leftPivot = new Group();
      leftPivot.position.set(-w / 2 + ft, 0.02, 0.01);
      const rightPivot = new Group();
      rightPivot.position.set(w / 2 - ft, 0.02, 0.01);
      group.add(leftPivot, rightPivot);
      const gm = new MeshStandardMaterial({ color: '#9ad8eb', roughness: 0.12, metalness: 0.12, transparent: true, opacity: 0.32, depthWrite: false });
      const rail = 0.07;
      for (const [piv, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
        const cx = dir * (leafW / 2);
        for (const [rw, rh, rx, ry] of [
          [leafW, rail, cx, leafH - rail / 2],
          [leafW, rail * 1.4, cx, rail * 0.7],
          [rail, leafH, dir * (rail / 2), leafH / 2],
          [rail, leafH, dir * (leafW - rail / 2), leafH / 2],
          [leafW, 0.04, cx, leafH * 0.52],
        ] as const) {
          const m = new Mesh(new RoundedBoxGeometry(rw, rh, 0.05, 2, 0.008), mat(c, 0.85));
          m.position.set(rx, ry, 0);
          piv.add(m);
        }
        const pane = new Mesh(new PlaneGeometry(leafW - rail * 1.8, leafH - rail * 2.2), gm);
        pane.position.set(cx, leafH * 0.52, 0);
        piv.add(pane);
      }
      registerDivisionDoor(`item:${item.id}`, 'double', leftPivot, h, rightPivot);
      break;
    }
    case 'arched_door': {
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      const archY = h - w / 2;
      box(c, ft, archY, jambD, -w / 2 + ft / 2, archY / 2, jambZ, 0.012);
      box(c, ft, archY, jambD, w / 2 - ft / 2, archY / 2, jambZ, 0.012);
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        const seg = box(c, (Math.PI * w) / 18, ft, jambD, Math.cos(a) * (w / 2 - ft / 2), archY + Math.sin(a) * (w / 2 - ft / 2), jambZ, 0.012);
        seg.rotation.z = a + Math.PI / 2;
      }
      const leafW = w - ft * 2;
      const pivot = new Group();
      pivot.position.set(-w / 2 + ft, 0.02, 0.01);
      group.add(pivot);
      const rectPart = new Mesh(new RoundedBoxGeometry(leafW, archY - 0.02, 0.055, 2, 0.01), mat(c, 0.85));
      rectPart.position.set(leafW / 2, (archY - 0.02) / 2, 0);
      pivot.add(rectPart);
      const topPart = new Mesh(new CylinderGeometry(leafW / 2, leafW / 2, 0.055, 20), mat(c, 0.85));
      topPart.rotation.x = Math.PI / 2;
      topPart.position.set(leafW / 2, archY - 0.02, 0);
      pivot.add(topPart);
      const knob = new Mesh(new SphereGeometry(0.03, 10, 8), mat(BRASS, 0.3));
      knob.position.set(leafW - 0.09, archY * 0.56, 0.045);
      pivot.add(knob);
      registerDivisionDoor(`item:${item.id}`, 'swing', pivot, h);
      break;
    }
    case 'arched_glass_door': {
      const ft = 0.075;
      const jambD = 0.2;
      const jambZ = -0.055;
      const archY = h - w / 2;
      box(c, ft, archY, jambD, -w / 2 + ft / 2, archY / 2, jambZ, 0.012);
      box(c, ft, archY, jambD, w / 2 - ft / 2, archY / 2, jambZ, 0.012);
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        const seg = box(c, (Math.PI * w) / 18, ft, jambD, Math.cos(a) * (w / 2 - ft / 2), archY + Math.sin(a) * (w / 2 - ft / 2), jambZ, 0.012);
        seg.rotation.z = a + Math.PI / 2;
      }
      const leafW = w - ft * 2;
      const pivot = new Group();
      pivot.position.set(-w / 2 + ft, 0.02, 0.01);
      group.add(pivot);
      const gm = new MeshStandardMaterial({ color: '#9ad8eb', roughness: 0.12, metalness: 0.12, transparent: true, opacity: 0.32, depthWrite: false });
      const pane = new Mesh(new PlaneGeometry(leafW - 0.1, archY - 0.16), gm);
      pane.position.set(leafW / 2, archY / 2, 0);
      pivot.add(pane);
      const topPane = new Mesh(new CylinderGeometry((leafW - 0.1) / 2, (leafW - 0.1) / 2, 0.01, 20), gm);
      topPane.rotation.x = Math.PI / 2;
      topPane.position.set(leafW / 2, archY - 0.02, 0);
      pivot.add(topPane);
      const bar = new Mesh(new RoundedBoxGeometry(leafW, 0.05, 0.055, 2, 0.008), mat(c, 0.85));
      bar.position.set(leafW / 2, archY - 0.02, 0);
      pivot.add(bar);
      const botBar = new Mesh(new RoundedBoxGeometry(leafW, 0.12, 0.055, 2, 0.008), mat(c, 0.85));
      botBar.position.set(leafW / 2, 0.06, 0);
      pivot.add(botBar);
      registerDivisionDoor(`item:${item.id}`, 'swing', pivot, h);
      break;
    }
    case 'door_archway':
      box(c, 0.11, h - w / 2, d, -w / 2 + 0.055, -w / 4, 0, 0.015);
      box(c, 0.11, h - w / 2, d, w / 2 - 0.055, -w / 4, 0, 0.015);
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI;
        box(c, 0.14, 0.11, d, Math.cos(a) * (w / 2 - 0.055), h / 2 - w / 2 + Math.sin(a) * (w / 2 - 0.055), 0, 0.015).rotation.z = a;
      }
      break;
    case 'garage_door': {
      const ft = 0.08;
      const jambD = 0.2;
      const jambZ = -0.055;
      box('#5b6173', w, ft, jambD, 0, h - ft / 2, jambZ, 0.012);
      box('#5b6173', ft, h, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.012);
      box('#5b6173', ft, h, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.012);
      const shutterH = h - ft;
      const shutter = new Group();
      shutter.position.set(0, shutterH / 2, 0.01);
      group.add(shutter);
      const leaf = new Mesh(new RoundedBoxGeometry(w - ft * 2, shutterH, 0.065, 2, 0.01), mat(c, 0.6));
      shutter.add(leaf);
      for (let k = -2; k <= 2; k++) {
        const groove = new Mesh(new BoxGeometry(w - ft * 2 - 0.02, 0.026, 0.08), mat('#5b6173', 0.6));
        groove.position.set(0, (k / 5) * shutterH, 0);
        shutter.add(groove);
      }
      const handle = new Mesh(new RoundedBoxGeometry(0.28, 0.055, 0.095, 2, 0.008), mat('#343942', 0.5));
      handle.position.set(0, -shutterH * 0.42, 0.01);
      shutter.add(handle);
      registerDivisionDoor(`item:${item.id}`, 'garage', shutter, shutterH);
      break;
    }
    // ── Electronics ─────────────────────────────────────────────────────
    case 'arcade_cabinet':
      box(c, w, h, d * 0.84, 0, h / 2, -d * 0.06, 0.025);
      box('#2c303b', w - 0.1, 0.44, 0.06, 0, 1.18, d * 0.34, 0.015);
      box('#9ad8eb', w - 0.18, 0.34, 0.03, 0, 1.18, d * 0.365, 0.01);
      box(c, w, 0.14, d * 0.34, 0, 0.88, d * 0.32, 0.02);
      cyl('#e05852', 0.022, 0.022, 0.08, -0.14, 0.98, d * 0.34, 10);
      cyl('#ebc13b', 0.024, 0.024, 0.03, 0.12, 0.96, d * 0.34, 10);
      box('#e59a59', w - 0.08, 0.14, 0.03, 0, h - 0.11, d * 0.36, 0.01);
      break;
    case 'retro_pc':
      box(c, w * 0.56, 0.07, d * 0.56, 0, 0.035, 0, 0.015);
      box(c, w, h - 0.07, d, 0, 0.07 + (h - 0.07) / 2, 0, 0.03);
      box('#c7deeb', w - 0.1, h - 0.16, 0.025, 0, 0.07 + (h - 0.07) / 2, d / 2 - 0.005, 0.01);
      break;
    case 'game_console':
      box(c, w, h, d, 0, h / 2, 0, 0.018);
      box('#76e0a8', 0.04, 0.018, 0.02, w * 0.34, h * 0.5, d / 2, 0.004);
      break;
    case 'game_controller':
      box(c, w, h * 0.72, d * 0.78, 0, h * 0.4, 0, 0.028);
      cyl('#343942', 0.018, 0.018, 0.025, -0.045, h * 0.78, 0.01, 10);
      cyl('#e05852', 0.016, 0.016, 0.022, 0.05, h * 0.76, -0.01, 10);
      break;
    case 'handheld_console':
      box('#343942', w * 0.56, h, d * 0.52, 0, h / 2, 0, 0.014);
      box('#c7deeb', w * 0.48, h * 0.78, 0.015, 0, h / 2, d * 0.25, 0.005);
      box(c, w * 0.22, h, d * 0.55, -w * 0.39, h / 2, 0, 0.02);
      box('#5f6cc4', w * 0.22, h, d * 0.55, w * 0.39, h / 2, 0, 0.02);
      break;
    case 'cat_headphones': {
      cyl('#e4e8ee', 0.065, 0.07, 0.018, 0, 0.01, 0, 14);
      cyl('#e4e8ee', 0.014, 0.016, 0.22, 0, 0.12, 0, 10);
      for (const s of [-1, 1]) {
        cyl('#3c404f', 0.046, 0.046, 0.04, s * 0.075, 0.11, 0, 14).rotation.z = Math.PI / 2;
        box(c, 0.02, 0.11, 0.03, s * 0.08, 0.17, 0, 0.008);
        const ear = new Mesh(new CylinderGeometry(0.004, 0.024, 0.045, 4), mat(c, 0.7));
        ear.position.set(s * 0.05, 0.255, 0);
        group.add(ear);
      }
      box(c, 0.17, 0.022, 0.032, 0, 0.225, 0, 0.01);
      break;
    }
    case 'laptop': {
      box(c, w, 0.024, d, 0, 0.012, 0, 0.008);
      box('#3a3f4d', w - 0.06, 0.008, d * 0.48, 0, 0.025, -0.02, 0.003);
      const lid = box(c, w, h - 0.02, 0.018, 0, h / 2 + 0.01, -d / 2 + 0.01, 0.008);
      lid.rotation.x = -0.18;
      const scr = box('#d8edf5', w - 0.04, h - 0.06, 0.008, 0, h / 2 + 0.01, -d / 2 + 0.018, 0.004);
      scr.rotation.x = -0.18;
      break;
    }
    case 'studio_mic':
      cyl(c, 0.06, 0.065, 0.025, 0, 0.012, 0, 14);
      cyl(METAL, 0.014, 0.016, 0.14, 0, 0.09, 0, 10);
      cyl(c, 0.038, 0.038, 0.12, 0, 0.21, 0, 14);
      cyl('#7c8294', 0.04, 0.038, 0.06, 0, 0.26, 0, 14);
      break;
    case 'pc_tower':
      box(c, w, h, d, 0, h / 2, 0, 0.02);
      box('#9ad8eb', 0.015, h * 0.62, d * 0.66, w / 2, h * 0.52, -0.02, 0.006);
      box('#76e0a8', w * 0.6, 0.02, 0.015, 0, h * 0.85, d / 2, 0.004);
      break;
    case 'keyboard_mouse':
      box(c, w * 0.74, 0.026, d * 0.8, -w * 0.12, 0.013, 0, 0.008);
      box('#6b7287', w * 0.18, 0.036, d * 0.56, w * 0.39, 0.018, 0, 0.016);
      break;
    case 'printer':
      box(c, w, h * 0.65, d, 0, h * 0.325, 0, 0.02);
      box('#fffcf6', w * 0.62, 0.09, 0.025, 0, h * 0.78, -d * 0.28, 0.005);
      box('#fffcf6', w * 0.62, 0.015, 0.14, 0, 0.04, d * 0.45, 0.004);
      break;
    case 'retro_radio':
      box(c, w, h * 0.78, d, 0, h * 0.39, 0, 0.03);
      cyl('#343942', 0.045, 0.045, 0.02, -w * 0.22, h * 0.38, d / 2, 14).rotation.x = Math.PI / 2;
      box('#eef1f5', w * 0.36, 0.045, 0.02, w * 0.2, h * 0.48, d / 2, 0.006);
      cyl(METAL, 0.006, 0.008, 0.22, w * 0.32, h * 0.85, 0, 8).rotation.z = -0.25;
      break;
    case 'record_player':
      box(c, w, 0.09, d, 0, 0.045, 0, 0.02);
      cyl('#2c303b', 0.14, 0.14, 0.018, -0.04, 0.098, 0, 20);
      cyl('#e05852', 0.045, 0.045, 0.022, -0.04, 0.102, 0, 14);
      box(METAL, 0.016, 0.016, 0.2, 0.15, 0.115, 0, 0.005);
      break;
    case 'tower_speaker':
      box(c, w, h, d, 0, h / 2, 0, 0.025);
      for (const [sy, r] of [[0.78, 0.075], [0.54, 0.095], [0.26, 0.07]] as const) {
        cyl('#2c303b', r, r, 0.025, 0, sy, d / 2, 16).rotation.x = Math.PI / 2;
      }
      break;
    case 'flatscreen_tv':
      box(c, w, h - 0.1, 0.06, 0, 0.1 + (h - 0.1) / 2, 0, 0.018);
      box('#c7deeb', w - 0.08, h - 0.18, 0.018, 0, 0.1 + (h - 0.1) / 2, 0.03, 0.006);
      for (const sx of [-w * 0.32, w * 0.32]) {
        box(METAL, 0.04, 0.1, d * 0.85, sx, 0.05, 0, 0.008);
      }
      break;
    case 'pc_monitor':
      box(c, w, h - 0.12, 0.045, 0, 0.12 + (h - 0.12) / 2, 0, 0.014);
      box('#d8edf5', w - 0.06, h - 0.18, 0.015, 0, 0.12 + (h - 0.12) / 2, 0.022, 0.005);
      box(METAL, 0.05, 0.12, 0.04, 0, 0.06, -0.02, 0.008);
      box(METAL, 0.24, 0.022, d * 0.8, 0, 0.011, 0, 0.008);
      break;
    // ── Fireplace ───────────────────────────────────────────────────────
    case 'hearth_fireplace':
      box(c, w, 1.08, d, 0, 0.54, 0, 0.025);
      box(WOOD, w + 0.06, 0.08, d + 0.06, 0, 1.08, 0, 0.018);
      box(c, w * 0.52, h - 1.12, d * 0.72, 0, 1.12 + (h - 1.12) / 2, -0.04, 0.02);
      box('#2c282a', w * 0.56, 0.62, 0.14, 0, 0.36, d / 2 - 0.05, 0.02);
      box('#e57c3b', w * 0.34, 0.24, 0.08, 0, 0.22, d / 2 - 0.02, 0.03);
      break;
    case 'modern_fireplace':
      box(c, w, 0.24, d, 0, 0.12, 0, 0.02);
      box(c, w, 0.24, d, 0, 0.84, 0, 0.02);
      box(c, 0.14, 0.56, d, -w / 2 + 0.07, 0.5, 0, 0.015);
      box(c, 0.14, 0.56, d, w / 2 - 0.07, 0.5, 0, 0.015);
      box(c, w * 0.48, h - 0.96, d * 0.64, 0, 0.96 + (h - 0.96) / 2, -0.05, 0.02);
      box('#e58c44', w * 0.44, 0.16, 0.12, 0, 0.32, 0.06, 0.03);
      break;
    case 'firewood_stack':
      for (const [lx, ly] of [[-0.12, 0.065], [0.12, 0.065], [0, 0.175]] as const) {
        cyl(c, 0.065, 0.065, d, lx, ly, 0, 12).rotation.x = Math.PI / 2;
      }
      break;
    case 'log_basket':
      cyl(c, w * 0.46, w * 0.4, 0.28, 0, 0.14, 0, 16);
      for (const [lx, rz] of [[-0.06, 0.22], [0, 0], [0.06, -0.22]] as const) {
        cyl(WOOD, 0.045, 0.045, 0.36, lx, 0.28, 0, 10).rotation.z = rz;
      }
      break;
    case 'fireplace_screen':
      box(c, w, 0.04, 0.04, 0, h - 0.06, 0, 0.01);
      box(c, w, 0.04, 0.04, 0, 0.1, 0, 0.01);
      for (let i = -3; i <= 3; i++) {
        box(c, 0.035, h, 0.035, i * (w / 7), h / 2, 0, 0.008);
      }
      break;
    // ── Foods & Dishes ──────────────────────────────────────────────────
    case 'iced_coffee':
      cyl(c, 0.048, 0.036, 0.15, 0, 0.075, 0, 14);
      cyl('#fffcf6', 0.05, 0.05, 0.04, 0, 0.16, 0, 14);
      cyl('#e8a2b8', 0.008, 0.008, 0.1, 0.01, 0.2, 0, 8).rotation.z = -0.18;
      break;
    case 'takeaway_cup':
      cyl(CREAM, 0.048, 0.036, 0.16, 0, 0.08, 0, 14);
      cyl(c, 0.046, 0.042, 0.06, 0, 0.09, 0, 14);
      cyl(DARK_WOOD, 0.052, 0.05, 0.03, 0, 0.175, 0, 14);
      break;
    case 'soda_can':
      cyl(c, 0.042, 0.042, 0.14, 0, 0.07, 0, 14);
      cyl('#eef1f5', 0.04, 0.04, 0.012, 0, 0.145, 0, 14);
      break;
    case 'frying_pan':
      cyl(c, 0.13, 0.11, 0.05, -0.06, 0.025, 0, 18);
      box(WOOD, 0.18, 0.028, 0.036, 0.12, 0.04, 0, 0.01);
      break;
    case 'cooking_pot':
      cyl(c, 0.12, 0.11, 0.16, 0, 0.08, 0, 18);
      cyl(c, 0.125, 0.125, 0.025, 0, 0.17, 0, 18);
      cyl(WOOD, 0.026, 0.02, 0.035, 0, 0.195, 0, 10);
      break;
    case 'cutting_board':
      box(c, w * 0.76, 0.028, d, -w * 0.1, 0.014, 0, 0.01);
      box(c, w * 0.26, 0.024, 0.06, w * 0.36, 0.014, 0, 0.008);
      break;
    case 'bread_loaf':
      box(c, w, h * 0.72, d, 0, h * 0.36, 0, 0.035);
      cyl(c, d / 2, d / 2, w - 0.02, 0, h * 0.66, 0, 14).rotation.z = Math.PI / 2;
      break;
    case 'croissant':
      cyl(c, 0.048, 0.048, 0.12, 0, 0.048, 0, 12).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) {
        const horn = cyl(c, 0.024, 0.042, 0.09, s * 0.075, 0.04, 0.025, 10);
        horn.rotation.z = s * 1.25;
        horn.rotation.y = s * 0.45;
      }
      break;
    case 'donut':
      cyl(c, 0.075, 0.075, 0.055, 0, 0.028, 0, 18);
      cyl('#f3e5cc', 0.03, 0.03, 0.06, 0, 0.03, 0, 12);
      break;
    case 'milk_carton':
      box('#fffcf6', w, h * 0.75, d, 0, h * 0.375, 0, 0.012);
      box(c, w + 0.006, h * 0.42, d + 0.006, 0, h * 0.22, 0, 0.01);
      cyl('#fffcf6', 0.015, w * 0.7, h * 0.25, 0, h * 0.875, 0, 4).rotation.y = Math.PI / 4;
      break;
    case 'fruit_bowl': {
      cyl(c, 0.14, 0.09, 0.09, 0, 0.045, 0, 18);
      for (const [fx, fz, col] of [[-0.05, 0.02, '#e59a59'], [0.05, 0.03, '#ebc13b'], [0, -0.05, '#d95b5b']] as const) {
        const fr = new Mesh(new SphereGeometry(0.045, 12, 10), mat(col, 0.55));
        fr.position.set(fx, 0.1, fz);
        group.add(fr);
      }
      break;
    }
    case 'wine_glass':
      cyl('#e4eef5', 0.042, 0.045, 0.012, 0, 0.006, 0, 14);
      cyl('#e4eef5', 0.008, 0.008, 0.11, 0, 0.065, 0, 10);
      cyl(c, 0.045, 0.028, 0.095, 0, 0.165, 0, 14);
      break;
    case 'knife_block': {
      const blk = box(c, w, 0.2, d * 0.72, 0, 0.1, 0, 0.015);
      blk.rotation.x = 0.28;
      for (const sx of [-0.04, 0, 0.04]) {
        const kn = box(DARK_WOOD, 0.018, 0.09, 0.028, sx, 0.23, -0.03, 0.005);
        kn.rotation.x = 0.28;
      }
      break;
    }
    case 'mortar_pestle':
      cyl(c, 0.085, 0.065, 0.11, 0, 0.055, 0, 16);
      cyl('#565c6e', 0.02, 0.018, 0.16, 0.03, 0.12, 0, 10).rotation.z = -0.35;
      break;
    case 'picnic_basket':
      box(c, w, 0.22, d, 0, 0.11, 0, 0.025);
      box(WOOD, w + 0.02, 0.03, d + 0.02, 0, 0.23, 0, 0.012);
      box(DARK_WOOD, 0.03, 0.1, d * 0.8, 0, 0.28, 0, 0.01);
      break;
    case 'pizza':
      cyl('#e5b073', w / 2, w / 2, 0.025, 0, 0.012, 0, 20);
      cyl(c, w * 0.42, w * 0.42, 0.028, 0, 0.015, 0, 18);
      for (const [px, pz] of [[-0.06, -0.04], [0.07, 0.02], [-0.02, 0.07]] as const) {
        cyl('#497766', 0.024, 0.024, 0.032, px, 0.018, pz, 10);
      }
      break;
    case 'spice_rack':
      box(c, w, h, 0.03, 0, h / 2, -d / 2 + 0.015, 0.008);
      for (const [sy, col] of [[0.08, '#d95b5b'], [0.22, '#ebc13b'], [0.35, '#76a78a']] as const) {
        box(c, w, 0.025, d, 0, sy, 0, 0.006);
        for (const sx of [-0.1, 0, 0.1]) {
          cyl(col, 0.028, 0.028, 0.075, sx, sy + 0.05, 0.01, 10);
        }
      }
      break;
    case 'sushi_tray':
      box(c, w, 0.025, d, 0, 0.035, 0, 0.008);
      for (const sx of [-w * 0.34, w * 0.34]) box(WOOD, 0.035, 0.025, d * 0.8, sx, 0.012, 0, 0.006);
      for (const sx of [-0.09, -0.02, 0.05]) {
        cyl('#285844', 0.028, 0.028, 0.032, sx, 0.062, 0, 12);
        cyl('#fffcf6', 0.022, 0.022, 0.035, sx, 0.064, 0, 12);
      }
      break;
    case 'teapot': {
      const pot = new Mesh(new SphereGeometry(0.09, 16, 14), mat(c, 0.35));
      pot.scale.set(1.1, 0.9, 1.1);
      pot.position.set(0, 0.085, 0);
      pot.castShadow = true;
      group.add(pot);
      cyl(WOOD, 0.035, 0.035, 0.028, 0, 0.17, 0, 12);
      box(c, 0.07, 0.025, 0.025, -0.1, 0.11, 0, 0.01).rotation.z = 0.5;
      break;
    }
    // ── Kitchen Appliances ──────────────────────────────────────────────
    case 'stand_mixer':
      box(c, w, 0.05, d, 0, 0.025, 0, 0.018);
      box(c, 0.1, 0.28, 0.12, -w * 0.28, 0.18, 0, 0.025);
      box(c, w * 0.82, 0.1, 0.14, 0.02, 0.31, 0, 0.03);
      cyl(METAL, 0.085, 0.065, 0.13, 0.06, 0.12, 0, 16);
      break;
    case 'bbq_grill':
      box(c, w * 0.72, 0.34, d * 0.8, -0.06, 0.72, 0, 0.04);
      box(WOOD, 0.24, 0.03, d * 0.65, w * 0.36, 0.66, 0, 0.01);
      for (const [lx, lz] of [[-w * 0.32, -d * 0.28], [w * 0.18, -d * 0.28], [-w * 0.32, d * 0.28], [w * 0.18, d * 0.28]] as const) {
        cyl(METAL, 0.02, 0.02, 0.58, lx, 0.29, lz, 10);
      }
      break;
    case 'blender':
      cyl(c, 0.08, 0.09, 0.13, 0, 0.065, 0, 14);
      cyl('#d8edf5', 0.075, 0.06, 0.21, 0, 0.235, 0, 14);
      cyl('#343942', 0.08, 0.08, 0.03, 0, 0.355, 0, 14);
      break;
    case 'coffee_maker':
      box(c, w, 0.05, d, 0, 0.025, 0, 0.015);
      box(c, w, h - 0.05, d * 0.45, 0, h / 2 + 0.02, -d * 0.26, 0.02);
      box(c, w, 0.1, d * 0.9, 0, h - 0.05, 0, 0.02);
      cyl('#d8edf5', 0.075, 0.07, 0.15, 0, 0.125, d * 0.14, 14);
      break;
    case 'retro_fridge':
      box(c, w, h, d, 0, h / 2, 0, 0.07);
      box('#5a8f5a', w - 0.04, 0.015, 0.02, 0, h * 0.62, d / 2, 0.005);
      box(METAL, 0.14, 0.028, 0.035, -w * 0.2, h * 0.72, d / 2 + 0.015, 0.01);
      box(METAL, 0.14, 0.028, 0.035, -w * 0.2, h * 0.48, d / 2 + 0.015, 0.01);
      break;
    case 'range_hood':
      box(c, w * 0.36, h * 0.68, d * 0.48, 0, h * 0.16, -d * 0.2, 0.015);
      box(c, w, 0.14, d, 0, -h * 0.26, 0, 0.02);
      break;
    case 'microwave':
      box(c, w, h, d, 0, h / 2, 0, 0.02);
      box('#d8edf5', w * 0.56, h * 0.62, 0.02, -w * 0.12, h * 0.5, d / 2, 0.01);
      cyl('#eef1f5', 0.022, 0.022, 0.02, w * 0.34, h * 0.62, d / 2 + 0.005, 10).rotation.x = Math.PI / 2;
      cyl('#eef1f5', 0.022, 0.022, 0.02, w * 0.34, h * 0.38, d / 2 + 0.005, 10).rotation.x = Math.PI / 2;
      break;
    case 'oven_stove':
      box(c, w, h, d, 0, h / 2, 0, 0.025);
      box('#3a3f4d', w - 0.06, 0.025, d - 0.06, 0, h + 0.005, 0, 0.01);
      for (const [bx, bz] of [[-0.17, -0.14], [0.17, -0.14], [-0.17, 0.14], [0.17, 0.14]] as const) {
        cyl('#22252e', 0.09, 0.09, 0.02, bx, h + 0.015, bz, 14);
      }
      box('#d8edf5', w * 0.72, h * 0.44, 0.025, 0, h * 0.42, d / 2, 0.012);
      box(METAL, w * 0.66, 0.028, 0.035, 0, h * 0.7, d / 2 + 0.015, 0.008);
      break;
    case 'toaster':
      box(c, w, 0.16, d, 0, 0.08, 0, 0.035);
      box('#d9a473', 0.09, 0.08, 0.024, -0.05, 0.18, -0.03, 0.01);
      box('#d9a473', 0.09, 0.08, 0.024, 0.05, 0.18, 0.03, 0.01);
      break;
    case 'trash_can':
      cyl(c, w * 0.46, w * 0.42, h - 0.05, 0, (h - 0.05) / 2, 0, 18);
      cyl('#565c6e', w * 0.48, w * 0.48, 0.045, 0, h - 0.022, 0, 18);
      box('#343942', 0.09, 0.025, 0.05, 0, 0.02, w * 0.44, 0.008);
      break;
    case 'washing_machine':
      box(c, w, h, d, 0, h / 2, 0, 0.025);
      cyl('#565c6e', 0.2, 0.2, 0.035, 0, h * 0.44, d / 2, 20).rotation.x = Math.PI / 2;
      cyl('#9ad8eb', 0.14, 0.14, 0.04, 0, h * 0.44, d / 2 + 0.005, 18).rotation.x = Math.PI / 2;
      box('#d8dde6', w * 0.34, 0.08, 0.02, -w * 0.26, h * 0.86, d / 2, 0.008);
      break;
    // ── Kitchen Cabinets ────────────────────────────────────────────────
    case 'kitchen_base':
      box(c, w, h - 0.06, d - 0.04, 0, (h - 0.06) / 2, 0, 0.02);
      box(WOOD, w + 0.02, 0.06, d + 0.02, 0, h - 0.03, 0, 0.015);
      box(WOOD, w + 0.02, 0.08, 0.03, 0, h + 0.03, -d / 2 + 0.01, 0.01);
      box(DARK_WOOD, 0.025, 0.09, 0.03, w * 0.32, h * 0.56, d / 2 - 0.01, 0.006);
      break;
    case 'kitchen_drawers':
      box(c, w, h - 0.06, d - 0.04, 0, (h - 0.06) / 2, 0, 0.02);
      box(WOOD, w + 0.02, 0.06, d + 0.02, 0, h - 0.03, 0, 0.015);
      box(WOOD, w + 0.02, 0.08, 0.03, 0, h + 0.03, -d / 2 + 0.01, 0.01);
      for (const dy of [0.24, 0.52, 0.72]) {
        box(DARK_WOOD, 0.14, 0.022, 0.025, 0, dy, d / 2 - 0.01, 0.006);
      }
      break;
    case 'kitchen_sink':
      box(c, w, h - 0.06, d - 0.04, 0, (h - 0.06) / 2, 0, 0.02);
      box(WOOD, w + 0.02, 0.06, d + 0.02, 0, h - 0.03, 0, 0.015);
      box('#d8e2ec', w * 0.68, 0.025, d * 0.56, 0, h - 0.005, 0.02, 0.01);
      cyl(METAL, 0.016, 0.02, 0.18, 0, h + 0.08, -d * 0.34, 10);
      box(METAL, 0.026, 0.02, 0.11, 0, h + 0.16, -d * 0.28, 0.008);
      box(DARK_WOOD, 0.025, 0.09, 0.03, w * 0.34, h * 0.48, d / 2 - 0.01, 0.006);
      break;
    case 'kitchen_corner':
      box(c, w, h - 0.06, d, 0, (h - 0.06) / 2, 0, 0.02);
      box(WOOD, w + 0.02, 0.06, d + 0.02, 0, h - 0.03, 0, 0.015);
      box(WOOD, w + 0.02, 0.08, 0.03, 0, h + 0.03, -d / 2 + 0.01, 0.01);
      box(WOOD, 0.03, 0.08, d + 0.02, -w / 2 + 0.01, h + 0.03, 0, 0.01);
      break;
    case 'kitchen_pantry':
      box(c, w, h, d, 0, h / 2, 0, 0.02);
      box(WOOD, w - 0.1, h * 0.36, 0.03, 0, h * 0.72, d / 2 - 0.015, 0.01);
      box(c, w - 0.08, 0.03, d - 0.06, 0, h * 0.72, 0, 0.008);
      box(DARK_WOOD, 0.025, 0.1, 0.03, w * 0.32, h * 0.34, d / 2 + 0.005, 0.006);
      break;
    case 'kitchen_upper':
      box(c, w, h, d, 0, 0, 0, 0.02);
      box(DARK_WOOD, 0.02, h - 0.08, 0.02, 0, 0, d / 2, 0.005);
      for (const sx of [-0.07, 0.07]) box(DARK_WOOD, 0.02, 0.08, 0.025, sx, -h * 0.2, d / 2 + 0.01, 0.005);
      break;
    case 'kitchen_upper_open':
      box(c, w, 0.04, d, 0, h / 2 - 0.02, 0, 0.01);
      box(c, w, 0.04, d, 0, -h / 2 + 0.02, 0, 0.01);
      box(c, 0.04, h, d, -w / 2 + 0.02, 0, 0, 0.01);
      box(c, 0.04, h, d, w / 2 - 0.02, 0, 0, 0.01);
      box(WOOD, w - 0.06, h - 0.06, 0.03, 0, 0, -d / 2 + 0.02, 0.008);
      box(WOOD, w - 0.06, 0.03, d - 0.04, 0, 0, 0, 0.008);
      break;
    // ── Lamps & Lighting ────────────────────────────────────────────────
    case 'candelabra':
      cyl(c, 0.055, 0.065, 0.025, 0, 0.012, 0, 14);
      cyl(c, 0.016, 0.02, 0.24, 0, 0.14, 0, 10);
      box(c, 0.22, 0.02, 0.02, 0, 0.2, 0, 0.006);
      for (const [cx, cy] of [[-0.1, 0.26], [0, 0.3], [0.1, 0.26]] as const) {
        cyl(CREAM, 0.018, 0.018, 0.08, cx, cy, 0, 10);
        const fl = new Mesh(new SphereGeometry(0.016, 8, 8), new MeshStandardMaterial({ color: '#ffd97d', emissive: '#ffaa33', emissiveIntensity: lampOn ? 1.4 : 0.15 }));
        fl.position.set(cx, cy + 0.055, 0);
        group.add(fl);
      }
      break;
    case 'pillar_candle':
      for (const [cx, cz, ch, r] of [[-0.045, 0.02, 0.18, 0.042], [0.05, -0.02, 0.13, 0.036], [0.01, 0.06, 0.1, 0.032]] as const) {
        cyl(c, r, r, ch, cx, ch / 2, cz, 12);
        const fl = new Mesh(new SphereGeometry(0.015, 8, 8), new MeshStandardMaterial({ color: '#ffd97d', emissive: '#ff9d2e', emissiveIntensity: lampOn ? 1.4 : 0.15 }));
        fl.position.set(cx, ch + 0.02, cz);
        group.add(fl);
      }
      break;
    case 'salt_lamp': {
      cyl(DARK_WOOD, 0.085, 0.095, 0.035, 0, 0.018, 0, 14);
      const rock = new Mesh(new CylinderGeometry(0.035, 0.08, 0.24, 7), new MeshStandardMaterial({ color: c, roughness: 0.55, emissive: '#ff8a47', emissiveIntensity: lampOn ? 0.95 : 0.1 }));
      rock.position.set(0, 0.15, 0);
      rock.castShadow = true;
      group.add(rock);
      break;
    }
    case 'ceiling_fan':
      cyl(METAL, 0.024, 0.024, 0.28, 0, 0.06, 0, 10);
      cyl(METAL, 0.1, 0.1, 0.08, 0, -0.1, 0, 16);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const blade = box(c, 0.48, 0.02, 0.14, Math.cos(a) * 0.32, -0.1, Math.sin(a) * 0.32, 0.008);
        blade.rotation.y = -a;
      }
      break;
    case 'standing_fan':
      cyl(c, 0.18, 0.2, 0.035, 0, 0.018, 0, 18);
      cyl(METAL, 0.022, 0.026, 0.88, 0, 0.46, 0, 10);
      cyl(c, 0.2, 0.2, 0.08, 0, 1.02, 0, 20).rotation.x = Math.PI / 2;
      cyl('#d8edf5', 0.16, 0.16, 0.09, 0, 1.02, 0, 16).rotation.x = Math.PI / 2;
      break;
    case 'pendant_lamp': {
      cyl(METAL, 0.012, 0.012, 0.44, 0, 0.1, 0, 8);
      const dome = new Mesh(new CylinderGeometry(0.07, 0.22, 0.18, 18), new MeshStandardMaterial({ color: c, roughness: 0.45, emissive: '#ffbe6b', emissiveIntensity: lampOn ? 0.55 : 0.04 }));
      dome.position.set(0, -0.18, 0);
      group.add(dome);
      break;
    }
    case 'tripod_lamp': {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = cyl(WOOD, 0.018, 0.024, 1.24, Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12, 10);
        leg.rotation.z = Math.cos(a) * 0.16;
        leg.rotation.x = -Math.sin(a) * 0.16;
      }
      const shade = new Mesh(new CylinderGeometry(0.18, 0.22, 0.28, 18), new MeshStandardMaterial({ color: c, roughness: 0.65, emissive: '#ffbe6b', emissiveIntensity: lampOn ? 0.65 : 0.05 }));
      shade.position.set(0, h - 0.16, 0);
      group.add(shade);
      break;
    }
    case 'paper_lantern': {
      for (const [lx, lz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const) {
        box(c, 0.032, h, 0.032, lx, h / 2, lz, 0.008);
      }
      const core = new Mesh(new BoxGeometry(w - 0.07, h - 0.1, d - 0.07), new MeshStandardMaterial({ color: '#fff4db', roughness: 0.85, emissive: '#ffca7a', emissiveIntensity: lampOn ? 0.8 : 0.08 }));
      core.position.set(0, h / 2 + 0.02, 0);
      group.add(core);
      break;
    }
    case 'lava_lamp': {
      cyl('#484d5e', 0.045, 0.072, 0.12, 0, 0.06, 0, 14);
      const glass = new Mesh(new CylinderGeometry(0.035, 0.06, 0.22, 14), new MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: lampOn ? 0.9 : 0.12 }));
      glass.position.set(0, 0.23, 0);
      group.add(glass);
      cyl('#484d5e', 0.026, 0.036, 0.07, 0, 0.375, 0, 14);
      break;
    }
    case 'desk_lamp': {
      cyl(c, 0.085, 0.09, 0.025, 0, 0.012, 0, 14);
      const arm1 = cyl(c, 0.014, 0.014, 0.24, -0.02, 0.13, 0, 8);
      arm1.rotation.z = 0.26;
      const arm2 = cyl(c, 0.014, 0.014, 0.22, 0.01, 0.32, 0, 8);
      arm2.rotation.z = -0.45;
      const hood = new Mesh(new CylinderGeometry(0.035, 0.075, 0.11, 14), new MeshStandardMaterial({ color: c, roughness: 0.45, emissive: '#ffd280', emissiveIntensity: lampOn ? 0.4 : 0.02 }));
      hood.position.set(0.08, 0.39, 0);
      hood.rotation.z = -0.65;
      group.add(hood);
      break;
    }
    case 'wall_sconce': {
      box(METAL, 0.08, 0.08, 0.04, 0, 0.04, 0.02, 0.012);
      box(METAL, 0.025, 0.025, 0.1, 0, 0.04, 0.08, 0.006);
      const shade = new Mesh(new CylinderGeometry(0.045, 0.1, 0.12, 14), new MeshStandardMaterial({ color: c, roughness: 0.55, emissive: '#ffbe6b', emissiveIntensity: lampOn ? 0.75 : 0.06 }));
      shade.position.set(0, -0.03, 0.12);
      group.add(shade);
      break;
    }
    case 'string_lights': {
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const x = -w / 2 + 0.08 + t * (w - 0.16);
        const y = -Math.sin(t * Math.PI) * 0.16 + 0.06;
        const bulb = new Mesh(new SphereGeometry(0.028, 10, 8), new MeshStandardMaterial({ color: c, emissive: '#ffc95c', emissiveIntensity: lampOn ? 1.3 : 0.15 }));
        bulb.position.set(x, y, 0.03);
        group.add(bulb);
      }
      box('#3a3f4d', w - 0.06, 0.014, 0.014, 0, 0.08, 0.02, 0.004);
      break;
    }
    // ── Pets ────────────────────────────────────────────────────────────
    case 'aquarium': {
      box('#3a3f4d', w, 0.045, d, 0, 0.022, 0, 0.01);
      box('#3a3f4d', w, 0.045, d, 0, h - 0.022, 0, 0.01);
      const water = new Mesh(new BoxGeometry(w - 0.04, h - 0.09, d - 0.04), new MeshStandardMaterial({ color: c, roughness: 0.15, transparent: true, opacity: 0.55 }));
      water.position.set(0, h / 2, 0);
      group.add(water);
      box('#d9c3a5', w - 0.07, 0.04, d - 0.07, 0, 0.06, 0, 0.01);
      for (const sx of [-0.18, 0.16]) cyl('#4fa87a', 0.022, 0.03, 0.2, sx, 0.17, -0.04, 8);
      box('#e57c3b', 0.07, 0.04, 0.02, 0.02, 0.26, 0.02, 0.015);
      break;
    }
    case 'pet_bird': {
      const body = new Mesh(new SphereGeometry(0.075, 14, 12), mat(c, 0.8));
      body.scale.set(0.95, 0.9, 1.25);
      body.position.set(0, 0.09, 0);
      group.add(body);
      const head = new Mesh(new SphereGeometry(0.05, 12, 10), mat('#c48a62', 0.8));
      head.position.set(0, 0.155, 0.055);
      group.add(head);
      box('#e5a844', 0.022, 0.02, 0.04, 0, 0.15, 0.11, 0.006);
      break;
    }
    case 'pet_cat': {
      const body = new Mesh(new SphereGeometry(0.125, 14, 12), mat(c, 0.85));
      body.scale.set(0.95, 0.85, 1.35);
      body.position.set(0, 0.12, 0);
      body.castShadow = true;
      group.add(body);
      const head = new Mesh(new SphereGeometry(0.085, 14, 12), mat(c, 0.85));
      head.position.set(0, 0.24, 0.11);
      group.add(head);
      for (const s of [-1, 1]) {
        const ear = new Mesh(new CylinderGeometry(0.004, 0.032, 0.06, 4), mat(c, 0.85));
        ear.position.set(s * 0.05, 0.33, 0.11);
        group.add(ear);
      }
      cyl(c, 0.022, 0.025, 0.18, 0, 0.18, -0.18, 10).rotation.x = -0.5;
      break;
    }
    case 'pet_dog': {
      box(c, 0.22, 0.16, 0.34, 0, 0.18, 0, 0.06);
      box('#fffcf6', 0.19, 0.1, 0.14, 0, 0.18, 0.14, 0.04);
      const head = new Mesh(new SphereGeometry(0.09, 14, 12), mat(c, 0.85));
      head.position.set(0, 0.28, 0.16);
      group.add(head);
      for (const s of [-1, 1]) {
        const ear = new Mesh(new CylinderGeometry(0.008, 0.036, 0.075, 4), mat(c, 0.85));
        ear.position.set(s * 0.06, 0.37, 0.15);
        group.add(ear);
        cyl('#fffcf6', 0.026, 0.024, 0.11, s * 0.07, 0.055, 0.11, 8);
        cyl('#fffcf6', 0.026, 0.024, 0.11, s * 0.07, 0.055, -0.11, 8);
      }
      break;
    }
    case 'pet_frog': {
      const body = new Mesh(new SphereGeometry(0.095, 14, 12), mat(c, 0.6));
      body.scale.set(1.15, 0.8, 1.1);
      body.position.set(0, 0.08, 0);
      group.add(body);
      for (const s of [-1, 1]) {
        const eye = new Mesh(new SphereGeometry(0.028, 10, 8), mat('#ffd97d', 0.2));
        eye.position.set(s * 0.055, 0.145, 0.065);
        group.add(eye);
      }
      break;
    }
    case 'cat_tree':
      box(c, w, 0.05, d, 0, 0.025, 0, 0.015);
      box(WOOD, 0.36, 0.36, 0.36, -0.04, 0.23, 0, 0.025);
      box('#3a291e', 0.16, 0.18, 0.03, -0.04, 0.22, 0.175, 0.03);
      cyl('#e5cca8', 0.045, 0.045, 0.56, 0.14, 0.33, 0, 12);
      box(c, 0.44, 0.045, 0.38, 0.04, 0.62, 0, 0.015);
      cyl('#e5cca8', 0.045, 0.045, 0.68, -0.06, 0.98, 0, 12);
      box(c, 0.36, 0.06, 0.36, -0.06, h - 0.03, 0, 0.02);
      break;
    case 'cactus_scratcher':
      box(WOOD, w, 0.045, d, 0, 0.022, 0, 0.015);
      cyl(c, 0.065, 0.072, h - 0.08, 0, h / 2, 0, 14);
      cyl(c, 0.042, 0.042, 0.2, -0.1, 0.44, 0, 10);
      box(c, 0.1, 0.06, 0.06, -0.05, 0.36, 0, 0.02);
      cyl(c, 0.042, 0.042, 0.18, 0.1, 0.54, 0, 10);
      box(c, 0.1, 0.06, 0.06, 0.05, 0.47, 0, 0.02);
      break;
    case 'pet_bed':
      cyl(c, w / 2, w / 2, 0.15, 0, 0.075, 0, 22);
      cyl('#e8c8ae', w * 0.38, w * 0.38, 0.12, 0, 0.095, 0, 20);
      break;
    case 'cat_house':
      box(c, w, h, d, 0, h / 2, 0, 0.03);
      cyl('#3a291e', 0.12, 0.12, 0.04, 0, h * 0.44, d / 2 - 0.01, 16).rotation.x = Math.PI / 2;
      break;
    case 'cat_steps':
      box(c, 0.24, 0.04, d, -0.22, -0.18, 0, 0.012);
      box(c, 0.24, 0.04, d, 0, 0, 0, 0.012);
      box(c, 0.24, 0.04, d, 0.22, 0.18, 0, 0.012);
      break;
    case 'pet_bowl':
      for (const [sx, fill] of [[-0.095, '#8c5a38'], [0.095, '#8ad4e6']] as const) {
        cyl(c, 0.085, 0.095, 0.07, sx, 0.035, 0, 16);
        cyl(fill, 0.065, 0.065, 0.074, sx, 0.036, 0, 14);
      }
      break;
    case 'litter_box':
      box(c, w, h, d, 0, h / 2, 0, 0.025);
      box('#d9c3a5', w - 0.08, h - 0.02, d - 0.08, 0, h / 2 + 0.015, 0, 0.015);
      break;
    case 'hamster_cage': {
      box(c, w, 0.11, d, 0, 0.055, 0, 0.02);
      const glass = new Mesh(new BoxGeometry(w - 0.03, 0.2, d - 0.03), new MeshStandardMaterial({ color: '#d8edf5', roughness: 0.15, transparent: true, opacity: 0.4 }));
      glass.position.set(0, 0.21, 0);
      group.add(glass);
      cyl('#ebc13b', 0.065, 0.065, 0.04, 0.08, 0.17, -0.02, 16).rotation.x = Math.PI / 2;
      break;
    }
    case 'terrarium': {
      box('#3a3f4d', w, 0.045, d, 0, 0.022, 0, 0.01);
      box('#3a3f4d', w, 0.045, d, 0, h - 0.022, 0, 0.01);
      const glass = new Mesh(new BoxGeometry(w - 0.04, h - 0.09, d - 0.04), new MeshStandardMaterial({ color: '#c7e6cf', roughness: 0.15, transparent: true, opacity: 0.36 }));
      glass.position.set(0, h / 2, 0);
      group.add(glass);
      box('#8d5b3a', w - 0.08, 0.08, d - 0.08, 0, 0.08, 0, 0.015);
      cyl(c, 0.03, 0.08, 0.24, 0, 0.22, 0, 10);
      break;
    }
    case 'yarn_ball': {
      const ball = new Mesh(new SphereGeometry(0.085, 16, 14), mat(c, 0.9));
      ball.position.set(0, 0.085, 0);
      ball.castShadow = true;
      group.add(ball);
      cyl(c, 0.012, 0.012, 0.14, 0.09, 0.015, 0.04, 8).rotation.z = Math.PI / 2;
      break;
    }
    // ── Plants & Garden ─────────────────────────────────────────────────
    case 'bamboo_stalks':
      for (const [bx, bz, bh] of [[-0.08, 0, h], [0.06, -0.05, h * 0.88], [0.02, 0.08, h * 0.78]] as const) {
        cyl(c, 0.026, 0.032, bh, bx, bh / 2, bz, 10);
        for (const ny of [0.35, 0.72, 1.08]) {
          if (ny < bh) cyl('#4e7d44', 0.034, 0.034, 0.018, bx, ny, bz, 10);
        }
      }
      break;
    case 'beehive':
      for (const [by, r] of [[0.08, 0.18], [0.18, 0.21], [0.28, 0.19], [0.37, 0.14], [0.44, 0.08]] as const) {
        cyl(c, r, r * 1.04, 0.09, 0, by, 0, 18);
      }
      cyl('#2c221b', 0.042, 0.042, 0.05, 0, 0.18, 0.19, 12).rotation.x = Math.PI / 2;
      break;
    case 'garden_bush': {
      for (const [bx, by, bz, r] of [[0, 0.34, 0, 0.34], [-0.2, 0.24, 0.12, 0.22], [0.22, 0.24, -0.08, 0.22], [0.05, 0.26, 0.2, 0.2]] as const) {
        const s = new Mesh(new SphereGeometry(r, 14, 12), mat(c, 0.9));
        s.position.set(bx, by, bz);
        s.castShadow = true;
        group.add(s);
      }
      break;
    }
    case 'garden_fence':
      box(DARK_WOOD, w, 0.045, 0.035, 0, 0.18, 0, 0.008);
      box(DARK_WOOD, w, 0.045, 0.035, 0, 0.42, 0, 0.008);
      for (let i = -3; i <= 3; i++) {
        box(c, 0.1, h, 0.045, i * (w / 7), h / 2, 0, 0.015);
      }
      break;
    case 'flower_patch': {
      for (const [fx, fz, fh, col] of [[-0.16, 0.05, 0.3, c], [0, -0.06, 0.34, '#ebc13b'], [0.16, 0.06, 0.26, '#8474b8'], [-0.06, 0.12, 0.24, '#fffcf6']] as const) {
        cyl('#4e8c58', 0.015, 0.018, fh, fx, fh / 2, fz, 8);
        const fl = new Mesh(new SphereGeometry(0.055, 10, 8), mat(col, 0.7));
        fl.position.set(fx, fh + 0.02, fz);
        group.add(fl);
      }
      break;
    }
    case 'hay_bale':
      box(c, w, h, d, 0, h / 2, 0, 0.06);
      for (const sx of [-w * 0.24, w * 0.24]) {
        box('#6ea858', 0.055, h + 0.015, d + 0.015, sx, h / 2, 0, 0.015);
      }
      break;
    case 'mushroom_cluster': {
      for (const [mx, mz, mh, r] of [[-0.1, -0.04, 0.2, 0.11], [0.11, -0.02, 0.15, 0.09], [0, 0.1, 0.12, 0.08]] as const) {
        cyl(CREAM, r * 0.36, r * 0.44, mh, mx, mh / 2, mz, 10);
        const cap = new Mesh(new SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(c, 0.8));
        cap.position.set(mx, mh - 0.01, mz);
        cap.castShadow = true;
        group.add(cap);
      }
      break;
    }
    case 'patio_umbrella':
      cyl('#7c8294', 0.26, 0.28, 0.07, 0, 0.035, 0, 16);
      cyl(WOOD, 0.028, 0.032, h - 0.26, 0, (h - 0.26) / 2, 0, 12);
      cyl(c, 0.04, w / 2, 0.36, 0, h - 0.18, 0, 8);
      break;
    case 'wooden_pergola':
      for (const [lx, lz] of [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, d / 2 - 0.06]] as const) {
        box(c, 0.1, h, 0.1, lx, h / 2, lz, 0.015);
      }
      for (const sz of [-d / 2 + 0.06, d / 2 - 0.06]) box(c, w + 0.12, 0.1, 0.08, 0, h - 0.05, sz, 0.015);
      for (let i = -2; i <= 2; i++) box(DARK_WOOD, 0.07, 0.08, d + 0.12, i * (w / 5), h + 0.02, 0, 0.012);
      break;
    case 'potted_cactus':
      cyl('#e894b0', 0.13, 0.1, 0.22, 0, 0.11, 0, 14);
      cyl(c, 0.06, 0.065, 0.48, 0, 0.44, 0, 12);
      cyl(c, 0.038, 0.038, 0.18, -0.09, 0.46, 0, 10);
      cyl(c, 0.038, 0.038, 0.16, 0.09, 0.52, 0, 10);
      break;
    case 'hanging_plant': {
      cyl(WOOD, 0.12, 0.08, 0.14, 0, -0.14, 0, 14);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const rope = cyl('#d9c3a5', 0.008, 0.008, 0.46, Math.cos(a) * 0.05, 0.12, Math.sin(a) * 0.05, 6);
        rope.rotation.z = Math.cos(a) * 0.2;
        rope.rotation.x = -Math.sin(a) * 0.2;
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const lf = new Mesh(new SphereGeometry(0.08, 10, 8), mat(c, 0.85));
        lf.position.set(Math.cos(a) * 0.1, -0.1, Math.sin(a) * 0.1);
        group.add(lf);
      }
      break;
    }
    case 'snake_plant':
      cyl('#eef1f5', 0.14, 0.12, 0.24, 0, 0.12, 0, 16);
      for (const [lx, lz, lh, rz] of [[-0.05, 0, 0.56, 0.12], [0.05, 0.03, 0.62, -0.1], [0, -0.05, 0.5, 0.04], [-0.02, 0.06, 0.44, -0.06]] as const) {
        const blade = box(c, 0.055, lh, 0.018, lx, 0.22 + lh / 2, lz, 0.008);
        blade.rotation.z = rz;
      }
      break;
    case 'monstera_plant': {
      cyl(WOOD, 0.16, 0.14, 0.3, 0, 0.22, 0, 16);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        cyl(DARK_WOOD, 0.02, 0.02, 0.36, Math.cos(a) * 0.17, 0.18, Math.sin(a) * 0.17, 8);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        cyl('#3b6e44', 0.014, 0.016, 0.5, Math.cos(a) * 0.08, 0.58, Math.sin(a) * 0.08, 8);
        const lf = new Mesh(new SphereGeometry(0.14, 12, 10), mat(c, 0.8));
        lf.scale.set(1.2, 0.22, 1.0);
        lf.position.set(Math.cos(a) * 0.16, 0.82 + (i % 2) * 0.12, Math.sin(a) * 0.16);
        group.add(lf);
      }
      break;
    }
    case 'garden_pot': {
      // Cozy tapered garden pot with rim, tilled dry/watered soil, and generic plant growth
      const potH = h - 0.02;
      const topR = Math.min(w, d) * 0.44;
      const botR = topR * 0.72;
      cyl(c, topR, botR, potH - 0.06, 0, (potH - 0.06) / 2, 0, 14);
      cyl(c, topR + 0.035, topR + 0.02, 0.075, 0, potH - 0.035, 0, 14);
      const watered = Boolean(item.plantWatered);
      const soil = new Mesh(
        new CylinderGeometry(topR - 0.03, topR - 0.04, 0.04, 14),
        new MeshStandardMaterial({
          map: soilTexture(watered),
          roughness: watered ? 0.36 : 0.94,
          metalness: watered ? 0.05 : 0,
        }),
      );
      soil.position.y = potH - 0.035;
      soil.receiveShadow = true;
      group.add(soil);
      if (item.plantStage && item.plantStage !== 'empty') {
        const plant = buildGenericPlant(item.plantStage);
        plant.position.y = potH - 0.02;
        group.add(plant);
      }
      break;
    }
    case 'planter_box':
      box(c, w, h - 0.06, d, 0, 0.04 + (h - 0.06) / 2, 0, 0.025);
      box('#7a5338', w - 0.08, 0.04, d - 0.08, 0, h - 0.03, 0, 0.01);
      for (const sx of [-w * 0.36, w * 0.36]) {
        cyl('#3a3f4d', 0.04, 0.04, d * 0.9, sx, 0.04, 0, 10).rotation.x = Math.PI / 2;
      }
      break;
    case 'garden_rock': {
      for (const [rx, ry, rz, r] of [[-0.1, 0.16, 0, 0.24], [0.18, 0.12, 0.12, 0.16], [0.06, 0.11, -0.14, 0.14]] as const) {
        const st = new Mesh(new SphereGeometry(r, 10, 8), mat(c, 0.9));
        st.scale.set(1.15, 0.72, 1.0);
        st.position.set(rx, ry, rz);
        st.castShadow = true;
        group.add(st);
      }
      break;
    }
    case 'seedling_tray':
      box(c, w, 0.1, d, 0, 0.05, 0, 0.015);
      for (const sx of [-0.12, 0, 0.12]) {
        for (const sz of [-0.06, 0.06]) {
          cyl('#6ea858', 0.01, 0.012, 0.08, sx, 0.13, sz, 6);
          box('#76b862', 0.05, 0.014, 0.024, sx, 0.17, sz, 0.005);
        }
      }
      break;
    case 'pine_tree':
      cyl(DARK_WOOD, 0.08, 0.11, 0.42, 0, 0.21, 0, 10);
      cyl(c, 0.04, 0.44, 0.68, 0, 0.72, 0, 10);
      cyl(c, 0.03, 0.36, 0.64, 0, 1.18, 0, 10);
      cyl(c, 0.02, 0.24, 0.56, 0, 1.6, 0, 10);
      break;
    case 'oak_tree': {
      cyl(DARK_WOOD, 0.09, 0.12, 0.9, 0, 0.45, 0, 10);
      for (const [ox, oy, oz, r] of [[0, 1.48, 0, 0.48], [-0.26, 1.24, 0.14, 0.32], [0.28, 1.28, -0.1, 0.32]] as const) {
        const crown = new Mesh(new SphereGeometry(r, 14, 12), mat(c, 0.9));
        crown.position.set(ox, oy, oz);
        crown.castShadow = true;
        group.add(crown);
      }
      break;
    }
    case 'wooden_trellis':
      for (const sx of [-w / 2 + 0.03, 0, w / 2 - 0.03]) box(c, 0.05, h, 0.04, sx, 0, 0, 0.008);
      for (const sy of [-h / 2 + 0.03, -h / 6, h / 6, h / 2 - 0.03]) box(c, w, 0.05, 0.04, 0, sy, 0, 0.008);
      break;
    case 'ceramic_vase':
      cyl(c, 0.11, 0.075, 0.22, 0, 0.11, 0, 16);
      cyl(CREAM, 0.075, 0.11, 0.12, 0, 0.28, 0, 16);
      cyl(c, 0.055, 0.045, 0.09, 0, 0.38, 0, 16);
      break;
    case 'wall_ivy': {
      for (const [ix, iy, r] of [[-0.18, 0.22, 0.1], [0, 0.14, 0.11], [0.18, 0.2, 0.09], [-0.1, -0.02, 0.1], [0.12, -0.06, 0.11], [-0.04, -0.22, 0.09]] as const) {
        const lf = new Mesh(new SphereGeometry(r, 10, 8), mat(c, 0.85));
        lf.scale.set(1.1, 1.0, 0.35);
        lf.position.set(ix, iy, 0.03);
        group.add(lf);
      }
      break;
    }
    // ── Sofas & Armchairs ───────────────────────────────────────────────
    case 'sectional_sofa':
      box(c, w, 0.26, 0.88, 0, 0.23, -d / 2 + 0.44, 0.06);
      box(c, w, 0.52, 0.22, 0, 0.58, -d / 2 + 0.11, 0.07);
      box(c, 0.88, 0.26, d, w / 2 - 0.44, 0.23, 0, 0.06);
      box(c, 0.22, 0.52, d, w / 2 - 0.11, 0.58, 0, 0.07);
      box(c, 0.2, 0.42, 0.86, -w / 2 + 0.1, 0.46, -d / 2 + 0.44, 0.06);
      legs(DARK_WOOD, w, d, 0.12);
      break;
    case 'chaise_sofa':
      legs(DARK_WOOD, w, d, 0.12);
      box(c, w, 0.26, 0.88, 0, 0.23, -d / 2 + 0.44, 0.06);
      box(c, w, 0.52, 0.22, 0, 0.58, -d / 2 + 0.11, 0.07);
      box(c, 0.84, 0.26, d, w / 2 - 0.42, 0.23, 0, 0.06);
      for (const s of [-1, 1]) box(c, 0.2, 0.42, 0.86, s * (w / 2 - 0.1), 0.46, -d / 2 + 0.44, 0.06);
      break;
    case 'recliner_chair':
      legs(DARK_WOOD, w - 0.08, 0.82, 0.12);
      box(c, w, 0.26, 0.84, 0, 0.25, -0.14, 0.06);
      box(c, w - 0.12, 0.68, 0.22, 0, 0.7, -0.46, 0.08);
      for (const s of [-1, 1]) box(c, 0.18, 0.42, 0.8, s * (w / 2 - 0.09), 0.48, -0.14, 0.06);
      box(c, w - 0.22, 0.14, 0.36, 0, 0.28, 0.38, 0.05).rotation.x = 0.28;
      break;
    case 'loveseat_sofa':
      legs(DARK_WOOD, w, d, 0.12);
      box(c, w, 0.26, d, 0, 0.24, 0, 0.07);
      box(c, w, 0.52, 0.22, 0, 0.56, -d / 2 + 0.11, 0.08);
      for (const s of [-1, 1]) box(c, 0.2, 0.42, d - 0.04, s * (w / 2 - 0.1), 0.46, 0.02, 0.07);
      break;
    case 'wingback_chair':
      legs(DARK_WOOD, w, d, 0.16);
      box(c, w, 0.22, d, 0, 0.27, 0, 0.06);
      box(c, w - 0.08, 0.68, 0.2, 0, 0.7, -d / 2 + 0.1, 0.08);
      for (const s of [-1, 1]) box(c, 0.16, 0.44, d - 0.06, s * (w / 2 - 0.08), 0.5, 0.02, 0.06);
      break;
    case 'modular_ottoman':
      legs(DARK_WOOD, w, d, 0.12);
      box(c, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0, 0.07);
      break;
    // ── Tables ──────────────────────────────────────────────────────────
    case 'cloth_table':
      legs(WOOD, w - 0.12, d - 0.12, h - 0.08, 0.055);
      box('#f3f5f8', w, 0.32, d, 0, h - 0.16, 0, 0.04);
      box(c, w + 0.02, 0.055, d + 0.02, 0, h - 0.31, 0, 0.02);
      break;
    case 'oval_coffee_table':
      cyl(c, w / 2, w / 2, 0.055, 0, h - 0.028, 0, 24).scale.set(1, 1, d / w);
      cyl(WOOD, w * 0.36, w * 0.36, 0.035, 0, 0.16, 0, 20).scale.set(1, 1, d / w);
      legs(DARK_WOOD, w * 0.62, d * 0.62, h - 0.05, 0.045);
      break;
    case 'round_table':
      cyl(c, w / 2, w / 2, 0.06, 0, h - 0.03, 0, 24);
      cyl(DARK_WOOD, 0.07, 0.09, h - 0.1, 0, (h - 0.1) / 2, 0, 14);
      cyl(DARK_WOOD, 0.28, 0.32, 0.06, 0, 0.03, 0, 18);
      break;
    case 'kotatsu_table':
      box(c, w, 0.32, d, 0, 0.16, 0, 0.09);
      box(WOOD, w * 0.78, 0.065, d * 0.78, 0, h - 0.032, 0, 0.02);
      break;
    case 'picnic_table':
      box(c, w, 0.06, 0.74, 0, h - 0.03, 0, 0.015);
      for (const sz of [-0.56, 0.56]) box(c, w, 0.055, 0.28, 0, 0.44, sz, 0.015);
      for (const sx of [-w * 0.34, w * 0.34]) {
        box(DARK_WOOD, 0.07, 0.06, d * 0.88, sx, 0.4, 0, 0.01);
        for (const [sz, rx] of [[-0.26, 0.34], [0.26, -0.34]] as const) {
          box(DARK_WOOD, 0.065, 0.78, 0.065, sx, 0.37, sz, 0.012).rotation.x = rx;
        }
      }
      break;
    case 'side_table':
      cyl(c, w / 2, w / 2, 0.05, 0, h - 0.025, 0, 18);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        cyl(DARK_WOOD, 0.024, 0.018, h - 0.04, Math.cos(a) * 0.16, (h - 0.04) / 2, Math.sin(a) * 0.16, 10);
      }
      break;
    // ── Wall Decorations ────────────────────────────────────────────────
    case 'acoustic_panel':
      box(c, w, h, 0.03, 0, 0, 0.015, 0.008);
      for (let i = -2; i <= 2; i++) {
        box('#343845', w - 0.04, 0.055, 0.045, 0, i * (h / 5.5), 0.04, 0.012);
      }
      break;
    case 'oval_art': {
      const frame = cyl(c, w / 2, w / 2, 0.04, 0, 0, 0.02, 22);
      frame.rotation.x = Math.PI / 2;
      frame.scale.set(1, 1, h / w);
      const canvas = cyl('#e6b88a', w * 0.41, w * 0.41, 0.046, 0, 0, 0.022, 22);
      canvas.rotation.x = Math.PI / 2;
      canvas.scale.set(1, 1, h / w);
      break;
    }
    case 'vinyl_frame':
      box(c, w * 0.72, h, 0.04, -w * 0.12, 0, 0.02, 0.012);
      box('#e6b88a', w * 0.62, h - 0.08, 0.046, -w * 0.12, 0, 0.022, 0.008);
      cyl('#2c303b', h * 0.42, h * 0.42, 0.018, w * 0.22, 0, 0.015, 20).rotation.x = Math.PI / 2;
      cyl('#e05852', h * 0.14, h * 0.14, 0.022, w * 0.22, 0, 0.018, 14).rotation.x = Math.PI / 2;
      break;
    case 'striped_awning': {
      const canopy = new Group();
      for (let i = 0; i < 6; i++) {
        const sx = -w / 2 + (i + 0.5) * (w / 6);
        const col = i % 2 === 0 ? c : '#fffcf6';
        box(col, w / 6 + 0.005, 0.045, d, sx, 0, d / 2, 0.008);
      }
      canopy.rotation.x = 0.42;
      canopy.position.set(0, 0.1, 0);
      group.add(canopy);
      break;
    }
    case 'wall_banner':
      cyl(DARK_WOOD, 0.016, 0.016, w + 0.1, 0, h / 2 - 0.03, 0.025, 10).rotation.z = Math.PI / 2;
      box(c, w, h - 0.12, 0.02, 0, -0.02, 0.025, 0.008);
      box('#e5b864', w * 0.65, 0.035, 0.026, 0, -h * 0.28, 0.028, 0.005);
      break;
    case 'birdhouse':
      box(WOOD, w * 0.78, h * 0.56, d * 0.78, 0, -0.04, d * 0.4, 0.015);
      cyl(c, 0.015, w * 0.62, h * 0.42, 0, 0.16, d * 0.4, 4).rotation.y = Math.PI / 4;
      cyl('#2c221b', 0.045, 0.045, 0.03, 0, -0.02, d * 0.78, 12).rotation.x = Math.PI / 2;
      cyl(DARK_WOOD, 0.01, 0.01, 0.06, 0, -0.1, d * 0.82, 8).rotation.x = Math.PI / 2;
      break;
    case 'cuckoo_clock':
      box(c, w, h * 0.52, 0.1, 0, 0.04, 0.05, 0.015);
      cyl(DARK_WOOD, 0.015, w * 0.72, 0.18, 0, 0.24, 0.05, 4).rotation.y = Math.PI / 4;
      cyl('#fffcf6', 0.08, 0.08, 0.02, 0, 0.04, 0.105, 16).rotation.x = Math.PI / 2;
      cyl(DARK_WOOD, 0.01, 0.01, 0.18, 0, -0.18, 0.05, 8);
      cyl('#d9a441', 0.038, 0.038, 0.02, 0, -0.26, 0.05, 12).rotation.x = Math.PI / 2;
      break;
    case 'wall_clock':
      cyl(c, w / 2, w / 2, 0.04, 0, 0, 0.02, 22).rotation.x = Math.PI / 2;
      box('#343942', 0.02, w * 0.3, 0.02, 0, w * 0.12, 0.045, 0.005);
      box('#343942', w * 0.24, 0.02, 0.02, w * 0.1, 0, 0.045, 0.005);
      break;
    case 'curtains_open':
      cyl(METAL, 0.016, 0.016, w + 0.14, 0, h / 2 - 0.04, 0.07, 10).rotation.z = Math.PI / 2;
      for (const sx of [-w / 2 + 0.18, w / 2 - 0.18]) {
        box(c, 0.34, h - 0.06, 0.06, sx, -0.03, 0.07, 0.025);
      }
      break;
    case 'curtains_closed':
      cyl(METAL, 0.016, 0.016, w + 0.14, 0, h / 2 - 0.04, 0.07, 10).rotation.z = Math.PI / 2;
      for (let i = -2; i <= 2; i++) {
        box(c, w / 5.1, h - 0.06, 0.065, i * (w / 5.2), -0.03, 0.07, 0.025);
      }
      break;
    case 'wall_heart':
      cyl(c, 0.12, 0.12, 0.04, -0.085, 0.06, 0.02, 16).rotation.x = Math.PI / 2;
      cyl(c, 0.12, 0.12, 0.04, 0.085, 0.06, 0.02, 16).rotation.x = Math.PI / 2;
      box(c, 0.24, 0.24, 0.04, 0, -0.04, 0.02, 0.012).rotation.z = Math.PI / 4;
      break;
    case 'round_mirror':
      cyl(c, w / 2, w / 2, 0.045, 0, 0, 0.022, 24).rotation.x = Math.PI / 2;
      cyl('#d8edf5', w * 0.42, w * 0.42, 0.05, 0, 0, 0.025, 24).rotation.x = Math.PI / 2;
      break;
    case 'pegboard':
      box(c, w, h, 0.035, 0, 0, 0.018, 0.012);
      box(CREAM, w * 0.45, 0.028, 0.11, -w * 0.16, 0.12, 0.075, 0.008);
      box(CREAM, w * 0.48, 0.028, 0.11, w * 0.14, -0.16, 0.075, 0.008);
      break;
    case 'wall_radiator':
      for (let i = -4; i <= 4; i++) {
        box(c, 0.065, h, d - 0.03, i * (w / 9.5), 0, d / 2, 0.02);
      }
      box(METAL, w + 0.04, 0.03, 0.03, 0, h * 0.34, d * 0.45, 0.008);
      box(METAL, w + 0.04, 0.03, 0.03, 0, -h * 0.34, d * 0.45, 0.008);
      break;
    case 'towel_warmer':
      for (const sx of [-w / 2 + 0.04, w / 2 - 0.04]) cyl('#e4e8ee', 0.018, 0.018, h, sx, 0, 0.07, 10);
      for (const sy of [-0.36, -0.12, 0.12, 0.36]) cyl('#e4e8ee', 0.014, 0.014, w - 0.06, 0, sy, 0.07, 10).rotation.z = Math.PI / 2;
      box(c, w * 0.65, 0.24, 0.045, 0, 0.24, 0.085, 0.015);
      box('#c98854', w * 0.65, 0.24, 0.045, 0, -0.24, 0.085, 0.015);
      break;
    case 'hex_shelf':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const side = box(c, 0.25, 0.04, d, Math.cos(a) * 0.2, Math.sin(a) * 0.2, d / 2, 0.01);
        side.rotation.z = a + Math.PI / 2;
      }
      break;
    case 'strap_shelf':
      box(c, w, 0.038, d, 0, -0.06, d / 2, 0.01);
      for (const sx of [-w * 0.34, w * 0.34]) {
        box('#3a3f4d', 0.032, 0.24, 0.02, sx, 0.04, 0.02, 0.006);
        box('#3a3f4d', 0.032, 0.02, d, sx, -0.08, d / 2, 0.006);
      }
      break;
    case 'double_shelf':
      for (const sy of [-0.18, 0.16]) box(c, w, 0.038, d, 0, sy, d / 2, 0.01);
      for (const sx of [-w * 0.36, w * 0.36]) box(METAL, 0.03, h, 0.03, sx, 0, 0.03, 0.006);
      break;
    case 'wall_tiles':
      box(c, w, h, 0.035, 0, 0, 0.018, 0.01);
      for (const p of [-w / 6, w / 6]) {
        box('#b8c2d1', 0.014, h - 0.02, 0.04, p, 0, 0.02, 0.003);
        box('#b8c2d1', w - 0.02, 0.014, 0.04, 0, p, 0.02, 0.003);
      }
      box('#5b8cc4', 0.12, 0.12, 0.042, 0, 0, 0.02, 0.005);
      break;
    case 'memo_board':
      box('#484d5e', w, h, 0.035, 0, 0, 0.018, 0.01);
      box(c, w - 0.07, h - 0.07, 0.04, 0, 0, 0.02, 0.006);
      box('#ffd97d', 0.14, 0.14, 0.01, -0.2, 0.08, 0.042, 0.003);
      box('#e8a2b8', 0.15, 0.12, 0.01, 0.16, -0.05, 0.042, 0.003);
      box('#9ad8eb', 0.12, 0.12, 0.01, 0.02, 0.12, 0.042, 0.003);
      break;
    case 'wood_slat_panel':
      box('#2c303b', w, h, 0.025, 0, 0, 0.012, 0.006);
      for (let i = -3; i <= 3; i++) {
        box(c, 0.075, h - 0.02, 0.04, i * (w / 7.4), 0, 0.03, 0.008);
      }
      break;
    // ── Windows ─────────────────────────────────────────────────────────
    case 'window_shutter':
      box(c, w, h, 0.05, 0, 0, 0.025, 0.012);
      for (let i = -4; i <= 4; i++) {
        box(DARK_WOOD, w - 0.08, 0.035, 0.035, 0, i * (h / 10), 0.048, 0.006);
      }
      break;
    case 'oval_window':
    case 'casement_window':
    case 'gothic_window':
    case 'round_window':
    case 'arched_window':
    case 'blinds_window':
    case 'panoramic_window': {
      const frameCol = item.type === 'blinds_window' ? '#eef1f5' : c;
      const ft = 0.08;
      const jambD = 0.21;
      const jambZ = -0.055;
      const skyMat = new MeshStandardMaterial({
        color: '#b8e0f5',
        roughness: 0.08,
        metalness: 0.16,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        emissive: '#ffd296',
        emissiveIntensity: 0.14,
      });
      const glow = new PointLight(0xffb878, 1.35, 5.0, 1.4);
      glow.position.set(0, h * 0.45, 0.72);
      group.add(glow);
      const beamMat = new MeshBasicMaterial({
        color: 0xffc890,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const beam = new Mesh(new PlaneGeometry(w * 1.12, 1.9), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, -item.position[1] + 0.012, 1.08);
      group.add(beam);
      registerLiveWindow(skyMat, glow, beamMat, lighting, true);

      if (item.type === 'round_window' || item.type === 'oval_window') {
        const rx = w / 2 - ft / 2;
        const ry = h / 2 - ft / 2;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const seg = box(frameCol, (Math.PI * Math.max(w, h)) / 15, ft, jambD, Math.cos(a) * rx, h / 2 + Math.sin(a) * ry, jambZ, 0.012);
          seg.rotation.z = a + Math.PI / 2;
        }
        const glass = new Mesh(new CylinderGeometry(w * 0.43, w * 0.43, 0.01, 24), skyMat);
        glass.rotation.x = Math.PI / 2;
        glass.scale.set(1, 1, h / w);
        glass.position.set(0, h / 2, -0.02);
        glass.userData.sharedMap = true;
        group.add(glass);
        if (item.type === 'round_window') {
          box(frameCol, 0.04, h - ft * 1.6, 0.04, 0, h / 2, -0.01, 0.008);
          box(frameCol, w - ft * 1.6, 0.04, 0.04, 0, h / 2, -0.01, 0.008);
        }
      } else if (item.type === 'arched_window' || item.type === 'gothic_window') {
        const rx = w / 2 - ft / 2;
        const archY = Math.max(0.2, h - w / 2);
        box(frameCol, w, ft, jambD, 0, ft / 2, jambZ, 0.012);
        box(frameCol, ft, archY, jambD, -w / 2 + ft / 2, archY / 2, jambZ, 0.012);
        box(frameCol, ft, archY, jambD, w / 2 - ft / 2, archY / 2, jambZ, 0.012);
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI;
          const seg = box(frameCol, (Math.PI * w) / 18, ft, jambD, Math.cos(a) * rx, archY + Math.sin(a) * rx, jambZ, 0.012);
          seg.rotation.z = a + Math.PI / 2;
        }
        const pane = new Mesh(new PlaneGeometry(w - ft * 1.8, archY - ft), skyMat);
        pane.position.set(0, archY / 2, -0.02);
        pane.userData.sharedMap = true;
        group.add(pane);
        const topPane = new Mesh(new CylinderGeometry(rx - ft * 0.4, rx - ft * 0.4, 0.01, 20), skyMat);
        topPane.rotation.x = Math.PI / 2;
        topPane.position.set(0, archY, -0.02);
        topPane.userData.sharedMap = true;
        group.add(topPane);
        box(frameCol, 0.04, h - ft * 1.8, 0.04, 0, h / 2, -0.01, 0.008);
        box(frameCol, w - ft * 1.6, 0.04, 0.04, 0, archY, -0.01, 0.008);
        box(frameCol, w + 0.06, 0.055, d + 0.06, 0, 0.028, 0.02, 0.012);
      } else {
        box(frameCol, w, ft, jambD, 0, h - ft / 2, jambZ, 0.015);
        box(frameCol, w, ft, jambD, 0, ft / 2, jambZ, 0.015);
        box(frameCol, ft, h - ft * 2, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.015);
        box(frameCol, ft, h - ft * 2, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.015);
        const pane = new Mesh(new PlaneGeometry(w - ft * 1.8, h - ft * 1.8), skyMat);
        pane.position.set(0, h / 2, -0.02);
        pane.userData.sharedMap = true;
        group.add(pane);
        if (item.type === 'casement_window') {
          box(frameCol, 0.045, h - ft * 1.6, 0.045, 0, h / 2, -0.01, 0.008);
          box(frameCol, w - ft * 1.6, 0.04, 0.04, 0, h / 2, -0.01, 0.008);
        } else if (item.type === 'panoramic_window') {
          for (const sx of [-w / 6, w / 6]) box(frameCol, 0.04, h - ft * 1.6, 0.04, sx, h / 2, -0.01, 0.008);
        } else if (item.type === 'blinds_window') {
          box(c, w - ft * 1.8, h * 0.34, 0.05, 0, h - ft - h * 0.17, 0.02, 0.012);
        }
        box(frameCol, w + 0.06, 0.055, d + 0.06, 0, 0.028, 0.02, 0.012);
      }
      break;
    }
  }

  // Align wall-mounted items built around y = 0 so their bounding box sits cleanly in y ∈ [0, h]
  const CENTERED_WALL_ITEMS = new Set<string>([
    'bunting_flags', 'towel_bar', 'toilet_paper', 'door_archway',
    'range_hood', 'kitchen_upper', 'kitchen_upper_open',
    'ceiling_fan', 'pendant_lamp', 'wall_sconce', 'string_lights',
    'cat_steps', 'hanging_plant', 'wooden_trellis', 'wall_ivy',
    'acoustic_panel', 'oval_art', 'vinyl_frame', 'striped_awning', 'wall_banner',
    'birdhouse', 'cuckoo_clock', 'wall_clock', 'curtains_open', 'curtains_closed',
    'wall_heart', 'round_mirror', 'pegboard', 'wall_radiator', 'towel_warmer',
    'hex_shelf', 'strap_shelf', 'double_shelf', 'wall_tiles', 'memo_board',
    'wood_slat_panel', 'window_shutter',
  ]);
  if (CENTERED_WALL_ITEMS.has(item.type)) {
    const zShift = item.type === 'door_archway' ? d / 2 : 0;
    for (const child of group.children) {
      child.position.y += h / 2;
      if (zShift) child.position.z += zShift;
    }
  }

  if (def.isLamp && lampOn && item.type !== 'floor_lamp' && item.type !== 'table_lamp') {
    const light = new PointLight(0xffb86c, 1.5, 4.2, 1.5);
    light.position.set(0, h * 0.65, 0);
    group.add(light);
  }

  return group;
}
