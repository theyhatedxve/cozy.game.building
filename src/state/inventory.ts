export const INVENTORY_SLOTS = 6;

export type InventoryItemId = 'plant';

export interface InventorySlot {
  id: InventoryItemId;
  label: string;
  count: number;
}

export interface PlayerInventory {
  slots: (InventorySlot | null)[];
  selected: number;
}

const STORAGE_PREFIX = 'cozy-room:inventory:';

export function emptyInventory(): PlayerInventory {
  return {
    slots: Array.from({ length: INVENTORY_SLOTS }, () => null),
    selected: 0,
  };
}

export function loadInventory(owner: string): PlayerInventory {
  if (!owner || typeof localStorage === 'undefined') return emptyInventory();
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + owner);
    if (!raw) return emptyInventory();
    const parsed = JSON.parse(raw) as Partial<PlayerInventory>;
    const slots: (InventorySlot | null)[] = Array.from({ length: INVENTORY_SLOTS }, (_, i) => {
      const entry = Array.isArray(parsed.slots) ? parsed.slots[i] : null;
      if (
        entry &&
        typeof entry === 'object' &&
        entry.id === 'plant' &&
        typeof entry.label === 'string' &&
        Number.isInteger(entry.count) &&
        entry.count > 0
      ) {
        return { id: entry.id, label: entry.label, count: entry.count };
      }
      return null;
    });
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
  item: { id: InventoryItemId; label: string },
  amount = 1,
): PlayerInventory {
  const slots = inv.slots.map(s => (s ? { ...s } : null));
  const existingIdx = slots.findIndex(s => s?.id === item.id);
  if (existingIdx >= 0 && slots[existingIdx]) {
    slots[existingIdx]!.count += amount;
    return { ...inv, slots };
  }
  const emptyIdx = slots.findIndex(s => s === null);
  if (emptyIdx >= 0) {
    slots[emptyIdx] = { id: item.id, label: item.label, count: amount };
  }
  return { ...inv, slots };
}

export function selectInventorySlot(inv: PlayerInventory, index: number): PlayerInventory {
  if (index < 0 || index >= INVENTORY_SLOTS) return inv;
  return { ...inv, selected: index };
}
