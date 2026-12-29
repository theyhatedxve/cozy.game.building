import { INVENTORY_SLOTS, type InventoryItemId, type PlayerInventory } from '../state/inventory';
import { playSfx } from './sound';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const ITEM_ICONS: Record<InventoryItemId, string> = {
  plant: `<svg ${S}><path d="M12 21v-8"/><path d="M12 13C12 8.5 8.5 5.5 4.5 5.5c0 4 3 7.5 7.5 7.5z"/><path d="M12 15c0-4 3-7 7-7 0 4-3 7-7 7z"/></svg>`,
};

export function createWalkInventory(onSelect: (index: number) => void) {
  const bar = document.querySelector<HTMLElement>('#walkInventory')!;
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
      onSelect(i);
    };
    buttons.push(btn);
    bar.append(btn);
  }

  function render(inv: PlayerInventory) {
    for (let i = 0; i < INVENTORY_SLOTS; i++) {
      const btn = buttons[i];
      const item = inv.slots[i];
      const active = inv.selected === i;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('has-item', Boolean(item));

      const iconEl = btn.querySelector<HTMLElement>('.inv-icon')!;
      const countEl = btn.querySelector<HTMLElement>('.inv-count')!;

      if (item) {
        const svg = ITEM_ICONS[item.id];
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
  }

  return { bar, render };
}
