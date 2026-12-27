import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  PlaneGeometry, PointLight, SphereGeometry, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getCatalogItem } from './catalog';
import type { RoomItem } from '../state/room';

const WOOD = '#9c623e';
const DARK_WOOD = '#65402a';
const CREAM = '#f7eedc';
const METAL = '#6c757d';
const GLASS = '#9ad8eb';
const LEAF = '#568859';

export function buildFurnitureMesh(item: RoomItem, photoTexture?: Texture | null): Group {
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
    case 'window':
      box(c, w, h, 0.07, 0, h / 2, 0.035, 0.02);
      box(GLASS, w - 0.16, h - 0.18, 0.03, 0, h / 2, 0.055, 0);
      box(c, 0.05, h - 0.14, 0.05, 0, h / 2, 0.065, 0.01);
      box(c, w - 0.14, 0.05, 0.05, 0, h / 2, 0.065, 0.01);
      box(WOOD, w + 0.08, 0.06, d, 0, 0.03, d / 2, 0.02);
      break;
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
  }

  return group;
}
