import {
  catalog, CATEGORIES, getCatalogItem,
  type CatalogId, type Category,
} from '../furniture/catalog';
import { CATALOG_GROUPS } from '../furniture/catalogGroups';
import type { Room } from '../state/room';
import { CATEGORY_ICONS, ITEM_ICONS, UI_ICONS } from './catalogIcons';

export function createCatalogPanel(callbacks: {
  onPickCatalog(type: CatalogId): void;
  onSelectRoomItem(itemId: string | null): void;
}) {
  const openBtn = document.querySelector<HTMLButtonElement>('#openCatalog')!;
  const panel = document.querySelector<HTMLElement>('#catalogPanel')!;
  const tabsEl = document.querySelector<HTMLElement>('#catTabs')!;
  const itemsEl = document.querySelector<HTMLElement>('#catItems')!;
  const itemSelect = document.querySelector<HTMLSelectElement>('#itemSelect')!;

  // Insert a sleek compact search input into the panel (hidden until search icon is clicked).
  const searchWrap = document.createElement('div');
  searchWrap.className = 'cat-search-bar';
  searchWrap.hidden = true;

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.id = 'catalogSearch';
  searchInput.placeholder = 'Search items…';
  searchInput.setAttribute('aria-label', 'Search catalog items');
  searchInput.autocomplete = 'off';

  const clearSearch = document.createElement('button');
  clearSearch.type = 'button';
  clearSearch.className = 'cat-search-clear';
  clearSearch.setAttribute('aria-label', 'Close search');
  clearSearch.innerHTML = UI_ICONS.close;

  searchWrap.append(searchInput, clearSearch);
  panel.insertBefore(searchWrap, itemsEl);

  let viewMode: 'categories' | 'items' = 'categories';
  let activeCategory: Category = 'seating';
  let query = '';

  function renderTabs() {
    tabsEl.replaceChildren();

    // Top row: Search icon sticker tile
    const searchTile = document.createElement('button');
    searchTile.type = 'button';
    searchTile.className = 'cat-sticker cat-util-tile';
    searchTile.title = 'Search items';
    searchTile.setAttribute('aria-label', 'Search items');
    searchTile.setAttribute('aria-expanded', String(!searchWrap.hidden));
    searchTile.innerHTML = `${UI_ICONS.search}<span>Search</span>`;
    searchTile.onclick = () => {
      const opening = searchWrap.hidden;
      searchWrap.hidden = !opening;
      searchTile.setAttribute('aria-expanded', String(opening));
      if (opening) {
        viewMode = 'items';
        panel.dataset.mode = 'search';
        renderItems();
        requestAnimationFrame(() => searchInput.focus());
      } else {
        query = '';
        searchInput.value = '';
        viewMode = 'categories';
        panel.dataset.mode = 'categories';
        renderCatalog();
      }
    };
    tabsEl.append(searchTile);

    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      const active = viewMode === 'items' && cat.id === activeCategory && !query;
      btn.className = `cat-sticker${active ? ' primary' : ''}`;
      btn.setAttribute('aria-selected', String(cat.id === activeCategory));
      btn.setAttribute('aria-label', cat.label);
      btn.title = cat.label;
      const shortLabel = cat.label.split(' ')[0];
      btn.innerHTML = `${CATEGORY_ICONS[cat.id]}<span>${shortLabel}</span>`;
      btn.onclick = () => {
        activeCategory = cat.id;
        query = '';
        searchInput.value = '';
        searchWrap.hidden = true;
        viewMode = 'items';
        panel.dataset.mode = 'items';
        renderCatalog();
      };
      tabsEl.append(btn);
    }
  }

  function renderItems() {
    itemsEl.replaceChildren();

    const q = query.trim().toLowerCase();
    const makeItemBtn = (entry: (typeof catalog)[CatalogId]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.catalog = entry.id;
      btn.className = 'cat-sticker cat-item-tile';
      btn.title = entry.label;
      btn.setAttribute('aria-label', entry.label);
      btn.innerHTML = `${ITEM_ICONS[entry.id]}<span>${entry.label}</span>`;
      btn.onclick = () => callbacks.onPickCatalog(entry.id);
      return btn;
    };

    if (q) {
      const entries = Object.values(catalog).filter(entry =>
        entry.label.toLowerCase().includes(q) || entry.category.toLowerCase().includes(q),
      );
      if (entries.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'cat-empty';
        empty.textContent = 'No matching items';
        itemsEl.append(empty);
        return;
      }
      for (const entry of entries) itemsEl.append(makeItemBtn(entry));
      return;
    }

    // Category view: Back button + active category header + clean sub-group sections
    const backTile = document.createElement('button');
    backTile.type = 'button';
    backTile.className = 'cat-sticker cat-back-tile';
    backTile.title = 'Back to categories';
    backTile.setAttribute('aria-label', 'Back to categories');
    backTile.innerHTML = UI_ICONS.back;
    backTile.onclick = () => {
      viewMode = 'categories';
      searchWrap.hidden = true;
      query = '';
      searchInput.value = '';
      panel.dataset.mode = 'categories';
      renderCatalog();
    };
    itemsEl.append(backTile);

    const catInfo = CATEGORIES.find(c => c.id === activeCategory);
    if (catInfo) {
      const catHead = document.createElement('div');
      catHead.className = 'cat-active-head';
      catHead.textContent = catInfo.label;
      itemsEl.append(catHead);
    }

    const groups = CATALOG_GROUPS[activeCategory] ?? [];
    const seen = new Set<string>();
    for (const group of groups) {
      const validEntries = group.items
        .map(id => catalog[id])
        .filter((e): e is (typeof catalog)[CatalogId] => Boolean(e && e.category === activeCategory));
      if (!validEntries.length) continue;
      const heading = document.createElement('div');
      heading.className = 'cat-group-label';
      heading.textContent = group.label;
      itemsEl.append(heading);
      for (const entry of validEntries) {
        seen.add(entry.id);
        itemsEl.append(makeItemBtn(entry));
      }
    }

    // Fallback for any item in this category not listed in CATALOG_GROUPS
    const extras = Object.values(catalog).filter(e => e.category === activeCategory && !seen.has(e.id));
    if (extras.length) {
      const heading = document.createElement('div');
      heading.className = 'cat-group-label';
      heading.textContent = 'More';
      itemsEl.append(heading);
      for (const entry of extras) itemsEl.append(makeItemBtn(entry));
    }
  }

  function renderCatalog() {
    panel.dataset.mode = searchWrap.hidden ? viewMode : 'search';
    renderTabs();
    renderItems();
  }

  searchInput.oninput = () => {
    query = searchInput.value;
    if (query.trim()) {
      viewMode = 'items';
      panel.dataset.mode = 'search';
    }
    renderItems();
  };

  clearSearch.onclick = () => {
    query = '';
    searchInput.value = '';
    searchWrap.hidden = true;
    viewMode = 'categories';
    renderCatalog();
  };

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
    panel.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    renderCatalog();
  };

  renderCatalog();

  return {
    isOpen: () => viewMode === 'items' || !searchWrap.hidden,
    close() {
      // Return to category preview rail instead of hiding the middle-left dock
      query = '';
      searchInput.value = '';
      searchWrap.hidden = true;
      viewMode = 'categories';
      renderCatalog();
    },
    updateRoomItems,
  };
}
