import type { Room, RoomItem } from './room';
import { activeUpperLayout, BALCONY_EDGE, planWall } from './roomFloors';

// Coordinates are measured along the wall as seen from inside the room.
// The indoor floor keeps its own origin so relocating a deck never moves stairs.
export function balconyPlan(room: Room) {
  if (activeUpperLayout(room) !== 'balcony') return;
  const wall = room.upperFloor?.balconyWall ?? 2;
  const frame = planWall(room, wall)!;
  const width = Math.min(4.5, frame.length * 0.55);
  const travel = Math.max(0, frame.length - width - 0.4);
  const center = ((room.upperFloor?.balconyPosition ?? 50) / 100 - 0.5) * travel;
  const sin = Math.round(Math.sin(frame.yaw));
  const cos = Math.round(Math.cos(frame.yaw));
  const x = frame.x + center * cos;
  const z = frame.z - center * sin;
  const door: RoomItem = {
    id: room.id + ':balcony:' + wall, type: 'glass_door', support: { kind: 'wall', wall },
    position: [center, 0, 0], rotation: [0, 0, 0], color: '#976042', lampOn: false, photoId: null,
  };
  return { wall, frame, width, center, sin, cos, x, z, door };
}

export type Balcony = NonNullable<ReturnType<typeof balconyPlan>>;

export function onDeck(b: Balcony, x: number, z: number, margin: number) {
  const along = (x - b.x) * b.cos - (z - b.z) * b.sin;
  const outward = -(x - b.x) * b.sin - (z - b.z) * b.cos;
  return Math.abs(along) <= b.width / 2 - margin && outward >= -margin && outward <= BALCONY_EDGE - margin;
}
