import { cloneBackyard, sameBackyard } from './backyard';
import { sameDivisions } from './roomDivisions';
import { defaultBackgroundColor, type Room, type RoomItem } from './room';
import { hasUpperFloor, upperFloorLayout } from './roomFloors';
import { sameStairSettings } from './stairSettings';

export interface HistoryEntry {
  label: string;
  before: Room;
  after: Room;
}

function cloneRoom(room: Room): Room {
  const backyard = cloneBackyard(room.backyard);
  return {
    ...room,
    items: room.items.map(cloneItem),
    ...(room.upperItems ? { upperItems: room.upperItems.map(cloneItem) } : {}),
    ...(backyard ? { backyard } : {}),
  };
}

function cloneItem(item: RoomItem): RoomItem {
  return { ...item, support: { ...item.support }, position: [...item.position], rotation: [...item.rotation] };
}

function sameItems(a: Room, b: Room): boolean {
  if (a.size !== b.size || a.floorColor !== b.floorColor || a.wallColor !== b.wallColor ||
    a.floorTexture !== b.floorTexture || a.wallTexture !== b.wallTexture ||
    a.lighting !== b.lighting || (a.background ?? 'studio') !== (b.background ?? 'studio') ||
    (a.backgroundColor ?? defaultBackgroundColor) !== (b.backgroundColor ?? defaultBackgroundColor) ||
    hasUpperFloor(a) !== hasUpperFloor(b) || upperFloorLayout(a) !== upperFloorLayout(b) ||
    !sameDivisions(a.divisions, b.divisions) || !sameDivisions(a.upperDivisions, b.upperDivisions) ||
    a.upperFloor?.balconyWall !== b.upperFloor?.balconyWall ||
    a.upperFloor?.balconyPosition !== b.upperFloor?.balconyPosition ||
    !sameStairSettings(a.stairs, b.stairs) ||
    !sameBackyard(a.backyard, b.backyard) ||
    !samePlan(a.items, b.items) || !samePlan(a.upperItems ?? [], b.upperItems ?? [])) {
    return false;
  }
  return true;
}

function samePlan(a: readonly RoomItem[], b: readonly RoomItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (left.id !== right.id || left.type !== right.type || left.color !== right.color ||
      left.photoId !== right.photoId || left.lampOn !== right.lampOn ||
      left.position[0] !== right.position[0] || left.position[1] !== right.position[1] ||
      left.position[2] !== right.position[2] || left.rotation[1] !== right.rotation[1] ||
      (left.plantStage ?? 'empty') !== (right.plantStage ?? 'empty') ||
      Boolean(left.plantWatered) !== Boolean(right.plantWatered) ||
      JSON.stringify(left.support) !== JSON.stringify(right.support)) {
      return false;
    }
  }
  return true;
}

export function createHistory() {
  let activeRoomId = '';
  let past: HistoryEntry[] = [];
  let future: HistoryEntry[] = [];

  function reset(roomId = '') {
    activeRoomId = roomId;
    past = [];
    future = [];
  }

  function record(label: string, before: Room, after: Room) {
    if (before.id !== activeRoomId) reset(before.id);
    if (sameItems(before, after)) return;
    past.push({ label, before: cloneRoom(before), after: cloneRoom(after) });
    if (past.length > 50) past.shift();
    future = [];
  }

  function undo(current: Room): { room?: Room; blocked?: string; label?: string } {
    const entry = past[past.length - 1];
    if (!entry) return {};
    if (!sameItems(current, entry.after)) {
      return { blocked: 'Cannot undo because newer changes depend on the current room state.' };
    }
    past.pop();
    future.push(entry);
    return {
      label: entry.label,
      room: { ...cloneRoom(entry.before), name: current.name, updatedAt: current.updatedAt },
    };
  }

  function redo(current: Room): { room?: Room; blocked?: string; label?: string } {
    const entry = future[future.length - 1];
    if (!entry) return {};
    if (!sameItems(current, entry.before)) {
      return { blocked: 'Cannot redo because the room changed since undoing.' };
    }
    future.pop();
    past.push(entry);
    return {
      label: entry.label,
      room: { ...cloneRoom(entry.after), name: current.name, updatedAt: current.updatedAt },
    };
  }

  return {
    reset,
    record,
    undo,
    redo,
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
