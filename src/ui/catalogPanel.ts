import {
  catalog, CATEGORIES, getCatalogItem,
  type CatalogId, type Category,
} from '../furniture/catalog';
import type { Room } from '../state/room';

export function createCatalogPanel(callbacks: {
  onPickCatalog(type: CatalogId): void;
  onSelectRoomItem(itemId: string | null): void;
}) {
  const openBtn = document.querySelector<HTMLButtonElement>('#openCatalog')!;
  const panel = document.querySelector<HTMLElement>('#catalogPanel')!;
  const tabsEl = document.querySelector<HTMLElement>('#catTabs')!;
  const itemsEl = document.querySelector<HTMLElement>('#catItems')!;
  const itemSelect = document.querySelector<HTMLSelectElement>('#itemSelect')!;

  let activeCategory: Category = 'seating';

  function renderCatalog() {
    tabsEl.replaceChildren();
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      const active = cat.id === activeCategory;
      btn.className = active ? 'primary' : '';
      btn.setAttribute('aria-selected', String(active));
      btn.textContent = cat.label;
      btn.onclick = () => {
        activeCategory = cat.id;
        renderCatalog();
      };
      tabsEl.append(btn);
    }

    itemsEl.replaceChildren();
    for (const entry of Object.values(catalog)) {
      if (entry.category !== activeCategory) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.catalog = entry.id;
      btn.textContent = entry.label;
      btn.onclick = () => callbacks.onPickCatalog(entry.id);
      itemsEl.append(btn);
    }
  }

  function updateRoomItems(room: Room | null, selectedId: string | null) {
    itemSelect.replaceChildren(new Option(`Room items (${room?.items.length ?? 0})`, ''));
    if (!room) return;
    room.items.forEach((it, index) => {
      const label = getCatalogItem(it.type)?.label ?? it.type;
      const opt = new Option(`${index + 1}. ${label}`, it.id);
      if (it.id === selectedId) opt.selected = true;
      itemSelect.add(opt);
    });
  }

  itemSelect.onchange = () => {
    callbacks.onSelectRoomItem(itemSelect.value || null);
  };

  openBtn.onclick = () => {
    panel.hidden = !panel.hidden;
    openBtn.setAttribute('aria-expanded', String(!panel.hidden));
  };

  renderCatalog();

  return {
    isOpen: () => !panel.hidden,
    close() {
      panel.hidden = true;
      openBtn.setAttribute('aria-expanded', 'false');
    },
    updateRoomItems,
  };
}
