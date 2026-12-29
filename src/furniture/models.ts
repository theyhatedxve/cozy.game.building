import {
  BoxGeometry, type BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PointLight, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { registerAppliance } from '../scene/applianceEffects';
import { registerDivisionDoor, registerWardrobeDoors } from '../scene/divisionDoors';
import { registerDrawer } from '../scene/storageEffects';
import { createShowerWaterRig, createSinkWaterRig, createTubWaterRig } from '../scene/waterEffects';
import { buildGenericPlant, soilTexture } from '../scene/gardenPlant';
import { createWindowGlassMaterial, registerLiveWindow } from '../scene/windowSky';
import { getCatalogItem } from './catalog';
import type { Room, RoomItem } from '../state/room';

const WOOD = '#9c623e';
const DARK_WOOD = '#65402a';
// Shared stylized mirror glass texture (zero extra render passes, locked 60fps)
let blurredMirrorTex: CanvasTexture | null = null;

function getBlurredMirrorTexture(): CanvasTexture {
  if (blurredMirrorTex) return blurredMirrorTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  // Soft cozy blurred interior reflection gradient (warm ceiling -> sage/cream room -> warm wood floor)
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#d7e6ee');
  bg.addColorStop(0.32, '#c8dce4');
  bg.addColorStop(0.62, '#c3d2d3');
  bg.addColorStop(0.82, '#bfa991');
  bg.addColorStop(1, '#a78c72');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  // Soft out-of-focus window light blob + diagonal glass sheen
  const glow = ctx.createRadialGradient(42, 34, 4, 42, 34, 46);
  glow.addColorStop(0, 'rgba(255,252,245,0.55)');
  glow.addColorStop(1, 'rgba(255,252,245,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(-10, 96);
  ctx.lineTo(96, -10);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(26, 138);
  ctx.lineTo(138, 26);
  ctx.stroke();
  blurredMirrorTex = new CanvasTexture(cv);
  blurredMirrorTex.colorSpace = SRGBColorSpace;
  return blurredMirrorTex;
}
const CREAM = '#f7eedc';
const METAL = '#6c757d';
const BRASS = '#d9b160';
const LEAF = '#568859';

export function buildFurnitureMesh(
  item: RoomItem,
  photoTexture?: Texture | null,
  lighting: Room['lighting'] = 'day',
  options?: { omitLight?: boolean },
): Group {
  const group = new Group();
  group.name = item.id;
  const def = getCatalogItem(item.type);
  if (!def) return group;

  const mats = new Map<string, MeshStandardMaterial>();
  function mat(hex: string, roughness = 0.85, emissive = '#000000', emissiveIntensity = 0, metalness = 0) {
    const key = `${hex}:${roughness}:${emissive}:${emissiveIntensity}:${metalness}`;
    let m = mats.get(key);
    if (!m) {
      m = new MeshStandardMaterial({ color: hex, roughness, emissive, emissiveIntensity, metalness });
      mats.set(key, m);
    }
    return m;
  }

  function box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.025, roughness = 0.85, metalness = 0, parent: Group = group) {
    const geom = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)) : new BoxGeometry(w, h, d);
    const mesh = new Mesh(geom, mat(color, roughness, '#000000', 0, metalness));
    mesh.position.set(x, y, z);
    mesh.castShadow = !def?.isRug;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Stylized glossy mirror glass pane (zero extra render passes, locked 60fps)
  function addMirrorPane(geom: BufferGeometry, x: number, y: number, z: number, parent: Group = group) {
    const mirrorMat = new MeshStandardMaterial({
      map: getBlurredMirrorTexture(),
      roughness: 0.14,
      metalness: 0.42,
    });
    const pane = new Mesh(geom, mirrorMat);
    pane.position.set(x, y, z);
    pane.userData.sharedMap = true;
    parent.add(pane);
    return pane;
  }

  function cyl(color: string, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 14, roughness = 0.85, metalness = 0, parent: Group = group) {
    const mesh = new Mesh(new CylinderGeometry(rt, rb, h, seg), mat(color, roughness, '#000000', 0, metalness));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function legs(color: string, w: number, d: number, h: number, thick = 0.06) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(color, thick, h, thick, sx * (w / 2 - thick), h / 2, sz * (d / 2 - thick), 0.015);
      }
    }
  }

  function taperedLegs(color: string, lw: number, ld: number, lh: number, topR = 0.024, botR = 0.015, inset = 0.06) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(color, topR, botR, lh, sx * (lw / 2 - inset), lh / 2, sz * (ld / 2 - inset), 10);
      }
    }
  }

  // Recessed 3D shaker cabinet door with outer stiles/rails, inset panel & sculpted hardware
  function shakerDoor(
    frameColor: string,
    panelColor: string,
    dw: number,
    dh: number,
    x: number,
    y: number,
    z: number,
    handle: 'left' | 'right' | 'top-left' | 'top-right' | 'center' | 'none' = 'right',
    handleColor = BRASS,
    depth = 0.024,
    parent: Group = group,
  ) {
    const rail = Math.min(0.042, dw * 0.16, dh * 0.16);
    // Inset backing panel (slightly recessed behind frame)
    box(panelColor, Math.max(0.02, dw - rail * 1.4), Math.max(0.02, dh - rail * 1.4), depth * 0.55, x, y, z - depth * 0.18, 0.004, 0.85, 0, parent);
    // Top & bottom rails
    box(frameColor, dw, rail, depth, x, y + dh / 2 - rail / 2, z, 0.006, 0.85, 0, parent);
    box(frameColor, dw, rail, depth, x, y - dh / 2 + rail / 2, z, 0.006, 0.85, 0, parent);
    // Left & right stiles
    const stileH = Math.max(0.02, dh - rail * 2 + 0.004);
    box(frameColor, rail, stileH, depth, x - dw / 2 + rail / 2, y, z, 0.006, 0.85, 0, parent);
    box(frameColor, rail, stileH, depth, x + dw / 2 - rail / 2, y, z, 0.006, 0.85, 0, parent);
    if (handle === 'none') return;
    const isTop = handle === 'top-left' || handle === 'top-right';
    const hx = handle === 'center' ? x : x + (handle.endsWith('right') ? dw / 2 - rail * 0.95 : -dw / 2 + rail * 0.95);
    const hy = isTop ? y + dh / 2 - rail * 1.8 : y;
    if (dh > 0.48) {
      // Sculpted vertical bar pull with mounting posts
      const pullH = Math.min(0.14, dh * 0.18);
      cyl(handleColor, 0.007, 0.007, pullH, hx, hy, z + depth / 2 + 0.018, 10, 0.3, 0.72, parent);
      for (const dy of [-pullH * 0.36, pullH * 0.36]) {
        cyl(handleColor, 0.005, 0.005, 0.018, hx, hy + dy, z + depth / 2 + 0.009, 8, 0.3, 0.72, parent).rotation.x = Math.PI / 2;
      }
    } else {
      // Turned brass/metal knob
      cyl(handleColor, 0.006, 0.006, 0.014, hx, hy, z + depth / 2 + 0.006, 8, 0.3, 0.72, parent).rotation.x = Math.PI / 2;
      const knob = new Mesh(new SphereGeometry(0.014, 10, 8), mat(handleColor, 0.28, '#000000', 0, 0.75));
      knob.position.set(hx, hy, z + depth / 2 + 0.016);
      parent.add(knob);
    }
  }

  // Cozy hollow wardrobe interior: brass clothes rod, 4 draped outfits on hangers, upper shelf with folded sweaters & hatbox
  function buildWardrobeInterior(innerW: number, floorY: number, topY: number, innerD: number) {
    const shelfY = topY - 0.32;
    const rodY = shelfY - 0.09;
    // Upper wooden shelf inside wardrobe
    box(WOOD, innerW, 0.028, innerD - 0.04, 0, shelfY, -0.01, 0.006);
    // Folded sweaters & cozy hatbox on upper shelf
    box('#76a78a', innerW * 0.3, 0.055, innerD * 0.56, -innerW * 0.26, shelfY + 0.042, 0, 0.016);
    box(CREAM, innerW * 0.28, 0.05, innerD * 0.52, -innerW * 0.26, shelfY + 0.094, 0, 0.016);
    cyl('#e59a59', 0.11, 0.11, 0.13, innerW * 0.22, shelfY + 0.08, 0, 16);
    cyl(CREAM, 0.118, 0.118, 0.025, innerW * 0.22, shelfY + 0.148, 0, 16);
    // Brass hanging rod
    cyl(BRASS, 0.013, 0.013, innerW, 0, rodY, 0.01, 12, 0.26, 0.78).rotation.z = Math.PI / 2;
    // Hanging garments on wooden hangers
    const garments: [number, string, number][] = [
      [-innerW * 0.34, '#497766', 0.72],
      [-innerW * 0.13, '#e59a59', 0.62],
      [innerW * 0.09, '#9e5463', 0.78],
      [innerW * 0.31, '#5b6e82', 0.66],
    ];
    for (const [gx, gcol, glen] of garments) {
      cyl(BRASS, 0.005, 0.005, 0.06, gx, rodY - 0.032, 0.01, 6, 0.3, 0.75);
      box(WOOD, 0.016, 0.018, innerD * 0.66, gx, rodY - 0.072, 0.01, 0.004);
      const clampedLen = Math.min(glen, Math.max(0.32, rodY - floorY - 0.14));
      box(gcol, 0.065, clampedLen, innerD * 0.72, gx, rodY - 0.085 - clampedLen / 2, 0.01, 0.022);
    }
    // Neatly placed shoes on wardrobe floor
    for (const sx of [-innerW * 0.22, -innerW * 0.08]) {
      box(DARK_WOOD, 0.085, 0.065, 0.2, sx, floorY + 0.04, 0.04, 0.018);
    }
  }

  // Beveled 3D drawer front with recessed face trim, sculpted pull(s), and optional animated sliding wooden tray box!
  function drawerFront(
    frameColor: string,
    panelColor: string,
    dw: number,
    dh: number,
    x: number,
    y: number,
    z: number,
    pull: 'knob' | 'bar' | 'dual' = 'bar',
    handleColor = BRASS,
    drawerIndex?: number,
    trayDepth = 0.28,
  ) {
    const parent = drawerIndex !== undefined ? new Group() : group;
    if (drawerIndex !== undefined) {
      group.add(parent);
      // Hollow wooden drawer tray extending behind the front so opening the drawer reveals a real 3D compartment
      const td = Math.max(0.16, trayDepth);
      const wallT = 0.014;
      const trayH = Math.max(0.04, dh * 0.72);
      const trayY = y - dh * 0.08;
      const trayZ = z - td / 2 - 0.008;
      box(WOOD, dw - 0.02, wallT, td, x, trayY - trayH / 2 + wallT / 2, trayZ, 0.003, 0.85, 0, parent);
      box(WOOD, wallT, trayH, td, x - (dw - 0.02) / 2 + wallT / 2, trayY, trayZ, 0.003, 0.85, 0, parent);
      box(WOOD, wallT, trayH, td, x + (dw - 0.02) / 2 - wallT / 2, trayY, trayZ, 0.003, 0.85, 0, parent);
      box(WOOD, dw - 0.02, trayH, wallT, x, trayY, z - td - 0.004, 0.003, 0.85, 0, parent);
      registerDrawer(item.id, drawerIndex, parent, Math.min(0.24, td * 0.78));
    }
    const depth = 0.024;
    const trim = Math.min(0.022, dh * 0.18, dw * 0.08);
    box(frameColor, dw, dh, depth * 0.75, x, y, z - 0.002, 0.008, 0.85, 0, parent);
    box(panelColor, Math.max(0.02, dw - trim * 2), Math.max(0.02, dh - trim * 2), depth * 0.55, x, y, z + 0.005, 0.005, 0.85, 0, parent);
    const hz = z + depth / 2 + 0.008;
    if (pull === 'bar') {
      const pw = Math.min(0.14, dw * 0.32);
      cyl(handleColor, 0.0065, 0.0065, pw, x, y, hz + 0.008, 10, 0.3, 0.72, parent).rotation.z = Math.PI / 2;
      for (const sx of [-pw * 0.38, pw * 0.38]) {
        cyl(handleColor, 0.005, 0.005, 0.014, x + sx, y, hz, 8, 0.3, 0.72, parent).rotation.x = Math.PI / 2;
      }
    } else if (pull === 'dual') {
      const span = Math.min(dw * 0.28, 0.24);
      for (const sx of [-span, span]) {
        cyl(handleColor, 0.005, 0.005, 0.012, x + sx, y, hz, 8, 0.3, 0.72, parent).rotation.x = Math.PI / 2;
        const knob = new Mesh(new SphereGeometry(0.013, 10, 8), mat(handleColor, 0.28, '#000000', 0, 0.75));
        knob.position.set(x + sx, y, hz + 0.009);
        parent.add(knob);
      }
    } else {
      cyl(handleColor, 0.005, 0.005, 0.012, x, y, hz, 8, 0.3, 0.72, parent).rotation.x = Math.PI / 2;
      const knob = new Mesh(new SphereGeometry(0.014, 10, 8), mat(handleColor, 0.28, '#000000', 0, 0.75));
      knob.position.set(x, y, hz + 0.009);
      parent.add(knob);
    }
  }

  // Row of varied cozy books placed on a shelf at baseY
  function shelfBooks(baseY: number, startX: number, z: number, colors: readonly string[], tiltLast = false) {
    let cx = startX;
    colors.forEach((col, idx) => {
      const bw = 0.032 + (idx % 3) * 0.007;
      const bh = 0.16 + ((idx * 37) % 5) * 0.018;
      const bd = 0.15 + (idx % 2) * 0.025;
      const isLast = tiltLast && idx === colors.length - 1;
      const b = box(col, bw, bh, bd, cx + (isLast ? 0.025 : 0), baseY + bh / 2, z, 0.005);
      if (isLast) b.rotation.z = -0.26;
      cx += bw + 0.006;
    });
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
    case 'nightstand': {
      // Cozy nightstand: tapered legs, overhanging beveled top, upper recessed drawer + open lower book cubby
      const legH = 0.12;
      const bodyH = h - legH - 0.036;
      const t = 0.034;
      taperedLegs(DARK_WOOD, w - 0.02, d - 0.02, legH, 0.022, 0.014, 0.05);
      // Overhanging top cap
      box(WOOD, w + 0.024, 0.036, d + 0.024, 0, h - 0.018, 0, 0.012);
      // Lower shelf + hollow cubby sides/back
      const cubbyH = bodyH * 0.48;
      box(c, w, 0.03, d, 0, legH + 0.015, 0, 0.01);
      for (const s of [-1, 1]) {
        box(c, t, cubbyH, d, s * (w / 2 - t / 2), legH + cubbyH / 2, 0, 0.008);
      }
      box(c, w - t * 2, cubbyH, 0.024, 0, legH + cubbyH / 2, -d / 2 + 0.014, 0.005);
      // Stacked bedtime books in open cubby
      box('#497766', w * 0.56, 0.034, d * 0.54, -0.02, legH + 0.047, 0.02, 0.006);
      box('#ce6542', w * 0.48, 0.03, d * 0.48, 0.01, legH + 0.079, 0.02, 0.006).rotation.y = 0.08;
      // Upper drawer box + recessed drawer front with brass knob
      const drwH = bodyH - cubbyH;
      const drwY = legH + cubbyH + drwH / 2;
      box(c, w, drwH, d - 0.014, 0, drwY, -0.007, 0.012);
      drawerFront(c, CREAM, w - 0.06, drwH - 0.03, 0, drwY, d / 2 - 0.004, 'knob', BRASS, 0, d * 0.68);
      break;
    }
    case 'wardrobe': {
      // Interactive cozy wardrobe: hollow interior with hanging clothes & shelf, lower drawer, and hinged twin shaker doors
      const plinthH = 0.09;
      const drawerH = 0.26;
      const crownH = 0.055;
      const t = 0.044;
      const cabBot = plinthH + drawerH + 0.02;
      const cabTop = h - crownH;
      const cabH = cabTop - cabBot;
      const innerW = w - t * 2;
      // Plinth base & crown cornice
      box(DARK_WOOD, w - 0.04, plinthH, d - 0.04, 0, plinthH / 2, -0.01, 0.01);
      box(c, w + 0.05, crownH, d + 0.04, 0, h - crownH / 2, 0.008, 0.014);
      box(DARK_WOOD, w + 0.02, 0.022, d + 0.02, 0, cabTop - 0.01, 0.004, 0.006);
      // Lower closed drawer section
      box(c, w, drawerH + 0.02, d - 0.02, 0, plinthH + (drawerH + 0.02) / 2, -0.01, 0.014);
      drawerFront(c, CREAM, w - 0.08, drawerH - 0.03, 0, plinthH + drawerH / 2 + 0.01, d / 2 - 0.006, 'dual', BRASS);
      // Hollow upper wardrobe carcass (side walls, warm cream back panel, floor deck)
      for (const s of [-1, 1]) {
        box(c, t, cabH, d - 0.02, s * (w / 2 - t / 2), cabBot + cabH / 2, -0.01, 0.01);
      }
      box(CREAM, innerW + 0.01, cabH, 0.026, 0, cabBot + cabH / 2, -d / 2 + 0.016, 0.005);
      box(WOOD, innerW, 0.024, d - 0.04, 0, cabBot + 0.012, -0.01, 0.005);
      // Hanging outfits, shelf, folded knitwear & shoes inside!
      buildWardrobeInterior(innerW, cabBot + 0.024, cabTop - 0.02, d - 0.08);
      // Hinged twin shaker doors
      const doorsH = cabH - 0.04;
      const doorsY = cabBot + cabH / 2;
      const doorW = (w - t * 2 - 0.012) / 2;
      const leftPivot = new Group();
      leftPivot.position.set(-w / 2 + t, doorsY, d / 2 - 0.01);
      const rightPivot = new Group();
      rightPivot.position.set(w / 2 - t, doorsY, d / 2 - 0.01);
      group.add(leftPivot, rightPivot);
      shakerDoor(c, CREAM, doorW, doorsH, doorW / 2, 0, 0.006, 'right', BRASS, 0.024, leftPivot);
      shakerDoor(c, CREAM, doorW, doorsH, -doorW / 2, 0, 0.006, 'left', BRASS, 0.024, rightPivot);
      registerWardrobeDoors(item.id, leftPivot, rightPivot);
      break;
    }
    case 'area_rug':
    case 'runner_rug':
      box(c, w, h, d, 0, h / 2, 0, 0.015);
      box(CREAM, w - 0.18, h + 0.004, d - 0.18, 0, h / 2 + 0.002, 0, 0.01);
      box(c, w - 0.28, h + 0.008, d - 0.28, 0, h / 2 + 0.004, 0, 0.01);
      break;
    case 'counter': {
      // Kitchen counter: toe-kick plinth, butcher-block overhanging top, twin upper drawers + twin lower shaker doors
      const toeH = 0.09;
      const topH = 0.055;
      const bodyH = h - toeH - topH;
      const drwH = 0.16;
      const doorH = bodyH - drwH - 0.06;
      box(DARK_WOOD, w - 0.04, toeH, d - 0.08, 0, toeH / 2, -0.025, 0.008);
      box(c, w, bodyH, d - 0.05, 0, toeH + bodyH / 2, -0.015, 0.014);
      box(WOOD, w + 0.03, topH, d + 0.02, 0, h - topH / 2, 0, 0.014);
      const colW = (w - 0.1) / 2;
      for (const dir of [-1, 1] as const) {
        const bx = dir * (colW / 2 + 0.012);
        drawerFront(c, CREAM, colW, drwH, bx, h - topH - drwH / 2 - 0.02, d / 2 - 0.032, 'bar', BRASS);
        shakerDoor(c, CREAM, colW, doorH, bx, toeH + doorH / 2 + 0.02, d / 2 - 0.032, dir < 0 ? 'top-right' : 'top-left', BRASS);
      }
      break;
    }
    case 'fridge': {
      // Modern double-door fridge: separate sculpted freezer & main doors with crisp shadow gap, chrome handles with posts, bottom vent grille
      const footH = 0.05;
      const bodyH = h - footH;
      const splitY = h * 0.62;
      // Dark recessed toe/vent base with horizontal louvers
      box('#3a404a', w - 0.04, footH, d - 0.05, 0, footH / 2, -0.01, 0.008);
      for (const vy of [0.016, 0.034]) {
        box('#242830', w - 0.12, 0.008, 0.012, 0, vy, d / 2 - 0.028, 0.002);
      }
      // Main chassis (slightly recessed behind doors)
      box(c, w, bodyH, d - 0.06, 0, footH + bodyH / 2, -0.03, 0.024, 0.38, 0.08);
      // Separate lower fridge door & upper freezer door
      const lowH = splitY - footH - 0.012;
      const upH = h - splitY - 0.014;
      box(c, w - 0.012, lowH, 0.055, 0, footH + lowH / 2 + 0.004, d / 2 - 0.026, 0.02, 0.32, 0.1);
      box(c, w - 0.012, upH, 0.055, 0, splitY + upH / 2 + 0.008, d / 2 - 0.026, 0.02, 0.32, 0.1);
      // Sculpted chrome handles with mounting posts
      const hx = w / 2 - 0.085;
      for (const [hy, hlen] of [[splitY + upH * 0.44, 0.24], [footH + lowH * 0.72, 0.34]] as const) {
        cyl('#cfd6de', 0.011, 0.011, hlen, hx, hy, d / 2 + 0.03, 12, 0.2, 0.82);
        for (const dy of [-hlen * 0.38, hlen * 0.38]) {
          cyl('#cfd6de', 0.008, 0.008, 0.026, hx, hy + dy, d / 2 + 0.014, 8, 0.2, 0.82).rotation.x = Math.PI / 2;
        }
      }
      break;
    }
    case 'kettle': {
      // Sculpted electric kettle on 360° power base with glowing indicator, gooseneck spout, curved insulated handle & boiling steam
      cyl('#2e333c', 0.098, 0.104, 0.022, 0, 0.011, 0, 18, 0.45);
      const ledMat = new MeshStandardMaterial({ color: '#555d68', emissive: '#ff8a3d', emissiveIntensity: 0.08, roughness: 0.3 });
      const led = new Mesh(new BoxGeometry(0.028, 0.01, 0.012), ledMat);
      led.position.set(0, 0.012, 0.098);
      group.add(led);
      const bodyGroup = new Group();
      group.add(bodyGroup);
      cyl(c, 0.068, 0.095, 0.175, 0, 0.108, 0, 20, 0.28, 0.18, bodyGroup);
      cyl('#cfd6de', 0.095, 0.095, 0.014, 0, 0.03, 0, 20, 0.2, 0.85, bodyGroup);
      // Fitted metallic lid + finial knob
      cyl('#cfd6de', 0.064, 0.068, 0.02, 0, 0.205, 0, 18, 0.2, 0.85, bodyGroup);
      cyl(DARK_WOOD, 0.018, 0.014, 0.022, 0, 0.226, 0, 12, 0.7, 0, bodyGroup);
      // Ergonomic C-handle with dark wood grip
      box(DARK_WOOD, 0.022, 0.12, 0.028, -0.104, 0.115, 0, 0.008, 0.75, 0, bodyGroup);
      box('#cfd6de', 0.042, 0.018, 0.022, -0.082, 0.165, 0, 0.006, 0.2, 0.85, bodyGroup);
      box('#cfd6de', 0.042, 0.018, 0.022, -0.082, 0.065, 0, 0.006, 0.2, 0.85, bodyGroup);
      // Tapered pour spout
      const spout = cyl(c, 0.013, 0.022, 0.12, 0.092, 0.142, 0, 12, 0.28, 0.18, bodyGroup);
      spout.rotation.z = -0.58;
      // Boiling steam puffs rising from spout tip
      const steamPuffs: { mesh: Mesh; mat: MeshStandardMaterial; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const sm = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, transparent: true, opacity: 0.28, depthWrite: false });
        const puff = new Mesh(new SphereGeometry(0.026, 8, 8), sm);
        puff.position.set(0.125, 0.2, 0);
        puff.visible = false;
        group.add(puff);
        steamPuffs.push({ mesh: puff, mat: sm, baseX: 0.125, baseY: 0.2, baseZ: 0, phase: i / 4 });
      }
      registerAppliance(item.id, 'kettle', { ledMat, jiggleTarget: bodyGroup, steamPuffs });
      break;
    }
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
      // Real double-hung sash window: hollow 4-sided 3D casing, double-sided physical glass,
      // fixed upper sash + sliding lower sash with brass lift handle
      const ft = 0.085;
      const jambD = 0.21;
      const jambZ = -0.055;
      box(c, w, ft, jambD, 0, h - ft / 2, jambZ, 0.015);
      box(c, w, ft, jambD, 0, ft / 2, jambZ, 0.015);
      box(c, ft, h - ft * 2, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.015);
      box(c, ft, h - ft * 2, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.015);

      const skyMat = createWindowGlassMaterial();
      const glow = new PointLight(0xffb878, 1.5, 5.4, 1.4);
      glow.position.set(0, h * 0.45, 0.72);
      if (!options?.omitLight) group.add(glow);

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

      const innerW = w - ft * 2;
      const innerH = h - ft * 2;
      const sashH = innerH / 2 + 0.02;

      // Upper fixed sash (slightly further outward)
      const upperPane = new Mesh(new PlaneGeometry(innerW - 0.04, sashH - 0.04), skyMat);
      upperPane.position.set(0, ft + innerH * 0.75, -0.05);
      upperPane.userData.sharedMap = true;
      group.add(upperPane);
      box(c, 0.036, sashH, 0.036, 0, ft + innerH * 0.75, -0.045, 0.008);
      box(c, innerW, 0.036, 0.036, 0, h - ft - sashH + 0.018, -0.045, 0.008);

      // Lower sliding sash (moves smoothly up when opened in Walk Mode)
      const lowerSash = new Group();
      lowerSash.position.set(0, ft + sashH / 2, -0.01);
      group.add(lowerSash);
      const lowerPane = new Mesh(new PlaneGeometry(innerW - 0.04, sashH - 0.04), skyMat);
      lowerPane.userData.sharedMap = true;
      lowerSash.add(lowerPane);
      const sashMat = mat(c, 0.78);
      const addSashBar = (bw: number, bh: number, bd: number, bx: number, by: number, bz = 0) => {
        const m = new Mesh(new RoundedBoxGeometry(bw, bh, bd, 2, 0.006), sashMat);
        m.position.set(bx, by, bz);
        m.castShadow = m.receiveShadow = true;
        lowerSash.add(m);
      };
      addSashBar(innerW, 0.04, 0.04, 0, sashH / 2 - 0.02);
      addSashBar(innerW, 0.04, 0.04, 0, -sashH / 2 + 0.02);
      addSashBar(0.036, sashH, 0.04, -innerW / 2 + 0.018, 0);
      addSashBar(0.036, sashH, 0.04, innerW / 2 - 0.018, 0);
      addSashBar(0.032, sashH - 0.04, 0.032, 0, 0);
      // Brass sash lift handle
      const lift = new Mesh(new RoundedBoxGeometry(0.11, 0.022, 0.035, 2, 0.005), mat(BRASS, 0.3));
      lift.position.set(0, -sashH / 2 + 0.055, 0.022);
      lowerSash.add(lift);

      registerDivisionDoor(`item:${item.id}`, 'sash', lowerSash, innerH * 0.44);

      // Interior & exterior wooden sill
      box(WOOD, w + 0.08, 0.06, d + 0.08, 0, 0.03, 0.01, 0.02);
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
      if (item.lampOn && !options?.omitLight) {
        const light = new PointLight(0xffcb86, tall ? 5.5 : 3.8, tall ? 8.5 : 6.5, 1.2);
        light.position.set(0, h - (tall ? 0.18 : 0.12), 0);
        group.add(light);
      }
      break;
    }
    case 'bookshelf': {
      const t = 0.045;
      const innerW = w - t * 2;
      const plinthH = 0.07;
      // Plinth base & top cornice cap
      box(DARK_WOOD, w - 0.02, plinthH, d - 0.03, 0, plinthH / 2, -0.005, 0.01);
      box(c, w + 0.03, 0.048, d + 0.025, 0, h - 0.024, 0.005, 0.012);
      // Thin recessed back panel (fixes buried interior!)
      box(CREAM, innerW + 0.01, h - plinthH - 0.04, 0.026, 0, plinthH + (h - plinthH - 0.04) / 2, -d / 2 + 0.016, 0.005);
      // Left & right side walls
      for (const s of [-1, 1]) {
        box(c, t, h - plinthH - 0.04, d, s * (w / 2 - t / 2), plinthH + (h - plinthH - 0.04) / 2, 0, 0.012);
      }
      // 4 crisp interior shelves
      const shelves = [plinthH + 0.018, 0.42, 0.78, 1.14];
      for (const sy of shelves) {
        box(c, innerW + 0.006, 0.034, d - 0.025, 0, sy, 0.008, 0.008);
      }
      // Curated cozy shelf props (books, leaning book, potted succulent, ceramic vase)
      shelfBooks(shelves[0] + 0.017, -w * 0.34, 0.01, ['#497766', '#ce6542', '#d9a441', '#5b6e82', '#9e5463'], true);
      box(DARK_WOOD, 0.22, 0.16, 0.22, w * 0.24, shelves[0] + 0.097, 0.01, 0.014);
      box(BRASS, 0.06, 0.014, 0.014, w * 0.24, shelves[0] + 0.11, 0.125, 0.003, 0.3, 0.72);
      shelfBooks(shelves[1] + 0.017, -w * 0.35, 0.01, ['#76a78a', '#e59a59', '#6e4730']);
      cyl(CREAM, 0.055, 0.042, 0.11, 0.08, shelves[1] + 0.072, 0.01, 14);
      cyl('#d9a441', 0.04, 0.055, 0.09, 0.26, shelves[1] + 0.062, 0.01, 14);
      shelfBooks(shelves[2] + 0.017, 0.02, 0.01, ['#5b6e82', '#ce6542', '#497766', '#d9a441'], true);
      // Small horizontal book stack + mini plant on third shelf
      box('#9e5463', 0.2, 0.036, 0.16, -w * 0.22, shelves[2] + 0.035, 0.01, 0.006);
      box(CREAM, 0.18, 0.032, 0.14, -w * 0.22, shelves[2] + 0.068, 0.01, 0.006);
      cyl('#ce6542', 0.046, 0.036, 0.075, -w * 0.22, shelves[2] + 0.12, 0.01, 12);
      const miniPlant = new Mesh(new SphereGeometry(0.052, 10, 8), mat(LEAF, 0.85));
      miniPlant.position.set(-w * 0.22, shelves[2] + 0.175, 0.01);
      group.add(miniPlant);
      // Top shelf books & framed accent
      shelfBooks(shelves[3] + 0.017, -w * 0.34, 0.01, ['#6e4730', '#76a78a', '#e59a59', '#497766']);
      box(WOOD, 0.14, 0.18, 0.025, w * 0.22, shelves[3] + 0.107, -0.02, 0.005);
      box(CREAM, 0.1, 0.14, 0.028, w * 0.22, shelves[3] + 0.107, -0.016, 0.003);
      break;
    }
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
    case 'standing_mirror': {
      // Full-length beveled wood-framed leaning mirror with reflective metallic glass & rear easel stay
      const frame = new Group();
      frame.position.set(0, h / 2, 0.02);
      frame.rotation.x = -0.11;
      group.add(frame);
      const ft = 0.055;
      const fd = 0.048;
      const fMat = mat(c, 0.8);
      const addPart = (pw: number, ph: number, pd: number, px: number, py: number, pz: number, m = fMat) => {
        const mesh = new Mesh(new RoundedBoxGeometry(pw, ph, pd, 2, 0.01), m);
        mesh.position.set(px, py, pz);
        mesh.castShadow = mesh.receiveShadow = true;
        frame.add(mesh);
      };
      // 4 beveled frame rails around the recessed mirror
      addPart(w, ft, fd, 0, h / 2 - ft / 2, 0);
      addPart(w, ft, fd, 0, -h / 2 + ft / 2, 0);
      addPart(ft, h - ft * 2 + 0.01, fd, -w / 2 + ft / 2, 0, 0);
      addPart(ft, h - ft * 2 + 0.01, fd, w / 2 - ft / 2, 0, 0);
      // Backing board + real-time planar mirror glass
      addPart(w - ft * 1.4, h - ft * 1.4, 0.014, 0, 0, -fd * 0.25, mat(DARK_WOOD, 0.88));
      addMirrorPane(new PlaneGeometry(w - ft * 1.9, h - ft * 1.9), 0, 0, 0.012, frame);
      // Rear A-frame support easel legs + cross brace
      for (const sx of [-w * 0.28, w * 0.28]) {
        const leg = box(DARK_WOOD, 0.036, h * 0.74, 0.036, sx, h * 0.36, -0.16, 0.008);
        leg.rotation.x = 0.22;
      }
      box(DARK_WOOD, w * 0.58, 0.032, 0.032, 0, h * 0.22, -0.2, 0.006);
      break;
    }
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
    case 'bathtub': {
      // Built-in porcelain tub: contoured rim, glossy bathwater, chrome drain, gooseneck filler + twin taps & animated water/bubbles/steam rig
      box(c, w, 0.1, d, 0, 0.05, 0, 0.04, 0.25);
      box(c, w, h - 0.1, 0.09, 0, h / 2 + 0.05, -d / 2 + 0.045, 0.03, 0.25);
      box(c, w, h - 0.1, 0.09, 0, h / 2 + 0.05, d / 2 - 0.045, 0.03, 0.25);
      box(c, 0.09, h - 0.1, d - 0.14, -w / 2 + 0.045, h / 2 + 0.05, 0, 0.03, 0.25);
      box(c, 0.09, h - 0.1, d - 0.14, w / 2 - 0.045, h / 2 + 0.05, 0, 0.03, 0.25);
      const waterY = h * 0.66;
      const waterMesh = new Mesh(
        new BoxGeometry(w - 0.19, 0.028, d - 0.19),
        new MeshStandardMaterial({ color: '#9edaf0', roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.78 }),
      );
      waterMesh.position.set(0, waterY, 0);
      group.add(waterMesh);
      // Chrome drain + sculpted faucet & hot/cold tap handles
      cyl('#cfd6de', 0.025, 0.025, 0.01, -w / 2 + 0.22, 0.105, 0, 12, 0.2, 0.85);
      cyl('#cfd6de', 0.018, 0.024, 0.18, -w / 2 + 0.06, h + 0.07, 0, 12, 0.2, 0.85);
      box('#cfd6de', 0.15, 0.024, 0.028, -w / 2 + 0.12, h + 0.15, 0, 0.01, 0.2, 0.85);
      cyl('#cfd6de', 0.013, 0.013, 0.035, -w / 2 + 0.185, h + 0.13, 0, 10, 0.2, 0.85);
      for (const sz of [-0.11, 0.11]) {
        cyl('#cfd6de', 0.014, 0.018, 0.045, -w / 2 + 0.06, h + 0.02, sz, 10, 0.2, 0.85);
        box('#cfd6de', 0.016, 0.014, 0.046, -w / 2 + 0.06, h + 0.045, sz, 0.004, 0.2, 0.85);
      }
      // Cozy pastel soap bar on the rim
      box('#f2b6c6', 0.08, 0.026, 0.055, w / 2 - 0.12, h + 0.013, -d / 2 + 0.045, 0.01);
      // Animated running faucet, splash ripples, floating bubbles & warm steam
      group.add(createTubWaterRig(item.id, {
        faucetX: -w / 2 + 0.185,
        faucetY: h + 0.115,
        faucetZ: 0,
        waterY: waterY + 0.014,
        tubW: w - 0.24,
        tubD: d - 0.24,
      }));
      break;
    }
    case 'clawfoot_tub': {
      // Vintage freestanding clawfoot tub: gleaming brass claw feet, vintage brass gooseneck filler, glossy bathwater & animated water/bubbles/steam rig
      box(c, w - 0.06, 0.09, d - 0.06, 0, 0.14, 0, 0.04, 0.22);
      box(c, w - 0.04, h - 0.18, 0.08, 0, 0.18 + (h - 0.18) / 2, -d / 2 + 0.05, 0.03, 0.22);
      box(c, w - 0.04, h - 0.18, 0.08, 0, 0.18 + (h - 0.18) / 2, d / 2 - 0.05, 0.03, 0.22);
      box(c, 0.08, h - 0.18, d - 0.14, -w / 2 + 0.05, 0.18 + (h - 0.18) / 2, 0, 0.03, 0.22);
      box(c, 0.08, h - 0.18, d - 0.14, w / 2 - 0.05, 0.18 + (h - 0.18) / 2, 0, 0.03, 0.22);
      const waterY = h * 0.68;
      const waterMesh = new Mesh(
        new BoxGeometry(w - 0.21, 0.028, d - 0.21),
        new MeshStandardMaterial({ color: '#9edaf0', roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.78 }),
      );
      waterMesh.position.set(0, waterY, 0);
      group.add(waterMesh);
      // 4 sculpted brass claw feet
      for (const [fx, fz] of [[-w * 0.34, -d * 0.3], [w * 0.34, -d * 0.3], [-w * 0.34, d * 0.3], [w * 0.34, d * 0.3]] as const) {
        cyl(BRASS, 0.028, 0.042, 0.12, fx, 0.06, fz, 12, 0.26, 0.78);
        const claw = new Mesh(new SphereGeometry(0.036, 10, 8), mat(BRASS, 0.26, '#000000', 0, 0.78));
        claw.scale.set(1.2, 0.65, 1.2);
        claw.position.set(fx, 0.024, fz);
        group.add(claw);
      }
      // Vintage brass faucet standpipe + spout + twin cross-handles
      cyl(BRASS, 0.016, 0.022, 0.2, -w / 2 + 0.06, h + 0.08, 0, 12, 0.25, 0.8);
      box(BRASS, 0.16, 0.022, 0.026, -w / 2 + 0.13, h + 0.17, 0, 0.008, 0.25, 0.8);
      cyl(BRASS, 0.013, 0.013, 0.035, -w / 2 + 0.195, h + 0.15, 0, 10, 0.25, 0.8);
      for (const sz of [-0.1, 0.1]) {
        cyl(BRASS, 0.013, 0.016, 0.05, -w / 2 + 0.06, h + 0.025, sz, 10, 0.25, 0.8);
        box(BRASS, 0.016, 0.014, 0.044, -w / 2 + 0.06, h + 0.052, sz, 0.004, 0.25, 0.8);
      }
      group.add(createTubWaterRig(item.id, {
        faucetX: -w / 2 + 0.195,
        faucetY: h + 0.135,
        faucetZ: 0,
        waterY: waterY + 0.014,
        tubW: w - 0.26,
        tubD: d - 0.26,
      }));
      break;
    }
    case 'shower_stall': {
      // Glass shower stall: tiled tray + drain, chrome frame, hinged glass entry door, rainfall showerhead, mixer dials, soap caddy & animated rainfall/steam rig
      box('#eef3f8', w, 0.1, d, 0, 0.05, 0, 0.02, 0.35);
      cyl('#b9c4d0', 0.055, 0.055, 0.008, 0, 0.102, 0, 16, 0.22, 0.82);
      const glassMat = new MeshStandardMaterial({ color: c, roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.3, depthWrite: false });
      // Back & left glass enclosure walls
      const backG = new Mesh(new BoxGeometry(w - 0.08, h - 0.16, 0.02), glassMat);
      backG.position.set(0, h / 2 + 0.04, -d / 2 + 0.04);
      group.add(backG);
      const leftG = new Mesh(new BoxGeometry(0.02, h - 0.16, d - 0.08), glassMat);
      leftG.position.set(-w / 2 + 0.04, h / 2 + 0.04, 0);
      group.add(leftG);
      const rightG = new Mesh(new BoxGeometry(0.02, h - 0.16, d - 0.08), glassMat);
      rightG.position.set(w / 2 - 0.04, h / 2 + 0.04, 0);
      group.add(rightG);
      // Hinged front glass door on pivot (swings open when stepping in/out!)
      const doorW = w - 0.12;
      const doorH = h - 0.18;
      const doorPivot = new Group();
      doorPivot.position.set(w / 2 - 0.06, h / 2 + 0.04, d / 2 - 0.04);
      group.add(doorPivot);
      const doorPane = new Mesh(new BoxGeometry(doorW, doorH, 0.02), glassMat);
      doorPane.position.set(-doorW / 2, 0, 0);
      doorPivot.add(doorPane);
      cyl('#cfd6de', 0.01, 0.01, 0.24, -doorW + 0.09, -0.05, 0.028, 10, 0.2, 0.85, doorPivot);
      // Chrome corner posts & top frame rails
      for (const [px, pz] of [[-w / 2 + 0.03, -d / 2 + 0.03], [w / 2 - 0.03, -d / 2 + 0.03], [-w / 2 + 0.03, d / 2 - 0.03], [w / 2 - 0.03, d / 2 - 0.03]] as const) {
        box('#cfd6de', 0.032, h - 0.1, 0.032, px, h / 2 + 0.05, pz, 0.008, 0.22, 0.8);
      }
      box('#cfd6de', w, 0.032, 0.032, 0, h - 0.02, -d / 2 + 0.03, 0.008, 0.22, 0.8);
      box('#cfd6de', w, 0.032, 0.032, 0, h - 0.02, d / 2 - 0.03, 0.008, 0.22, 0.8);
      // Chrome shower riser column, thermostatic mixer bar, overhead rainfall arm & wide rainfall head
      cyl('#cfd6de', 0.016, 0.016, 1.08, 0, 1.46, -d / 2 + 0.09, 12, 0.2, 0.85);
      box('#cfd6de', 0.22, 0.042, 0.05, 0, 1.05, -d / 2 + 0.095, 0.01, 0.2, 0.85);
      for (const sx of [-0.08, 0.08]) {
        cyl('#cfd6de', 0.022, 0.022, 0.03, sx, 1.05, -d / 2 + 0.125, 12, 0.2, 0.85).rotation.x = Math.PI / 2;
      }
      box('#cfd6de', 0.026, 0.026, 0.38, 0, 1.98, -d / 2 + 0.27, 0.008, 0.2, 0.85);
      cyl('#cfd6de', 0.12, 0.13, 0.026, 0, 1.95, -d / 2 + 0.44, 20, 0.18, 0.88);
      // Corner soap caddy with shampoo & conditioner bottles
      box(WOOD, 0.24, 0.022, 0.12, -w * 0.26, 1.12, -d / 2 + 0.11, 0.006);
      cyl('#76a78a', 0.024, 0.026, 0.12, -w * 0.31, 1.19, -d / 2 + 0.11, 10);
      cyl('#e59a59', 0.022, 0.024, 0.1, -w * 0.22, 1.18, -d / 2 + 0.11, 10);
      // Animated rainfall water streams, splash ripples & warm steam
      group.add(createShowerWaterRig(item.id, {
        topY: 1.92,
        bottomY: 0.105,
        centerX: 0,
        centerZ: -d / 2 + 0.44,
        spread: 0.17,
        doorPivot,
      }));
      break;
    }
    case 'wall_shower': {
      // Open wall shower (no stall!): low-profile slate floor drain pad, chrome riser column, thermostatic mixer,
      // docked handheld wand, soap ledge with bottles, overhead rainfall head & animated rainfall/steam rig
      // Sleek low-profile wet-room floor drain pad + recessed chrome linear drain
      box('#7a828e', w, 0.026, d, 0, 0.013, 0, 0.01, 0.65);
      box('#cfd6de', w * 0.62, 0.008, 0.06, 0, 0.028, -d * 0.24, 0.003, 0.2, 0.85);
      // Wall mounting plate & chrome riser column at the back edge
      const backZ = -d / 2 + 0.05;
      box('#cfd6de', 0.09, 0.22, 0.028, 0, 1.06, backZ - 0.01, 0.008, 0.2, 0.85);
      cyl('#cfd6de', 0.016, 0.016, 1.06, 0, 1.5, backZ + 0.02, 12, 0.2, 0.85);
      // Top wall support bracket
      box('#cfd6de', 0.055, 0.055, 0.05, 0, 1.88, backZ, 0.008, 0.2, 0.85);
      // Thermostatic mixer bar with twin temperature & flow dials
      box('#cfd6de', 0.24, 0.044, 0.055, 0, 1.06, backZ + 0.03, 0.012, 0.2, 0.85);
      for (const sx of [-0.09, 0.09]) {
        cyl('#cfd6de', 0.024, 0.024, 0.034, sx, 1.06, backZ + 0.062, 12, 0.2, 0.85).rotation.x = Math.PI / 2;
      }
      // Handheld shower wand docked on right side of riser
      cyl('#cfd6de', 0.012, 0.01, 0.16, 0.11, 1.32, backZ + 0.045, 10, 0.2, 0.85).rotation.z = -0.18;
      cyl('#cfd6de', 0.034, 0.022, 0.032, 0.13, 1.4, backZ + 0.052, 12, 0.2, 0.85).rotation.x = 0.45;
      // Overhead rainfall shower arm extending forward + wide rainfall showerhead
      box('#cfd6de', 0.026, 0.026, 0.36, 0, 1.99, backZ + 0.18, 0.008, 0.2, 0.85);
      cyl('#cfd6de', 0.13, 0.14, 0.026, 0, 1.96, backZ + 0.34, 22, 0.18, 0.88);
      // Floating soap ledge with shampoo & body-wash bottles
      box(WOOD, 0.26, 0.024, 0.12, -0.16, 1.18, backZ + 0.04, 0.006);
      cyl(c, 0.025, 0.026, 0.13, -0.21, 1.255, backZ + 0.04, 12);
      cyl('#e59a59', 0.022, 0.024, 0.1, -0.12, 1.24, backZ + 0.04, 12);
      // Animated rainfall water streams, splash ripples & warm steam
      group.add(createShowerWaterRig(item.id, {
        topY: 1.93,
        bottomY: 0.03,
        centerX: 0,
        centerZ: backZ + 0.34,
        spread: 0.18,
      }));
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
    case 'bathroom_vanity': {
      // Cozy bathroom vanity: tapered feet, twin shaker doors, faux top apron, sculpted ceramic basin rim with drain & chrome gooseneck faucet
      const legH = 0.09;
      const topH = 0.065;
      const bodyH = h - legH - topH;
      taperedLegs(DARK_WOOD, w - 0.04, d - 0.04, legH, 0.022, 0.015, 0.05);
      box(c, w, bodyH, d - 0.02, 0, legH + bodyH / 2, -0.01, 0.016);
      // Ceramic countertop slab + raised basin rim & recessed inner bowl
      box('#f4f6f9', w + 0.024, topH, d + 0.024, 0, h - topH / 2, 0, 0.018, 0.3);
      box('#f4f6f9', w * 0.56, 0.024, d * 0.62, 0, h + 0.008, 0.03, 0.01, 0.25);
      box('#d4e3ee', w * 0.48, 0.012, d * 0.52, 0, h + 0.016, 0.03, 0.006, 0.15, 0.1);
      cyl(METAL, 0.02, 0.02, 0.008, 0, h + 0.02, 0.03, 12, 0.25, 0.8);
      // Chrome gooseneck faucet + twin hot/cold knobs
      cyl('#cfd6de', 0.012, 0.016, 0.13, 0, h + 0.065, -d * 0.34, 12, 0.2, 0.85);
      box('#cfd6de', 0.022, 0.02, 0.11, 0, h + 0.125, -d * 0.27, 0.008, 0.2, 0.85);
      cyl('#cfd6de', 0.011, 0.011, 0.032, 0, h + 0.11, -d * 0.21, 10, 0.2, 0.85);
      for (const sx of [-0.09, 0.09]) {
        cyl('#cfd6de', 0.014, 0.016, 0.035, sx, h + 0.018, -d * 0.34, 10, 0.2, 0.85);
        box('#cfd6de', 0.042, 0.012, 0.012, sx, h + 0.036, -d * 0.34, 0.004, 0.2, 0.85);
      }
      // Top faux drawer trim + twin shaker doors with brass knobs
      const doorW = (w - 0.1) / 2;
      const doorH = bodyH - 0.18;
      box(CREAM, w - 0.08, 0.1, 0.018, 0, legH + bodyH - 0.075, d / 2 - 0.005, 0.006);
      shakerDoor(c, CREAM, doorW, doorH, -doorW / 2 - 0.01, legH + doorH / 2 + 0.03, d / 2 - 0.006, 'top-right', BRASS);
      shakerDoor(c, CREAM, doorW, doorH, doorW / 2 + 0.01, legH + doorH / 2 + 0.03, d / 2 - 0.006, 'top-left', BRASS);
      group.add(createSinkWaterRig(item.id, {
        faucetX: 0,
        faucetY: h + 0.098,
        faucetZ: -d * 0.21,
        basinY: h + 0.022,
        basinW: w * 0.44,
        basinD: d * 0.44,
      }));
      break;
    }
    case 'pedestal_sink':
      cyl(c, 0.095, 0.12, h - 0.14, 0, (h - 0.14) / 2, -0.02, 16);
      box(c, w, 0.15, d, 0, h - 0.075, 0, 0.04);
      box('#d8e2ec', w * 0.72, 0.02, d * 0.62, 0, h - 0.002, 0.02, 0.01);
      cyl(METAL, 0.015, 0.018, 0.11, 0, h + 0.05, -d * 0.32, 10);
      box(METAL, 0.022, 0.018, 0.09, 0, h + 0.1, -d * 0.24, 0.006, 0.2, 0.85);
      group.add(createSinkWaterRig(item.id, {
        faucetX: 0,
        faucetY: h + 0.092,
        faucetZ: -d * 0.18,
        basinY: h + 0.009,
        basinW: w * 0.62,
        basinD: d * 0.5,
      }));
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
      addMirrorPane(new CircleGeometry(0.09, 22), 0, 0.22, 0.014);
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
    case 'arched_bookcase': {
      // True hollow arched bookcase: extruded curved arch crown, recessed sage backing,
      // open shelves with curated books/decor, and shaker-door lower cabinet on tapered feet
      const t = 0.048;
      const outerR = w / 2;
      const innerR = outerR - t;
      const archY = h - outerR;
      const footH = 0.08;
      const cabH = 0.42;
      const cabTopY = footH + cabH;

      // Tapered wood feet + bottom apron rail
      taperedLegs(DARK_WOOD, w - 0.02, d - 0.02, footH, 0.024, 0.015, 0.05);
      box(c, w, 0.04, d, 0, footH + 0.02, 0, 0.01);

      // Solid lower cabinet base (y ∈ [footH, cabTopY]) with twin recessed shaker doors
      box(c, w, cabH, d - 0.016, 0, footH + cabH / 2, -0.008, 0.014);
      box(c, w + 0.02, 0.034, d + 0.014, 0, cabTopY, 0.004, 0.01);
      const doorW = (w - 0.1) / 2;
      const doorH = cabH - 0.08;
      shakerDoor(c, CREAM, doorW, doorH, -doorW / 2 - 0.012, footH + cabH / 2, d / 2 - 0.006, 'right', BRASS);
      shakerDoor(c, CREAM, doorW, doorH, doorW / 2 + 0.012, footH + cabH / 2, d / 2 - 0.006, 'left', BRASS);

      // Left & right side walls rising from lower cabinet to arch spring line
      const wallH = archY - cabTopY;
      for (const s of [-1, 1]) {
        box(c, t, wallH, d, s * (outerR - t / 2), cabTopY + wallH / 2, 0, 0.01);
      }

      // Hollow smooth extruded arch crown ring (outer semicircle minus inner semicircle)
      const archRing = new Shape();
      archRing.absarc(0, 0, outerR, 0, Math.PI, false);
      archRing.lineTo(-innerR, 0);
      archRing.absarc(0, 0, innerR, Math.PI, 0, true);
      archRing.closePath();
      const ringGeo = new ExtrudeGeometry(archRing, { depth: d, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2, curveSegments: 28 });
      const ringMesh = new Mesh(ringGeo, mat(c, 0.82));
      ringMesh.position.set(0, archY, -d / 2);
      ringMesh.castShadow = true;
      ringMesh.receiveShadow = true;
      group.add(ringMesh);

      // Curved arched back panel (wood exterior + warm sage-cream interior backing)
      const backShape = new Shape();
      backShape.moveTo(-outerR + 0.01, cabTopY);
      backShape.lineTo(-outerR + 0.01, archY);
      backShape.absarc(0, archY, outerR - 0.01, Math.PI, 0, true);
      backShape.lineTo(outerR - 0.01, cabTopY);
      backShape.closePath();
      const backGeo = new ExtrudeGeometry(backShape, { depth: 0.022, bevelEnabled: false, curveSegments: 24 });
      const backMesh = new Mesh(backGeo, mat(c, 0.85));
      backMesh.position.set(0, 0, -d / 2);
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;
      group.add(backMesh);

      const innerBackShape = new Shape();
      innerBackShape.moveTo(-innerR, cabTopY + 0.01);
      innerBackShape.lineTo(-innerR, archY);
      innerBackShape.absarc(0, archY, innerR, Math.PI, 0, true);
      innerBackShape.lineTo(innerR, cabTopY + 0.01);
      innerBackShape.closePath();
      const innerBackMesh = new Mesh(new ShapeGeometry(innerBackShape, 24), mat('#d8e6e2', 0.9));
      innerBackMesh.position.set(0, 0, -d / 2 + 0.025);
      innerBackMesh.receiveShadow = true;
      group.add(innerBackMesh);

      // 3 open interior shelves inside the arched alcove (clipped cleanly to arch width)
      const shelfYs = [0.86, 1.22, 1.56];
      for (const sy of shelfYs) {
        const dy = Math.max(0, sy - archY);
        const halfW = dy > 0 ? Math.sqrt(Math.max(0.02, innerR * innerR - dy * dy)) : innerR;
        box(c, halfW * 2 + 0.01, 0.032, d - 0.04, 0, sy, 0.008, 0.008);
      }

      // Curated cozy decor inside the open arched shelves
      // Lower alcove (on cabinet top)
      shelfBooks(cabTopY + 0.017, -innerR + 0.05, 0.01, ['#497766', '#ce6542', '#d9a441', '#5b6e82'], true);
      cyl(CREAM, 0.065, 0.048, 0.14, 0.16, cabTopY + 0.087, 0.01, 16);
      cyl('#76a78a', 0.02, 0.055, 0.09, 0.16, cabTopY + 0.19, 0.01, 12);
      // Shelf 1 (y = 0.86)
      box('#9e5463', 0.19, 0.036, 0.16, -0.14, 0.86 + 0.034, 0.01, 0.006);
      box(CREAM, 0.17, 0.032, 0.14, -0.14, 0.86 + 0.068, 0.01, 0.006);
      cyl(BRASS, 0.042, 0.042, 0.08, -0.14, 0.86 + 0.124, 0.01, 14, 0.3, 0.72);
      shelfBooks(0.86 + 0.016, 0.04, 0.01, ['#6e4730', '#e59a59', '#76a78a', '#5b6e82']);
      // Shelf 2 (y = 1.22)
      shelfBooks(1.22 + 0.016, -0.26, 0.01, ['#ce6542', '#497766', '#d9a441'], true);
      cyl('#e59a59', 0.05, 0.038, 0.09, 0.12, 1.22 + 0.061, 0.01, 14);
      const trailingLeaf = new Mesh(new SphereGeometry(0.062, 10, 8), mat(LEAF, 0.85));
      trailingLeaf.scale.set(1.2, 0.85, 1.0);
      trailingLeaf.position.set(0.12, 1.22 + 0.135, 0.02);
      group.add(trailingLeaf);
      // Top arched niche (y = 1.56)
      cyl(CREAM, 0.048, 0.062, 0.14, -0.06, 1.56 + 0.086, 0.01, 16);
      cyl(DARK_WOOD, 0.034, 0.042, 0.1, 0.08, 1.56 + 0.066, 0.02, 14);
      break;
    }
    case 'sideboard': {
      // Mid-century 3-bay credenza: overhanging wood top, splayed tapered legs, twin shaker doors + center stacked drawers
      const legH = 0.16;
      const topH = 0.048;
      const bodyH = h - legH - topH;
      const bodyY = legH + bodyH / 2;
      taperedLegs(DARK_WOOD, w - 0.06, d - 0.04, legH, 0.024, 0.015, 0.07);
      // Under-apron stretcher
      box(DARK_WOOD, w - 0.14, 0.032, d - 0.1, 0, legH - 0.006, 0, 0.008);
      // Main case & overhanging beveled oak top
      box(c, w - 0.04, bodyH, d - 0.03, 0, bodyY, -0.01, 0.016);
      box(WOOD, w + 0.02, topH, d + 0.015, 0, h - topH / 2, 0, 0.014);
      // Left & right shaker cabinet doors
      const bayW = (w - 0.14) / 3;
      shakerDoor(c, CREAM, bayW - 0.01, bodyH - 0.06, -bayW - 0.01, bodyY, d / 2 - 0.014, 'right', BRASS);
      shakerDoor(c, CREAM, bayW - 0.01, bodyH - 0.06, bayW + 0.01, bodyY, d / 2 - 0.014, 'left', BRASS);
      // Center bay: 3 stacked drawers with brass pulls (indexed top-to-bottom: 0 = Top, 1 = Middle, 2 = Bottom)
      const drwH = (bodyH - 0.1) / 3;
      for (let i = 0; i < 3; i++) {
        const dy = legH + 0.04 + drwH / 2 + i * (drwH + 0.012);
        drawerFront(c, CREAM, bayW - 0.015, drwH, 0, dy, d / 2 - 0.014, 'bar', BRASS, 2 - i, d * 0.68);
      }
      break;
    }
    case 'tall_cabinet': {
      // Tall glass-front curio/linen cabinet: tapered feet, lower double drawers, hollow upper glazed alcove with shelves & props, crown molding
      const legH = 0.1;
      const lowerH = 0.56;
      const crownH = 0.05;
      const upperTop = h - crownH;
      const upperBot = legH + lowerH;
      const upperH = upperTop - upperBot;
      const t = 0.042;
      taperedLegs(DARK_WOOD, w - 0.02, d - 0.02, legH, 0.024, 0.015, 0.05);
      // Lower closed drawer section
      box(WOOD, w, lowerH, d - 0.016, 0, legH + lowerH / 2, -0.008, 0.014);
      box(WOOD, w + 0.025, 0.036, d + 0.02, 0, upperBot, 0.004, 0.01);
      const drwH = (lowerH - 0.1) / 2;
      drawerFront(c, CREAM, w - 0.08, drwH, 0, legH + 0.04 + drwH / 2, d / 2 - 0.006, 'bar', BRASS, 1, d * 0.68);
      drawerFront(c, CREAM, w - 0.08, drwH, 0, legH + 0.06 + drwH * 1.5, d / 2 - 0.006, 'bar', BRASS, 0, d * 0.68);
      // Hollow upper cabinet shell (side walls + back + crown)
      for (const s of [-1, 1]) {
        box(WOOD, t, upperH, d, s * (w / 2 - t / 2), upperBot + upperH / 2, 0, 0.01);
      }
      box(CREAM, w - t * 2 + 0.01, upperH, 0.026, 0, upperBot + upperH / 2, -d / 2 + 0.015, 0.005);
      box(WOOD, w + 0.045, crownH, d + 0.035, 0, h - crownH / 2, 0.006, 0.012);
      // 2 interior shelves + neatly folded linens & ceramic vase
      const s1 = upperBot + upperH * 0.34;
      const s2 = upperBot + upperH * 0.67;
      for (const sy of [s1, s2]) {
        box(WOOD, w - t * 2, 0.028, d - 0.05, 0, sy, -0.004, 0.006);
      }
      box('#76a78a', w * 0.56, 0.055, d * 0.55, -0.02, upperBot + 0.045, -0.01, 0.016);
      box(CREAM, w * 0.52, 0.05, d * 0.52, -0.02, upperBot + 0.095, -0.01, 0.016);
      cyl('#e59a59', 0.058, 0.045, 0.14, -0.1, s1 + 0.084, -0.01, 14);
      shelfBooks(s1 + 0.014, 0.02, -0.01, ['#497766', '#ce6542', '#d9a441']);
      cyl(CREAM, 0.065, 0.05, 0.16, 0.04, s2 + 0.094, -0.01, 14);
      box('#5b6e82', 0.18, 0.045, 0.16, -0.12, s2 + 0.036, -0.01, 0.008);
      // Framed glass-pane upper door with brass handle
      const doorW = w - 0.06;
      const doorH = upperH - 0.04;
      const doorY = upperBot + upperH / 2;
      const rail = 0.046;
      const dz = d / 2 - 0.006;
      box(c, doorW, rail, 0.024, 0, doorY + doorH / 2 - rail / 2, dz, 0.006);
      box(c, doorW, rail, 0.024, 0, doorY - doorH / 2 + rail / 2, dz, 0.006);
      box(c, rail, doorH - rail * 2 + 0.004, 0.024, -doorW / 2 + rail / 2, doorY, dz, 0.006);
      box(c, rail, doorH - rail * 2 + 0.004, 0.024, doorW / 2 - rail / 2, doorY, dz, 0.006);
      // Subtle center muntin cross
      box(c, doorW - rail * 1.8, 0.02, 0.016, 0, doorY, dz, 0.004);
      const glassPane = new Mesh(
        new PlaneGeometry(doorW - rail * 1.8, doorH - rail * 1.8),
        new MeshStandardMaterial({ color: '#d8edf5', roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.28, depthWrite: false }),
      );
      glassPane.position.set(0, doorY, dz);
      group.add(glassPane);
      cyl(BRASS, 0.007, 0.007, 0.12, -doorW / 2 + rail * 0.9, doorY - 0.06, dz + 0.024, 10, 0.3, 0.72);
      break;
    }
    case 'mirror_wardrobe': {
      // Interactive full-height mirrored wardrobe: hollow clothes-filled interior + hinged twin beveled mirror doors
      const plinthH = 0.09;
      const crownH = 0.055;
      const t = 0.044;
      const bodyH = h - plinthH - crownH;
      const bodyY = plinthH + bodyH / 2;
      const innerW = w - t * 2;
      box(DARK_WOOD, w - 0.04, plinthH, d - 0.04, 0, plinthH / 2, -0.01, 0.01);
      box(c, w + 0.05, crownH, d + 0.04, 0, h - crownH / 2, 0.008, 0.014);
      // Hollow wardrobe carcass (side walls, warm back panel, floor deck)
      for (const s of [-1, 1]) {
        box(c, t, bodyH, d - 0.02, s * (w / 2 - t / 2), bodyY, -0.01, 0.01);
      }
      box(CREAM, innerW + 0.01, bodyH, 0.026, 0, bodyY, -d / 2 + 0.016, 0.005);
      box(WOOD, innerW, 0.028, d - 0.04, 0, plinthH + 0.014, -0.01, 0.005);
      // Cozy clothes, shelf & shoes inside!
      buildWardrobeInterior(innerW, plinthH + 0.028, h - crownH - 0.02, d - 0.08);
      // Hinged twin beveled mirror doors with stylized glossy mirror glass
      const doorW = (w - t * 2 - 0.012) / 2;
      const doorH = bodyH - 0.04;
      const rail = 0.046;
      const leftPivot = new Group();
      leftPivot.position.set(-w / 2 + t, bodyY, d / 2 - 0.01);
      const rightPivot = new Group();
      rightPivot.position.set(w / 2 - t, bodyY, d / 2 - 0.01);
      group.add(leftPivot, rightPivot);
      for (const [piv, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
        const dx = dir * (doorW / 2);
        // Backboard so the inside of the swinging mirror door looks clean when opened
        box(WOOD, doorW - 0.01, doorH - 0.01, 0.012, dx, 0, -0.004, 0.004, 0.85, 0, piv);
        // 4 outer door stiles/rails framing the recessed mirror
        box(c, doorW, rail, 0.026, dx, doorH / 2 - rail / 2, 0.006, 0.006, 0.85, 0, piv);
        box(c, doorW, rail * 1.3, 0.026, dx, -doorH / 2 + rail * 0.65, 0.006, 0.006, 0.85, 0, piv);
        box(c, rail, doorH - rail * 2, 0.026, dx - doorW / 2 + rail / 2, 0, 0.006, 0.006, 0.85, 0, piv);
        box(c, rail, doorH - rail * 2, 0.026, dx + doorW / 2 - rail / 2, 0, 0.006, 0.006, 0.85, 0, piv);
        // Glossy mirror pane mounted on the swinging door
        addMirrorPane(new PlaneGeometry(doorW - rail * 1.9, doorH - rail * 2.2), dx, rail * 0.15, 0.006, piv);
        // Sculpted brass vertical pull near center meeting edge
        const hx = dir * (doorW - 0.036);
        cyl(BRASS, 0.007, 0.007, 0.15, hx, 0, 0.032, 10, 0.28, 0.75, piv);
        for (const dy of [-0.055, 0.055]) {
          cyl(BRASS, 0.005, 0.005, 0.018, hx, dy, 0.022, 8, 0.28, 0.75, piv).rotation.x = Math.PI / 2;
        }
      }
      registerWardrobeDoors(item.id, leftPivot, rightPivot);
      break;
    }
    case 'chest_drawers': {
      // Detailed 4-drawer dresser: tapered legs, overhanging oak top, 4 beveled recessed drawers with dual brass knobs
      const legH = 0.09;
      const topH = 0.042;
      const bodyH = h - legH - topH;
      taperedLegs(DARK_WOOD, w - 0.02, d - 0.02, legH, 0.024, 0.015, 0.05);
      box(c, w, bodyH, d - 0.018, 0, legH + bodyH / 2, -0.009, 0.016);
      box(WOOD, w + 0.03, topH, d + 0.024, 0, h - topH / 2, 0.004, 0.012);
      const count = 4;
      const gap = 0.018;
      const drwH = (bodyH - gap * (count + 1)) / count;
      for (let i = 0; i < count; i++) {
        const dy = legH + gap + drwH / 2 + i * (drwH + gap);
        drawerFront(c, '#f6f4ef', w - 0.07, drwH, 0, dy, d / 2 - 0.006, 'dual', BRASS, count - 1 - i, d * 0.72);
      }
      break;
    }
    case 'rolling_drawers': {
      // Under-desk rolling drawer pedestal: swivel casters with housings, 3 beveled drawers with metal pulls, raised top tray rim
      const wheelH = 0.065;
      const bodyH = h - wheelH - 0.015;
      box(c, w, bodyH, d - 0.014, 0, wheelH + bodyH / 2, -0.007, 0.016);
      // Subtle top organizer lip along back & sides
      box(c, w, 0.018, 0.02, 0, h - 0.009, -d / 2 + 0.01, 0.005);
      for (const sx of [-w / 2 + 0.01, w / 2 - 0.01]) {
        box(c, 0.02, 0.018, d, sx, h - 0.009, 0, 0.005);
      }
      const drwSpecs: [number, number][] = [
        [wheelH + 0.11, 0.17],
        [wheelH + 0.295, 0.145],
        [wheelH + 0.455, 0.135],
      ];
      drwSpecs.forEach(([dy, dh], idx) => {
        drawerFront(c, '#f7f9fb', w - 0.055, dh, 0, dy, d / 2 - 0.004, 'bar', METAL, drwSpecs.length - 1 - idx, d * 0.72);
      });
      for (const [cx, cz] of [[-w * 0.36, -d * 0.36], [w * 0.36, -d * 0.36], [-w * 0.36, d * 0.36], [w * 0.36, d * 0.36]] as const) {
        box(METAL, 0.03, 0.03, 0.03, cx, wheelH - 0.015, cz, 0.005, 0.4, 0.6);
        cyl('#2f343d', 0.026, 0.026, 0.028, cx, 0.026, cz, 12).rotation.z = Math.PI / 2;
      }
      break;
    }
    case 'cube_shelf': {
      // 3x3 modular cube shelf: crisp beveled frame, recessed back, 2 woven fabric baskets with cutout handles, books & decor
      const t = 0.042;
      const innerW = w - t * 2;
      const cellW = innerW / 3;
      const innerH = h - t * 2;
      const cellH = innerH / 3;
      // Outer shell (top, bottom, sides, thin recessed back)
      box(c, w, t, d, 0, t / 2, 0, 0.01);
      box(c, w, t, d, 0, h - t / 2, 0, 0.01);
      for (const s of [-1, 1]) box(c, t, h, d, s * (w / 2 - t / 2), h / 2, 0, 0.01);
      box(CREAM, innerW + 0.01, innerH + 0.01, 0.018, 0, h / 2, -d / 2 + 0.012, 0.004);
      // Internal grid dividers
      for (const sx of [-cellW / 2, cellW / 2]) box(WOOD, 0.028, innerH, d - 0.02, sx, h / 2, 0.004, 0.006);
      for (const sy of [t + cellH, t + cellH * 2]) box(WOOD, innerW, 0.028, d - 0.02, 0, sy, 0.004, 0.006);
      // 2 woven storage baskets in bottom-left and bottom-right cubes
      for (const bx of [-cellW, cellW]) {
        const bw = cellW - 0.05;
        const bh = cellH - 0.06;
        box('#c99770', bw, bh, d - 0.06, bx, t + bh / 2 + 0.005, 0.01, 0.016);
        box(DARK_WOOD, 0.09, 0.024, 0.016, bx, t + bh * 0.68, d / 2 - 0.018, 0.006);
      }
      // Bottom-center stacked books
      shelfBooks(t + 0.004, -cellW * 0.34, 0.01, ['#497766', '#ce6542', '#d9a441', '#5b6e82']);
      // Middle-left ceramic vase, middle-center small plant, middle-right horizontal book stack
      cyl('#e59a59', 0.055, 0.042, 0.14, -cellW, t + cellH + 0.084, 0.01, 14);
      cyl('#ce6542', 0.05, 0.038, 0.08, 0, t + cellH + 0.054, 0.01, 12);
      const sp = new Mesh(new SphereGeometry(0.062, 10, 8), mat(LEAF, 0.85));
      sp.position.set(0, t + cellH + 0.125, 0.01);
      group.add(sp);
      box('#76a78a', cellW * 0.62, 0.04, 0.18, cellW, t + cellH + 0.034, 0.01, 0.006);
      box(CREAM, cellW * 0.54, 0.034, 0.16, cellW, t + cellH + 0.072, 0.01, 0.006);
      // Top-left books, top-right mini framed photo
      shelfBooks(t + cellH * 2 + 0.014, -cellW - cellW * 0.34, 0.01, ['#9e5463', '#5b6e82', '#d9a441'], true);
      box(WOOD, 0.16, 0.2, 0.024, cellW, t + cellH * 2 + 0.115, -0.02, 0.005);
      box(CREAM, 0.12, 0.16, 0.028, cellW, t + cellH * 2 + 0.115, -0.016, 0.003);
      break;
    }
    case 'display_case': {
      // Museum-cozy glass vitrine: lower shaker storage base, 4 slim corner mullions, full top cornice, clear glass panes & 2 collectible shelves
      const baseH = h * 0.4;
      const topH = 0.045;
      const glassH = h - baseH - topH;
      const glassY = baseH + glassH / 2;
      // Lower closed cabinet with twin shaker doors
      box(c, w, baseH, d - 0.016, 0, baseH / 2, -0.008, 0.016);
      box(WOOD, w + 0.02, 0.032, d + 0.02, 0, baseH, 0, 0.01);
      const doorW = (w - 0.1) / 2;
      shakerDoor(c, CREAM, doorW, baseH - 0.08, -doorW / 2 - 0.01, baseH / 2, d / 2 - 0.006, 'right', BRASS);
      shakerDoor(c, CREAM, doorW, baseH - 0.08, doorW / 2 + 0.01, baseH / 2, d / 2 - 0.006, 'left', BRASS);
      // 4 slim corner mullions + full top wooden cornice frame
      const m = 0.032;
      for (const [mx, mz] of [[-w / 2 + m / 2, -d / 2 + m / 2], [w / 2 - m / 2, -d / 2 + m / 2], [-w / 2 + m / 2, d / 2 - m / 2], [w / 2 - m / 2, d / 2 - m / 2]] as const) {
        box(DARK_WOOD, m, glassH, m, mx, glassY, mz, 0.006);
      }
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.012);
      // Interior wood shelf + curated collectibles (ceramic vase, crystal cluster, golden trophy/sphere, mini books)
      const midShelfY = baseH + glassH * 0.48;
      box(WOOD, w - 0.1, 0.024, d - 0.12, 0, midShelfY, 0, 0.006);
      // Lower showcase items
      cyl('#e59a59', 0.055, 0.072, 0.16, -w * 0.26, baseH + 0.096, 0, 16);
      cyl(CREAM, 0.038, 0.05, 0.11, -w * 0.26 + 0.12, baseH + 0.07, 0.04, 14);
      const crystal = cyl('#a87bd6', 0.025, 0.05, 0.15, w * 0.22, baseH + 0.09, 0, 6, 0.25, 0.2);
      crystal.rotation.z = -0.12;
      // Upper showcase items
      box(DARK_WOOD, 0.16, 0.025, 0.16, -w * 0.2, midShelfY + 0.024, 0, 0.006);
      const orb = new Mesh(new SphereGeometry(0.068, 14, 12), mat(BRASS, 0.22, '#000000', 0, 0.78));
      orb.position.set(-w * 0.2, midShelfY + 0.105, 0);
      group.add(orb);
      shelfBooks(midShelfY + 0.012, 0.06, 0, ['#497766', '#ce6542', '#d9a441']);
      // Clean transparent glass enclosure panes (front, back, left, right)
      const glassMat = new MeshStandardMaterial({ color: '#d8edf5', roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.24, depthWrite: false });
      for (const sz of [-d / 2 + 0.018, d / 2 - 0.018]) {
        const p = new Mesh(new PlaneGeometry(w - m * 2, glassH - 0.02), glassMat);
        p.position.set(0, glassY, sz);
        if (sz < 0) p.rotation.y = Math.PI;
        group.add(p);
      }
      for (const sx of [-w / 2 + 0.018, w / 2 - 0.018]) {
        const p = new Mesh(new PlaneGeometry(d - m * 2, glassH - 0.02), glassMat);
        p.position.set(sx, glassY, 0);
        p.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(p);
      }
      break;
    }
    case 'console_table': {
      // Entryway console table: beveled overhanging top, 2 recessed drawers with brass pulls, tapered legs + lower slatted shelf
      const topH = 0.04;
      const apronH = 0.15;
      const legH = h - topH - apronH;
      taperedLegs(DARK_WOOD, w - 0.04, d - 0.04, h - topH, 0.022, 0.014, 0.05);
      // Lower slatted wood shelf at y = 0.18
      const shelfY = 0.18;
      for (const sz of [-d / 2 + 0.06, d / 2 - 0.06]) {
        box(DARK_WOOD, w - 0.12, 0.026, 0.028, 0, shelfY, sz, 0.006);
      }
      for (let i = -3; i <= 3; i++) {
        box(WOOD, 0.08, 0.018, d - 0.14, i * ((w - 0.24) / 6.6), shelfY + 0.008, 0, 0.005);
      }
      // Apron case & overhanging top
      box(c, w - 0.04, apronH, d - 0.04, 0, legH + apronH / 2, -0.005, 0.012);
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.012);
      // Twin recessed drawers with brass bar pulls
      const drwW = (w - 0.14) / 2;
      drawerFront(c, CREAM, drwW, apronH - 0.036, -drwW / 2 - 0.018, legH + apronH / 2, d / 2 - 0.018, 'bar', BRASS);
      drawerFront(c, CREAM, drwW, apronH - 0.036, drwW / 2 + 0.018, legH + apronH / 2, d / 2 - 0.018, 'bar', BRASS);
      break;
    }
    case 'tv_stand': {
      // Mid-century media console: splayed legs, hollow center open media cubby with shelf & console, twin slatted side doors with brass knobs
      const legH = 0.14;
      const topH = 0.036;
      const bodyH = h - legH - topH;
      const bodyY = legH + bodyH / 2;
      const bayW = (w - 0.1) / 3;
      taperedLegs(DARK_WOOD, w - 0.08, d - 0.06, legH, 0.022, 0.014, 0.07);
      // Bottom deck & overhanging beveled top
      box(c, w, 0.032, d, 0, legH + 0.016, 0, 0.01);
      box(c, w + 0.015, topH, d + 0.012, 0, h - topH / 2, 0, 0.012);
      // Left & right closed cabinet bays with shaker doors
      for (const dir of [-1, 1] as const) {
        const bx = dir * (bayW + 0.015);
        box(c, bayW, bodyH, d - 0.016, bx, bodyY, -0.008, 0.012);
        shakerDoor(c, CREAM, bayW - 0.035, bodyH - 0.05, bx, bodyY, d / 2 - 0.006, dir < 0 ? 'right' : 'left', BRASS);
      }
      // Hollow center media cubby (thin back + horizontal divider shelf + sleek streaming box & books)
      box(DARK_WOOD, bayW + 0.04, bodyH - 0.02, 0.02, 0, bodyY, -d / 2 + 0.014, 0.004);
      box(WOOD, bayW + 0.02, 0.024, d - 0.04, 0, bodyY, 0, 0.006);
      box('#2f343d', bayW * 0.62, 0.042, d * 0.56, 0, bodyY + 0.033, 0.02, 0.008);
      box('#76e0a8', 0.035, 0.01, 0.01, bayW * 0.18, bodyY + 0.033, d * 0.28 + 0.02, 0.002);
      box('#ce6542', bayW * 0.48, 0.032, d * 0.48, -0.04, legH + 0.048, 0.02, 0.006);
      box(CREAM, bayW * 0.42, 0.028, d * 0.44, -0.03, legH + 0.078, 0.02, 0.006);
      break;
    }
    case 'metal_nightstand': {
      // Industrial-cozy metal frame nightstand: crisp welded frame, lower wood shelf with books, upper recessed drawer with brass pull
      const f = 0.026;
      for (const sx of [-w / 2 + f / 2, w / 2 - f / 2]) {
        box(METAL, f, h - 0.02, f, sx, (h - 0.02) / 2, -d / 2 + f / 2, 0.005, 0.4, 0.65);
        box(METAL, f, h - 0.02, f, sx, (h - 0.02) / 2, d / 2 - f / 2, 0.005, 0.4, 0.65);
        box(METAL, f, f, d, sx, 0.09, 0, 0.005, 0.4, 0.65);
      }
      box(METAL, w, f, f, 0, 0.09, -d / 2 + f / 2, 0.005, 0.4, 0.65);
      // Lower wood shelf + stacked books
      box(WOOD, w - f * 2, 0.026, d - f * 1.4, 0, 0.105, 0, 0.006);
      box('#5b6e82', w * 0.56, 0.034, d * 0.55, 0, 0.135, 0.01, 0.006);
      box(CREAM, w * 0.48, 0.028, d * 0.5, 0.01, 0.166, 0.01, 0.006);
      // Upper wood cabinet box + overhanging top + recessed drawer front
      box(c, w - f * 1.6, 0.21, d - f * 1.2, 0, h - 0.125, -0.005, 0.012);
      box(WOOD, w + 0.01, 0.028, d + 0.01, 0, h - 0.014, 0, 0.008);
      drawerFront(c, CREAM, w - 0.09, 0.15, 0, h - 0.125, d / 2 - 0.014, 'bar', BRASS, 0, d * 0.68);
      break;
    }
    case 'clothing_rack': {
      // Detailed boutique clothing rack: A-frame metal uprights, lower wood shoe shelf with shoebox & shoes, 4 hanging garments on hangers
      for (const sx of [-w / 2 + 0.04, w / 2 - 0.04]) {
        cyl(c, 0.016, 0.018, h - 0.02, sx, h / 2, 0, 10, 0.4, 0.65);
        box(c, 0.034, 0.028, d, sx, 0.014, 0, 0.008, 0.4, 0.65);
        // Angled base gussets
        const g1 = cyl(c, 0.01, 0.01, 0.24, sx, 0.11, d * 0.26, 8, 0.4, 0.65);
        g1.rotation.x = 0.72;
        const g2 = cyl(c, 0.01, 0.01, 0.24, sx, 0.11, -d * 0.26, 8, 0.4, 0.65);
        g2.rotation.x = -0.72;
      }
      // Top hanging rail with end-cap finials
      cyl(BRASS, 0.016, 0.016, w + 0.04, 0, h - 0.025, 0, 12, 0.3, 0.75).rotation.z = Math.PI / 2;
      // Lower wooden slatted shoe shelf + storage box
      box(WOOD, w - 0.06, 0.03, d * 0.68, 0, 0.14, 0, 0.008);
      box(CREAM, 0.3, 0.14, 0.24, -w * 0.24, 0.225, 0, 0.012);
      box(DARK_WOOD, 0.31, 0.028, 0.25, -w * 0.24, 0.3, 0, 0.008);
      // Dynamic hanging garments on hangers: reflects item.hungClothes ('wet' | 'dry') when present, or 2 cozy starter garments!
      const palette = ['#497766', '#e59a59', '#9e5463', '#f3e5cc', '#6c8eb5', '#c88c4b'];
      const hungList: ('wet' | 'dry')[] = item.hungClothes !== undefined ? item.hungClothes : ['dry', 'dry'];
      const count = Math.min(6, hungList.length);
      for (let i = 0; i < count; i++) {
        const state = hungList[i];
        const gx = count === 1 ? 0 : -0.34 + (i / Math.max(1, count - 1)) * 0.68;
        const gcol = state === 'wet' ? '#5c93b0' : palette[i % palette.length];
        const glen = 0.54 + (i % 3) * 0.08;
        // Hanger hook + wooden hanger shoulders
        cyl(BRASS, 0.006, 0.006, 0.07, gx, h - 0.06, 0, 6, 0.3, 0.75);
        box(WOOD, 0.016, 0.018, 0.28, gx, h - 0.105, 0, 0.005);
        // Draped garment torso (damp wet laundry has a glossy cool sheen + water droplets!)
        box(gcol, 0.055, glen, 0.32, gx, h - 0.12 - glen / 2, 0, 0.022, state === 'wet' ? 0.3 : 0.88);
        if (state === 'wet') {
          for (const dz of [-0.08, 0.07]) {
            const drop = new Mesh(
              new SphereGeometry(0.011, 8, 8),
              mat('#b9e8ff', 0.12, '#78ccf5', 0.2),
            );
            drop.position.set(gx, h - 0.12 - glen - 0.015, dz);
            group.add(drop);
          }
        }
      }
      break;
    }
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
    case 'hearth_fireplace': {
      // True recessed hearth fireplace: raised stone hearth slab, left/right masonry piers, lintel, dark firebox cavity,
      // molded wood mantel with corbels, tapered chimney breast, iron grate, stacked logs & warm glowing flames
      const slabH = 0.09;
      const mantelY = 1.08;
      const boxW = w * 0.52;
      const boxH = 0.62;
      const pierW = (w - boxW) / 2;
      // Raised hearth slab
      box('#7a7d85', w + 0.12, slabH, d + 0.14, 0, slabH / 2, 0.04, 0.016);
      // Left & right firebox piers + back wall + upper lintel (creates a genuine hollow firebox!)
      for (const s of [-1, 1]) {
        box(c, pierW, mantelY - slabH, d, s * (w / 2 - pierW / 2), slabH + (mantelY - slabH) / 2, 0, 0.018);
      }
      box(c, w, mantelY - slabH - boxH, d, 0, slabH + boxH + (mantelY - slabH - boxH) / 2, 0, 0.018);
      box('#2c282b', boxW + 0.04, boxH + 0.04, 0.08, 0, slabH + boxH / 2, -d / 2 + 0.05, 0.01);
      // Dark iron fireback surround trim
      box('#2c282b', boxW + 0.06, 0.04, 0.04, 0, slabH + boxH, d / 2 - 0.02, 0.008);
      for (const s of [-1, 1]) {
        box('#2c282b', 0.04, boxH, 0.04, s * (boxW / 2 + 0.01), slabH + boxH / 2, d / 2 - 0.02, 0.008);
      }
      // Molded wooden mantel shelf with carved corbels
      box(WOOD, w + 0.1, 0.075, d + 0.1, 0, mantelY + 0.035, 0.025, 0.016);
      for (const s of [-1, 1]) {
        box(DARK_WOOD, 0.075, 0.12, 0.08, s * (w * 0.36), mantelY - 0.05, d / 2 + 0.015, 0.012);
      }
      // Upper chimney breast with crown collar
      const chimH = h - (mantelY + 0.07);
      box(c, w * 0.56, chimH, d * 0.72, 0, mantelY + 0.07 + chimH / 2, -0.05, 0.02);
      box(WOOD, w * 0.6, 0.045, d * 0.76, 0, h - 0.022, -0.05, 0.01);
      // Iron fire grate + stacked firewood logs + layered glowing flames inside the hollow firebox
      box('#2b2d34', boxW * 0.72, 0.022, d * 0.44, 0, slabH + 0.045, 0.02, 0.005, 0.4, 0.7);
      for (const [lx, ly, lz, rz] of [[-0.08, slabH + 0.085, 0.02, 0.12], [0.08, slabH + 0.085, 0.03, -0.14], [0, slabH + 0.135, 0.01, 0.05]] as const) {
        const log = cyl(DARK_WOOD, 0.036, 0.04, 0.24, lx, ly, lz, 10);
        log.rotation.z = Math.PI / 2 + rz;
      }
      const emberMat = new MeshStandardMaterial({ color: '#ff9638', emissive: '#ff641a', emissiveIntensity: 1.15, roughness: 0.4 });
      const coreMat = new MeshStandardMaterial({ color: '#ffe07d', emissive: '#ffbe3d', emissiveIntensity: 1.3, roughness: 0.3 });
      for (const [fx, fy, fr, fh, fm] of [
        [-0.07, slabH + 0.21, 0.055, 0.17, emberMat],
        [0.06, slabH + 0.2, 0.05, 0.15, emberMat],
        [0, slabH + 0.24, 0.062, 0.21, coreMat],
      ] as const) {
        const fl = new Mesh(new CylinderGeometry(0.008, fr, fh, 7), fm);
        fl.position.set(fx, fy, 0.03);
        group.add(fl);
      }
      break;
    }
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
    case 'stand_mixer': {
      // Retro tilt-head stand mixer: contoured base, chrome trim band, speed lever, stainless mixing bowl, creamy batter & planetary whisk
      box(c, w, 0.044, d * 0.9, 0, 0.022, 0, 0.018, 0.32, 0.1);
      // Curved pedestal neck & motor head
      const headGroup = new Group();
      group.add(headGroup);
      box(c, 0.09, 0.24, 0.11, -w * 0.28, 0.15, 0, 0.025, 0.32, 0.1, headGroup);
      box(c, w * 0.82, 0.105, 0.135, 0.01, 0.295, 0, 0.035, 0.3, 0.12, headGroup);
      // Brushed chrome trim band + front attachment hub + side speed lever
      box('#cfd6de', w * 0.83, 0.016, 0.14, 0.01, 0.295, 0, 0.006, 0.18, 0.88, headGroup);
      cyl('#cfd6de', 0.022, 0.022, 0.016, w * 0.42, 0.3, 0, 14, 0.18, 0.88, headGroup).rotation.z = Math.PI / 2;
      cyl('#2e333c', 0.011, 0.011, 0.035, -0.04, 0.295, 0.075, 10, 0.4, 0.3, headGroup).rotation.x = Math.PI / 2;
      // Stainless steel mixing bowl with rim & side handle + creamy batter
      cyl('#cfd6de', 0.092, 0.068, 0.135, 0.06, 0.112, 0, 20, 0.2, 0.86);
      cyl('#cfd6de', 0.097, 0.092, 0.012, 0.06, 0.182, 0, 20, 0.2, 0.86);
      box('#cfd6de', 0.028, 0.06, 0.016, 0.16, 0.12, 0, 0.006, 0.2, 0.86);
      cyl('#f7e8c6', 0.08, 0.08, 0.016, 0.06, 0.145, 0, 18, 0.55);
      // Planetary spinning stainless whisk dipping into the bowl
      const whiskPivot = new Group();
      whiskPivot.position.set(0.06, 0.245, 0);
      group.add(whiskPivot);
      cyl('#cfd6de', 0.008, 0.008, 0.1, 0.016, -0.05, 0, 8, 0.2, 0.86, whiskPivot);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const wire = cyl('#cfd6de', 0.0035, 0.0035, 0.075, 0.016 + Math.cos(a) * 0.018, -0.095, Math.sin(a) * 0.018, 6, 0.2, 0.86, whiskPivot);
        wire.rotation.z = Math.cos(a) * 0.25;
        wire.rotation.x = -Math.sin(a) * 0.25;
      }
      registerAppliance(item.id, 'stand_mixer', { whiskPivot, jiggleTarget: headGroup });
      break;
    }
    case 'bbq_grill': {
      // Detailed backyard grill: cart frame with wheels, slatted wood prep shelf, charcoal firebox, cooking grate with sizzling patties, glowing embers & smoke
      box('#2e333c', w * 0.68, 0.22, d * 0.78, -0.06, 0.64, 0, 0.025, 0.55, 0.35);
      // Open-back hood/dome lid with chrome handle & temperature dial
      box(c, w * 0.68, 0.24, d * 0.22, -0.06, 0.86, -d * 0.28, 0.03, 0.35, 0.2);
      cyl('#cfd6de', 0.024, 0.024, 0.014, -0.06, 0.88, -d * 0.16, 12, 0.2, 0.85).rotation.x = Math.PI / 2;
      // Glowing charcoal ember bed + metal grate bars + sizzling patties
      const emberMat = new MeshStandardMaterial({ color: '#45281c', emissive: '#ff5a1a', emissiveIntensity: 0.02, roughness: 0.8 });
      const embers = new Mesh(new BoxGeometry(w * 0.58, 0.03, d * 0.64), emberMat);
      embers.position.set(-0.06, 0.73, 0.02);
      group.add(embers);
      // Grill grates with mixed Filipino BBQ skewers (pork BBQ, red hotdog, isaw) & sizzling burger
      for (let i = -3; i <= 3; i++) {
        box('#cfd6de', 0.012, 0.01, d * 0.66, -0.06 + i * 0.075, 0.755, 0.02, 0.002, 0.3, 0.75);
      }
      // Bamboo skewers across the grates: pork BBQ, red hotdog, and isaw
      for (const [sx, col] of [[-0.2, '#8c3d1e'], [-0.08, '#c9382b'], [0.04, '#a85a2e']] as const) {
        cyl('#e3c794', 0.004, 0.004, d * 0.62, sx, 0.768, 0.02, 6).rotation.x = Math.PI / 2;
        for (const sz of [-0.08, 0, 0.08]) {
          box(col, 0.036, 0.022, 0.044, sx, 0.772, sz, 0.008, 0.45);
        }
      }
      cyl('#6e3a24', 0.048, 0.048, 0.02, 0.14, 0.768, 0.02, 12, 0.75);
      // Slatted wood side prep table + lower rack + legs & wheels
      box(WOOD, 0.26, 0.028, d * 0.7, w * 0.37, 0.69, 0, 0.01);
      box('#3a404a', w * 0.62, 0.022, d * 0.64, -0.06, 0.22, 0, 0.008, 0.45, 0.5);
      for (const [lx, lz] of [[-w * 0.34, -d * 0.3], [w * 0.22, -d * 0.3], [-w * 0.34, d * 0.3], [w * 0.22, d * 0.3]] as const) {
        cyl('#3a404a', 0.018, 0.018, 0.56, lx, 0.28, lz, 10, 0.4, 0.6);
      }
      for (const sz of [-d * 0.3, d * 0.3]) {
        cyl('#22252e', 0.055, 0.055, 0.028, -w * 0.34, 0.055, sz, 14).rotation.x = Math.PI / 2;
      }
      const steamPuffs: { mesh: Mesh; mat: MeshStandardMaterial; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
      for (let i = 0; i < 5; i++) {
        const sm = new MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.95, transparent: true, opacity: 0.26, depthWrite: false });
        const puff = new Mesh(new SphereGeometry(0.055, 10, 8), sm);
        const bx = -0.18 + (i / 4) * 0.26;
        puff.position.set(bx, 0.82, 0.02);
        puff.visible = false;
        group.add(puff);
        steamPuffs.push({ mesh: puff, mat: sm, baseX: bx, baseY: 0.82, baseZ: 0.02, phase: i / 5 });
      }
      registerAppliance(item.id, 'bbq_grill', { coilMats: [emberMat], steamPuffs });
      break;
    }
    case 'blender': {
      // Detailed countertop blender: tapered motor base, chrome collar, speed button panel + LED, transparent glass pitcher with handle, spinning blades & berry smoothie vortex
      cyl(c, 0.074, 0.092, 0.125, 0, 0.062, 0, 18, 0.35, 0.1);
      cyl('#cfd6de', 0.076, 0.078, 0.018, 0, 0.132, 0, 18, 0.2, 0.85);
      // Control panel bezel + 3 tactile buttons + glowing LED
      box('#2e333c', 0.088, 0.044, 0.018, 0, 0.064, 0.08, 0.006, 0.45);
      for (const bx of [-0.024, 0, 0.024]) {
        cyl('#eef1f5', 0.008, 0.008, 0.012, bx, 0.058, 0.09, 10, 0.3).rotation.x = Math.PI / 2;
      }
      const ledMat = new MeshStandardMaterial({ color: '#555d68', emissive: '#68f09c', emissiveIntensity: 0.08, roughness: 0.3 });
      const led = new Mesh(new SphereGeometry(0.007, 8, 8), ledMat);
      led.position.set(0, 0.076, 0.09);
      group.add(led);
      // Pitcher group (gently vibrates when blending!)
      const pitcherGroup = new Group();
      group.add(pitcherGroup);
      const glassMat = new MeshStandardMaterial({ color: '#e6f4fa', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.34, depthWrite: false });
      const jar = new Mesh(new CylinderGeometry(0.076, 0.058, 0.205, 18), glassMat);
      jar.position.set(0, 0.24, 0);
      pitcherGroup.add(jar);
      // Molded glass handle & sealed dark lid with center cap
      box('#d8eef5', 0.02, 0.13, 0.024, 0.086, 0.24, 0, 0.008, 0.2, 0.1, pitcherGroup);
      box('#d8eef5', 0.032, 0.018, 0.022, 0.072, 0.295, 0, 0.006, 0.2, 0.1, pitcherGroup);
      box('#d8eef5', 0.032, 0.018, 0.022, 0.072, 0.185, 0, 0.006, 0.2, 0.1, pitcherGroup);
      cyl('#2e333c', 0.08, 0.078, 0.024, 0, 0.352, 0, 18, 0.5, 0, pitcherGroup);
      cyl('#484f5c', 0.028, 0.03, 0.018, 0, 0.37, 0, 14, 0.4, 0, pitcherGroup);
      // Spinning stainless steel blades at bottom of jar
      const blades = new Group();
      blades.position.set(0, 0.158, 0);
      pitcherGroup.add(blades);
      box('#cfd6de', 0.082, 0.006, 0.014, 0, 0, 0, 0.002, 0.18, 0.88, blades);
      box('#cfd6de', 0.014, 0.006, 0.082, 0, 0.004, 0, 0.002, 0.18, 0.88, blades);
      // Colorful berry smoothie liquid inside pitcher
      const vortex = new Mesh(
        new CylinderGeometry(0.064, 0.052, 0.125, 16),
        new MeshStandardMaterial({ color: '#d96c8e', roughness: 0.35 }),
      );
      vortex.position.set(0, 0.215, 0);
      pitcherGroup.add(vortex);
      registerAppliance(item.id, 'blender', { ledMat, blades, vortex, jiggleTarget: pitcherGroup });
      break;
    }
    case 'coffee_maker': {
      // Detailed drip coffee maker: warming plate with chrome trim, transparent glass carafe with handle/lid & rising dark roast coffee, brew head, drip stream & steam
      box(c, w, 0.044, d, 0, 0.022, 0, 0.014, 0.38, 0.08);
      cyl('#2e333c', 0.078, 0.08, 0.012, 0, 0.048, d * 0.14, 18, 0.4, 0.5);
      // Rear water reservoir column + translucent water level sight-glass
      box(c, w, h - 0.044, d * 0.42, 0, h / 2 + 0.02, -d * 0.28, 0.018, 0.38, 0.08);
      box('#cde8f5', 0.022, h * 0.56, 0.012, w / 2 + 0.002, h * 0.52, -d * 0.28, 0.004, 0.15, 0.1);
      // Brew head canopy overhanging carafe + power LED & switch
      box(c, w, 0.095, d * 0.88, 0, h - 0.048, -d * 0.04, 0.018, 0.38, 0.08);
      box('#cfd6de', w - 0.03, 0.018, 0.014, 0, h - 0.048, d * 0.405, 0.004, 0.2, 0.85);
      cyl('#2e333c', 0.032, 0.026, 0.022, 0, h - 0.105, d * 0.14, 14, 0.5);
      const ledMat = new MeshStandardMaterial({ color: '#555d68', emissive: '#ffaa3d', emissiveIntensity: 0.08, roughness: 0.3 });
      const led = new Mesh(new SphereGeometry(0.008, 8, 8), ledMat);
      led.position.set(w * 0.34, 0.026, d / 2 + 0.004);
      group.add(led);
      // Transparent glass carafe with dark plastic lid & C-handle inside a movable carafeGroup (tilts to pour!)
      const carafeZ = d * 0.14;
      const carafeGroup = new Group();
      group.add(carafeGroup);
      const carafeMat = new MeshStandardMaterial({ color: '#e6f3f8', roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.35, depthWrite: false });
      const carafe = new Mesh(new CylinderGeometry(0.064, 0.072, 0.145, 18), carafeMat);
      carafe.position.set(0, 0.125, carafeZ);
      carafeGroup.add(carafe);
      cyl('#2e333c', 0.068, 0.066, 0.02, 0, 0.205, carafeZ, 18, 0.5, 0, carafeGroup);
      box('#2e333c', 0.018, 0.105, 0.02, 0.082, 0.135, carafeZ, 0.006, 0.5, 0, carafeGroup);
      box('#2e333c', 0.028, 0.016, 0.018, 0.068, 0.18, carafeZ, 0.004, 0.5, 0, carafeGroup);
      box('#2e333c', 0.028, 0.016, 0.018, 0.068, 0.09, carafeZ, 0.004, 0.5, 0, carafeGroup);
      // Dark-roast coffee liquid inside carafe (rises as it brews!)
      const coffeeLiquid = new Mesh(
        new CylinderGeometry(0.061, 0.066, 0.082, 16),
        new MeshStandardMaterial({ color: '#3b2114', roughness: 0.18 }),
      );
      coffeeLiquid.position.set(0, 0.092, carafeZ);
      carafeGroup.add(coffeeLiquid);
      // Waiting ceramic mug + animated pour stream (appears when pouring brewed coffee into a cup!)
      const pourCupGroup = new Group();
      pourCupGroup.position.set(0, 0, d / 2 + 0.075);
      pourCupGroup.visible = false;
      group.add(pourCupGroup);
      cyl('#f7eedc', 0.044, 0.036, 0.09, 0, 0.045, 0, 16, 0.35, 0, pourCupGroup);
      box('#f7eedc', 0.016, 0.048, 0.014, 0.048, 0.048, 0, 0.005, 0.35, 0, pourCupGroup);
      const pourCupLiquid = new Mesh(
        new CylinderGeometry(0.037, 0.033, 0.065, 14),
        new MeshStandardMaterial({ color: '#3b2114', roughness: 0.18 }),
      );
      pourCupLiquid.position.set(0, 0.045, 0);
      pourCupGroup.add(pourCupLiquid);
      const pourStream = new Mesh(
        new CylinderGeometry(0.006, 0.008, 0.135, 8),
        new MeshStandardMaterial({ color: '#4d2816', roughness: 0.18, transparent: true, opacity: 0.9 }),
      );
      pourStream.position.set(0, 0.145, d / 2 + 0.075);
      pourStream.visible = false;
      group.add(pourStream);
      // Animated trickling brew stream + aromatic steam puffs
      const coffeeStream = new Mesh(
        new CylinderGeometry(0.005, 0.006, 0.095, 8),
        new MeshStandardMaterial({ color: '#4d2816', roughness: 0.2, transparent: true, opacity: 0.88 }),
      );
      coffeeStream.position.set(0, 0.225, carafeZ);
      coffeeStream.visible = false;
      group.add(coffeeStream);
      const steamPuffs: { mesh: Mesh; mat: MeshStandardMaterial; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const sm = new MeshStandardMaterial({ color: '#fff8ef', roughness: 0.95, transparent: true, opacity: 0.24, depthWrite: false });
        const puff = new Mesh(new SphereGeometry(0.024, 8, 8), sm);
        puff.position.set(0, 0.21, carafeZ);
        puff.visible = false;
        group.add(puff);
        steamPuffs.push({ mesh: puff, mat: sm, baseX: 0, baseY: 0.21, baseZ: carafeZ, phase: i / 4 });
      }
      registerAppliance(item.id, 'coffee_maker', {
        ledMat, coffeeStream, coffeeLiquid, carafeGroup, pourCupGroup, pourCupLiquid, pourStream, steamPuffs,
      });
      break;
    }
    case 'retro_fridge': {
      // Vintage rounded fridge: retro chrome feet, distinct bulbous freezer & fridge doors, curved chrome handles & vintage badge
      const footH = 0.06;
      const bodyH = h - footH;
      const splitY = h * 0.64;
      for (const [fx, fz] of [[-w * 0.34, -d * 0.32], [w * 0.34, -d * 0.32], [-w * 0.34, d * 0.32], [w * 0.34, d * 0.32]] as const) {
        cyl('#cfd6de', 0.028, 0.02, footH, fx, footH / 2, fz, 12, 0.22, 0.82);
      }
      box(c, w, bodyH, d - 0.06, 0, footH + bodyH / 2, -0.03, 0.065, 0.28, 0.08);
      const lowH = splitY - footH - 0.015;
      const upH = h - splitY - 0.02;
      box(c, w - 0.02, lowH, 0.065, 0, footH + lowH / 2 + 0.005, d / 2 - 0.03, 0.03, 0.24, 0.1);
      box(c, w - 0.02, upH, 0.065, 0, splitY + upH / 2 + 0.01, d / 2 - 0.03, 0.03, 0.24, 0.1);
      // Vintage chrome logo badge on upper door
      box('#cfd6de', 0.18, 0.026, 0.016, 0, h - 0.18, d / 2 + 0.004, 0.008, 0.18, 0.88);
      // Horizontal chrome retro handles on the left side
      for (const hy of [splitY + upH * 0.34, splitY - 0.18]) {
        cyl('#cfd6de', 0.012, 0.012, 0.18, -w * 0.24, hy, d / 2 + 0.032, 12, 0.18, 0.88).rotation.z = Math.PI / 2;
        for (const sx of [-0.07, 0.07]) {
          cyl('#cfd6de', 0.009, 0.009, 0.028, -w * 0.24 + sx, hy, d / 2 + 0.014, 8, 0.18, 0.88).rotation.x = Math.PI / 2;
        }
      }
      break;
    }
    case 'range_hood':
      box(c, w * 0.36, h * 0.68, d * 0.48, 0, h * 0.16, -d * 0.2, 0.015);
      box(c, w, 0.14, d, 0, -h * 0.26, 0, 0.02);
      break;
    case 'microwave': {
      // Detailed countertop microwave: rubber feet, hollow lit interior with spinning glass turntable + bowl, framed transparent glass door, chrome handle, digital display & dials
      const footH = 0.016;
      for (const [fx, fz] of [[-w * 0.4, -d * 0.36], [w * 0.4, -d * 0.36], [-w * 0.4, d * 0.36], [w * 0.4, d * 0.36]] as const) {
        cyl('#242830', 0.018, 0.02, footH, fx, footH / 2, fz, 10);
      }
      const bodyH = h - footH;
      const bodyY = footH + bodyH / 2;
      const winW = w * 0.58;
      const winH = bodyH * 0.72;
      const winX = -w * 0.13;
      // Outer shell built around a genuine recessed oven cavity on the left
      box(c, w, bodyH, d * 0.32, 0, bodyY, -d * 0.34, 0.016, 0.42, 0.12);
      box(c, w * 0.28, bodyH, d, w * 0.36, bodyY, 0, 0.016, 0.42, 0.12);
      box(c, w * 0.74, bodyH * 0.15, d, -w * 0.13, footH + bodyH * 0.075, 0, 0.012, 0.42, 0.12);
      box(c, w * 0.74, bodyH * 0.15, d, -w * 0.13, h - bodyH * 0.075, 0, 0.012, 0.42, 0.12);
      box(c, 0.036, bodyH, d, -w / 2 + 0.018, bodyY, 0, 0.012, 0.42, 0.12);
      // Warm-lit interior back wall
      const interiorGlow = new MeshStandardMaterial({ color: '#e8e4da', emissive: '#ffcf78', emissiveIntensity: 0.04, roughness: 0.7 });
      const cavityBack = new Mesh(new PlaneGeometry(winW, winH), interiorGlow);
      cavityBack.position.set(winX, bodyY, -d * 0.16);
      group.add(cavityBack);
      // Spinning turntable plate + ceramic soup bowl inside cavity
      const turntable = new Group();
      turntable.position.set(winX, footH + bodyH * 0.17, 0.01);
      group.add(turntable);
      cyl('#d8edf5', 0.09, 0.085, 0.01, 0, 0, 0, 18, 0.15, 0.1, turntable);
      cyl('#e59a59', 0.052, 0.038, 0.048, 0.012, 0.028, 0, 14, 0.45, 0, turntable);
      // Framed dark bezel + transparent window glass + chrome door handle
      box('#2a2e38', winW + 0.03, 0.022, 0.022, winX, bodyY + winH / 2 + 0.005, d / 2 - 0.006, 0.005);
      box('#2a2e38', winW + 0.03, 0.022, 0.022, winX, bodyY - winH / 2 - 0.005, d / 2 - 0.006, 0.005);
      box('#2a2e38', 0.022, winH, 0.022, winX - winW / 2 - 0.006, bodyY, d / 2 - 0.006, 0.005);
      box('#2a2e38', 0.022, winH, 0.022, winX + winW / 2 + 0.006, bodyY, d / 2 - 0.006, 0.005);
      const doorGlass = new Mesh(
        new PlaneGeometry(winW, winH),
        new MeshStandardMaterial({ color: '#b8d4e3', roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.28, depthWrite: false }),
      );
      doorGlass.position.set(winX, bodyY, d / 2 - 0.002);
      group.add(doorGlass);
      cyl('#cfd6de', 0.008, 0.008, winH * 0.72, winX + winW / 2 + 0.026, bodyY, d / 2 + 0.02, 10, 0.2, 0.85);
      // Control panel on right: LED clock display, tactile keypad & rotary timer dial
      const ledMat = new MeshStandardMaterial({ color: '#2c4236', emissive: '#68f09c', emissiveIntensity: 0.08, roughness: 0.25 });
      const clock = new Mesh(new BoxGeometry(w * 0.19, 0.045, 0.012), ledMat);
      clock.position.set(w * 0.36, bodyY + bodyH * 0.24, d / 2 + 0.002);
      group.add(clock);
      cyl('#cfd6de', 0.024, 0.024, 0.018, w * 0.36, bodyY - 0.01, d / 2 + 0.008, 14, 0.22, 0.82).rotation.x = Math.PI / 2;
      box('#eef1f5', 0.055, 0.024, 0.014, w * 0.36, bodyY - bodyH * 0.28, d / 2 + 0.005, 0.005);
      registerAppliance(item.id, 'microwave', { turntable, interiorGlow, ledMat });
      break;
    }
    case 'oven_stove': {
      // Detailed kitchen range: toe-kick, 4 glowing burners with grates, rear control backsplash with chrome knobs, transparent oven window, interior rack & warm oven light
      box('#2c303b', w - 0.04, 0.06, d - 0.06, 0, 0.03, -0.01, 0.008);
      box(c, w, h - 0.06, d - 0.02, 0, 0.06 + (h - 0.06) / 2, -0.01, 0.018, 0.35, 0.15);
      // Rear control backsplash with 4 rotary chrome knobs + clock display
      box(c, w, 0.14, 0.07, 0, h + 0.07, -d / 2 + 0.035, 0.012, 0.35, 0.15);
      const ledMat = new MeshStandardMaterial({ color: '#2c4236', emissive: '#68f09c', emissiveIntensity: 0.08, roughness: 0.25 });
      const clock = new Mesh(new BoxGeometry(0.14, 0.042, 0.012), ledMat);
      clock.position.set(0, h + 0.08, -d / 2 + 0.072);
      group.add(clock);
      for (const kx of [-0.24, -0.14, 0.14, 0.24]) {
        cyl('#cfd6de', 0.02, 0.02, 0.022, kx, h + 0.075, -d / 2 + 0.076, 12, 0.2, 0.85).rotation.x = Math.PI / 2;
      }
      // Dark ceramic cooktop + 4 glowing electric burner coils
      box('#262a33', w - 0.05, 0.022, d - 0.09, 0, h + 0.005, 0.02, 0.008, 0.28, 0.2);
      const coilMats: MeshStandardMaterial[] = [];
      for (const [bx, bz, r] of [[-0.17, -0.1, 0.085], [0.17, -0.1, 0.075], [-0.17, 0.14, 0.075], [0.17, 0.14, 0.09]] as const) {
        const cm = new MeshStandardMaterial({ color: '#332928', emissive: '#ff521a', emissiveIntensity: 0.02, roughness: 0.5 });
        coilMats.push(cm);
        const burner = new Mesh(new CylinderGeometry(r, r, 0.014, 18), cm);
        burner.position.set(bx, h + 0.018, bz);
        group.add(burner);
      }
      // Oven door frame, glowing interior behind glass & wide chrome bar handle
      const interiorGlow = new MeshStandardMaterial({ color: '#3a3430', emissive: '#ffae42', emissiveIntensity: 0.04, roughness: 0.4 });
      const ovenWin = new Mesh(new BoxGeometry(w * 0.7, h * 0.42, 0.024), interiorGlow);
      ovenWin.position.set(0, h * 0.44, d / 2 - 0.008);
      group.add(ovenWin);
      box('#2e333c', w * 0.74, 0.022, 0.026, 0, h * 0.65, d / 2 - 0.006, 0.005);
      box('#2e333c', w * 0.74, 0.022, 0.026, 0, h * 0.23, d / 2 - 0.006, 0.005);
      cyl('#cfd6de', 0.012, 0.012, w * 0.7, 0, h * 0.72, d / 2 + 0.032, 12, 0.2, 0.88).rotation.z = Math.PI / 2;
      for (const sx of [-w * 0.3, w * 0.3]) {
        cyl('#cfd6de', 0.009, 0.009, 0.03, sx, h * 0.72, d / 2 + 0.012, 8, 0.2, 0.88).rotation.x = Math.PI / 2;
      }
      // Simmering stovetop cooking pot (hidden when idle or baking in the oven; appears on the active front-right burner when cooking!)
      const stovePotGroup = new Group();
      stovePotGroup.position.set(0.17, h + 0.024, 0.14);
      stovePotGroup.visible = false;
      group.add(stovePotGroup);
      cyl('#3a404a', 0.092, 0.084, 0.11, 0, 0.055, 0, 18, 0.35, 0.65, stovePotGroup);
      cyl('#cfd6de', 0.095, 0.095, 0.012, 0, 0.112, 0, 18, 0.2, 0.85, stovePotGroup);
      cyl(WOOD, 0.02, 0.015, 0.022, 0, 0.128, 0, 10, 0.7, 0, stovePotGroup);
      for (const s of [-1, 1]) {
        box('#242830', 0.028, 0.016, 0.022, s * 0.105, 0.088, 0, 0.005, 0.5, 0, stovePotGroup);
      }
      const steamPuffs: { mesh: Mesh; mat: MeshStandardMaterial; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const sm = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, transparent: true, opacity: 0.26, depthWrite: false });
        const puff = new Mesh(new SphereGeometry(0.032, 8, 8), sm);
        puff.position.set(0.17, h + 0.16, 0.14);
        puff.visible = false;
        group.add(puff);
        steamPuffs.push({ mesh: puff, mat: sm, baseX: 0.17, baseY: h + 0.16, baseZ: 0.14, phase: i / 4 });
      }
      registerAppliance(item.id, 'oven_stove', { interiorGlow, coilMats, ledMat, stovePotGroup, steamPuffs });
      break;
    }
    case 'toaster': {
      // Retro chrome-trimmed 2-slice toaster: rubber feet, recessed dark toast slots with glowing heating coils, browning dial, sliding lever & pop-up crusted toast slices
      for (const [fx, fz] of [[-w * 0.38, -d * 0.34], [w * 0.38, -d * 0.34], [-w * 0.38, d * 0.34], [w * 0.38, d * 0.34]] as const) {
        cyl('#242830', 0.014, 0.016, 0.014, fx, 0.007, fz, 10);
      }
      // Sculpted enameled body + brushed chrome base & top collar trim
      box('#cfd6de', w + 0.008, 0.022, d + 0.008, 0, 0.024, 0, 0.01, 0.2, 0.85);
      box(c, w, 0.132, d, 0, 0.095, 0, 0.028, 0.3, 0.12);
      box('#cfd6de', w - 0.02, 0.014, d - 0.02, 0, 0.16, 0, 0.008, 0.2, 0.86);
      // 2 recessed dark toast slots with glowing orange heating coils
      const coilMats: MeshStandardMaterial[] = [];
      for (const sz of [-0.032, 0.032]) {
        box('#1e2026', w * 0.72, 0.012, 0.028, 0, 0.165, sz, 0.004);
        const cm = new MeshStandardMaterial({ color: '#4d2b1c', emissive: '#ff5e1a', emissiveIntensity: 0.02, roughness: 0.5 });
        coilMats.push(cm);
        const coil = new Mesh(new BoxGeometry(w * 0.66, 0.006, 0.018), cm);
        coil.position.set(0, 0.166, sz);
        group.add(coil);
      }
      // Rotary browning dial + glowing cancel LED on front
      cyl('#cfd6de', 0.02, 0.02, 0.016, -w * 0.24, 0.072, d / 2 + 0.006, 14, 0.2, 0.86).rotation.x = Math.PI / 2;
      const ledMat = new MeshStandardMaterial({ color: '#555d68', emissive: '#ff9638', emissiveIntensity: 0.08, roughness: 0.3 });
      const led = new Mesh(new SphereGeometry(0.008, 8, 8), ledMat);
      led.position.set(w * 0.24, 0.072, d / 2 + 0.006);
      group.add(led);
      // Animated chrome push-down lever on the right side
      box('#242830', 0.01, 0.082, 0.016, w / 2 + 0.002, 0.098, 0, 0.003);
      const toastLever = box('#cfd6de', 0.032, 0.016, 0.032, w / 2 + 0.018, 0.125, 0, 0.006, 0.2, 0.86);
      // Animated 2 crusted bread slices (tan crust + golden-browning crumb!)
      const toastSlices = new Group();
      group.add(toastSlices);
      const toastMat = new MeshStandardMaterial({ color: '#dfb075', roughness: 0.88 });
      for (const sz of [-0.032, 0.032]) {
        const crust = new Mesh(new RoundedBoxGeometry(w * 0.52, 0.092, 0.02, 2, 0.006), mat('#a86834', 0.9));
        crust.position.set(0, 0.185, sz);
        toastSlices.add(crust);
        const crumb = new Mesh(new RoundedBoxGeometry(w * 0.44, 0.076, 0.022, 2, 0.005), toastMat);
        crumb.position.set(0, 0.185, sz);
        toastSlices.add(crumb);
      }
      registerAppliance(item.id, 'toaster', { toastSlices, toastLever, toastMat, coilMats, ledMat });
      break;
    }
    case 'trash_can':
      cyl(c, w * 0.46, w * 0.42, h - 0.05, 0, (h - 0.05) / 2, 0, 18);
      cyl('#565c6e', w * 0.48, w * 0.48, 0.045, 0, h - 0.022, 0, 18);
      box('#343942', 0.09, 0.025, 0.05, 0, 0.02, w * 0.44, 0.008);
      break;
    case 'washing_machine': {
      // Detailed front-load washer: detergent drawer, cycle dial + LED, chrome porthole bezel, transparent glass door & spinning laundry drum inside
      const bodyGroup = new Group();
      group.add(bodyGroup);
      box(c, w, h, d - 0.02, 0, h / 2, -0.01, 0.022, 0.35, 0.08, bodyGroup);
      // Top control fascia: detergent dispenser drawer + rotary cycle dial + LED display
      box('#dfe4ec', w * 0.32, 0.085, 0.022, -w * 0.28, h * 0.87, d / 2 - 0.006, 0.008, 0.4, 0, bodyGroup);
      cyl('#cfd6de', 0.032, 0.032, 0.024, 0, h * 0.87, d / 2 + 0.002, 16, 0.2, 0.85, bodyGroup).rotation.x = Math.PI / 2;
      const ledMat = new MeshStandardMaterial({ color: '#2c4236', emissive: '#68f09c', emissiveIntensity: 0.08, roughness: 0.25 });
      const display = new Mesh(new BoxGeometry(w * 0.22, 0.055, 0.012), ledMat);
      display.position.set(w * 0.28, h * 0.87, d / 2 - 0.002);
      bodyGroup.add(display);
      // Chrome porthole bezel + dark interior drum + tumbling colorful laundry
      cyl('#cfd6de', 0.215, 0.215, 0.038, 0, h * 0.44, d / 2 - 0.004, 24, 0.2, 0.85, bodyGroup).rotation.x = Math.PI / 2;
      cyl('#2e333c', 0.165, 0.165, 0.02, 0, h * 0.44, d / 2 - 0.002, 22, 0.5, 0.3, bodyGroup).rotation.x = Math.PI / 2;
      const drum = new Group();
      drum.position.set(0, h * 0.44, d / 2 + 0.006);
      bodyGroup.add(drum);
      for (const [lx, ly, col] of [[-0.055, -0.045, '#e59a59'], [0.05, -0.035, '#76a78a'], [0, 0.05, '#9e5463']] as const) {
        const cloth = new Mesh(new SphereGeometry(0.052, 10, 8), mat(col, 0.9));
        cloth.scale.set(1.1, 0.85, 0.45);
        cloth.position.set(lx, ly, 0);
        drum.add(cloth);
      }
      // Glossy transparent glass porthole cover
      const glass = new Mesh(
        new CylinderGeometry(0.165, 0.165, 0.012, 22),
        new MeshStandardMaterial({ color: '#c7e4f2', roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.34, depthWrite: false }),
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, h * 0.44, d / 2 + 0.018);
      bodyGroup.add(glass);
      registerAppliance(item.id, 'washing_machine', { drum, ledMat, jiggleTarget: bodyGroup });
      break;
    }
    case 'dryer': {
      // Dedicated front-load Clothes Dryer: warm heat-cycle dial, amber LED display, bottom lint-vent grille & warm glowing tumble drum
      const bodyGroup = new Group();
      group.add(bodyGroup);
      box(c, w, h, d - 0.02, 0, h / 2, -0.01, 0.022, 0.38, 0.06, bodyGroup);
      // Top control fascia (darker charcoal accent bar + heat selector dial + amber timer LED)
      box('#3a404a', w - 0.04, 0.11, 0.02, 0, h * 0.87, d / 2 - 0.006, 0.008, 0.45, 0.12, bodyGroup);
      cyl('#e59a59', 0.032, 0.032, 0.024, -w * 0.22, h * 0.87, d / 2 + 0.004, 16, 0.28, 0.65, bodyGroup).rotation.x = Math.PI / 2;
      cyl('#cfd6de', 0.02, 0.02, 0.02, -w * 0.05, h * 0.87, d / 2 + 0.002, 12, 0.25, 0.75, bodyGroup).rotation.x = Math.PI / 2;
      const ledMat = new MeshStandardMaterial({ color: '#422c1f', emissive: '#ffaa44', emissiveIntensity: 0.1, roughness: 0.25 });
      const display = new Mesh(new BoxGeometry(w * 0.24, 0.055, 0.012), ledMat);
      display.position.set(w * 0.24, h * 0.87, d / 2 + 0.001);
      bodyGroup.add(display);
      // Charcoal bezel + warm amber interior glow + tumbling clothes drum
      cyl('#464c57', 0.22, 0.22, 0.038, 0, h * 0.46, d / 2 - 0.004, 24, 0.32, 0.6, bodyGroup).rotation.x = Math.PI / 2;
      const glowMat = new MeshStandardMaterial({ color: '#3b332d', emissive: '#ff8a33', emissiveIntensity: 0, roughness: 0.5 });
      const drumBack = new Mesh(new CylinderGeometry(0.168, 0.168, 0.02, 22), glowMat);
      drumBack.rotation.x = Math.PI / 2;
      drumBack.position.set(0, h * 0.46, d / 2 - 0.002);
      bodyGroup.add(drumBack);
      const drum = new Group();
      drum.position.set(0, h * 0.46, d / 2 + 0.006);
      bodyGroup.add(drum);
      for (const [lx, ly, col] of [[-0.05, -0.04, '#f3e5cc'], [0.055, -0.03, '#e59a59'], [-0.01, 0.052, '#76a78a']] as const) {
        const cloth = new Mesh(new SphereGeometry(0.05, 10, 8), mat(col, 0.92));
        cloth.scale.set(1.15, 0.85, 0.45);
        cloth.position.set(lx, ly, 0);
        drum.add(cloth);
      }
      // Smoked transparent dryer glass door + side pull handle
      const glass = new Mesh(
        new CylinderGeometry(0.168, 0.168, 0.012, 22),
        new MeshStandardMaterial({ color: '#2b2f38', roughness: 0.08, metalness: 0.18, transparent: true, opacity: 0.42, depthWrite: false }),
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, h * 0.46, d / 2 + 0.018);
      bodyGroup.add(glass);
      box('#cfd6de', 0.02, 0.1, 0.022, 0.185, h * 0.46, d / 2 + 0.014, 0.006, 0.25, 0.8, bodyGroup);
      // Bottom warm-air intake / lint filter vent slats
      for (let i = -2; i <= 2; i++) {
        box('#3a404a', w * 0.52, 0.01, 0.01, 0, 0.09 + i * 0.018, d / 2 - 0.004, 0.003, 0.6, 0.2, bodyGroup);
      }
      registerAppliance(item.id, 'dryer', { drum, interiorGlow: glowMat, ledMat, jiggleTarget: bodyGroup });
      break;
    }
    // ── Kitchen Cabinets ────────────────────────────────────────────────
    case 'kitchen_base': {
      const toeH = 0.09;
      const topH = 0.055;
      const bodyH = h - toeH - topH;
      const drwH = 0.16;
      const doorH = bodyH - drwH - 0.055;
      box(DARK_WOOD, w - 0.04, toeH, d - 0.08, 0, toeH / 2, -0.025, 0.008);
      box(c, w, bodyH, d - 0.05, 0, toeH + bodyH / 2, -0.015, 0.014);
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.014);
      box(WOOD, w + 0.02, 0.085, 0.032, 0, h + 0.035, -d / 2 + 0.012, 0.01);
      drawerFront(c, CREAM, w - 0.07, drwH, 0, h - topH - drwH / 2 - 0.018, d / 2 - 0.032, 'bar', BRASS, 0, d * 0.65);
      shakerDoor(c, CREAM, w - 0.07, doorH, 0, toeH + doorH / 2 + 0.018, d / 2 - 0.032, 'top-right', BRASS);
      break;
    }
    case 'kitchen_drawers': {
      const toeH = 0.09;
      const topH = 0.055;
      const bodyH = h - toeH - topH;
      box(DARK_WOOD, w - 0.04, toeH, d - 0.08, 0, toeH / 2, -0.025, 0.008);
      box(c, w, bodyH, d - 0.05, 0, toeH + bodyH / 2, -0.015, 0.014);
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.014);
      box(WOOD, w + 0.02, 0.085, 0.032, 0, h + 0.035, -d / 2 + 0.012, 0.01);
      const specs: [number, number][] = [
        [toeH + 0.145, 0.25],
        [toeH + 0.405, 0.22],
        [toeH + 0.625, 0.17],
      ];
      specs.forEach(([dy, dh], idx) => {
        drawerFront(c, CREAM, w - 0.07, dh, 0, dy, d / 2 - 0.032, 'bar', BRASS, specs.length - 1 - idx, d * 0.68);
      });
      break;
    }
    case 'kitchen_sink': {
      const toeH = 0.09;
      const topH = 0.055;
      const bodyH = h - toeH - topH;
      box(DARK_WOOD, w - 0.04, toeH, d - 0.08, 0, toeH / 2, -0.025, 0.008);
      box(c, w, bodyH, d - 0.05, 0, toeH + bodyH / 2, -0.015, 0.014);
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.014);
      box(WOOD, w + 0.02, 0.085, 0.032, 0, h + 0.035, -d / 2 + 0.012, 0.01);
      // Stainless recessed sink rim + basin + drain + gooseneck faucet + tap lever
      box('#cfd6de', w * 0.68, 0.02, d * 0.58, 0, h + 0.006, 0.03, 0.01, 0.22, 0.78);
      box('#b5c7d4', w * 0.6, 0.012, d * 0.48, 0, h + 0.013, 0.03, 0.006, 0.18, 0.45);
      cyl('#5a6270', 0.024, 0.024, 0.008, 0, h + 0.018, 0.03, 12, 0.25, 0.8);
      cyl('#cfd6de', 0.014, 0.018, 0.2, 0, h + 0.1, -d * 0.34, 12, 0.2, 0.85);
      box('#cfd6de', 0.024, 0.022, 0.13, 0, h + 0.195, -d * 0.26, 0.008, 0.2, 0.85);
      cyl('#cfd6de', 0.012, 0.012, 0.04, 0, h + 0.175, -d * 0.18, 10, 0.2, 0.85);
      box('#cfd6de', 0.055, 0.014, 0.014, 0.045, h + 0.06, -d * 0.34, 0.004, 0.2, 0.85);
      // Top apron + twin lower shaker doors
      box(CREAM, w - 0.08, 0.12, 0.018, 0, h - topH - 0.08, d / 2 - 0.03, 0.006);
      const doorW = (w - 0.1) / 2;
      const doorH = bodyH - 0.18;
      shakerDoor(c, CREAM, doorW, doorH, -doorW / 2 - 0.01, toeH + doorH / 2 + 0.02, d / 2 - 0.032, 'top-right', BRASS);
      shakerDoor(c, CREAM, doorW, doorH, doorW / 2 + 0.01, toeH + doorH / 2 + 0.02, d / 2 - 0.032, 'top-left', BRASS);
      group.add(createSinkWaterRig(item.id, {
        faucetX: 0,
        faucetY: h + 0.155,
        faucetZ: -d * 0.18,
        basinY: h + 0.019,
        basinW: w * 0.54,
        basinD: d * 0.42,
      }));
      break;
    }
    case 'kitchen_corner': {
      const toeH = 0.09;
      const topH = 0.055;
      const bodyH = h - toeH - topH;
      box(DARK_WOOD, w - 0.06, toeH, d - 0.06, 0, toeH / 2, 0, 0.008);
      box(c, w - 0.02, bodyH, d - 0.02, 0, toeH + bodyH / 2, 0, 0.014);
      box(WOOD, w + 0.02, topH, d + 0.02, 0, h - topH / 2, 0, 0.014);
      box(WOOD, w + 0.02, 0.085, 0.032, 0, h + 0.035, -d / 2 + 0.012, 0.01);
      box(WOOD, 0.032, 0.085, d + 0.02, -w / 2 + 0.012, h + 0.035, 0, 0.01);
      // Recessed shaker door on front face
      shakerDoor(c, CREAM, w * 0.56, bodyH - 0.06, w * 0.14, toeH + bodyH / 2, d / 2 - 0.006, 'top-left', BRASS);
      break;
    }
    case 'kitchen_pantry': {
      // Tall cozy pantry: toe-kick base, lower shaker cabinet + drawer, hollow upper open shelving with canisters & dishes, crown trim
      const toeH = 0.09;
      const lowerTop = 1.06;
      const t = 0.04;
      const innerW = w - t * 2;
      // Toe-kick plinth & crown cornice
      box(DARK_WOOD, w - 0.04, toeH, d - 0.06, 0, toeH / 2, -0.02, 0.008);
      box(c, w + 0.04, 0.05, d + 0.03, 0, h - 0.025, 0.008, 0.012);
      // Lower closed cabinet body
      const lowerH = lowerTop - toeH;
      box(c, w, lowerH, d - 0.016, 0, toeH + lowerH / 2, -0.008, 0.014);
      box(WOOD, w + 0.02, 0.038, d + 0.02, 0, lowerTop, 0.006, 0.01);
      // Lower shaker door + middle drawer
      shakerDoor(c, CREAM, w - 0.08, lowerH - 0.26, 0, toeH + (lowerH - 0.26) / 2 + 0.03, d / 2 - 0.006, 'top-right', BRASS);
      drawerFront(c, CREAM, w - 0.08, 0.15, 0, lowerTop - 0.11, d / 2 - 0.006, 'bar', BRASS);
      // Hollow upper pantry alcove (side walls + warm wood back panel)
      const upperH = h - lowerTop - 0.05;
      for (const s of [-1, 1]) {
        box(c, t, upperH, d, s * (w / 2 - t / 2), lowerTop + upperH / 2, 0, 0.01);
      }
      box(WOOD, innerW + 0.01, upperH, 0.026, 0, lowerTop + upperH / 2, -d / 2 + 0.016, 0.005);
      // 2 upper interior shelves
      const s1 = lowerTop + upperH * 0.35;
      const s2 = lowerTop + upperH * 0.68;
      for (const sy of [s1, s2]) {
        box(WOOD, innerW + 0.004, 0.03, d - 0.035, 0, sy, 0.005, 0.006);
      }
      // Pantry props: stacked plates & bowls on counter ledge, glass/ceramic canisters on shelves
      for (let i = 0; i < 3; i++) {
        cyl(CREAM, 0.09, 0.075, 0.018, -0.11, lowerTop + 0.028 + i * 0.02, 0.02, 16);
      }
      cyl('#ce6542', 0.055, 0.05, 0.11, 0.12, lowerTop + 0.074, 0.02, 14);
      cyl(WOOD, 0.058, 0.058, 0.018, 0.12, lowerTop + 0.134, 0.02, 14);
      // Shelf 1 canisters
      for (const [cx, col, ch] of [[-0.14, CREAM, 0.13], [0, '#76a78a', 0.16], [0.14, '#e59a59', 0.12]] as const) {
        cyl(col, 0.048, 0.048, ch, cx, s1 + 0.015 + ch / 2, 0.02, 14);
        cyl(WOOD, 0.05, 0.05, 0.018, cx, s1 + 0.015 + ch + 0.009, 0.02, 14);
      }
      // Shelf 2 woven basket + ceramic pitcher
      box('#c99770', 0.22, 0.13, 0.24, -0.09, s2 + 0.08, 0.02, 0.018);
      cyl('#f3f5f8', 0.052, 0.064, 0.15, 0.13, s2 + 0.09, 0.02, 14);
      break;
    }
    case 'kitchen_upper': {
      // Wall-mounted upper cabinet (centered around y = 0; shifted by CENTERED_WALL_ITEMS)
      box(c, w, h, d - 0.02, 0, 0, -0.01, 0.014);
      box(WOOD, w + 0.03, 0.032, d + 0.02, 0, h / 2 - 0.016, 0.006, 0.008);
      const doorW = (w - 0.08) / 2;
      const doorH = h - 0.08;
      shakerDoor(c, CREAM, doorW, doorH, -doorW / 2 - 0.01, -0.008, d / 2 - 0.006, 'right', BRASS);
      shakerDoor(c, CREAM, doorW, doorH, doorW / 2 + 0.01, -0.008, d / 2 - 0.006, 'left', BRASS);
      break;
    }
    case 'kitchen_upper_open': {
      // Open upper kitchen shelf stocked with stacked plates, bowls & mugs (centered around y = 0)
      box(c, w, 0.036, d, 0, h / 2 - 0.018, 0, 0.008);
      box(c, w, 0.036, d, 0, -h / 2 + 0.018, 0, 0.008);
      box(c, 0.036, h, d, -w / 2 + 0.018, 0, 0, 0.008);
      box(c, 0.036, h, d, w / 2 - 0.018, 0, 0, 0.008);
      box(CREAM, w - 0.05, h - 0.05, 0.022, 0, 0, -d / 2 + 0.014, 0.005);
      box(WOOD, w - 0.05, 0.028, d - 0.035, 0, 0, 0.004, 0.006);
      // Lower shelf: stacked ceramic plates & mugs
      for (let i = 0; i < 4; i++) {
        cyl('#f7f4ee', 0.085, 0.072, 0.016, -0.18, -h / 2 + 0.044 + i * 0.018, 0.01, 16);
      }
      for (const [mx, col] of [[0.06, '#e59a59'], [0.22, '#76a78a']] as const) {
        cyl(col, 0.042, 0.038, 0.09, mx, -h / 2 + 0.081, 0.02, 14);
        box(col, 0.02, 0.05, 0.02, mx + 0.046, -h / 2 + 0.081, 0.02, 0.006);
      }
      // Upper shelf: ceramic bowls & spice canisters
      cyl('#ce6542', 0.075, 0.048, 0.075, -0.16, 0.052, 0.01, 16);
      cyl(CREAM, 0.046, 0.046, 0.12, 0.06, 0.074, 0.01, 14);
      cyl(WOOD, 0.048, 0.048, 0.018, 0.06, 0.14, 0.01, 14);
      cyl('#5b6e82', 0.042, 0.042, 0.1, 0.2, 0.064, 0.01, 14);
      cyl(WOOD, 0.044, 0.044, 0.018, 0.2, 0.12, 0.01, 14);
      break;
    }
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
      // Ceiling canopy flush at y = h, downrod hanging down to motor & 4 blades
      cyl(METAL, 0.09, 0.07, 0.03, 0, h - 0.015, 0, 14);
      cyl(METAL, 0.024, 0.024, h - 0.1, 0, h - 0.03 - (h - 0.1) / 2, 0, 10);
      cyl(METAL, 0.11, 0.11, 0.08, 0, 0.055, 0, 16);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const blade = box(c, 0.48, 0.02, 0.14, Math.cos(a) * 0.32, 0.055, Math.sin(a) * 0.32, 0.008);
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
      cyl(METAL, 0.065, 0.05, 0.028, 0, h - 0.014, 0, 12);
      cyl(METAL, 0.012, 0.012, h - 0.2, 0, h - 0.02 - (h - 0.2) / 2, 0, 8);
      const dome = new Mesh(new CylinderGeometry(0.07, 0.22, 0.18, 18), new MeshStandardMaterial({ color: c, roughness: 0.45, emissive: '#ffbe6b', emissiveIntensity: lampOn ? 0.55 : 0.04 }));
      dome.position.set(0, 0.09, 0);
      group.add(dome);
      break;
    }
    case 'flush_ceiling_light': {
      // Low-profile frosted dome light mounted flush to the ceiling
      cyl(BRASS, w * 0.48, w * 0.48, 0.036, 0, h - 0.018, 0, 20);
      const diffuser = new Mesh(
        new SphereGeometry(w * 0.44, 18, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new MeshStandardMaterial({
          color: c,
          roughness: 0.35,
          emissive: '#ffdf9e',
          emissiveIntensity: lampOn ? 0.85 : 0.05,
        }),
      );
      diffuser.scale.set(1, 0.55, 1);
      diffuser.position.set(0, h - 0.03, 0);
      group.add(diffuser);
      break;
    }
    case 'chandelier': {
      // Classic 6-arm cozy chandelier hanging from ceiling canopy
      cyl(c, 0.08, 0.06, 0.03, 0, h - 0.015, 0, 14);
      cyl(c, 0.016, 0.016, h - 0.18, 0, h - 0.02 - (h - 0.18) / 2, 0, 10);
      cyl(c, 0.06, 0.045, 0.12, 0, 0.14, 0, 12);
      const bulbMat = new MeshStandardMaterial({
        color: '#fff6de',
        roughness: 0.25,
        emissive: '#ffd27d',
        emissiveIntensity: lampOn ? 1.0 : 0.06,
      });
      const arms = 6;
      const r = w * 0.4;
      for (let i = 0; i < arms; i++) {
        const a = (i / arms) * Math.PI * 2;
        const arm = box(c, r, 0.022, 0.022, Math.cos(a) * (r / 2), 0.14, Math.sin(a) * (r / 2), 0.006);
        arm.rotation.y = -a;
        const cup = cyl(c, 0.045, 0.03, 0.035, Math.cos(a) * r, 0.165, Math.sin(a) * r, 10);
        cup.castShadow = false;
        const bulb = new Mesh(new SphereGeometry(0.042, 10, 8), bulbMat);
        bulb.position.set(Math.cos(a) * r, 0.215, Math.sin(a) * r);
        group.add(bulb);
      }
      break;
    }
    case 'track_light': {
      // Modern ceiling track bar with 3 angled spotlight heads
      cyl(c, 0.055, 0.055, 0.028, 0, h - 0.014, 0, 12);
      box(c, w, 0.035, 0.055, 0, h - 0.045, 0, 0.008);
      const lensMat = new MeshStandardMaterial({
        color: '#fff7e0',
        roughness: 0.2,
        emissive: '#ffd584',
        emissiveIntensity: lampOn ? 1.05 : 0.06,
      });
      for (const sx of [-w * 0.34, 0, w * 0.34]) {
        cyl(c, 0.014, 0.014, 0.06, sx, h - 0.085, 0, 8);
        const head = cyl(c, 0.042, 0.055, 0.12, sx, 0.08, 0.02, 12);
        head.rotation.x = 0.42;
        const lens = new Mesh(new CylinderGeometry(0.046, 0.046, 0.015, 12), lensMat);
        lens.position.set(sx, 0.035, 0.045);
        lens.rotation.x = 0.42;
        group.add(lens);
      }
      break;
    }
    case 'ceiling_lantern': {
      // Warm glowing paper/woven sphere lantern on a ceiling cord
      cyl(WOOD, 0.065, 0.055, 0.026, 0, h - 0.013, 0, 12);
      cyl(METAL, 0.01, 0.01, h - 0.36, 0, h - 0.02 - (h - 0.36) / 2, 0, 8);
      const orb = new Mesh(
        new SphereGeometry(w * 0.46, 18, 14),
        new MeshStandardMaterial({
          color: c,
          roughness: 0.72,
          emissive: '#ffbe66',
          emissiveIntensity: lampOn ? 0.78 : 0.05,
        }),
      );
      orb.position.set(0, w * 0.46, 0);
      group.add(orb);
      cyl(WOOD, 0.08, 0.09, 0.03, 0, w * 0.9, 0, 14);
      cyl(WOOD, 0.075, 0.065, 0.028, 0, 0.015, 0, 14);
      break;
    }
    case 'star_pendant': {
      // Cozy hanging star lamp
      cyl(BRASS, 0.06, 0.05, 0.026, 0, h - 0.013, 0, 12);
      cyl(BRASS, 0.01, 0.01, h - 0.36, 0, h - 0.02 - (h - 0.36) / 2, 0, 8);
      const starMat = new MeshStandardMaterial({
        color: c,
        roughness: 0.35,
        emissive: '#ffd26a',
        emissiveIntensity: lampOn ? 0.92 : 0.06,
      });
      for (let i = 0; i < 3; i++) {
        const beam = new Mesh(new RoundedBoxGeometry(w * 0.78, 0.08, 0.08, 2, 0.02), starMat);
        beam.position.set(0, 0.2, 0);
        beam.rotation.z = (i * Math.PI) / 3;
        group.add(beam);
      }
      const core = new Mesh(new SphereGeometry(0.11, 12, 10), starMat);
      core.position.set(0, 0.2, 0);
      group.add(core);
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
    case 'light_switch': {
      // Detailed wall rocker light switch (centered around y = 0; shifted by CENTERED_WALL_ITEMS)
      box(c, w, h, 0.016, 0, 0, 0.008, 0.006, 0.35);
      box('#d8dde6', w * 0.44, h * 0.56, 0.014, 0, 0, 0.014, 0.004, 0.45);
      for (const sy of [-h * 0.38, h * 0.38]) {
        cyl(BRASS, 0.005, 0.005, 0.006, 0, sy, 0.017, 10, 0.25, 0.78).rotation.x = Math.PI / 2;
      }
      // Tilting 3D rocker paddle (angled up when ON, down when OFF)
      const rocker = box('#fffcf6', w * 0.34, h * 0.46, 0.02, 0, 0, 0.024, 0.004, 0.3);
      rocker.rotation.x = lampOn ? -0.22 : 0.22;
      // Warm amber status LED indicator above rocker
      const led = new Mesh(
        new SphereGeometry(0.006, 8, 8),
        new MeshStandardMaterial({
          color: lampOn ? '#ffd26a' : '#8a929e',
          emissive: '#ffaa33',
          emissiveIntensity: lampOn ? 1.2 : 0.05,
          roughness: 0.25,
        }),
      );
      led.position.set(0, h * 0.29, 0.018);
      group.add(led);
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
    case 'garden_plot': {
      // Raised wooden box garden plot with visible furrowed soil and plant growth
      const rimH = h;
      const rimT = 0.065;
      const soilH = rimH - 0.035;
      box(c, w, rimH, rimT, 0, rimH / 2, d / 2 - rimT / 2);
      box(c, w, rimH, rimT, 0, rimH / 2, -d / 2 + rimT / 2);
      box(c, rimT, rimH, d - rimT * 2, -w / 2 + rimT / 2, rimH / 2, 0);
      box(c, rimT, rimH, d - rimT * 2, w / 2 - rimT / 2, rimH / 2, 0);
      const watered = Boolean(item.plantWatered);
      const soil = new Mesh(
        new BoxGeometry(w - rimT * 1.9, soilH, d - rimT * 1.9),
        new MeshStandardMaterial({
          map: soilTexture(watered),
          roughness: watered ? 0.36 : 0.94,
          metalness: watered ? 0.05 : 0,
        }),
      );
      soil.position.y = soilH / 2;
      soil.receiveShadow = true;
      soil.userData.sharedMap = true;
      group.add(soil);
      if (item.plantStage && item.plantStage !== 'empty') {
        const plant = buildGenericPlant(item.plantStage);
        plant.position.y = soilH;
        group.add(plant);
      }
      break;
    }
    case 'garden_pot': {
      // Cozy tapered garden pot with rim, visible tilled dry/watered soil, and generic plant growth
      const potH = h - 0.02;
      const topR = Math.min(w, d) * 0.44;
      const botR = topR * 0.72;
      cyl(c, topR, botR, potH - 0.06, 0, (potH - 0.06) / 2, 0, 14);
      cyl(c, topR + 0.035, topR + 0.02, 0.075, 0, potH - 0.038, 0, 14);
      const watered = Boolean(item.plantWatered);
      const soil = new Mesh(
        new CylinderGeometry(topR - 0.015, topR - 0.03, 0.028, 14),
        new MeshStandardMaterial({
          map: soilTexture(watered),
          roughness: watered ? 0.36 : 0.94,
          metalness: watered ? 0.05 : 0,
        }),
      );
      soil.position.y = potH + 0.004;
      soil.receiveShadow = true;
      soil.userData.sharedMap = true;
      group.add(soil);
      if (item.plantStage && item.plantStage !== 'empty') {
        const plant = buildGenericPlant(item.plantStage);
        plant.position.y = potH + 0.014;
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
      // 6 legs positioned strictly beneath the L-shaped base (no orphan leg in the open corner)
      for (const [lx, lz] of [
        [-w / 2 + 0.08, -d / 2 + 0.08],
        [-w / 2 + 0.08, -d / 2 + 0.8],
        [w / 2 - 0.08, -d / 2 + 0.08],
        [w / 2 - 0.8, -d / 2 + 0.8],
        [w / 2 - 0.8, d / 2 - 0.08],
        [w / 2 - 0.08, d / 2 - 0.08],
      ] as const) {
        box(DARK_WOOD, 0.06, 0.12, 0.06, lx, 0.06, lz, 0.015);
      }
      break;
    case 'chaise_sofa':
      for (const [lx, lz] of [
        [-w / 2 + 0.08, -d / 2 + 0.08],
        [-w / 2 + 0.08, -d / 2 + 0.8],
        [w / 2 - 0.08, -d / 2 + 0.08],
        [w / 2 - 0.76, -d / 2 + 0.8],
        [w / 2 - 0.76, d / 2 - 0.08],
        [w / 2 - 0.08, d / 2 - 0.08],
      ] as const) {
        box(DARK_WOOD, 0.06, 0.12, 0.06, lx, 0.06, lz, 0.015);
      }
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
    case 'curtains_open': {
      // Curtain rod mounted forward of window sills (z = 0.125) with wall brackets, brass finials & pleated side drapes
      const rodZ = 0.125;
      const rodY = h / 2 - 0.04;
      cyl(METAL, 0.015, 0.015, w + 0.16, 0, rodY, rodZ, 12, 0.3, 0.72).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) {
        const finial = new Mesh(new SphereGeometry(0.026, 10, 8), mat(BRASS, 0.28, '#000000', 0, 0.75));
        finial.position.set(s * (w / 2 + 0.095), rodY, rodZ);
        group.add(finial);
        box(METAL, 0.024, 0.036, rodZ, s * (w / 2 - 0.04), rodY, rodZ / 2, 0.006, 0.35, 0.65);
        // 3 soft vertical fabric pleats per side panel
        const baseX = s * (w / 2 - 0.17);
        for (let p = -1; p <= 1; p++) {
          box(c, 0.115, h - 0.06, 0.042, baseX + p * 0.095, -0.03, rodZ + (p === 0 ? 0.01 : -0.005), 0.02, 0.92);
        }
        // Subtle fabric tie-back sash
        box(CREAM, 0.32, 0.036, 0.056, baseX, -h * 0.08, rodZ + 0.004, 0.012, 0.9);
      }
      break;
    }
    case 'curtains_closed': {
      // Closed pleated curtains mounted forward of window sills (z = 0.125) with wall brackets & brass finials
      const rodZ = 0.125;
      const rodY = h / 2 - 0.04;
      cyl(METAL, 0.015, 0.015, w + 0.16, 0, rodY, rodZ, 12, 0.3, 0.72).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) {
        const finial = new Mesh(new SphereGeometry(0.026, 10, 8), mat(BRASS, 0.28, '#000000', 0, 0.75));
        finial.position.set(s * (w / 2 + 0.095), rodY, rodZ);
        group.add(finial);
        box(METAL, 0.024, 0.036, rodZ, s * (w / 2 - 0.04), rodY, rodZ / 2, 0.006, 0.35, 0.65);
      }
      const pleats = 8;
      const pw = w / pleats;
      for (let i = 0; i < pleats; i++) {
        const px = -w / 2 + (i + 0.5) * pw;
        const zOff = i % 2 === 0 ? 0.01 : -0.008;
        box(c, pw * 1.06, h - 0.06, 0.046, px, -0.03, rodZ + zOff, 0.022, 0.92);
      }
      break;
    }
    case 'wall_heart':
      cyl(c, 0.12, 0.12, 0.04, -0.085, 0.06, 0.02, 16).rotation.x = Math.PI / 2;
      cyl(c, 0.12, 0.12, 0.04, 0.085, 0.06, 0.02, 16).rotation.x = Math.PI / 2;
      box(c, 0.24, 0.24, 0.04, 0, -0.04, 0.02, 0.012).rotation.z = Math.PI / 4;
      break;
    case 'round_mirror':
      cyl(c, w / 2, w / 2, 0.045, 0, 0, 0.022, 24).rotation.x = Math.PI / 2;
      addMirrorPane(new CircleGeometry(w * 0.42, 26), 0, 0, 0.048);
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
      const skyMat = createWindowGlassMaterial();
      const glow = new PointLight(0xffb878, 1.35, 5.0, 1.4);
      glow.position.set(0, h * 0.45, 0.72);
      if (!options?.omitLight) group.add(glow);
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
        // Clean single arched glass shape (fixed, non-openable)
        const glassR = Math.max(0.08, rx - ft * 0.45);
        const archShape = new Shape();
        archShape.moveTo(-glassR, ft);
        archShape.lineTo(-glassR, archY);
        archShape.absarc(0, archY, glassR, Math.PI, 0, true);
        archShape.lineTo(glassR, ft);
        archShape.closePath();
        const archGlass = new Mesh(new ShapeGeometry(archShape, 18), skyMat);
        archGlass.position.set(0, 0, -0.02);
        archGlass.userData.sharedMap = true;
        group.add(archGlass);

        box(frameCol, 0.04, h - ft * 1.8, 0.04, 0, h / 2, -0.01, 0.008);
        box(frameCol, w - ft * 1.6, 0.04, 0.04, 0, archY, -0.01, 0.008);
        box(frameCol, w + 0.06, 0.055, d + 0.06, 0, 0.028, 0.02, 0.012);
      } else {
        box(frameCol, w, ft, jambD, 0, h - ft / 2, jambZ, 0.015);
        box(frameCol, w, ft, jambD, 0, ft / 2, jambZ, 0.015);
        box(frameCol, ft, h - ft * 2, jambD, -w / 2 + ft / 2, h / 2, jambZ, 0.015);
        box(frameCol, ft, h - ft * 2, jambD, w / 2 - ft / 2, h / 2, jambZ, 0.015);
        const innerW = w - ft * 1.8;
        const innerH = h - ft * 1.8;
        if (item.type === 'casement_window') {
          // Real double casement window: twin sashes swing cleanly outward
          const leafW = innerW / 2;
          const leftPivot = new Group();
          leftPivot.position.set(-innerW / 2, h / 2, -0.02);
          const rightPivot = new Group();
          rightPivot.position.set(innerW / 2, h / 2, -0.02);
          group.add(leftPivot, rightPivot);

          const sashMat = mat(frameCol, 0.78);
          for (const [piv, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
            const p = new Mesh(new PlaneGeometry(leafW - 0.03, innerH - 0.03), skyMat);
            p.position.x = dir * (leafW / 2);
            p.userData.sharedMap = true;
            piv.add(p);
            const stile = new Mesh(new RoundedBoxGeometry(0.036, innerH, 0.038, 2, 0.006), sashMat);
            stile.position.set(dir * (leafW - 0.018), 0, 0.008);
            piv.add(stile);
            const handle = new Mesh(new RoundedBoxGeometry(0.02, 0.08, 0.03, 2, 0.004), mat(BRASS, 0.3));
            handle.position.set(dir * (leafW - 0.045), 0, 0.024);
            piv.add(handle);
          }
          registerDivisionDoor(`item:${item.id}`, 'double', leftPivot, innerH, rightPivot);
        } else {
          // Fixed panoramic_window and blinds_window (non-openable)
          const pane = new Mesh(new PlaneGeometry(innerW, innerH), skyMat);
          pane.position.set(0, h / 2, -0.02);
          pane.userData.sharedMap = true;
          group.add(pane);
          if (item.type === 'panoramic_window') {
            for (const sx of [-w / 6, w / 6]) box(frameCol, 0.04, h - ft * 1.6, 0.04, sx, h / 2, -0.01, 0.008);
          } else if (item.type === 'blinds_window') {
            box(c, innerW, h * 0.34, 0.05, 0, h - ft - h * 0.17, 0.02, 0.012);
          }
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
    'wall_sconce', 'string_lights', 'light_switch',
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

  if (def.isLamp && lampOn && !options?.omitLight && item.type !== 'floor_lamp' && item.type !== 'table_lamp') {
    const isBrightCeiling = item.type === 'chandelier' || item.type === 'track_light';
    const intensity = def.isCeiling ? (isBrightCeiling ? 9.5 : 7.5) : (item.type === 'tripod_lamp' ? 5.5 : 3.8);
    const distance = def.isCeiling ? 11.5 : (item.type === 'tripod_lamp' ? 8.5 : 6.8);
    const decay = def.isCeiling ? 1.15 : 1.2;
    const light = new PointLight(0xffcf8e, intensity, distance, decay);
    light.position.set(0, def.isCeiling ? -0.14 : h * 0.65, 0);
    group.add(light);
  }

  return group;
}
