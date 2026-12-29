import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { cellWorldCenter, parseCell, shapeBounds, SHAPE_CELL_SIZE } from '../state/floorShape';
import type { Room } from '../state/room';

export function createGroundShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  const mesh = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({
    map, color: 0x281e16, transparent: true, opacity: 0.47, depthWrite: false,
  }));
  mesh.rotation.x = -Math.PI / 2;
  let lastKey = '';

  function update(room: Room, width: number, depth: number) {
    const key = [width, depth, ...(room.floorShape ?? [])].join('/');
    if (key === lastKey) return;
    lastKey = key;
    const size = Math.max(width, depth) + 4;
    const pixels = canvas.width / size;
    mesh.scale.set(size, size, 1);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(pixels, 0, 0, pixels, canvas.width / 2, canvas.height / 2);
    ctx.shadowColor = 'black';
    ctx.shadowBlur = pixels * 0.47;
    ctx.shadowOffsetX = -pixels * 0.23;
    ctx.shadowOffsetY = -pixels * 0.32;
    ctx.beginPath();
    if (room.floorShape?.length) {
      const bounds = shapeBounds(room.floorShape);
      for (const cell of room.floorShape) {
        const [x, z] = cellWorldCenter(...parseCell(cell)!, bounds);
        const side = SHAPE_CELL_SIZE;
        ctx.rect(x - side / 2, z - side / 2, side, side);
      }
    } else {
      ctx.rect(-width / 2, -depth / 2, width, depth);
    }
    ctx.fill();
    map.needsUpdate = true;
  }
  return { mesh, update };
}
