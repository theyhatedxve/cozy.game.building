import { BoxGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { newRoom } from '../state/room';
import { createRoom } from './room';

// Welcome illustration only. Player rooms start with an empty floor.
export function readingNook() {
  const { model, cutaway } = createRoom(newRoom());
  cutaway(Math.PI / 4);
  const cube = new BoxGeometry();
  const leaf = new SphereGeometry(1, 10, 6);
  const pot = new CylinderGeometry(1, 0.72, 1, 16);
  const materials = new Map<number, MeshStandardMaterial>();

  function piece(geometry: BoxGeometry | SphereGeometry | CylinderGeometry,
    color: number, x: number, y: number, z: number) {
    if (!materials.has(color)) {
      materials.set(color, new MeshStandardMaterial({ color, roughness: 0.9 }));
    }
    const mesh = new Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  }

  function box(color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number, radius = 0) {
    if (radius) {
      const shape = new RoundedBoxGeometry(width, height, depth, 2, radius);
      return piece(shape, color, x, y, z);
    }
    const mesh = piece(cube, color, x, y, z);
    mesh.scale.set(width, height, depth);
    return mesh;
  }

  const oak = 0xad6943;
  const cream = 0xffedce;
  const pine = 0x497766;

  // Window and sill.
  box(cream, -2.46, 1.64, 0.15, 0.1, 1.7, 2);
  box(0x98d9ec, -2.4, 1.64, 0.15, 0.04, 1.5, 1.8);
  box(cream, -2.36, 1.64, 0.15, 0.06, 1.5, 0.07);
  box(cream, -2.36, 1.64, 0.15, 0.06, 0.07, 1.8);
  box(oak, -2.38, 0.8, 0.15, 0.36, 0.09, 2.15, 0.03);

  box(0xce6542, 0, 0.025, 0.44, 3.4, 0.05, 2.25, 0.025);
  for (const x of [-1.49, -1.35, 1.35, 1.49]) {
    box(cream, x, 0.052, 0.44, 0.06, 0.008, 2.23);
  }
  box(oak, 0, 0.14, -1.1, 2.56, 0.28, 1);
  box(pine, 0, 0.7, -1.5, 2.8, 1.08, 0.38, 0.16);
  for (const side of [-1, 1]) {
    box(pine, side * 1.25, 0.5, -1.05, 0.34, 0.7, 1.16, 0.13);
    box(0x76a78a, side * 0.54, 0.42, -0.9, 1.07, 0.34, 0.92, 0.12);
    const cushion = box(side === 1 ? 0xffb642 : cream, side * 0.79, 0.84, -1.09,
      0.56, 0.56, 0.24, 0.1);
    cushion.rotation.set(-0.24, -side * 0.34, -side * 0.18);
  }

  for (const x of [-0.5, 0.5]) {
    box(oak, x, 0.26, 0.47, 0.12, 0.42, 0.54);
    box(oak, x, 1.99, -1.96, 0.7, 0.85, 0.09);
    box(cream, x, 1.99, -1.9, 0.61, 0.76, 0.04);
    piece(leaf, x < 0 ? 0xec854f : pine, x, 2, -1.87).scale.set(0.22, 0.24, 0.02);
  }
  box(0xd8955c, 0, 0.49, 0.47, 1.5, 0.14, 0.82, 0.07);
  box(pine, -0.28, 0.61, 0.5, 0.44, 0.1, 0.34);
  box(cream, -0.26, 0.7, 0.5, 0.36, 0.08, 0.31).rotation.y = 0.24;

  piece(pot, 0xcd603d, 2, 0.31, -1.13).scale.set(0.39, 0.62, 0.39);
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9;
    const blade = piece(leaf, i % 2 ? pine : 0x86ae55,
      2 + Math.sin(angle) * 0.24, 0.94 + (i % 3) * 0.13, -1.13 + Math.cos(angle) * 0.24);
    blade.scale.set(0.17, 0.56, 0.12);
    blade.rotation.set(0.58, angle, 0, 'YXZ');
  }
  return model;
}
