import type { Room, RoomItem } from './room';

const WINDOW_TYPES = new Set<string>([
  'window',
  'oval_window',
  'casement_window',
  'gothic_window',
  'round_window',
  'arched_window',
  'blinds_window',
  'panoramic_window',
]);

const DOOR_TYPES = new Set<string>([
  'door',
  'double_door',
  'glass_door',
  'french_door',
  'arched_door',
  'arched_glass_door',
  'garage_door',
]);

const OPENING_TYPES = new Set<string>([
  ...WINDOW_TYPES,
  ...DOOR_TYPES,
  'door_archway',
]);

const OPENABLE_WINDOW_TYPES = new Set<string>([
  'window',
  'casement_window',
]);

export function isWindowType(type: string): boolean {
  return WINDOW_TYPES.has(type);
}

export function isOpenableWindowType(type: string): boolean {
  return OPENABLE_WINDOW_TYPES.has(type);
}

export function isDoorType(type: string): boolean {
  return DOOR_TYPES.has(type);
}

export function wallWindows(items: readonly RoomItem[], wallIndex: number): RoomItem[] {
  return items.filter(
    it => !it.hidden && OPENING_TYPES.has(it.type) && it.support.kind === 'wall' && it.support.wall === wallIndex,
  );
}

export function windowCutoutSignature(room: Room | null): string {
  if (!room) return '';
  const list = [...room.items, ...(room.upperItems ?? [])];
  return list
    .filter(it => OPENING_TYPES.has(it.type) && it.support.kind === 'wall')
    .map(it => {
      const w = it.support.kind === 'wall' ? it.support.wall : -1;
      return `${it.id}:${it.type}:${w}:${it.position[0].toFixed(2)},${it.position[1].toFixed(2)}:${it.scale ?? 1}:${it.hidden ? 1 : 0}`;
    })
    .sort()
    .join('|');
}
