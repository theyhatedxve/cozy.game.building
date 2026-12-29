import { type Group, MathUtils } from 'three';
import { doorDirection, setDoorDirection } from '../state/divisionLayout';
import { clearWaterFixtures } from './waterEffects';
import { clearAppliances } from './applianceEffects';

interface DoorBinding {
  kind: 'swing' | 'double' | 'garage' | 'sash' | 'pivot';
  target: Group;
  targetRight?: Group;
  doorH: number;
  baseY: number;
  frame: number | null;
  goal: number;
}

interface WardrobeBinding {
  leftPivot: Group;
  rightPivot: Group;
  angle: number;
  frame: number | null;
}

const doors = new Map<string, DoorBinding>();
const wardrobes = new Map<string, WardrobeBinding>();
const WARDROBE_OPEN_ANGLE = 1.92; // ~110 deg outward swing so interior clothes are clearly visible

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
  } else if (door.kind === 'sash') {
    // Double-hung window sash slides cleanly upward
    door.target.position.y = door.baseY + Math.abs(amount) * door.doorH;
  } else if (door.kind === 'pivot') {
    // Round/oval awning/pivot window tilts open smoothly
    door.target.rotation.x = Math.abs(amount) * (Math.PI * 0.28);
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
  for (const w of wardrobes.values()) {
    if (w.frame !== null) cancelAnimationFrame(w.frame);
  }
  wardrobes.clear();
  clearWaterFixtures();
  clearAppliances();
}

export function registerWardrobeDoors(itemId: string, leftPivot: Group, rightPivot: Group) {
  wardrobes.set(itemId, { leftPivot, rightPivot, angle: 0, frame: null });
}

function applyWardrobeAngle(w: WardrobeBinding, angle: number) {
  w.angle = angle;
  // Left door swings outward to the left (-Y), right door swings outward to the right (+Y)
  w.leftPivot.rotation.y = -angle;
  w.rightPivot.rotation.y = angle;
}

export function setWardrobeDoorsOpen(itemId: string, open: boolean) {
  const w = wardrobes.get(itemId);
  if (!w) return;
  if (w.frame !== null) {
    cancelAnimationFrame(w.frame);
    w.frame = null;
  }
  applyWardrobeAngle(w, open ? WARDROBE_OPEN_ANGLE : 0);
}

export function animateWardrobeDoors(
  itemId: string,
  open: boolean,
  onFrame: () => void,
  durationMs = 580,
): Promise<void> {
  const w = wardrobes.get(itemId);
  if (!w) return Promise.resolve();
  if (w.frame !== null) {
    cancelAnimationFrame(w.frame);
    w.frame = null;
  }
  const from = w.angle;
  const to = open ? WARDROBE_OPEN_ANGLE : 0;
  if (durationMs <= 0 || Math.abs(to - from) < 0.001) {
    applyWardrobeAngle(w, to);
    onFrame();
    return Promise.resolve();
  }
  return new Promise(resolve => {
    const start = performance.now();
    const tick = (now: number) => {
      const t = MathUtils.smoothstep(now - start, 0, durationMs);
      applyWardrobeAngle(w, from + (to - from) * t);
      onFrame();
      if (t < 1) {
        w.frame = requestAnimationFrame(tick);
      } else {
        w.frame = null;
        resolve();
      }
    };
    w.frame = requestAnimationFrame(tick);
  });
}

export function registerDivisionDoor(
  key: string,
  kind: DoorBinding['kind'],
  target: Group,
  doorH: number,
  targetRight?: Group,
) {
  const goal = doorDirection(key);
  const binding: DoorBinding = { kind, target, targetRight, doorH, baseY: target.position.y, goal, frame: null };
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
