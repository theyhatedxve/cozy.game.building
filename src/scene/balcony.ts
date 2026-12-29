import {
  BoxGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PlaneGeometry, type BufferGeometry,
} from 'three';
import { buildFurnitureMesh } from '../furniture/models';
import type { Balcony } from '../state/balcony';
import { BALCONY_DEPTH, WALL_THICKNESS } from '../state/roomFloors';

export function addBalcony(model: Group, floor: Mesh, balcony: Balcony, facade: BufferGeometry, color: string) {
  const { frame, width, center, door, x, z } = balcony;
  const entrance = buildFurnitureMesh(door);

  const doorway = new Group();
  doorway.position.set(x, 0, z);
  doorway.rotation.y = frame.yaw;
  model.add(doorway);
  doorway.add(entrance);

  // Local -Z points out of the building on all four walls. Only the
  // threshold spans the wall. The entire deck projects past Floor 1.
  const deck = new Group();
  deck.name = 'Balcony overhang';
  deck.position.z = -WALL_THICKNESS;
  doorway.add(deck);

  // Preserve an exterior face and the door when the build camera cuts away
  // the interior wall. The normal opaque wall covers this inset face in Walk.
  const exterior = new Mesh(facade, new MeshStandardMaterial({
    color, side: DoubleSide, transparent: true, opacity: 0.55, depthWrite: false,
  }));
  exterior.position.set(-center, 0, -WALL_THICKNESS / 2);
  doorway.add(exterior);
  const hit = new Mesh(new PlaneGeometry(width, BALCONY_DEPTH), new MeshBasicMaterial({ visible: false }));
  const mid = WALL_THICKNESS + BALCONY_DEPTH / 2;
  hit.position.set(x - balcony.sin * mid, -z + balcony.cos * mid, 0);
  hit.rotation.z = frame.yaw;
  floor.add(hit);
  const depth = BALCONY_DEPTH;
  const count = Math.ceil(width / 0.2);
  // Batch the deck and its two cantilever supports in a single draw.
  const beams = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 42 + count);
  beams.castShadow = beams.receiveShadow = true;
  deck.add(beams);
  const transform = new Object3D();
  const wood = new Color(0xa56b44);
  const light = new Color(0xc88c5b);
  const cream = new Color(0xffebcb);
  const metal = new Color(0x456056);
  let index = 0;
  function beam(color: Color, w: number, h: number, d: number, px: number, py: number, pz: number, pitch = 0) {
    transform.rotation.x = pitch;
    transform.position.set(px, py, pz);
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    beams.setMatrixAt(index, transform.matrix);
    beams.setColorAt(index++, color);
  }

  beam(wood, width, 0.21, depth, 0, -0.155, -depth / 2);
  beam(cream, width, 0.095, 0.035, 0, -0.105, -depth);
  const plank = depth / 11;
  for (let i = 0; i < 11; i++) {
    beam(i % 3 ? light : wood, width, 0.05, plank - 0.006, 0, -0.025, -(i + 0.5) * plank);
  }
  const edge = width / 2 - 0.055;
  for (const side of [-1, 1]) {
    const supportX = side * (edge - 0.18);
    beam(metal, 0.12, 0.12, depth - 0.08, supportX, -0.31, -(depth - 0.08) / 2);
    beam(metal, 0.1, 0.1, Math.hypot(0.7, 1.5), supportX, -0.66, -0.75, Math.atan2(0.7, 1.5));
    beam(wood, 0.11, 0.09, depth, side * edge, 1.04, -depth / 2);
    beam(cream, 0.065, 0.08, depth, side * edge, 0.13, -depth / 2);
    for (let i = 1; i < 10; i++) beam(metal, 0.036, 0.92, 0.036, side * edge, 0.57, -i * depth / 10);
  }
  beam(wood, width, 0.09, 0.12, 0, 1.04, -depth + 0.055);
  beam(cream, width, 0.08, 0.07, 0, 0.13, -depth + 0.055);
  for (let i = 0; i <= count; i++) {
    const post = i === 0 || i === count || i === Math.floor(count / 2);
    const size = post ? 0.105 : 0.036;
    beam(post ? cream : metal, size, 1.02, size, edge * (2 * i / count - 1), 0.51, -depth + 0.055);
  }
}
