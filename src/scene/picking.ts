import { Group, Mesh, Raycaster, Vector2, type Camera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getCatalogItem } from '../furniture/catalog';
import { ROOM_HEIGHT, snapValue, supportFrame, worldToLocal } from '../state/placement';
import { sizes, type Room, type RoomItem, type Support, type WallIndex } from '../state/room';

export interface BuildPointerCallbacks {
  onTapItem(itemId: string | null): void;
  onProjectSupport(hit: { support: Support; position: [number, number, number] }): void;
  getCandidate(): RoomItem | null;
  isGridOn(): boolean;
}

export interface PickingTargets {
  room: Room;
  floorMesh: Mesh;
  wallMeshes: readonly Mesh[];
  walls: readonly Group[];
  itemsRoot: Group;
  itemMeshes: readonly Group[];
  surfaceTargets: readonly Mesh[];
}

const raycaster = new Raycaster();
const ndc = new Vector2();

function setNdc(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function hitMoveHandle(canvas: HTMLCanvasElement, camera: Camera, itemsRoot: Group, x: number, y: number): boolean {
  setNdc(canvas, x, y);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(itemsRoot, true).some(h => h.object.visible && h.object.userData.isMoveHandle);
}

function pickItemAt(canvas: HTMLCanvasElement, camera: Camera, itemMeshes: readonly Group[], x: number, y: number): string | null {
  setNdc(canvas, x, y);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(itemMeshes.filter(g => g.visible), true);
  for (const hit of hits) {
    if (hit.object.userData.supportKind === 'surface') continue;
    if (typeof hit.object.userData.itemId === 'string') return hit.object.userData.itemId;
  }
  return null;
}

function projectOntoSupport(
  canvas: HTMLCanvasElement,
  camera: Camera,
  targets: PickingTargets,
  candidate: RoomItem,
  grid: boolean,
  clientX: number,
  clientY: number,
): { support: Support; position: [number, number, number] } | null {
  const def = getCatalogItem(candidate.type);
  if (!def) return null;
  setNdc(canvas, clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  const { room, floorMesh, wallMeshes, walls, surfaceTargets } = targets;
  const [roomW, roomD] = sizes[room.size];

  if (def.supports.includes('wall')) {
    const visibleWalls = wallMeshes.filter((_, i) => walls[i]?.visible);
    const hit = raycaster.intersectObjects(visibleWalls, false)[0];
    if (!hit) return null;
    const wall = hit.object.userData.wallIndex as WallIndex;
    const frame = supportFrame(room, { kind: 'wall', wall });
    if (!frame) return null;
    const [lx, ly] = worldToLocal(frame, hit.point.x, hit.point.y, hit.point.z);
    const wallLen = wall % 2 ? roomD : roomW;
    const maxU = Math.max(0, wallLen / 2 - def.width / 2 - 0.03);
    const u = Math.max(-maxU, Math.min(maxU, snapValue(lx, grid)));
    const rawY = snapValue(ly - def.height / 2, grid);
    const y = Math.max(0.15, Math.min(ROOM_HEIGHT - def.height - 0.07, rawY));
    return { support: { kind: 'wall', wall }, position: [u, y, 0] };
  }

  if (def.supports.includes('surface')) {
    const validTargets = surfaceTargets.filter(t => t.parent?.visible && t.userData.parentItemId !== candidate.id);
    const surfHit = raycaster.intersectObjects(validTargets, false)[0];
    if (surfHit) {
      const itemId = surfHit.object.userData.parentItemId as string;
      const surface = surfHit.object.userData.surfaceId as string;
      const surfY = surfHit.object.userData.surfaceY as number;
      const sup: Support = { kind: 'surface', itemId, surface };
      const frame = supportFrame(room, sup);
      if (frame) {
        const [lx, , lz] = worldToLocal(frame, surfHit.point.x, surfHit.point.y, surfHit.point.z);
        const step = grid ? 0.05 : 0.005;
        return { support: sup, position: [snapValue(lx, grid, step), surfY, snapValue(lz, grid, step)] };
      }
    }
  }

  if (def.supports.includes('floor')) {
    const hit = raycaster.intersectObject(floorMesh, false)[0];
    if (!hit) return null;
    const x = Math.max(-roomW / 2 + 0.1, Math.min(roomW / 2 - 0.1, snapValue(hit.point.x, grid)));
    const z = Math.max(-roomD / 2 + 0.1, Math.min(roomD / 2 - 0.1, snapValue(hit.point.z, grid)));
    return { support: { kind: 'floor' }, position: [x, 0, z] };
  }
  return null;
}

export function bindBuildPointer(
  canvas: HTMLCanvasElement,
  camera: Camera,
  controls: OrbitControls,
  getContext: () => { active: boolean; callbacks: BuildPointerCallbacks | null; targets: PickingTargets | null },
) {
  let draggingHandle = false;
  let downPos: [number, number] | null = null;
  let activePointerId: number | null = null;

  canvas.addEventListener('pointerdown', event => {
    const { active, callbacks, targets } = getContext();
    if (!active || !callbacks || !targets) return;
    if (!event.isPrimary) {
      downPos = null;
      return;
    }
    const candidate = callbacks.getCandidate();
    if (candidate && hitMoveHandle(canvas, camera, targets.itemsRoot, event.clientX, event.clientY)) {
      draggingHandle = true;
      activePointerId = event.pointerId;
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
      event.stopPropagation();
      return;
    }
    downPos = [event.clientX, event.clientY];
  }, true);

  canvas.addEventListener('pointermove', event => {
    if (!draggingHandle || event.pointerId !== activePointerId) return;
    const { callbacks, targets } = getContext();
    const candidate = callbacks?.getCandidate();
    if (!callbacks || !targets || !candidate) return;
    const hit = projectOntoSupport(canvas, camera, targets, candidate, callbacks.isGridOn(), event.clientX, event.clientY);
    if (hit) callbacks.onProjectSupport(hit);
  });

  canvas.addEventListener('pointerup', event => {
    const { active, callbacks, targets } = getContext();
    if (draggingHandle && event.pointerId === activePointerId) {
      draggingHandle = false;
      activePointerId = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      controls.enabled = active && Boolean(targets);
      return;
    }
    if (!downPos || !active || !callbacks || !targets) {
      downPos = null;
      return;
    }
    const moved = Math.hypot(event.clientX - downPos[0], event.clientY - downPos[1]);
    downPos = null;
    if (moved > 8) return;

    const candidate = callbacks.getCandidate();
    if (candidate && !targets.room.items.some(i => i.id === candidate.id)) {
      const hit = projectOntoSupport(canvas, camera, targets, candidate, callbacks.isGridOn(), event.clientX, event.clientY);
      if (hit) callbacks.onProjectSupport(hit);
      return;
    }

    const picked = pickItemAt(canvas, camera, targets.itemMeshes, event.clientX, event.clientY);
    if (!picked && candidate) {
      const hit = projectOntoSupport(canvas, camera, targets, candidate, callbacks.isGridOn(), event.clientX, event.clientY);
      if (hit) {
        callbacks.onProjectSupport(hit);
        return;
      }
    }
    callbacks.onTapItem(picked);
  });

  canvas.addEventListener('pointercancel', () => {
    const { active, targets } = getContext();
    draggingHandle = false;
    downPos = null;
    activePointerId = null;
    controls.enabled = active && Boolean(targets);
  });
}
