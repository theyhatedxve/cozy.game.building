import type { WorldBox } from './placement';
import type { Room } from './room';
import { DIVISION_GRID, divisionKey, type RoomDivision } from './roomDivisions';
import { activeUpperLayout, floorCheckpointKey, planDimensions } from './roomFloors';

export const DIVIDER_THICKNESS = 0.14;
export const CASING = 0.03;
export const DOOR_HEIGHT = 2.05;

// A signed direction remembers which side the door swung toward. Open only
// after the leaf has cleared the passage. This state is local to Walk Mode.
const openDoors = new Map<string, number>();
export function doorDirection(key: string) { return openDoors.get(key) ?? 0; }
export function setDoorDirection(key: string, direction: number) {
  if (direction) openDoors.set(key, direction);
  else openDoors.delete(key);
}

export function divisionLayout(room: Room, div: RoomDivision, [width, depth] = planDimensions(room)) {
  const vertical = div.axis === 'v';
  const length = (vertical ? depth : width) / DIVISION_GRID;
  const x = ((div.col + (vertical ? 0 : 0.5)) / DIVISION_GRID - 0.5) * width;
  const z = ((div.row + (vertical ? 0.5 : 0)) / DIVISION_GRID - 0.5) * depth;
  const floor = floorCheckpointKey(room.id, activeUpperLayout(room) ? 2 : 1);
  const style = div.doorStyle ?? 'open';
  const key = floor + ':' + divisionKey(div) + ':' + style;
  // Keep short loft segments wide enough for the player and both jambs.
  const opening = div.style === 'doorway' && length >= 0.75
    ? Math.min(length - 0.04, Math.max(0.78, Math.min(1.05, length * 0.58))) : 0;
  return { vertical, x, z, length, opening, key, style };
}

export function dividerBoxes(room: Room): WorldBox[] {
  const boxes: WorldBox[] = [];
  if (!room.divisions?.length) return boxes;
  const dimensions = planDimensions(room);
  for (const div of room.divisions) {
    const { vertical, x, z, length, opening, key, style } = divisionLayout(room, div, dimensions);
    function add(along: number, across: number, width: number, thickness: number) {
      boxes.push({
        id: key, label: 'Divider', yaw: 0, isRug: false, yMin: 0, yMax: DOOR_HEIGHT,
        cx: x + (vertical ? across : along), cz: z + (vertical ? -along : across),
        hw: (vertical ? thickness : width) / 2, hd: (vertical ? width : thickness) / 2,
      });
    }
    const direction = doorDirection(key);
    const thickness = DIVIDER_THICKNESS + 0.06;
    if (!opening || (!direction && style !== 'arched' && style !== 'open')) {
      add(0, 0, length, thickness);
      continue;
    }
    const gap = opening - 2 * CASING;
    for (const side of [-1, 1]) add(side * (length + gap) / 4, 0, (length - gap) / 2, thickness);
    if (direction && style !== 'garage') add(-gap / 2, -direction * gap / 2, 0.065, gap);
  }
  return boxes;
}

// Shorten the third-person boom at the first divider, leaving room for
// the camera's near plane. An open passage is a gap between the two piers.
export function dividerCameraLimit(room: Room, x: number, z: number, dx: number, dz: number, limit: number) {
  for (const box of dividerBoxes(room)) {
    const hx = box.hw + 0.12;
    const hz = box.hd + 0.12;
    const ox = box.cx - x;
    const oz = box.cz - z;
    if ((!dx && Math.abs(ox) > hx) || (!dz && Math.abs(oz) > hz)) continue;
    const tx = dx ? ox / dx : 0;
    const tz = dz ? oz / dz : 0;
    const rx = dx ? hx / Math.abs(dx) : Infinity;
    const rz = dz ? hz / Math.abs(dz) : Infinity;
    const enter = Math.max(tx - rx, tz - rz);
    const exit = Math.min(tx + rx, tz + rz);
    if (enter > 0 && enter <= exit) limit = Math.min(limit, enter);
  }
  return limit;
}
