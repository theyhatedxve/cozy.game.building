import { MathUtils, type Group } from 'three';

interface DrawerEntry {
  pivot: Group;
  baseZ: number;
  maxSlide: number;
  current: number; // 0..1
  target: number;  // 0 or 1
}

const drawers = new Map<string, Map<number, DrawerEntry>>();
const openStates = new Map<string, Set<number>>();
let animFrame: number | null = null;
let redrawCallback: (() => void) | null = null;

function ensureLoop() {
  if (animFrame !== null) return;
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;

    for (const itemMap of drawers.values()) {
      for (const entry of itemMap.values()) {
        const diff = entry.target - entry.current;
        if (Math.abs(diff) > 0.004) {
          moving = true;
          entry.current = MathUtils.clamp(entry.current + Math.sign(diff) * Math.min(Math.abs(diff), dt * 4.2), 0, 1);
          const eased = 1 - Math.pow(1 - entry.current, 3);
          entry.pivot.position.z = entry.baseZ + eased * entry.maxSlide;
        } else if (entry.current !== entry.target) {
          entry.current = entry.target;
          entry.pivot.position.z = entry.baseZ + entry.target * entry.maxSlide;
        }
      }
    }

    redrawCallback?.();
    if (moving) {
      animFrame = requestAnimationFrame(tick);
    } else {
      animFrame = null;
    }
  };
  animFrame = requestAnimationFrame(tick);
}

export function registerDrawer(itemId: string, index: number, pivot: Group, maxSlide = 0.24) {
  let itemMap = drawers.get(itemId);
  if (!itemMap) {
    itemMap = new Map();
    drawers.set(itemId, itemMap);
  }
  const open = openStates.get(itemId)?.has(index) ?? false;
  const baseZ = pivot.position.z;
  pivot.position.z = baseZ + (open ? maxSlide : 0);
  itemMap.set(index, {
    pivot,
    baseZ,
    maxSlide,
    current: open ? 1 : 0,
    target: open ? 1 : 0,
  });
}

export function getDrawerCount(itemId: string): number {
  return drawers.get(itemId)?.size ?? 0;
}

export function isDrawerOpen(itemId: string, index: number): boolean {
  return openStates.get(itemId)?.has(index) ?? false;
}

export function toggleDrawer(itemId: string, index: number, onFrame?: () => void): boolean {
  if (onFrame) redrawCallback = onFrame;
  let set = openStates.get(itemId);
  if (!set) {
    set = new Set();
    openStates.set(itemId, set);
  }
  const nextOpen = !set.has(index);
  if (nextOpen) set.add(index);
  else set.delete(index);

  const entry = drawers.get(itemId)?.get(index);
  if (entry) {
    entry.target = nextOpen ? 1 : 0;
    ensureLoop();
  }
  return nextOpen;
}

export function clearStorageDrawers() {
  if (animFrame !== null) {
    cancelAnimationFrame(animFrame);
    animFrame = null;
  }
  drawers.clear();
}

export const STORAGE_FURNITURE_TYPES = new Set<string>([
  'chest_drawers',
  'rolling_drawers',
  'kitchen_drawers',
  'nightstand',
  'metal_nightstand',
  'sideboard',
  'tall_cabinet',
  'kitchen_base',
  'kitchen_corner',
  'kitchen_pantry',
  'kitchen_upper',
  'display_case',
  'tv_stand',
]);

export function isStorageFurnitureType(type: string): boolean {
  return STORAGE_FURNITURE_TYPES.has(type);
}
