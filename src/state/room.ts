import { getCatalogItem, type CatalogId } from '../furniture/catalog';
import { cloneBackyard, PLOT_STAGES, validBackyard, type BackyardSettings, type PlotStage } from './backyard';
import { validFloorShape } from './floorShape';
import { validDivisions, type RoomDivision } from './roomDivisions';
import { validStairSettings, type StairSettings } from './stairSettings';

export const sizes = {
  small: [8, 6],
  medium: [10, 8],
  large: [14, 12],
  extraLarge: [25, 22],
} as const;

export const sizeLabels = { small: 'Small', medium: 'Medium', large: 'Large', extraLarge: 'Extra Large' } as const;

export function supportsUpperFloor(_size: Room['size']) {
  return true;
}
export const floors = ['wood', 'tile', 'rug', 'matte'] as const;
export const walls = ['matte', 'brick', 'wood', 'tile'] as const;
export const moods = ['day', 'sunset', 'night'] as const;
export const backgrounds = {
  studio: 'Studio',
  solid: 'Solid color',
  beach: 'Seaside Beach',
  garden: 'Green Garden',
  lake: 'Pine Lake',
  desert: 'Desert Mesa',
  city: 'City',
} as const;
export type RoomBackground = keyof typeof backgrounds;
export const defaultBackgroundColor = '#c8c9e8';
export type WallIndex = 0 | 1 | 2 | 3;
export type UpperFloorLayout = 'original' | 'loft' | 'balcony';

export type Support =
  | { kind: 'floor' }
  | { kind: 'wall'; wall: WallIndex }
  | { kind: 'surface'; itemId: string; surface: string };

export interface StoredCabinetItem {
  itemId: string;
  label: string;
  count: number;
}

export interface RoomItem {
  id: string;
  type: CatalogId;
  support: Support;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  photoId: string | null;
  lampOn: boolean;
  scale?: number;
  locked?: boolean;
  hidden?: boolean;
  plantStage?: PlotStage;
  plantWatered?: boolean;
  linkedLightIds?: string[];
  storedItems?: StoredCabinetItem[];
  hungClothes?: ('wet' | 'dry')[];
}

export interface Room {
  schemaVersion: 2;
  id: string;
  name: string;
  size: keyof typeof sizes;
  customSize?: [number, number];
  floorShape?: string[];
  divisions?: RoomDivision[];
  upperDivisions?: RoomDivision[];
  floorTexture: typeof floors[number];
  wallTexture: typeof walls[number];
  floorColor: string;
  wallColor: string;
  lighting: typeof moods[number];
  background?: RoomBackground;
  backgroundColor?: string;
  items: RoomItem[];
  upperItems?: RoomItem[];
  upperFloor?: { enabled: boolean; layout: UpperFloorLayout; balconyWall?: WallIndex; balconyPosition?: number };
  stairs?: StairSettings;
  backyard?: BackyardSettings;
  updatedAt: string;
}

export interface LegacyRoomV1 extends Omit<Room, 'schemaVersion' | 'items' | 'upperItems' | 'upperDivisions' | 'upperFloor' | 'stairs' | 'backyard'> {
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
    size: 'small',
    floorColor: '#d8a36c',
    floorTexture: 'wood',
    wallColor: '#bed3b0',
    wallTexture: 'matte',
    lighting: 'day',
    background: 'studio',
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
    if (item.scale !== undefined && (typeof item.scale !== 'number' || !Number.isFinite(item.scale) || item.scale < 0.5 || item.scale > 2)) return false;
    if (item.locked !== undefined && typeof item.locked !== 'boolean') return false;
    if (item.hidden !== undefined && typeof item.hidden !== 'boolean') return false;
    if (item.plantStage !== undefined && !PLOT_STAGES.includes(item.plantStage)) return false;
    if (item.plantWatered !== undefined && typeof item.plantWatered !== 'boolean') return false;
    if (item.linkedLightIds !== undefined && (!Array.isArray(item.linkedLightIds) || !item.linkedLightIds.every(id => typeof id === 'string' && id.length > 0))) return false;
    if (item.storedItems !== undefined && (!Array.isArray(item.storedItems) || !item.storedItems.every(s => s && typeof s.itemId === 'string' && typeof s.label === 'string' && typeof s.count === 'number' && s.count > 0))) return false;
    if (item.hungClothes !== undefined && (!Array.isArray(item.hungClothes) || !item.hungClothes.every(c => c === 'wet' || c === 'dry'))) return false;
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
  if (!raw || typeof raw !== 'object' || Object.hasOwn(raw, 'planFloor')) return false;
  const room = raw as StoredRoom;
  const baseValid = typeof room.name === 'string' &&
    room.name.trim().length > 0 && room.name.length <= 48 &&
    typeof room.id === 'string' && typeof room.updatedAt === 'string' &&
    Number.isFinite(Date.parse(room.updatedAt)) && Object.hasOwn(sizes, room.size) &&
    floors.includes(room.floorTexture) && walls.includes(room.wallTexture) &&
    moods.includes(room.lighting) && HEX_COLOR.test(room.floorColor) &&
    HEX_COLOR.test(room.wallColor) &&
    (room.background === undefined ||
      (typeof room.background === 'string' && Object.hasOwn(backgrounds, room.background))) &&
    (room.backgroundColor === undefined ||
      (typeof room.backgroundColor === 'string' && HEX_COLOR.test(room.backgroundColor))) &&
    (room.customSize === undefined ||
      (Array.isArray(room.customSize) && room.customSize.length === 2 &&
        room.customSize.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 4 && n <= 28))) &&
    (room.floorShape === undefined || validFloorShape(room.floorShape)) &&
    (room.divisions === undefined || validDivisions(room.divisions));
  if (!baseValid) return false;
  if (room.schemaVersion === 1) {
    return Array.isArray(room.items) && room.items.length === 0 &&
      !('upperItems' in room || 'upperDivisions' in room || 'upperFloor' in room || 'stairs' in room);
  }
  if (room.schemaVersion === 2) {
    if (!validItems(room.items)) return false;
    if (room.upperDivisions !== undefined && !validDivisions(room.upperDivisions)) return false;
    if (room.stairs !== undefined && (!supportsUpperFloor(room.size) || !validStairSettings(room.stairs))) return false;
    if (room.backyard !== undefined && !validBackyard(room.backyard)) return false;
    if (room.upperFloor !== undefined && (
      !supportsUpperFloor(room.size) || !room.upperFloor || typeof room.upperFloor.enabled !== 'boolean' ||
      !['original', 'loft', 'balcony'].includes(room.upperFloor.layout) ||
      (room.upperFloor.balconyWall !== undefined && ![0, 1, 2, 3].includes(room.upperFloor.balconyWall)) ||
      (room.upperFloor.balconyPosition !== undefined && (!Number.isFinite(room.upperFloor.balconyPosition) ||
        room.upperFloor.balconyPosition < 0 || room.upperFloor.balconyPosition > 100))
    )) return false;
    if (room.upperItems === undefined) return true;
    if (!supportsUpperFloor(room.size) || !validItems(room.upperItems)) return false;
    const groundIds = new Set(room.items.map(item => item.id));
    return room.upperItems.every(item => !groundIds.has(item.id));
  }
  return false;
}

function copyItems(items: readonly RoomItem[]): RoomItem[] {
  return items.map(item => ({
    ...item,
    position: [...item.position] as [number, number, number],
    rotation: [0, normalizeYaw(item.rotation[1]), 0],
    support: { ...item.support },
  }));
}

export function upgradeRoom(room: StoredRoom): Room {
  if (room.schemaVersion === 2) {
    const upperItems = room.upperItems && copyItems(room.upperItems);
    const upperFloor = room.upperFloor && { ...room.upperFloor };
    const backyard = cloneBackyard(room.backyard);
    if (upperFloor?.layout === 'balcony' && upperFloor.balconyWall === undefined) {
      // Older plans centered Floor 2 on the indoor room plus a 2 m front strip.
      upperFloor.balconyWall = 2;
      upperFloor.balconyPosition = 50;
      for (const item of upperItems ?? []) {
        if (item.support.kind === 'floor') item.position[2] += 1;
      }
    }
    return {
      ...room,
      background: room.background ?? 'studio',
      items: copyItems(room.items),
      ...(upperItems ? { upperItems } : {}),
      ...(upperFloor ? { upperFloor } : {}),
      ...(backyard ? { backyard } : {}),
    };
  }
  return { ...room, schemaVersion: 2, background: room.background ?? 'studio', items: [] };
}
