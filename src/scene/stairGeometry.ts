import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial,
  Object3D, Path, Shape, ShapeGeometry, Vector3, type Matrix4,
} from 'three';
import type { Room } from '../state/room';
import { FLIGHT_STEPS, SPIRAL_ARC, SPIRAL_STEPS, SPIRAL_RADIUS, type StairFlight } from '../state/stairPlans';
import { FLOOR_RISE, staircase, stairOpening } from '../state/stairs';

export function floorWithOpening(room: Room, width: number, depth: number) {
  const opening = stairOpening(room);
  if (!opening) return undefined;
  const shape = new Shape();
  shape.moveTo(-width / 2, -depth / 2);
  shape.lineTo(width / 2, -depth / 2);
  shape.lineTo(width / 2, depth / 2);
  shape.lineTo(-width / 2, depth / 2);
  shape.closePath();
  const hole = new Path();
  hole.moveTo(opening.left, -opening.front);
  hole.lineTo(opening.left, -opening.back);
  hole.lineTo(opening.right, -opening.back);
  hole.lineTo(opening.right, -opening.front);
  hole.closePath();
  shape.holes.push(hole);
  const geometry = new ShapeGeometry(shape);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / depth + 0.5);
  return geometry;
}

export function buildStairs(room: Room) {
  const stair = staircase(room);
  if (!stair) return null;
  const { width, style, flights, platform } = stair;
  const group = new Group();
  group.position.set(stair.x, stair.baseY, stair.topZ);
  group.scale.z = stair.runScale;
  const wood = new MeshStandardMaterial({ color: 0xb47a50 });
  const railing = new MeshStandardMaterial({ color: 0xeccd9c });
  const treads: Matrix4[] = [];
  const rails: Matrix4[] = [];
  const transform = new Object3D();
  const axis = new Vector3(0, 1, 0);

  function box(parts: Matrix4[], x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    transform.scale.set(w, h, d);
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, 0);
    transform.updateMatrix();
    parts.push(transform.matrix.clone());
  }

  function beam(parts: Matrix4[], start: Vector3, end: Vector3, thickness = 0.085) {
    const direction = end.clone().sub(start);
    transform.scale.set(thickness, direction.length(), thickness);
    transform.position.copy(start).lerp(end, 0.5);
    transform.quaternion.setFromUnitVectors(axis, direction.normalize());
    transform.updateMatrix();
    parts.push(transform.matrix.clone());
  }

  function flight({ start: [x, z], end: [endX, endZ] }: StairFlight, base: number, rise: number, steps: number) {
    const dx = endX - x;
    const dz = endZ - z;
    const run = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const open = style === 'open';
    for (let i = 0; i < steps; i++) {
      const progress = (i + 0.5) / steps;
      const height = base + rise * (i + 1) / steps;
      const thickness = open ? 0.075 : height;
      box(treads, x + dx * progress, height - thickness / 2, z + dz * progress,
        width * 0.995, thickness, run / steps, yaw);
    }
    if (open) beam(treads, new Vector3(x, 0, z), new Vector3(endX, FLOOR_RISE - 0.09, endZ), 0.16);
    for (const side of [-1, 1]) {
      const offset = side * (width / 2 - 0.05) / run;
      const railX = x + dz * offset;
      const railZ = z - dx * offset;
      const posts = Math.ceil(run / 1.1);
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        box(rails, railX + dx * t, base + rise * t + 0.47, railZ + dz * t, 0.075, 0.95, 0.075);
      }
      beam(rails, new Vector3(railX, base + 0.95, railZ), new Vector3(railX + dx, base + rise + 0.95, railZ + dz));
    }
  }

  function guard(x: number, z: number, endX: number, endZ: number, height: number) {
    beam(rails, new Vector3(x, height + 0.95, z), new Vector3(endX, height + 0.95, endZ));
    for (const [px, pz] of [[x, z], [endX, endZ]]) box(rails, px, height + 0.47, pz, 0.075, 0.95, 0.075);
  }

  if (style === 'spiral') {
    const turns = addSpiralTreads(group, wood);
    const radius = SPIRAL_RADIUS - 0.05;
    const railPoint = (step: number) => {
      const angle = Math.PI / 2 + turns.arc * step;
      return new Vector3(Math.cos(angle) * radius, FLOOR_RISE * step / turns.count + 0.95,
        SPIRAL_RADIUS + Math.sin(angle) * radius);
    };
    for (let i = 1; i < turns.count - 1; i++) {
      const p = railPoint(i);
      if (i % 3 === 1 || i === turns.count - 2) box(rails, p.x, p.y - 0.47, p.z, 0.065, 0.95, 0.065);
      if (i < turns.count - 2) beam(rails, p, railPoint(i + 1), 0.065);
    }
    box(treads, 0, FLOOR_RISE - 0.06, 0.16, width, 0.12, 0.32);
    for (const x of [-width / 2 + 0.04, width / 2 - 0.04]) guard(x, 0, x, 0.32, FLOOR_RISE);
  } else if (platform) {
    const halfRise = FLOOR_RISE / 2;
    flight(flights[0], 0, halfRise, FLIGHT_STEPS / 2);
    flight(flights[1], halfRise, halfRise, FLIGHT_STEPS / 2);
    const { left, right, back, front } = platform;
    box(treads, (left + right) / 2, halfRise / 2, (back + front) / 2, right - left, halfRise, front - back);
    guard(left + 0.05, front - 0.05, right - 0.05, front - 0.05, halfRise);
    guard(left + 0.05, back, left + 0.05, front - 0.05, halfRise);
    if (style === 'uShape') {
      guard(right - 0.05, back, right - 0.05, front - 0.05, halfRise);
      guard(width / 2 - 0.05, back, right - width + 0.05, back, halfRise);
    }
  } else {
    flight(flights[0], 0, FLOOR_RISE, FLIGHT_STEPS);
  }
  const cube = new BoxGeometry();
  for (const [parts, material] of [[treads, wood], [rails, railing]] as const) {
    const mesh = new InstancedMesh(cube, material, parts.length);
    parts.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function addSpiralTreads(group: Group, wood: MeshStandardMaterial) {
  const count = SPIRAL_STEPS;
  const arc = SPIRAL_ARC;
  const wedge = new Shape();
  wedge.absarc(0, 0, SPIRAL_RADIUS, -arc / 2, arc / 2, false);
  wedge.absarc(0, 0, 0.09, arc / 2, -arc / 2, true);
  wedge.closePath();
  const geometry = new ExtrudeGeometry(wedge, { bevelEnabled: false, depth: 0.085, curveSegments: 5 });
  geometry.rotateX(-Math.PI / 2);
  const mesh = new InstancedMesh(geometry, wood, count);
  const step = new Object3D();
  for (let i = 0; i < count; i++) {
    step.rotation.y = -(Math.PI / 2 + (i + 0.5) * arc);
    step.position.set(0, FLOOR_RISE * (i + 1) / count - 0.085, SPIRAL_RADIUS);
    step.updateMatrix();
    mesh.setMatrixAt(i, step.matrix);
  }
  const pole = new Mesh(new CylinderGeometry(0.10, 0.10, FLOOR_RISE, 12),
    new MeshStandardMaterial({ color: 0x795344 }));
  pole.position.set(0, FLOOR_RISE / 2, SPIRAL_RADIUS);
  pole.castShadow = mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh, pole);
  return { count, arc };
}
