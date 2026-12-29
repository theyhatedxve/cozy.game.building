import { shapeBounds } from './floorShape';
import { sizes, supportsUpperFloor, type Room, type UpperFloorLayout, type WallIndex } from './room';

export type RoomFloor = 1 | 2;
export const WALL_THICKNESS = 0.16;
export const BALCONY_DEPTH = 2;
export const BALCONY_EDGE = WALL_THICKNESS + BALCONY_DEPTH;

export function hasUpperFloor(room: Room) {
  return supportsUpperFloor(room.size) && (room.upperFloor?.enabled ?? room.size === 'extraLarge');
}

export function upperFloorLayout(room: Room): UpperFloorLayout {
  return room.upperFloor?.layout ?? (room.size === 'extraLarge' ? 'original' : 'balcony');
}

export function activeUpperLayout(room: Room): UpperFloorLayout | undefined {
  if (!('planFloor' in room) || room.planFloor !== 2 || !supportsUpperFloor(room.size)) return;
  return upperFloorLayout(room);
}

export function planDimensions(room: Room): readonly [number, number] {
  if (room.floorShape?.length && (!activeUpperLayout(room) || activeUpperLayout(room) === 'balcony')) {
    const b = shapeBounds(room.floorShape);
    return [b.width, b.depth];
  }
  const [width, depth] = room.customSize ?? sizes[room.size];
  const layout = activeUpperLayout(room);
  if (layout === 'loft') return [width, depth / 2];
  return [width, depth];
}

export function planWall(room: Room, wall: WallIndex, [width, depth] = planDimensions(room)) {
  const layout = activeUpperLayout(room);
  if (wall === 2 && layout === 'loft') return null;
  const yaw = wall * Math.PI / 2;
  const side = wall % 2 === 1;
  const dist = (side ? width : depth) / 2;
  return { x: -Math.sin(yaw) * dist, y: 0, z: -Math.cos(yaw) * dist, yaw,
    length: side ? depth : width };
}

// Swap the active items and dividers together. Repeat before saving or sharing.
export function roomOnFloor(room: Room, floor: RoomFloor): Room {
  if (floor === 1 || !supportsUpperFloor(room.size)) return room;
  const { planFloor, divisions, upperDivisions, ...canonical } = room as Room & { planFloor?: 2 };
  return { ...canonical, items: room.upperItems ?? [], upperItems: room.items,
    ...(upperDivisions?.length ? { divisions: upperDivisions } : {}),
    ...(divisions?.length ? { upperDivisions: divisions } : {}),
    ...(planFloor ? {} : { planFloor: 2 }) };
}

export function allRoomItems(room: Room) {
  return [...room.items, ...(room.upperItems ?? [])];
}

export function floorCheckpointKey(roomId: string, floor: RoomFloor) {
  return floor === 2 ? roomId + ':floor-2' : roomId;
}

export function upperPlanOffset(room: Room) {
  const depth = (room.customSize ?? sizes[room.size])[1];
  const layout = upperFloorLayout(room);
  return layout === 'loft' ? -depth / 4 : 0;
}
