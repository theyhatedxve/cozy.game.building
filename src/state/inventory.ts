import { getHeldItemDef, type HeldItemId } from '../character/heldItem';
import { getCatalogItem, type CatalogId } from '../furniture/catalog';
import { PLOT_STAGES, type PlotStage } from './backyard';
import type { RoomItem } from './room';

export const INVENTORY_SLOTS = 6;
export const BACKPACK_SLOTS = 18;
export const TOTAL_INVENTORY_SLOTS = INVENTORY_SLOTS + BACKPACK_SLOTS;

export interface PlantInventorySlot {
  kind: 'plant';
  id: 'plant';
  label: string;
  count: number;
}

export interface FurnitureInventorySlot {
  kind: 'furniture';
  itemType: CatalogId;
  label: string;
  color: string;
  count: number;
  scale?: number;
  lampOn?: boolean;
  plantStage?: PlotStage;
  plantWatered?: boolean;
  photoId?: string | null;
}

export interface ConsumableInventorySlot {
  kind: 'consumable';
  itemId: HeldItemId;
  label: string;
  verb: 'drink' | 'eat' | 'wash';
  count: number;
}

export type InventorySlot = PlantInventorySlot | FurnitureInventorySlot | ConsumableInventorySlot;

export interface PlayerInventory {
  slots: (InventorySlot | null)[];
  selected: number;
}

const STORAGE_PREFIX = 'cozy-room:inventory:';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function emptyInventory(): PlayerInventory {
  return {
    slots: Array.from({ length: TOTAL_INVENTORY_SLOTS }, () => null),
    selected: 0,
  };
}

function parseSlot(raw: unknown): InventorySlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  if (
    (entry.kind === 'plant' || (!entry.kind && entry.id === 'plant')) &&
    typeof entry.label === 'string' &&
    Number.isInteger(entry.count) &&
    (entry.count as number) > 0
  ) {
    return { kind: 'plant', id: 'plant', label: entry.label, count: entry.count as number };
  }
  if (
    entry.kind === 'furniture' &&
    typeof entry.itemType === 'string' &&
    getCatalogItem(entry.itemType as CatalogId) &&
    typeof entry.label === 'string' &&
    typeof entry.color === 'string' &&
    HEX_COLOR.test(entry.color) &&
    Number.isInteger(entry.count) &&
    (entry.count as number) > 0
  ) {
    const slot: FurnitureInventorySlot = {
      kind: 'furniture',
      itemType: entry.itemType as CatalogId,
      label: entry.label,
      color: entry.color,
      count: entry.count as number,
    };
    if (typeof entry.scale === 'number' && Number.isFinite(entry.scale) && entry.scale >= 0.5 && entry.scale <= 2) {
      slot.scale = entry.scale;
    }
    if (typeof entry.lampOn === 'boolean') slot.lampOn = entry.lampOn;
    if (typeof entry.plantStage === 'string' && PLOT_STAGES.includes(entry.plantStage as PlotStage)) {
      slot.plantStage = entry.plantStage as PlotStage;
    }
    if (typeof entry.plantWatered === 'boolean') slot.plantWatered = entry.plantWatered;
    if (entry.photoId === null || typeof entry.photoId === 'string') slot.photoId = entry.photoId;
    return slot;
  }
  if (
    entry.kind === 'consumable' &&
    typeof entry.itemId === 'string' &&
    getHeldItemDef(entry.itemId) &&
    Number.isInteger(entry.count) &&
    (entry.count as number) > 0
  ) {
    const def = getHeldItemDef(entry.itemId)!;
    return {
      kind: 'consumable',
      itemId: def.id,
      label: def.label,
      verb: def.verb,
      count: entry.count as number,
    };
  }
  return null;
}

export function loadInventory(owner: string): PlayerInventory {
  if (!owner || typeof localStorage === 'undefined') return emptyInventory();
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + owner);
    if (!raw) return emptyInventory();
    const parsed = JSON.parse(raw) as Partial<PlayerInventory>;
    const slots: (InventorySlot | null)[] = Array.from({ length: TOTAL_INVENTORY_SLOTS }, (_, i) =>
      parseSlot(Array.isArray(parsed.slots) ? parsed.slots[i] : null),
    );
    const selected = Number.isInteger(parsed.selected) && parsed.selected! >= 0 && parsed.selected! < INVENTORY_SLOTS
      ? parsed.selected!
      : 0;
    return { slots, selected };
  } catch {
    return emptyInventory();
  }
}

export function saveInventory(owner: string, inv: PlayerInventory): void {
  if (!owner || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFIX + owner, JSON.stringify(inv));
  } catch {
    // Ignore storage quota errors
  }
}

export function addToInventory(
  inv: PlayerInventory,
  item: { id: 'plant'; label: string },
  amount = 1,
): PlayerInventory {
  const slots = inv.slots.map(s => (s ? { ...s } : null));
  const existingIdx = slots.findIndex(s => s?.kind === 'plant' && s.id === item.id);
  if (existingIdx >= 0 && slots[existingIdx]) {
    slots[existingIdx]!.count += amount;
    return { ...inv, slots };
  }
  const emptyIdx = slots.findIndex(s => s === null);
  if (emptyIdx >= 0) {
    slots[emptyIdx] = { kind: 'plant', id: item.id, label: item.label, count: amount };
  }
  return { ...inv, slots };
}

export function addConsumableToInventory(
  inv: PlayerInventory,
  itemId: HeldItemId,
  amount = 1,
): { inv: PlayerInventory; slotIndex: number } {
  const def = getHeldItemDef(itemId);
  if (!def) return { inv, slotIndex: -1 };
  const slots = inv.slots.map(s => (s ? { ...s } : null));
  const existingIdx = slots.findIndex(s => s?.kind === 'consumable' && s.itemId === itemId);
  if (existingIdx >= 0 && slots[existingIdx]) {
    slots[existingIdx]!.count += amount;
    const selected = existingIdx < INVENTORY_SLOTS ? existingIdx : inv.selected;
    return { inv: { ...inv, slots, selected }, slotIndex: existingIdx };
  }
  const emptyIdx = slots.findIndex(s => s === null);
  if (emptyIdx < 0) return { inv, slotIndex: -1 };
  slots[emptyIdx] = {
    kind: 'consumable',
    itemId: def.id,
    label: def.label,
    verb: def.verb,
    count: amount,
  };
  const selected = emptyIdx < INVENTORY_SLOTS ? emptyIdx : inv.selected;
  return { inv: { ...inv, slots, selected }, slotIndex: emptyIdx };
}

function sameFurnitureStack(a: FurnitureInventorySlot, b: Omit<FurnitureInventorySlot, 'count'>): boolean {
  return (
    a.itemType === b.itemType &&
    a.color.toLowerCase() === b.color.toLowerCase() &&
    (a.scale ?? 1) === (b.scale ?? 1) &&
    Boolean(a.lampOn) === Boolean(b.lampOn) &&
    (a.plantStage ?? 'empty') === (b.plantStage ?? 'empty') &&
    Boolean(a.plantWatered) === Boolean(b.plantWatered) &&
    (a.photoId ?? null) === (b.photoId ?? null)
  );
}

export function storeRoomItemInInventory(
  inv: PlayerInventory,
  item: RoomItem,
): { ok: boolean; inv: PlayerInventory; slotIndex?: number; reason?: string } {
  const def = getCatalogItem(item.type);
  if (!def) return { ok: false, inv, reason: 'Unknown item type.' };
  const entry: Omit<FurnitureInventorySlot, 'count'> = {
    kind: 'furniture',
    itemType: item.type,
    label: def.label,
    color: item.color,
    ...(item.scale !== undefined ? { scale: item.scale } : {}),
    ...(item.lampOn ? { lampOn: true } : {}),
    ...(item.plantStage && item.plantStage !== 'empty' ? { plantStage: item.plantStage } : {}),
    ...(item.plantWatered ? { plantWatered: true } : {}),
    ...(item.photoId ? { photoId: item.photoId } : {}),
  };

  const slots = inv.slots.map(s => (s ? { ...s } : null));
  const stackIdx = slots.findIndex(s => s?.kind === 'furniture' && sameFurnitureStack(s, entry));
  if (stackIdx >= 0 && slots[stackIdx]) {
    slots[stackIdx]!.count += 1;
    return { ok: true, inv: { ...inv, slots }, slotIndex: stackIdx };
  }

  const emptyIdx = slots.findIndex(s => s === null);
  if (emptyIdx < 0) {
    return { ok: false, inv, reason: 'Backpack storage is full.' };
  }
  slots[emptyIdx] = { ...entry, count: 1 };
  return { ok: true, inv: { ...inv, slots }, slotIndex: emptyIdx };
}

export function consumeInventorySlot(inv: PlayerInventory, index: number): PlayerInventory {
  if (index < 0 || index >= TOTAL_INVENTORY_SLOTS) return inv;
  const current = inv.slots[index];
  if (!current) return inv;
  const slots = inv.slots.map(s => (s ? { ...s } : null));
  if (current.count <= 1) slots[index] = null;
  else slots[index] = { ...current, count: current.count - 1 };
  return { ...inv, slots };
}

export function dropInventorySlot(inv: PlayerInventory, index: number, all = false): PlayerInventory {
  if (index < 0 || index >= TOTAL_INVENTORY_SLOTS) return inv;
  if (!inv.slots[index]) return inv;
  if (all) {
    const slots = inv.slots.map(s => (s ? { ...s } : null));
    slots[index] = null;
    return { ...inv, slots };
  }
  return consumeInventorySlot(inv, index);
}

export function moveSlotBetweenHotbarAndBackpack(inv: PlayerInventory, index: number): PlayerInventory {
  if (index < 0 || index >= TOTAL_INVENTORY_SLOTS || !inv.slots[index]) return inv;
  const slots = inv.slots.map(s => (s ? { ...s } : null));
  if (index < INVENTORY_SLOTS) {
    // Move from hotbar to first empty backpack slot
    const target = slots.findIndex((s, i) => i >= INVENTORY_SLOTS && s === null);
    if (target < 0) return inv;
    slots[target] = slots[index];
    slots[index] = null;
    return { ...inv, slots };
  }
  // Move from backpack to first empty hotbar slot, or swap with currently selected hotbar slot
  const emptyHotbar = slots.findIndex((s, i) => i < INVENTORY_SLOTS && s === null);
  const target = emptyHotbar >= 0 ? emptyHotbar : inv.selected;
  const prev = slots[target];
  slots[target] = slots[index];
  slots[index] = prev;
  return { ...inv, slots, selected: target };
}

export function selectInventorySlot(inv: PlayerInventory, index: number): PlayerInventory {
  if (index < 0 || index >= INVENTORY_SLOTS) return inv;
  return { ...inv, selected: index };
}

export function backpackUsedCount(inv: PlayerInventory): number {
  let count = 0;
  for (let i = INVENTORY_SLOTS; i < TOTAL_INVENTORY_SLOTS; i++) {
    if (inv.slots[i]) count++;
  }
  return count;
}
