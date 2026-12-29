import {
  CanvasTexture, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, Mesh,
  MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three';

const cachedSoil: Partial<Record<'dry' | 'wet', CanvasTexture>> = {};

export function soilTexture(watered: boolean): CanvasTexture {
  const key = watered ? 'wet' : 'dry';
  if (cachedSoil[key]) return cachedSoil[key]!;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = watered ? '#4a3120' : '#7e583b';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = watered ? '#392416' : '#65442b';
    ctx.fillRect(0, y, 128, 5);
    ctx.fillStyle = watered ? '#5b3e2a' : '#916849';
    ctx.fillRect(0, y + 5, 128, 4);
  }
  for (let i = 0; i < 160; i++) {
    const x = (i * 37) % 128;
    const y = (i * 59) % 128;
    ctx.fillStyle = watered ? 'rgba(25,14,8,0.28)' : 'rgba(60,36,20,0.22)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(1.2, 1.2);
  cachedSoil[key] = tex;
  return tex;
}

export function buildGenericPlant(stage: 'sprout' | 'growing' | 'ready'): Group {
  const plant = new Group();
  const stemMat = new MeshStandardMaterial({ color: 0x4f8443, roughness: 0.72 });
  const leafMat = new MeshStandardMaterial({
    color: stage === 'ready' ? 0x4d9c48 : stage === 'growing' ? 0x5ca650 : 0x7bc25d,
    roughness: 0.65,
  });
  const crownMat = new MeshStandardMaterial({
    color: 0xf4cf6b,
    emissive: 0xd99b26,
    emissiveIntensity: 0.16,
    roughness: 0.48,
  });

  if (stage === 'sprout') {
    const stem = new Mesh(new CylinderGeometry(0.014, 0.018, 0.14, 6), stemMat);
    stem.position.y = 0.07;
    stem.castShadow = true;
    plant.add(stem);

    for (const side of [-1, 1]) {
      const leaf = new Mesh(new ConeGeometry(0.045, 0.11, 5), leafMat);
      leaf.position.set(side * 0.042, 0.14, 0);
      leaf.rotation.z = -side * 0.85;
      leaf.scale.set(1, 1, 0.5);
      leaf.castShadow = true;
      plant.add(leaf);
    }
    return plant;
  }

  if (stage === 'growing') {
    const base = new Mesh(new CylinderGeometry(0.025, 0.036, 0.24, 7), stemMat);
    base.position.y = 0.12;
    base.castShadow = true;
    plant.add(base);

    const leaves = 6;
    for (let i = 0; i < leaves; i++) {
      const angle = (i / leaves) * Math.PI * 2;
      const leaf = new Mesh(new ConeGeometry(0.075, 0.22, 5), leafMat);
      leaf.position.set(Math.cos(angle) * 0.09, 0.2 + (i % 2) * 0.05, Math.sin(angle) * 0.09);
      leaf.rotation.y = -angle;
      leaf.rotation.z = -0.68;
      leaf.scale.set(1, 1, 0.55);
      leaf.castShadow = true;
      plant.add(leaf);
    }
    const tuft = new Mesh(new DodecahedronGeometry(0.11, 0), leafMat);
    tuft.position.y = 0.28;
    tuft.scale.set(1.15, 0.85, 1.15);
    tuft.castShadow = true;
    plant.add(tuft);
    return plant;
  }

  const trunk = new Mesh(new CylinderGeometry(0.032, 0.048, 0.28, 7), stemMat);
  trunk.position.y = 0.14;
  trunk.castShadow = true;
  plant.add(trunk);

  const lowerLeaves = 7;
  for (let i = 0; i < lowerLeaves; i++) {
    const angle = (i / lowerLeaves) * Math.PI * 2;
    const leaf = new Mesh(new ConeGeometry(0.09, 0.28, 5), leafMat);
    leaf.position.set(Math.cos(angle) * 0.13, 0.23, Math.sin(angle) * 0.13);
    leaf.rotation.y = -angle;
    leaf.rotation.z = -0.76;
    leaf.scale.set(1, 1, 0.55);
    leaf.castShadow = true;
    plant.add(leaf);
  }

  const canopyPositions: [number, number, number, number][] = [
    [0, 0.38, 0, 0.17],
    [0.11, 0.32, 0.07, 0.12],
    [-0.11, 0.32, 0.06, 0.12],
    [0.02, 0.33, -0.11, 0.12],
  ];
  for (const [cx, cy, cz, r] of canopyPositions) {
    const bush = new Mesh(new DodecahedronGeometry(r, 0), leafMat);
    bush.position.set(cx, cy, cz);
    bush.castShadow = true;
    plant.add(bush);
  }

  const buds: [number, number, number][] = [
    [0, 0.54, 0],
    [0.13, 0.43, 0.08],
    [-0.12, 0.42, 0.07],
    [0.03, 0.44, -0.12],
  ];
  for (const [bx, by, bz] of buds) {
    const bud = new Mesh(new DodecahedronGeometry(0.045, 0), crownMat);
    bud.position.set(bx, by, bz);
    bud.castShadow = true;
    plant.add(bud);
  }
  return plant;
}
