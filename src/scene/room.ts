import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { ROOM_HEIGHT } from '../state/placement';
import { sizes, type Room, type WallIndex } from '../state/room';
import { pattern } from './finishes';

export function createRoom(room: Room) {
  const [width, depth] = sizes[room.size];
  const height = ROOM_HEIGHT;
  const model = new Group();
  const cube = new BoxGeometry();
  const oak = new MeshStandardMaterial({ color: 0xb47a50 });
  const trim = new MeshStandardMaterial({ color: 0xffedce });

  function block(parent: Group, material: MeshStandardMaterial, w: number, h: number, d: number) {
    const mesh = new Mesh(cube, material);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function surface(parent: Group, w: number, h: number, color: string,
    finish: Room['floorTexture'] | Room['wallTexture']) {
    const material = new MeshStandardMaterial({ color, map: pattern(finish, w, h) });
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  block(model, oak, width + 0.32, 0.26, depth + 0.32).position.y = -0.135;
  const floorMesh = surface(model, width, depth, room.floorColor, room.floorTexture);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.userData.supportKind = 'floor';

  const wallMeshes: Mesh[] = [];
  // Wall coordinates face inward. Hide the two walls nearest the camera in Build mode.
  const walls = Array.from({ length: 4 }, (_, i) => {
    const wall = new Group();
    model.add(wall);
    wall.rotation.y = i * Math.PI / 2;
    const length = i % 2 ? depth : width;
    wall.translateZ(-(i % 2 ? width : depth) / 2);
    block(wall, trim, length + 0.16, height, 0.16).position.set(0, height / 2, -0.081);
    const face = surface(wall, length, height, room.wallColor, room.wallTexture);
    face.position.y = height / 2;
    face.userData.supportKind = 'wall';
    face.userData.wallIndex = i as WallIndex;
    wallMeshes.push(face);
    block(wall, trim, length, 0.14, 0.06).position.set(0, 0.07, 0.03);
    block(wall, oak, length + 0.18, 0.07, 0.19).position.set(0, height, -0.08);
    return wall;
  });

  function cutaway(angle: number) {
    const back = Math.cos(angle) >= 0;
    const left = Math.sin(angle) >= 0;
    const changed = walls[0].visible !== back || walls[1].visible !== left;
    walls[0].visible = back;
    walls[1].visible = left;
    walls[2].visible = !back;
    walls[3].visible = !left;
    return changed;
  }

  function showAllWalls() {
    for (const wall of walls) wall.visible = true;
  }

  return { model, floorMesh, wallMeshes, walls, cutaway, showAllWalls };
}
