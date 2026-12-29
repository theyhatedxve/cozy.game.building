import {
  BoxGeometry, CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, type BufferGeometry,
} from 'three';
import { buildFurnitureMesh } from '../furniture/models';
import type { Backyard, BackyardGround } from '../state/backyard';
import { WALL_THICKNESS } from '../state/roomFloors';

function groundTexture(style: BackyardGround, width: number, depth: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (style === 'grass') {
    ctx.fillStyle = '#7ea65e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97 + Math.floor(i / 5) * 13) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#6e964f' : i % 3 === 1 ? '#8eb86b' : '#739b56';
      ctx.fillRect(x, y, 3, 7);
    }
  } else if (style === 'stone') {
    ctx.fillStyle = '#9b968a';
    ctx.fillRect(0, 0, 256, 256);
    const tile = 64;
    for (let y = 0; y < 256; y += tile) {
      const shift = ((y / tile) % 2) * (tile / 2);
      for (let x = -shift; x < 256; x += tile) {
        const shade = ((Math.abs(x * 3 + y * 5) / 16) % 5) * 6;
        const r = Math.round(186 - shade);
        const g = Math.round(181 - shade);
        const b = Math.round(169 - shade);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      }
    }
  } else if (style === 'gravel') {
    ctx.fillStyle = '#c5baa8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = (i * 47) % 256;
      const y = (i * 83 + (i % 7) * 19) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#b2a692' : i % 3 === 1 ? '#d4cab9' : '#9f9482';
      ctx.fillRect(x, y, 4, 4);
    }
  } else {
    ctx.fillStyle = '#754c30';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const shade = ((y / 32) % 3) * 8;
      ctx.fillStyle = `rgb(${178 - shade},${126 - shade},${84 - shade})`;
      ctx.fillRect(0, y + 2, 256, 28);
      ctx.fillStyle = 'rgba(78, 46, 24, 0.14)';
      for (let k = 0; k < 8; k++) {
        ctx.fillRect((k * 43 + y) % 256, y + 6 + (k % 3) * 6, 34, 1);
      }
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(Math.max(1, width / 2.2), Math.max(1, depth / 2.2));
  return tex;
}

export function addBackyard(
  model: Group,
  floor: Mesh,
  backyard: Backyard,
  facade: BufferGeometry,
  wallColor: string,
) {
  const { frame, width, depth, door, x, z, doorCenter, settings } = backyard;

  const doorway = new Group();
  doorway.name = 'Backyard';
  doorway.position.set(x, 0, z);
  doorway.rotation.y = frame.yaw;
  model.add(doorway);

  const entrance = buildFurnitureMesh(door);
  entrance.position.x = doorCenter;
  doorway.add(entrance);

  const exterior = new Mesh(facade, new MeshStandardMaterial({
    color: wallColor, side: DoubleSide, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  exterior.position.set(0, 0, -WALL_THICKNESS / 2);
  doorway.add(exterior);

  // Invisible hit plane attached to floorMesh so Build Mode raycasting places pots anywhere in the backyard
  const hit = new Mesh(new PlaneGeometry(width, depth), new MeshBasicMaterial({ visible: false }));
  const mid = WALL_THICKNESS + depth / 2;
  hit.position.set(x - backyard.sin * mid, -z + backyard.cos * mid, 0);
  hit.rotation.z = frame.yaw;
  floor.add(hit);

  const yard = new Group();
  yard.position.z = -WALL_THICKNESS;
  doorway.add(yard);

  const cube = new BoxGeometry();
  const baseMat = new MeshStandardMaterial({ color: 0x7b5c42, roughness: 0.88 });
  const plinth = new Mesh(cube, baseMat);
  plinth.scale.set(width + 0.16, 0.26, depth + 0.08);
  plinth.position.set(0, -0.135, -depth / 2);
  plinth.castShadow = plinth.receiveShadow = true;
  yard.add(plinth);

  const groundTex = groundTexture(settings.ground, width, depth);
  const groundMat = new MeshStandardMaterial({
    map: groundTex,
    roughness: settings.ground === 'stone' ? 0.84 : settings.ground === 'deck' ? 0.78 : 0.94,
  });
  const groundMesh = new Mesh(new PlaneGeometry(width, depth), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, 0.002, -depth / 2);
  groundMesh.receiveShadow = true;
  yard.add(groundMesh);

  // Stepping stone threshold leading out from the patio door
  const stoneMat = new MeshStandardMaterial({ color: 0xd5cbb8, roughness: 0.86 });
  for (let i = 0; i < 2; i++) {
    const step = new Mesh(cube, stoneMat);
    step.scale.set(0.92, 0.03, 0.42);
    step.position.set(doorCenter, 0.016, -(0.34 + i * 0.54));
    step.receiveShadow = true;
    yard.add(step);
  }

  // Perimeter fence (batched into a single InstancedMesh)
  const fenceParts: { color: Color; w: number; h: number; d: number; px: number; py: number; pz: number }[] = [];
  const halfW = width / 2 - 0.06;
  const farZ = -depth + 0.06;

  if (settings.fence === 'picket') {
    const white = new Color(0xf5eedf);
    const postCol = new Color(0xe3d6be);
    const picketGap = 0.24;
    const addRun = (len: number, isSide: boolean, fixedCoord: number) => {
      const count = Math.max(2, Math.floor(len / picketGap));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const pos = isSide ? -t * (depth - 0.12) - 0.06 : -halfW + t * (halfW * 2);
        const isPost = i === 0 || i === count || i % 6 === 0;
        const w = isPost ? 0.09 : 0.075;
        const h = isPost ? 1.02 : 0.9;
        const d = isPost ? 0.09 : 0.025;
        fenceParts.push({
          color: isPost ? postCol : white,
          w: isSide ? d : w,
          h,
          d: isSide ? w : d,
          px: isSide ? fixedCoord : pos,
          py: h / 2,
          pz: isSide ? pos : fixedCoord,
        });
      }
      for (const railY of [0.24, 0.68]) {
        fenceParts.push({
          color: postCol,
          w: isSide ? 0.04 : len,
          h: 0.055,
          d: isSide ? len : 0.04,
          px: isSide ? fixedCoord : 0,
          py: railY,
          pz: isSide ? -depth / 2 : fixedCoord,
        });
      }
    };
    addRun(depth - 0.12, true, -halfW);
    addRun(depth - 0.12, true, halfW);
    addRun(width - 0.12, false, farZ);
  } else if (settings.fence === 'slat') {
    const cedar = new Color(0xb57445);
    const cedarDark = new Color(0x9b5f35);
    const steel = new Color(0x3f4745);
    const addRun = (len: number, isSide: boolean, fixedCoord: number) => {
      const posts = Math.max(2, Math.round(len / 1.8));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const pos = isSide ? -t * (depth - 0.12) - 0.06 : -halfW + t * (halfW * 2);
        fenceParts.push({
          color: steel, w: 0.08, h: 1.08, d: 0.08,
          px: isSide ? fixedCoord : pos, py: 0.54, pz: isSide ? pos : fixedCoord,
        });
      }
      for (let r = 0; r < 5; r++) {
        fenceParts.push({
          color: r % 2 ? cedarDark : cedar,
          w: isSide ? 0.032 : len,
          h: 0.14,
          d: isSide ? len : 0.032,
          px: isSide ? fixedCoord : 0,
          py: 0.15 + r * 0.2,
          pz: isSide ? -depth / 2 : fixedCoord,
        });
      }
    };
    addRun(depth - 0.12, true, -halfW);
    addRun(depth - 0.12, true, halfW);
    addRun(width - 0.12, false, farZ);
  } else if (settings.fence === 'hedge') {
    const leafA = new Color(0x4a7c44);
    const leafB = new Color(0x578c4f);
    fenceParts.push(
      { color: leafA, w: 0.26, h: 0.92, d: depth - 0.06, px: -halfW + 0.06, py: 0.46, pz: -depth / 2 },
      { color: leafA, w: 0.26, h: 0.92, d: depth - 0.06, px: halfW - 0.06, py: 0.46, pz: -depth / 2 },
      { color: leafB, w: width - 0.08, h: 0.92, d: 0.26, px: 0, py: 0.46, pz: farZ + 0.06 },
    );
  } else if (settings.fence === 'stone') {
    const stone = new Color(0x9a958b);
    const cap = new Color(0xc7c0b2);
    fenceParts.push(
      { color: stone, w: 0.2, h: 0.68, d: depth - 0.06, px: -halfW + 0.04, py: 0.34, pz: -depth / 2 },
      { color: cap, w: 0.24, h: 0.07, d: depth - 0.02, px: -halfW + 0.04, py: 0.71, pz: -depth / 2 },
      { color: stone, w: 0.2, h: 0.68, d: depth - 0.06, px: halfW - 0.04, py: 0.34, pz: -depth / 2 },
      { color: cap, w: 0.24, h: 0.07, d: depth - 0.02, px: halfW - 0.04, py: 0.71, pz: -depth / 2 },
      { color: stone, w: width - 0.08, h: 0.68, d: 0.2, px: 0, py: 0.34, pz: farZ + 0.04 },
      { color: cap, w: width - 0.04, h: 0.07, d: 0.24, px: 0, py: 0.71, pz: farZ + 0.04 },
    );
  } else {
    const bollard = new Color(0xc7c0b2);
    for (const sx of [-halfW, halfW]) {
      fenceParts.push({ color: bollard, w: 0.16, h: 0.34, d: 0.16, px: sx, py: 0.17, pz: farZ });
    }
  }

  if (fenceParts.length > 0) {
    const fenceMesh = new InstancedMesh(cube, new MeshStandardMaterial({ roughness: 0.82 }), fenceParts.length);
    fenceMesh.castShadow = fenceMesh.receiveShadow = true;
    const dummy = new Object3D();
    fenceParts.forEach((p, idx) => {
      dummy.position.set(p.px, p.py, p.pz);
      dummy.scale.set(p.w, p.h, p.d);
      dummy.updateMatrix();
      fenceMesh.setMatrixAt(idx, dummy.matrix);
      fenceMesh.setColorAt(idx, p.color);
    });
    yard.add(fenceMesh);
  }
}
