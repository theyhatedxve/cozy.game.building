import { getCatalogItem, type CatalogId } from '../furniture/catalog';

export const sizes = {
  small: [4, 3],
  medium: [5, 4],
  large: [7, 6],
} as const;

export const floors = ['wood', 'tile', 'rug', 'matte'] as const;
export const walls = ['matte', 'brick', 'wood', 'tile'] as const;
export const moods = ['day', 'sunset', 'night'] as const;
export type WallIndex = 0 | 1 | 2 | 3;

export type Support =
  | { kind: 'floor' }
  | { kind: 'wall'; wall: WallIndex }
  | { kind: 'surface'; itemId: string; surface: string };

export interface RoomItem {
  id: string;
  type: CatalogId;
  support: Support;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  photoId: string | null;
  lampOn: boolean;
}

export interface Room {
  schemaVersion: 2;
  id: string;
  name: string;
  size: keyof typeof sizes;
  floorTexture: typeof floors[number];
  wallTexture: typeof walls[number];
  floorColor: string;
  wallColor: string;
  lighting: typeof moods[number];
  items: RoomItem[];
  updatedAt: string;
}

export interface LegacyRoomV1 extends Omit<Room, 'schemaVersion' | 'items'> {
  schemaVersion: 1;
  items: never[];
}

export type StoredRoom = Room | LegacyRoomV1;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const VALID_YAWS = new Set([0, 45, 90, 135, 180, 225, 270, 315]);

export function normalizeYaw(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function newRoom(): Room {
  return {
    schemaVersion: 2,
    id: crypto.randomUUID(),
    name: '',
    size: 'medium',
    floorColor: '#d8a36c',
    floorTexture: 'wood',
    wallColor: '#bed3b0',
    wallTexture: 'matte',
    lighting: 'day',
    items: [],
    updatedAt: '',
  };
}

function finiteTuple(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 &&
    value.every(n => typeof n === 'number' && Number.isFinite(n));
}

function validItems(items: unknown): items is RoomItem[] {
  if (!Array.isArray(items) || items.length > 250) return false;
  const byId = new Map<string, RoomItem>();
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') return false;
    const item = raw as RoomItem;
    const def = getCatalogItem(item.type);
    if (!def || typeof item.id !== 'string' || !item.id || byId.has(item.id)) return false;
    if (!finiteTuple(item.position) || !finiteTuple(item.rotation)) return false;
    if (item.rotation[0] !== 0 || item.rotation[2] !== 0) return false;
    if (!VALID_YAWS.has(normalizeYaw(item.rotation[1]))) return false;
    if (!HEX_COLOR.test(item.color) || typeof item.lampOn !== 'boolean') return false;
    if (item.photoId !== null && (typeof item.photoId !== 'string' || !item.photoId)) return false;
    const sup = item.support;
    if (!sup || typeof sup !== 'object') return false;
    if (sup.kind === 'floor') {
      if (!def.supports.includes('floor')) return false;
    } else if (sup.kind === 'wall') {
      if (!def.supports.includes('wall')) return false;
      if (sup.wall !== 0 && sup.wall !== 1 && sup.wall !== 2 && sup.wall !== 3) return false;
      if (normalizeYaw(item.rotation[1]) !== 0) return false;
    } else if (sup.kind === 'surface') {
      if (!def.supports.includes('surface')) return false;
      if (typeof sup.itemId !== 'string' || typeof sup.surface !== 'string') return false;
    } else {
      return false;
    }
    byId.set(item.id, item);
  }

  for (const item of byId.values()) {
    if (item.support.kind !== 'surface') continue;
    const parent = byId.get(item.support.itemId);
    if (!parent || parent.id === item.id) return false;
    const parentDef = getCatalogItem(parent.type);
    if (!parentDef?.surfaces?.some(s => s.id === (item.support as { surface: string }).surface)) {
      return false;
    }
    let cursor: RoomItem | undefined = parent;
    let depth = 0;
    while (cursor && cursor.support.kind === 'surface') {
      if (cursor.support.itemId === item.id || ++depth > 8) return false;
      cursor = byId.get(cursor.support.itemId);
    }
  }
  return true;
}

export function readable(raw: unknown): raw is StoredRoom {
  if (!raw || typeof raw !== 'object') return false;
  const room = raw as StoredRoom;
  const baseValid = typeof room.name === 'string' &&
    room.name.trim().length > 0 && room.name.length <= 48 &&
    typeof room.id === 'string' && typeof room.updatedAt === 'string' &&
    Number.isFinite(Date.parse(room.updatedAt)) && Object.hasOwn(sizes, room.size) &&
    floors.includes(room.floorTexture) && walls.includes(room.wallTexture) &&
    moods.includes(room.lighting) && HEX_COLOR.test(room.floorColor) &&
    HEX_COLOR.test(room.wallColor);
  if (!baseValid) return false;
  if (room.schemaVersion === 1) {
    return Array.isArray(room.items) && room.items.length === 0;
  }
  if (room.schemaVersion === 2) {
    return validItems(room.items);
  }
  return false;
}

export function upgradeRoom(room: StoredRoom): Room {
  if (room.schemaVersion === 2) {
    return {
      ...room,
      items: room.items.map(item => ({
        ...item,
        position: [...item.position] as [number, number, number],
        rotation: [0, normalizeYaw(item.rotation[1]), 0],
        support: { ...item.support },
      })),
    };
  }
  return { ...room, schemaVersion: 2, items: [] };
}
