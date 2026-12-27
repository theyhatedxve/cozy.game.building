import { getCatalogItem, type SpotDef } from '../furniture/catalog';
import { sizes, type Room, type RoomItem } from './room';
import { itemWorldBox, itemWorldPose, localToWorld, type WorldBox } from './placement';

export const PLAYER_RADIUS = 0.28;
const PLAYER_HEIGHT = 1.68;
const REACH_DIST = 1.45;

export interface ActivePose {
  kind: 'stand' | 'sit' | 'lie';
  itemId?: string;
  spotId?: string;
  x: number;
  y: number;
  z: number;
  facing: number;
}

export interface WalkPrompt {
  kind: 'sit' | 'lie' | 'stand' | 'lamp';
  label: string;
  item: RoomItem;
  spot?: SpotDef;
  slot?: 1 | 2;
}

function solidObstacles(room: Room): WorldBox[] {
  const list: WorldBox[] = [];
  for (const item of room.items) {
    const box = itemWorldBox(room, item);
    if (!box || box.isRug || box.yMin >= PLAYER_HEIGHT || box.yMax <= 0.06) continue;
    list.push(box);
  }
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
  const [width, depth] = sizes[room.size];
  if (Math.abs(x) > width / 2 - radius || Math.abs(z) > depth / 2 - radius) return false;
  for (const box of solidObstacles(room)) {
    const [, , hit] = pushOutOfBox(x, z, radius, box);
    if (hit) return false;
  }
  return true;
}

export function sweepPlayer(room: Room, fromX: number, fromZ: number, dx: number, dz: number): [number, number] {
  const [width, depth] = sizes[room.size];
  const obstacles = solidObstacles(room);
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  let x = fromX;
  let z = fromZ;

  for (let s = 0; s < steps; s++) {
    x += dx / steps;
    z += dz / steps;
    for (let iter = 0; iter < 3; iter++) {
      x = Math.max(-width / 2 + PLAYER_RADIUS, Math.min(width / 2 - PLAYER_RADIUS, x));
      z = Math.max(-depth / 2 + PLAYER_RADIUS, Math.min(depth / 2 - PLAYER_RADIUS, z));
      for (const box of obstacles) {
        [x, z] = pushOutOfBox(x, z, PLAYER_RADIUS, box);
      }
    }
  }
  return [x, z];
}

export function findClearFloor(room: Room, preferX = 0, preferZ = 0): { x: number; z: number; moved: boolean } | null {
  const [width, depth] = sizes[room.size];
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
  if (pose.kind !== 'stand') {
    const current = room.items.find(i => i.id === pose.itemId);
    const def = current ? getCatalogItem(current.type) : undefined;
    const spotIdx = def?.spots?.findIndex(s => s.id === pose.spotId) ?? -1;
    const spot = spotIdx >= 0 ? def?.spots?.[spotIdx] : undefined;
    const slot = spotIdx === 1 ? 2 : 1;
    return current ? { kind: 'stand', label: 'Stand', item: current, spot, slot } : null;
  }

  let best: { dist: number; prompt: WalkPrompt } | null = null;
  for (const item of room.items) {
    const def = getCatalogItem(item.type);
    const itemPose = itemWorldPose(room, item);
    if (!def || !itemPose) continue;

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
  }
  return best?.prompt ?? null;
}
