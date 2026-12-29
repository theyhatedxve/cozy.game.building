import { getHeldItemDef } from '../character/heldItem';
import {
  BACKPACK_SLOTS, backpackUsedCount, INVENTORY_SLOTS, TOTAL_INVENTORY_SLOTS,
  type InventorySlot, type PlayerInventory,
} from '../state/inventory';
import { ITEM_ICONS, UI_ICONS } from './catalogIcons';
import { playSfx } from './sound';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const PLANT_ICON = `<svg ${S}><path d="M12 21v-8"/><path d="M12 13C12 8.5 8.5 5.5 4.5 5.5c0 4 3 7.5 7.5 7.5z"/><path d="M12 15c0-4 3-7 7-7 0 4-3 7-7 7z"/></svg>`;
const MORE_ICON = `<svg ${S}><circle cx="5" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="19" cy="12" r="1.7" fill="currentColor"/></svg>`;

export function slotIconSvg(slot: InventorySlot): string {
  if (slot.kind === 'plant') return PLANT_ICON;
  if (slot.kind === 'consumable') return getHeldItemDef(slot.itemId)?.iconSvg ?? PLANT_ICON;
  return ITEM_ICONS[slot.itemType] ?? PLANT_ICON;
}

export interface WalkInventoryCallbacks {
  onSelectHotbar(index: number): void;
  onPlaceFromSlot(index: number): void;
  onMoveSlot(index: number): void;
  onDropSlot(index: number): void;
}

export function createWalkInventory(callbacks: WalkInventoryCallbacks) {
  const bar = document.querySelector<HTMLElement>('#walkInventory')!;
  const hud = document.querySelector<HTMLElement>('#walkHud')!;
  const buttons: HTMLButtonElement[] = [];

  bar.addEventListener('pointerdown', e => e.stopPropagation());
  bar.addEventListener('click', e => e.stopPropagation());

  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-slot';
    btn.dataset.slotIndex = String(i);
    btn.setAttribute('aria-label', `Inventory slot ${i + 1}: Empty`);
    btn.setAttribute('aria-pressed', String(i === 0));
    btn.innerHTML = `<span class="inv-key">${i + 1}</span><span class="inv-icon"></span><span class="inv-count" hidden></span>`;
    btn.onclick = () => {
      playSfx('click');
      callbacks.onSelectHotbar(i);
    };
    buttons.push(btn);
    bar.append(btn);
  }

  // Three-dot Backpack Storage button next to the 6 hotbar slots
  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.id = 'openBackpack';
  moreBtn.className = 'inv-more';
  moreBtn.title = 'Backpack storage';
  moreBtn.setAttribute('aria-label', 'Backpack storage');
  moreBtn.innerHTML = `${MORE_ICON}<span class="inv-more-badge" hidden></span>`;
  bar.append(moreBtn);

  // Cozy pine-glass Backpack Storage dialog
  const dialog = document.createElement('dialog');
  dialog.id = 'backpackDialog';
  dialog.setAttribute('aria-label', 'Backpack storage');
  dialog.addEventListener('pointerdown', e => e.stopPropagation());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) {
      playSfx('click');
      dialog.close();
    }
  });
  hud.append(dialog);

  let lastInv: PlayerInventory | null = null;
  let inspectedIndex: number | null = null;

  function renderDialog() {
    if (!lastInv || !dialog.open) return;
    const inv = lastInv;
    const totalUsed = inv.slots.filter(Boolean).length;

    if (inspectedIndex === null || !inv.slots[inspectedIndex]) {
      const firstFilled = inv.slots.findIndex(Boolean);
      inspectedIndex = firstFilled >= 0 ? firstFilled : null;
    }

    const activeSlot = inspectedIndex !== null ? inv.slots[inspectedIndex] : null;
    const inHotbar = inspectedIndex !== null && inspectedIndex < INVENTORY_SLOTS;

    const renderGridButtons = (start: number, count: number) => {
      let html = '';
      for (let i = start; i < start + count; i++) {
        const s = inv.slots[i];
        const selected = inspectedIndex === i;
        const keyBadge = i < INVENTORY_SLOTS ? `<span class="bp-key">${i + 1}</span>` : '';
        const icon = s ? `<span class="bp-icon">${slotIconSvg(s)}</span>` : '';
        const cnt = s ? `<span class="bp-count">${s.count}</span>` : '';
        const label = s ? `${s.label} (${s.count})` : `Empty slot ${i + 1}`;
        html += `<button type="button" class="bp-slot${s ? ' has-item' : ''}" data-bp-index="${i}" aria-pressed="${selected}" aria-label="${label}" title="${label}">${keyBadge}${icon}${cnt}</button>`;
      }
      return html;
    };

    dialog.innerHTML = `
      <div class="bp-card">
        <header class="bp-head">
          <div>
            <span class="bp-eyebrow">STORAGE · ${totalUsed} / ${TOTAL_INVENTORY_SLOTS}</span>
            <h2>Backpack</h2>
          </div>
          <button type="button" class="bp-close" aria-label="Close backpack">${UI_ICONS.close}</button>
        </header>

        <div class="bp-section">
          <span class="bp-label">Hotbar (1–${INVENTORY_SLOTS})</span>
          <div class="bp-grid bp-grid-hotbar">${renderGridButtons(0, INVENTORY_SLOTS)}</div>
        </div>

        <div class="bp-section">
          <span class="bp-label">Backpack Storage (${BACKPACK_SLOTS} slots)</span>
          <div class="bp-grid">${renderGridButtons(INVENTORY_SLOTS, BACKPACK_SLOTS)}</div>
        </div>

        <div class="bp-inspector">
          ${activeSlot && inspectedIndex !== null ? `
            <div class="bp-item-meta">
              <span class="bp-item-icon">${slotIconSvg(activeSlot)}</span>
              <div class="bp-item-text">
                <strong>${activeSlot.label}</strong>
                <span>${activeSlot.kind === 'furniture' ? 'Stored item · Ready to place' : activeSlot.kind === 'consumable' ? `Fresh ${activeSlot.verb === 'drink' ? 'drink' : 'food'} · Click hotbar to hold/hide` : 'Harvested plant'} · Qty ${activeSlot.count}</span>
              </div>
            </div>
            <div class="bp-actions">
              ${activeSlot.kind === 'furniture' ? '<button type="button" id="bpPlaceBtn" class="bp-btn-primary">Place in front</button>' : ''}
              <button type="button" id="bpMoveBtn" class="bp-btn">${inHotbar ? 'Move to Backpack' : 'Move to Hotbar'}</button>
              <button type="button" id="bpDropBtn" class="bp-btn bp-btn-danger">Discard</button>
            </div>
          ` : `
            <p class="bp-empty">Your backpack is empty. Harvest plants or store placed items from your room to carry them here.</p>
          `}
        </div>
      </div>
    `;

    dialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
      playSfx('click');
      dialog.close();
    };

    dialog.querySelectorAll<HTMLButtonElement>('.bp-slot').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.bpIndex);
        if (!Number.isInteger(idx)) return;
        playSfx('click');
        inspectedIndex = idx;
        renderDialog();
      };
    });

    const placeBtn = dialog.querySelector<HTMLButtonElement>('#bpPlaceBtn');
    if (placeBtn && inspectedIndex !== null) {
      const targetIdx = inspectedIndex;
      placeBtn.onclick = () => {
        dialog.close();
        callbacks.onPlaceFromSlot(targetIdx);
      };
    }

    const moveBtn = dialog.querySelector<HTMLButtonElement>('#bpMoveBtn');
    if (moveBtn && inspectedIndex !== null) {
      const targetIdx = inspectedIndex;
      moveBtn.onclick = () => {
        playSfx('click');
        callbacks.onMoveSlot(targetIdx);
      };
    }

    const dropBtn = dialog.querySelector<HTMLButtonElement>('#bpDropBtn');
    if (dropBtn && inspectedIndex !== null) {
      const targetIdx = inspectedIndex;
      dropBtn.onclick = () => {
        playSfx('delete');
        callbacks.onDropSlot(targetIdx);
      };
    }
  }

  moreBtn.onclick = () => {
    playSfx('click');
    if (dialog.open) {
      dialog.close();
      return;
    }
    if (lastInv) {
      inspectedIndex = lastInv.slots[lastInv.selected] ? lastInv.selected : null;
    }
    dialog.showModal();
    renderDialog();
  };

  function render(inv: PlayerInventory) {
    lastInv = inv;
    for (let i = 0; i < INVENTORY_SLOTS; i++) {
      const btn = buttons[i];
      const item = inv.slots[i];
      const active = inv.selected === i;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('has-item', Boolean(item));

      const iconEl = btn.querySelector<HTMLElement>('.inv-icon')!;
      const countEl = btn.querySelector<HTMLElement>('.inv-count')!;

      if (item) {
        const svg = slotIconSvg(item);
        if (iconEl.innerHTML !== svg) iconEl.innerHTML = svg;
        countEl.textContent = String(item.count);
        countEl.hidden = false;
        btn.title = `${item.label} (${item.count})`;
        btn.setAttribute('aria-label', `Inventory slot ${i + 1}: ${item.label}, ${item.count}`);
      } else {
        if (iconEl.innerHTML !== '') iconEl.innerHTML = '';
        countEl.textContent = '';
        countEl.hidden = true;
        btn.title = `Slot ${i + 1}`;
        btn.setAttribute('aria-label', `Inventory slot ${i + 1}: Empty`);
      }
    }

    const extraCount = backpackUsedCount(inv);
    const badge = moreBtn.querySelector<HTMLElement>('.inv-more-badge')!;
    badge.hidden = extraCount === 0;
    badge.textContent = String(extraCount);

    if (dialog.open) renderDialog();
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  return { bar, render, closeDialog, isOpen: () => dialog.open };
}
