import { backyardPlan, backyardPlotAction } from './backyard';
import { balconyPlan, onDeck } from './balcony';
import { getCatalogItem, type SpotDef } from '../furniture/catalog';
import { dividerBoxes, divisionLayout, doorDirection } from './divisionLayout';
import type { Room, RoomItem, WallIndex } from './room';
import { sameDivisions } from './roomDivisions';
import { activeUpperLayout, BALCONY_EDGE, hasUpperFloor, planDimensions, planWall, roomOnFloor, upperFloorLayout, type RoomFloor } from './roomFloors';
import { itemWorldBox, itemWorldPose, localToWorld, type WorldBox } from './placement';
import { stairObstacle } from './stairs';
import { sameStairSettings } from './stairSettings';
import { isDoorType } from './windowCutouts';

export const JUMP_MS = 820;
// Radians per metre at the game's walking and running speeds.
export const WALK_STRIDE = 4.6;
export const RUN_STRIDE = 3.2;
export const PLAYER_RADIUS = 0.28;
const PLAYER_HEIGHT = 1.68;
const REACH_DIST = 1.45;
const OUTDOOR_MARGIN = 14;

export interface ActivePose {
  kind: 'stand' | 'sit' | 'lie';
  itemId?: string;
  spotId?: string;
  x: number;
  y: number;
  z: number;
  facing: number;
  floor?: RoomFloor;
  running?: boolean;
  jump?: number;
  climbing?: boolean;
  stairPhase?: number;
}

interface FurniturePrompt {
  kind: 'sit' | 'lie' | 'stand' | 'lamp';
  label: string;
  item: RoomItem;
  spot?: SpotDef;
  slot?: 1 | 2;
}

export type WalkPrompt =
  | FurniturePrompt
  | { kind: 'door'; label: string; key: string; x: number; z: number; direction: number }
  | { kind: 'plot'; label: string; itemId: string; action: 'plant' | 'water' | 'harvest'; x: number; z: number };

// Jump is a visual pose. Ground movement still respects furniture, stairs and walls.
export function stepRelative(room: Room, pose: ActivePose, vx: number, vy: number, distance: number) {
  const sin = Math.sin(pose.facing);
  const cos = Math.cos(pose.facing);
  return sweepPlayer(room, pose.x, pose.z,
    (sin * vy - cos * vx) * distance, (cos * vy + sin * vx) * distance);
}

function isPassableOutsideDoor(item: RoomItem): boolean {
  if (item.hidden || item.support.kind !== 'wall') return false;
  if (item.type === 'door_archway') return true;
  return isDoorType(item.type) && doorDirection(`item:${item.id}`) !== 0;
}

function outerWallBoxes(room: Room): WorldBox[] {
  const dims = planDimensions(room);
  const boxes: WorldBox[] = [];
  const balcony = balconyPlan(room);
  const backyard = backyardPlan(room, dims);
  const halfThick = 0.09;

  for (let i = 0; i < 4; i++) {
    if (balcony && i !== balcony.wall) continue;
    const plan = planWall(room, i as WallIndex, dims);
    if (!plan) continue;
    const { length } = plan;
    const gaps: [number, number][] = [];
    const wallItems = balcony ? [balcony.door] : (backyard ? [...room.items, backyard.door] : room.items);
    for (const item of wallItems) {
      if (!isPassableOutsideDoor(item) || item.support.kind !== 'wall' || item.support.wall !== i) continue;
      const def = getCatalogItem(item.type);
      if (!def) continue;
      const sc = item.scale ?? 1;
      const halfOpen = Math.max(0.32, (def.width * sc - 0.16) / 2);
      gaps.push([item.position[0] - halfOpen, item.position[0] + halfOpen]);
    }
    gaps.sort((a, b) => a[0] - b[0]);

    let cursor = -length / 2;
    const segments: [number, number][] = [];
    for (const [g0, g1] of gaps) {
      const start = Math.max(cursor, g0);
      if (start > cursor + 0.04) segments.push([cursor, start]);
      cursor = Math.max(cursor, Math.min(length / 2, g1));
    }
    if (length / 2 > cursor + 0.04) segments.push([cursor, length / 2]);

    for (const [s0, s1] of segments) {
      const segLen = s1 - s0;
      const midX = (s0 + s1) / 2;
      const [wx, , wz] = localToWorld(plan, midX, 0, -halfThick);
      boxes.push({
        id: `outer-wall-${i}-${midX.toFixed(2)}`,
        label: 'Wall',
        cx: wx,
        cz: wz,
        hw: segLen / 2,
        hd: halfThick,
        yaw: plan.yaw,
        yMin: 0,
        yMax: PLAYER_HEIGHT,
        isRug: false,
      });
    }
  }
  return boxes;
}

function solidObstacles(room: Room, includeOuterWalls = false): WorldBox[] {
  const list = dividerBoxes(room);
  if (includeOuterWalls) list.push(...outerWallBoxes(room));
  for (const item of room.items) {
    if (isPassableOutsideDoor(item)) continue;
    const box = itemWorldBox(room, item);
    if (!box || box.isRug || box.yMin >= PLAYER_HEIGHT || box.yMax <= 0.06) continue;
    list.push(box);
  }
  const stairs = stairObstacle(room);
  if (stairs) list.push({
    id: 'stairs', label: 'Stairs', cx: (stairs.left + stairs.right) / 2, cz: (stairs.back + stairs.front) / 2,
    hw: (stairs.right - stairs.left) / 2, hd: (stairs.front - stairs.back) / 2,
    yaw: 0, yMin: 0, yMax: PLAYER_HEIGHT, isRug: false,
  });
  return list;
}

function pushOutOfBox(x: number, z: number, radius: number, box: WorldBox): [number, number, boolean] {
  const dx = x - box.cx;
  const dz = z - box.cz;
  const cos = Math.cos(box.yaw);
  const sin = Math.sin(box.yaw);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const cx = Math.max(-box.hw, Math.min(box.hw, lx));
  const cz = Math.max(-box.hd, Math.min(box.hd, lz));
  let ox = lx - cx;
  let oz = lz - cz;
  const distSq = ox * ox + oz * oz;
  if (distSq >= radius * radius) return [x, z, false];

  if (distSq < 1e-8) {
    const penX = box.hw - Math.abs(lx);
    const penZ = box.hd - Math.abs(lz);
    if (penX < penZ) {
      ox = (lx >= 0 ? 1 : -1) * (penX + radius);
      oz = 0;
    } else {
      ox = 0;
      oz = (lz >= 0 ? 1 : -1) * (penZ + radius);
    }
    const nlx = lx + ox;
    const nlz = lz + oz;
    return [box.cx + nlx * cos + nlz * sin, box.cz - nlx * sin + nlz * cos, true];
  }

  const dist = Math.sqrt(distSq);
  const push = radius - dist;
  const nlx = lx + (ox / dist) * push;
  const nlz = lz + (oz / dist) * push;
  return [box.cx + nlx * cos + nlz * sin, box.cz - nlx * sin + nlz * cos, true];
}

export function isStandingClear(room: Room, x: number, z: number, radius = PLAYER_RADIUS): boolean {
  const [width, depth] = planDimensions(room);
  const allowOutside = !activeUpperLayout(room);
  const maxX = width / 2 + (allowOutside ? OUTDOOR_MARGIN : -radius);
  const maxZ = depth / 2 + (allowOutside ? OUTDOOR_MARGIN : -radius);
  const balcony = balconyPlan(room);
  if ((Math.abs(x) > maxX || Math.abs(z) > maxZ) && !(balcony && onDeck(balcony, x, z, radius))) return false;
  for (const box of solidObstacles(room, allowOutside || !!balcony)) {
    const [, , hit] = pushOutOfBox(x, z, radius, box);
    if (hit) return false;
  }
  return true;
}

export function sweepPlayer(room: Room, fromX: number, fromZ: number, dx: number, dz: number): [number, number] {
  const [width, depth] = planDimensions(room);
  const allowOutside = !activeUpperLayout(room);
  const balcony = balconyPlan(room);
  const backyard = backyardPlan(room, [width, depth]);
  const obstacles = solidObstacles(room, allowOutside || !!balcony);
  const limitX = allowOutside ? width / 2 + OUTDOOR_MARGIN : width / 2 - PLAYER_RADIUS;
  const limitZ = allowOutside ? depth / 2 + OUTDOOR_MARGIN : depth / 2 - PLAYER_RADIUS;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  let x = fromX;
  let z = fromZ;

  for (let s = 0; s < steps; s++) {
    x += dx / steps;
    z += dz / steps;
    for (let iter = 0; iter < 3; iter++) {
      if (balcony && (balcony.x - x) * balcony.sin + (balcony.z - z) * balcony.cos > 0) {
        // Outside the threshold, slide along the three rails. The perimeter
        // collision boxes below still block the wall on either side of the door.
        const side = balcony.width / 2 - PLAYER_RADIUS;
        const end = BALCONY_EDGE - PLAYER_RADIUS;
        const along = Math.max(-side, Math.min(side, (x - balcony.x) * balcony.cos - (z - balcony.z) * balcony.sin));
        const out = Math.min(end, (balcony.x - x) * balcony.sin + (balcony.z - z) * balcony.cos);
        x = balcony.x + along * balcony.cos - out * balcony.sin;
        z = balcony.z - along * balcony.sin - out * balcony.cos;
      } else if (
        backyard &&
        backyard.settings.fence !== 'none' &&
        (backyard.x - x) * backyard.sin + (backyard.z - z) * backyard.cos > 0 &&
        Math.abs((x - backyard.x) * backyard.cos - (z - backyard.z) * backyard.sin) <= backyard.width / 2 + 0.5 &&
        (backyard.x - x) * backyard.sin + (backyard.z - z) * backyard.cos <= backyard.edge + 0.5
      ) {
        const fencePad = backyard.settings.fence === 'hedge' ? 0.2 : 0.12;
        const side = backyard.width / 2 - PLAYER_RADIUS - fencePad;
        const end = backyard.edge - PLAYER_RADIUS - fencePad;
        const along = Math.max(-side, Math.min(side, (x - backyard.x) * backyard.cos - (z - backyard.z) * backyard.sin));
        const out = Math.min(end, (backyard.x - x) * backyard.sin + (backyard.z - z) * backyard.cos);
        x = backyard.x + along * backyard.cos - out * backyard.sin;
        z = backyard.z - along * backyard.sin - out * backyard.cos;
      } else if (!balcony || !onDeck(balcony, x, z, PLAYER_RADIUS)) {
        x = Math.max(-limitX, Math.min(limitX, x));
        z = Math.max(-limitZ, Math.min(limitZ, z));
      }
      for (const box of obstacles) {
        [x, z] = pushOutOfBox(x, z, PLAYER_RADIUS, box);
      }
    }
  }
  return [x, z];
}

export function canKeepWalkPlan(current: Room, next: Room, floor: RoomFloor, standing: { x: number; z: number }) {
  if (floor === 2 && (!hasUpperFloor(next) || activeUpperLayout(current) !== activeUpperLayout(next))) return false;
  const stairsChanged = hasUpperFloor(current) !== hasUpperFloor(next) ||
    upperFloorLayout(current) !== upperFloorLayout(next) ||
    !sameStairSettings(current.stairs, next.stairs);
  const layoutChanged = stairsChanged || current.upperFloor?.balconyWall !== next.upperFloor?.balconyWall ||
    current.upperFloor?.balconyPosition !== next.upperFloor?.balconyPosition ||
    current.backyard?.enabled !== next.backyard?.enabled ||
    current.backyard?.wall !== next.backyard?.wall ||
    !sameDivisions(current.divisions, next.divisions) ||
    planDimensions(current).some((size, i) => size !== planDimensions(next)[i]);
  return !layoutChanged || isStandingClear(next, standing.x, standing.z);
}

export function findClearFloor(room: Room, preferX = 0, preferZ = 0): { x: number; z: number; moved: boolean } | null {
  const [width, depth] = planDimensions(room);
  const cx = Math.max(-width / 2 + PLAYER_RADIUS, Math.min(width / 2 - PLAYER_RADIUS, preferX));
  const cz = Math.max(-depth / 2 + PLAYER_RADIUS, Math.min(depth / 2 - PLAYER_RADIUS, preferZ));
  if (isStandingClear(room, cx, cz)) {
    return { x: cx, z: cz, moved: Math.hypot(cx - preferX, cz - preferZ) > 0.05 };
  }
  const maxR = Math.hypot(width, depth);
  for (let r = 0.2; r <= maxR; r += 0.2) {
    const samples = Math.max(8, Math.round((2 * Math.PI * r) / 0.22));
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      const tx = cx + Math.cos(angle) * r;
      const tz = cz + Math.sin(angle) * r;
      if (isStandingClear(room, tx, tz)) return { x: tx, z: tz, moved: true };
    }
  }
  return null;
}

export function spotWorldPose(room: Room, item: RoomItem, spot: SpotDef) {
  const pose = itemWorldPose(room, item);
  if (!pose) return null;
  const [x, y, z] = localToWorld(pose, spot.x, spot.y, spot.z);
  const [exitX, , exitZ] = localToWorld(pose, spot.exitX, 0, spot.exitZ);
  return { x, y, z, facing: pose.yaw + spot.facing, exitX, exitZ };
}

export function findExitPoint(room: Room, item: RoomItem, spot: SpotDef, fallbackX: number, fallbackZ: number): [number, number] | null {
  const world = spotWorldPose(room, item, spot);
  if (world && isStandingClear(room, world.exitX, world.exitZ)) return [world.exitX, world.exitZ];
  if (isStandingClear(room, fallbackX, fallbackZ)) return [fallbackX, fallbackZ];
  const near = findClearFloor(room, world?.exitX ?? fallbackX, world?.exitZ ?? fallbackZ);
  return near ? [near.x, near.z] : null;
}

export function nearestWalkPrompt(
  room: Room,
  pose: ActivePose,
  isSlotOccupied?: (itemId: string, slot: 1 | 2) => boolean,
): WalkPrompt | null {
  if (pose.climbing) return null;
  if (pose.kind !== 'stand') {
    const current = room.items.find(i => i.id === pose.itemId);
    const def = current ? getCatalogItem(current.type) : undefined;
    const spotIdx = def?.spots?.findIndex(s => s.id === pose.spotId) ?? -1;
    const spot = spotIdx >= 0 ? def?.spots?.[spotIdx] : undefined;
    const slot = spotIdx === 1 ? 2 : 1;
    return current ? { kind: 'stand', label: 'Stand', item: current, spot, slot } : null;
  }

  const balcony = balconyPlan(room);
  if (balcony && Math.hypot(pose.x - balcony.x, pose.z - balcony.z) <= 1.65) {
    const key = 'item:' + balcony.door.id;
    const open = doorDirection(key);
    const inside = (pose.x - balcony.x) * balcony.sin + (pose.z - balcony.z) * balcony.cos;
    const clearOfSwing = inside * open < 0 ? 1.12 : 0.49;
    if (!open || Math.abs(inside) > clearOfSwing) {
      return { kind: 'door', key, label: open ? 'Close balcony door' : 'Open balcony door',
        x: balcony.x, z: balcony.z, direction: inside >= 0 ? 1 : -1 };
    }
  }
  const backyard = backyardPlan(room);
  if (backyard && Math.hypot(pose.x - backyard.x, pose.z - backyard.z) <= 1.65) {
    const key = 'item:' + backyard.door.id;
    const open = doorDirection(key);
    const inside = (pose.x - backyard.x) * backyard.sin + (pose.z - backyard.z) * backyard.cos;
    const clearOfSwing = inside * open < 0 ? 1.12 : 0.49;
    if (!open || Math.abs(inside) > clearOfSwing) {
      return {
        kind: 'door',
        key,
        label: open ? 'Close backyard door' : 'Open backyard door',
        x: backyard.x,
        z: backyard.z,
        direction: inside >= 0 ? 1 : -1,
      };
    }
  }
  // Interactive inside divider doors (Wood, Glass, Garage)
  if (room.divisions?.length) {
    const dimensions = planDimensions(room);
    let bestDoor: { dist: number; prompt: Extract<WalkPrompt, { kind: 'door' }> } | null = null;
    for (const div of room.divisions) {
      if (div.style !== 'doorway') continue;
      const { style: ds, vertical, key, x: dx, z: dz, opening } = divisionLayout(room, div, dimensions);
      if (!opening || ds === 'arched' || ds === 'open') continue;
      const dist = Math.hypot(dx - pose.x, dz - pose.z);
      if (dist <= 1.65 && (!bestDoor || dist < bestDoor.dist)) {
        const open = doorDirection(key);
        const across = vertical ? pose.x - dx : pose.z - dz;
        const direction = across < 0 ? -1 : 1;
        // Do not close a door on someone standing in the opening or its swing.
        if (open && (Math.abs(across) < PLAYER_RADIUS + 0.11 ||
          (ds !== 'garage' && direction !== open && dist < opening + PLAYER_RADIUS))) continue;
        const noun = ds === 'garage' ? 'garage' : 'door';
        bestDoor = {
          dist,
          prompt: { kind: 'door', label: open ? `Close ${noun}` : `Open ${noun}`, key, x: dx, z: dz, direction },
        };
      }
    }
    if (bestDoor) return bestDoor.prompt;
  }
  let best: { dist: number; prompt: WalkPrompt } | null = null;
  for (const item of room.items) {
    if (item.hidden) continue;
    const def = getCatalogItem(item.type);
    const itemPose = itemWorldPose(room, item);
    if (!def || !itemPose) continue;

    if (isDoorType(item.type) && item.support.kind === 'wall') {
      const dist = Math.hypot(itemPose.x - pose.x, itemPose.z - pose.z);
      if (dist <= 1.65 && (!best || dist < best.dist)) {
        const key = `item:${item.id}`;
        const open = doorDirection(key);
        best = {
          dist,
          prompt: {
            kind: 'door',
            label: open ? `Close ${def.label}` : `Open ${def.label}`,
            key,
            x: itemPose.x,
            z: itemPose.z,
            direction: -1,
          },
        };
      }
    }

    if (def.spots?.length) {
      def.spots.forEach((spot, index) => {
        const slot: 1 | 2 = index === 1 ? 2 : 1;
        if (isSlotOccupied?.(item.id, slot)) return;
        const sw = spotWorldPose(room, item, spot);
        if (!sw) return;
        const dist = Math.hypot(sw.x - pose.x, sw.z - pose.z);
        if (dist <= REACH_DIST && (!best || dist < best.dist)) {
          const label = spot.kind === 'lie' ? `Lie on ${def.label}` : `Sit on ${def.label}`;
          best = { dist, prompt: { kind: spot.kind, label, item, spot, slot } };
        }
      });
    }

    if (def.isLamp) {
      const dist = Math.hypot(itemPose.x - pose.x, itemPose.z - pose.z);
      if (dist <= REACH_DIST && (!best || dist < best.dist)) {
        const label = item.lampOn ? `Turn off ${def.label}` : `Turn on ${def.label}`;
        best = { dist, prompt: { kind: 'lamp', label, item } };
      }
    }

    if (def.isGardenPot) {
      const dist = Math.hypot(itemPose.x - pose.x, itemPose.z - pose.z);
      if (dist <= REACH_DIST && (!best || dist < best.dist)) {
        const info = backyardPlotAction(item.plantStage ?? 'empty');
        best = {
          dist,
          prompt: {
            kind: 'plot',
            label: info.label,
            itemId: item.id,
            action: info.action,
            x: itemPose.x,
            z: itemPose.z,
          },
        };
      }
    }
  }
  return best?.prompt ?? null;
}
