import { type Group, MathUtils } from 'three';
import { doorDirection, setDoorDirection } from '../state/divisionLayout';

interface DoorBinding {
  kind: 'swing' | 'double' | 'garage';
  target: Group;
  targetRight?: Group;
  doorH: number;
  frame: number | null;
  goal: number;
}

const doors = new Map<string, DoorBinding>();

export function doorMotion(key: string) {
  const door = doors.get(key);
  if (!door || door.frame === null) return null;
  return door.goal ? 'Opening…' : 'Closing…';
}

function applyDoorTransform(door: DoorBinding, amount: number) {
  if (door.kind === 'swing') {
    door.target.rotation.y = amount * Math.PI / 2;
  } else if (door.kind === 'double') {
    door.target.rotation.y = amount * Math.PI / 2;
    if (door.targetRight) door.targetRight.rotation.y = -amount * Math.PI / 2;
  } else {
    // Keep the bottom of the rolled shutter above the player's head.
    const scale = 1 - Math.abs(amount) * 0.94;
    door.target.scale.y = scale;
    door.target.position.y = door.doorH * (1 - scale / 2);
  }
}

export function clearDivisionDoors() {
  for (const [key, door] of doors) {
    if (door.frame !== null) cancelAnimationFrame(door.frame);
    setDoorDirection(key, door.goal);
  }
  doors.clear();
}

export function registerDivisionDoor(
  key: string,
  kind: DoorBinding['kind'],
  target: Group,
  doorH: number,
  targetRight?: Group,
) {
  const goal = doorDirection(key);
  const binding: DoorBinding = { kind, target, targetRight, doorH, goal, frame: null };
  applyDoorTransform(binding, goal);
  doors.set(key, binding);
}

export function toggleDivisionDoor(key: string, direction: number, onFrame: () => void) {
  const door = doors.get(key);
  if (!door || door.frame !== null) return false;
  const from = door.goal;
  const to = from ? 0 : direction;
  door.goal = to;
  // Keep the threshold blocked throughout the swing or shutter travel.
  setDoorDirection(key, 0);
  const start = performance.now();
  const tick = (now: number) => {
    const t = MathUtils.smoothstep(now - start, 0, 440);
    applyDoorTransform(door, from + (to - from) * t);
    if (t < 1) door.frame = requestAnimationFrame(tick);
    else {
      door.frame = null;
      setDoorDirection(key, to);
    }
    onFrame();
  };
  door.frame = requestAnimationFrame(tick);
  return true;
}
