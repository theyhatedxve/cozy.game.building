import { backyardPlan, inBackyard } from '../state/backyard';
import { balconyPlan, onDeck } from '../state/balcony';
import { Group, Mesh, Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getCatalogItem } from '../furniture/catalog';
import { ceilingMountY, ROOM_HEIGHT, snapFloorFlush, snapValue, supportFrame, worldToLocal } from '../state/placement';
import type { Room, RoomItem, Support, WallIndex } from '../state/room';
import { planDimensions, planWall } from '../state/roomFloors';
import { isDoorType } from '../state/windowCutouts';

export interface BuildPointerCallbacks {
  onTapItem(itemId: string | null): void;
  onTapStair(): void;
  onTapFloor?(clientX: number, clientY: number): void;
  onProjectSupport(hit: { support: Support; position: [number, number, number] }): void;
  getCandidate(): RoomItem | null;
  isGridOn(): boolean;
}

export interface PickingTargets {
  room: Room;
  floorMesh: Mesh;
  stairs?: Group | null;
  wallMeshes: readonly Mesh[];
  walls: readonly Group[];
  itemsRoot: Group;
  itemMeshes: readonly Group[];
  surfaceTargets: readonly Mesh[];
}

const raycaster = new Raycaster();
const ndc = new Vector2();
const ceilingPlane = new Plane(new Vector3(0, -1, 0), ROOM_HEIGHT);
const ceilingHit = new Vector3();

function setNdc(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function hitMoveHandle(canvas: HTMLCanvasElement, camera: Camera, itemsRoot: Group, x: number, y: number, candidateId?: string): boolean {
  setNdc(canvas, x, y);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(itemsRoot, true).some(h =>
    h.object.visible && (
      h.object.userData.isMoveHandle ||
      (candidateId !== undefined && h.object.userData.supportKind !== 'surface' && h.object.userData.itemId === candidateId)
    ),
  );
}

function pickAt(canvas: HTMLCanvasElement, camera: Camera, targets: PickingTargets, x: number, y: number) {
  setNdc(canvas, x, y);
  raycaster.setFromCamera(ndc, camera);
  const item = raycaster.intersectObjects(targets.itemMeshes.filter(g => g.visible), true)
    .find(hit => hit.object.userData.supportKind !== 'surface' && typeof hit.object.userData.itemId === 'string');
  const stair = targets.stairs && raycaster.intersectObject(targets.stairs, true)[0];
  if (stair && stair.distance < (item?.distance ?? Infinity)) {
    const walls = targets.wallMeshes.filter(mesh => targets.walls[mesh.userData.wallIndex]?.visible);
    const barrier = raycaster.intersectObjects([targets.floorMesh, ...walls], false)[0];
    if (!barrier || stair.distance <= barrier.distance + 0.001) return { stair: true, floor: false, itemId: null };
  }
  if (!item) {
    const floorHit = raycaster.intersectObject(targets.floorMesh, true)[0];
    if (floorHit) return { stair: false, floor: true, itemId: null };
  }
  return { stair: false, floor: false, itemId: item ? item.object.userData.itemId as string : null };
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
  const [roomW, roomD] = planDimensions(room);

  if (def.supports.includes('wall')) {
    const visibleWalls = wallMeshes.filter(mesh => walls[mesh.userData.wallIndex]?.visible);
    const hit = raycaster.intersectObjects(visibleWalls, false)[0];
    if (!hit) return null;
    const wall = hit.object.userData.wallIndex as WallIndex;
    const frame = supportFrame(room, { kind: 'wall', wall });
    if (!frame) return null;
    const [lx, ly] = worldToLocal(frame, hit.point.x, hit.point.y, hit.point.z);
    const wallLen = planWall(room, wall)?.length ?? 0;
    const maxU = Math.max(0, wallLen / 2 - def.width / 2 - 0.03);
    const u = Math.max(-maxU, Math.min(maxU, snapValue(lx, grid)));
    const isDoor = isDoorType(candidate.type) || candidate.type === 'door_archway';
    const rawY = snapValue(ly - def.height / 2, grid);
    const y = isDoor ? 0 : Math.max(0.15, Math.min(ROOM_HEIGHT - def.height - 0.07, rawY));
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
    if (def.isCeiling) {
      const mountY = ceilingMountY(def, candidate.scale ?? 1);
      if (!raycaster.ray.intersectPlane(ceilingPlane, ceilingHit)) return null;
      const [x, z] = snapFloorFlush(room, candidate, ceilingHit.x, ceilingHit.z, grid);
      return { support: { kind: 'floor' }, position: [x, mountY, z] };
    }
    const hit = raycaster.intersectObject(floorMesh, true)[0];
    if (!hit) return null;
    const deck = balconyPlan(room);
    if (deck && onDeck(deck, hit.point.x, hit.point.z, 0)) {
      return { support: { kind: 'floor' }, position: [snapValue(hit.point.x, grid), 0, snapValue(hit.point.z, grid)] };
    }
    const yard = backyardPlan(room);
    if (yard && inBackyard(yard, hit.point.x, hit.point.z, 0)) {
      return { support: { kind: 'floor' }, position: [snapValue(hit.point.x, grid), 0, snapValue(hit.point.z, grid)] };
    }
    const [x, z] = snapFloorFlush(room, candidate, hit.point.x, hit.point.z, grid);
    return { support: { kind: 'floor' }, position: [x, 0, z] };
  }
  return null;
}

export function bindBuildPointer(
  canvas: HTMLCanvasElement,
  getCamera: () => Camera,
  controls: OrbitControls,
  getContext: () => { active: boolean; callbacks: BuildPointerCallbacks | null; targets: PickingTargets | null },
) {
  let draggingHandle = false;
  let restoreControls = false;
  let downPos: [number, number] | null = null;
  let activePointerId: number | null = null;
  let pendingMove: { x: number; y: number } | null = null;
  let moveRaf = 0;

  function flushMove() {
    moveRaf = 0;
    if (!draggingHandle || !pendingMove) return;
    const { x, y } = pendingMove;
    pendingMove = null;
    const { callbacks, targets } = getContext();
    const candidate = callbacks?.getCandidate();
    if (!callbacks || !targets || !candidate) return;
    const hit = projectOntoSupport(canvas, getCamera(), targets, candidate, callbacks.isGridOn(), x, y);
    if (hit) callbacks.onProjectSupport(hit);
  }

  canvas.addEventListener('pointerdown', event => {
    const { active, callbacks, targets } = getContext();
    if (!active || !callbacks || !targets) return;
    if (!event.isPrimary) {
      downPos = null;
      return;
    }
    const candidate = callbacks.getCandidate();
    if (candidate && hitMoveHandle(canvas, getCamera(), targets.itemsRoot, event.clientX, event.clientY, candidate.id)) {
      draggingHandle = true;
      restoreControls = controls.enabled;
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
    pendingMove = { x: event.clientX, y: event.clientY };
    if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
  });

  canvas.addEventListener('pointerup', event => {
    const { active, callbacks, targets } = getContext();
    if (draggingHandle && event.pointerId === activePointerId) {
      if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
      flushMove();
      draggingHandle = false;
      activePointerId = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      controls.enabled = restoreControls && active && Boolean(targets);
      restoreControls = false;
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
    const { stair, floor, itemId: picked } = pickAt(canvas, getCamera(), targets, event.clientX, event.clientY);
    if (stair) {
      callbacks.onTapStair();
      return;
    }
    callbacks.onTapItem(picked);
    if (floor && !picked && !candidate) {
      callbacks.onTapFloor?.(event.clientX, event.clientY);
    }
  });

  canvas.addEventListener('pointercancel', () => {
    const { active, targets } = getContext();
    draggingHandle = false;
    downPos = null;
    activePointerId = null;
    controls.enabled = restoreControls && active && Boolean(targets);
    restoreControls = false;
  });
}
