import {
  Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial,
  Object3D, Vector2, type Group, type Path,
} from 'three';

const coats = [0xbf5944, 0xf1b34e, 0x407b80, 0x687ca8, 0xdb8990, 0x688358];
const complexions = [0xb46f4a, 0xf6c599, 0x885039, 0xe4a777];
const hair = [0x48302a, 0x29232b, 0xab6336, 0x694338, 0xd59a54];
const cream = 0xffebc8;
const ink = 0x292634;
const tau = Math.PI * 2;

// A single batch for the whole crowd. Keep the playable rig and its skinned
// wardrobe out of the background, especially on phones in Walk Mode.
export function createPedestrians(model: Group, fog: (material: MeshLambertMaterial) => void) {
  const material = new MeshLambertMaterial();
  material.defines = { PEDESTRIAN: 1 };
  fog(material);
  const crowd = new InstancedMesh(new IcosahedronGeometry(1, 1), material, 12 * 24);
  crowd.name = 'Pedestrians';
  crowd.instanceMatrix.setUsage(DynamicDrawUsage);
  crowd.frustumCulled = false;
  model.add(crowd);

  const root = new Object3D();
  const part = new Object3D();
  const tint = new Color();
  const point = new Vector2();
  const ahead = new Vector2();
  let first = true;

  function oval(color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number, pitch = 0) {
    part.position.set(x, y, z);
    part.rotation.x = pitch;
    part.scale.set(width, height, depth);
    part.updateMatrix();
    const index = crowd.count++;
    crowd.setMatrixAt(index, part.matrix.premultiply(root.matrix));
    if (first) crowd.setColorAt(index, tint.setHex(color));
  }

  function limb(color: number, x: number, y: number, z: number, endY: number, endZ: number, radius: number) {
    const length = Math.hypot(y - endY, z - endZ);
    oval(color, x, (y + endY) / 2, (z + endZ) / 2, radius, length / 2 + 0.044, radius,
      Math.atan2(z - endZ, y - endY));
  }

  function person(i: number, distance: number) {
    const coat = coats[i % coats.length];
    const skin = complexions[i % complexions.length];
    const locks = hair[i % hair.length];
    const pants = i % 3 ? 0x384457 : 0x695047;
    const stride = 1.06 + 0.05 * (i % 3);
    const cycle = distance / stride + i * 0.37;
    const phase = cycle * tau;
    const hip = 0.671 + 0.029 * Math.sin(phase) ** 2;
    const bob = hip - 0.67;

    oval(0x786754, 0, 0.012, 0, 0.21, 0.009, 0.28);
    oval(pants, 0, hip, 0, 0.179, 0.126, 0.133);
    oval(coat, 0, hip + 0.235, 0, 0.209, 0.309, 0.156, 0.06);
    oval(cream, 0, hip + 0.465, 0, 0.15, 0.05, 0.154);
    oval(skin, 0, hip + 0.645, 0.022, 0.179, 0.209, 0.173);
    oval(locks, 0, hip + 0.739, -0.018, 0.199, 0.154, 0.197);
    oval(locks, 0, hip + 0.61, -0.1, 0.17, 0.147, 0.107);
    if (i % 3 === 0) {
      oval(locks, 0, hip + 0.862, -0.104, 0.108, 0.106, 0.112);
    } else if (i % 3 === 1) {
      oval(cream, 0, hip + 0.811, 0, 0.207, 0.115, 0.2);
      oval(coat, 0, hip + 0.759, 0.139, 0.18, 0.019, 0.147);
    } else {
      oval(0xa96337, 0, hip + 0.221, -0.151, 0.154, 0.192, 0.102);
      oval(cream, 0, hip + 0.259, -0.238, 0.098, 0.045, 0.021);
    }

    for (const side of [-1, 1]) {
      oval(ink, side * 0.066, hip + 0.633, 0.18, 0.017, 0.023, 0.014);
      // The planted foot travels backwards locally at the exact sidewalk speed.
      const step = (cycle + (side < 0 ? 0.5 : 0)) % 1;
      const swing = Math.max(0, step * 2 - 1);
      const footZ = stride * (0.25 - step + swing * swing * (3 - 2 * swing));
      const footY = 0.074 + 0.114 * Math.sin(Math.PI * swing);
      const kneeZ = footZ * 0.5 + 0.058 + 0.106 * Math.sin(Math.PI * swing);
      const kneeY = (hip + footY) / 2;
      const x = side * 0.088;
      limb(pants, x, hip, 0, kneeY, kneeZ, 0.091);
      limb(pants, x, kneeY, kneeZ, footY, footZ, 0.074);
      oval(cream, x, footY, footZ + 0.044, 0.081, 0.073, 0.137);
      const arm = -side * Math.cos(phase) * 0.195;
      const shoulder = side * 0.204;
      limb(coat, shoulder, hip + 0.401, 0, 0.87 + bob, arm * 0.51 - 0.042, 0.078);
      limb(coat, shoulder, 0.87 + bob, arm * 0.51 - 0.042, hip + 0.016, arm, 0.062);
      oval(skin, shoulder, hip - 0.026, arm, 0.056, 0.074, 0.056);
    }
  }

  return (seconds: number, sidewalks: Path[]) => {
    crowd.count = 0;
    sidewalks.forEach((path, lane) => {
      const length = path.getLength();
      const direction = lane ? 1 : -1;
      const distance = seconds * (lane ? 1.12 : 0.93);
      const count = lane ? 7 : 5;
      for (let j = 0; j < count; j++) {
        const i = lane ? j + 5 : j;
        const start = (j + 0.54 + 0.19 * Math.sin(i * 3.7)) / count;
        const t = start + direction * distance / length;
        const progress = t - Math.floor(t);
        path.getPoint(progress, point);
        path.getPoint((progress + 1 + direction * 0.05 / length) % 1, ahead);
        root.position.set(point.x, 0, point.y);
        root.rotation.y = Math.atan2(ahead.x - point.x, ahead.y - point.y);
        root.scale.setScalar(0.92 + (i % 4) * 0.044);
        root.updateMatrix();
        person(i, distance / root.scale.x);
      }
    });
    first = false;
    crowd.instanceMatrix.needsUpdate = true;
  };
}
