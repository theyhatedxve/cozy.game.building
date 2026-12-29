import {
  InstancedMesh, Mesh, MeshLambertMaterial, Object3D, Vector2,
  type BufferGeometry, type Group,
} from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import beach from '../assets/surroundings/outer/beach.glb?url';
import garden from '../assets/surroundings/outer/garden.glb?url';
import lake from '../assets/surroundings/outer/lake.glb?url';
import desert from '../assets/surroundings/outer/desert.glb?url';

const assets = { beach, garden, lake, desert };
type Theme = keyof typeof assets;
type Batch = InstancedMesh<BufferGeometry, MeshLambertMaterial>;
const bands = [
  { name: 'Border', distance: 3.5, spacing: 3.3 },
  { name: 'Grove', distance: 8, spacing: 5.6 },
  { name: 'Vista', distance: 16, spacing: 11 },
];

function isGrand(half: Vector2) {
  return half.x * half.y * 4 >= 24 * 18;
}

function detailLevel(half: Vector2, zoom: number) {
  if (isGrand(half)) return bands.length;
  const area = half.x * half.y * 4;
  const base = area >= 14 * 12 ? 2 : area >= 10 * 8 ? 1 : 0;
  const extra = Math.max(0, Math.round((1 - zoom) * 10));
  return Math.min(bands.length, base + extra);
}

// Follow each wall independently. Stable variation keeps plants in place when rotating.
function populate(batch: Batch, half: Vector2, theme: Theme, level: number) {
  const { distance, spacing } = bands[level];
  const transform = new Object3D();
  let count = 0;
  for (let side = 0; side < 4; side++) {
    const alongX = side % 2 === 0;
    const extent = (alongX ? half.x : half.y) + distance * 0.65;
    const total = Math.max(1, Math.round(2 * extent / spacing));
    for (let i = 0; i < total; i++) {
      const seed = (i + 1) * 7.31 + side * 13.7 + level * 9;
      const along = ((i + 0.5 + Math.sin(seed) * 0.28) / total * 2 - 1) * extent;
      const offset = distance * (1 + Math.cos(seed * 3) * 0.18);
      const across = ((alongX ? half.y : half.x) + offset) * (side < 2 ? 1 : -1);
      const x = alongX ? along : across;
      const z = alongX ? across : along;
      // Check the whole cluster against the shore, including the far skyline.
      const radius = batch.geometry.boundingSphere!.radius;
      if (theme === 'beach' && x + radius > half.x + 0.8) continue;
      if (theme === 'lake' && z - radius < -half.y - 1.2) continue;
      if (theme === 'garden' && z > half.y && Math.abs(x) < 2.2) continue;
      transform.position.set(x, -0.03, z);
      transform.rotation.y = seed;
      transform.scale.setScalar(0.79 + 0.2 * Math.sin(seed * 4));
      transform.updateMatrix();
      batch.setMatrixAt(count++, transform.matrix);
    }
  }
  batch.count = count;
  batch.instanceMatrix.needsUpdate = true;
  batch.computeBoundingSphere();
}

export function createOuterLandscape(
  ground: Group, loader: GLTFLoader, fog: (material: MeshLambertMaterial) => void, redraw: () => void,
) {
  const size = new Vector2();
  const fogRange = new Vector2(2, 11);
  const batches: Batch[] = [];
  let progress = 0;
  let frame = 0;
  let previous = 0;
  let pending: Promise<void> | undefined;
  let version = 0;

  function clear() {
    version++;
    cancelAnimationFrame(frame);
    frame = previous = progress = 0;
    pending = undefined;
    fogRange.set(2, 11);
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
      batch.geometry.dispose();
      batch.material.dispose();
    }
    batches.length = 0;
  }

  async function load(theme: Theme, request: number) {
    try {
      const { scene } = await loader.loadAsync(assets[theme]);
      for (const [i, band] of bands.entries()) {
        const source = scene.getObjectByName(band.name);
        if (!(source instanceof Mesh)) continue;
        source.material.dispose();
        if (request !== version) {
          source.geometry.dispose();
          continue;
        }
        const material = new MeshLambertMaterial({ vertexColors: true });
        fog(material);
        source.geometry.computeBoundingSphere();
        const batch = new InstancedMesh(source.geometry, material, 64);
        populate(batch, size, theme, i);
        batches.push(batch);
        ground.add(batch);
      }
      if (request === version) redraw();
    } catch (error) {
      if (request === version) console.warn('Could not load distant scenery', error);
    }
  }

  function update(theme: Theme, half: Vector2, zoom: number, baseLoaded: boolean) {
    const target = detailLevel(half, zoom);
    if (!baseLoaded && !isGrand(half)) return;
    if (!size.equals(half)) {
      size.copy(half);
      batches.forEach((batch, i) => populate(batch, size, theme, i));
    }
    if (!target && !progress) {
      if (pending) clear();
      return;
    }
    pending ??= load(theme, version);
    if (!batches.length) return;
    const now = performance.now();
    const step = Math.min(100, now - previous) / 550;
    previous = now;
    if (isGrand(half)) progress = target;
    else progress += Math.sign(target - progress) * Math.min(step, Math.abs(target - progress));
    fogRange.set(2 + progress * 1.2, 11 + progress * 4.5);
    batches.forEach((batch, i) => {
      const opacity = Math.min(1, Math.max(0, progress - i));
      batch.visible = opacity > 0;
      batch.material.opacity = opacity;
      if (batch.material.transparent !== (opacity < 1)) {
        batch.material.transparent = opacity < 1;
        batch.material.depthWrite = opacity === 1;
        batch.material.needsUpdate = true;
      }
    });
    if (!progress && !target) clear();
    else if (progress !== target && !frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        redraw();
      });
    }
  }

  return { update, clear, fogRange, ready: () => pending };
}
