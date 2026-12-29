import { getCatalogItem, PALETTE } from '../furniture/catalog';
import { loadPreferences } from '../state/preferences';
import type { Room, RoomItem } from '../state/room';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const BAR_ICONS = {
  move: `<svg ${S}><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>`,
  minus: `<svg ${S}><path d="M5 12h14"/></svg>`,
  plus: `<svg ${S}><path d="M12 5v14M5 12h14"/></svg>`,
  rotate: `<svg ${S}><path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.8 1 6.4 2.6L21 8"/><path d="M21 3v5h-5"/></svg>`,
  rotate90: `<svg ${S}><path d="M12 3v18"/><path d="M3 12h18"/><path d="m17 7 4 4-4 4"/></svg>`,
  duplicate: `<svg ${S}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  color: `<svg ${S}><path d="M12 22a10 10 0 1 1 10-10c0 2.5-2 4-4.5 4h-1.8a1.7 1.7 0 0 0-1.2 2.9c.3.3.5.7.5 1.2 0 1.1-.9 1.9-2 1.9z"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="11" cy="7" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/></svg>`,
  hide: `<svg ${S}><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  show: `<svg ${S}><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
  lock: `<svg ${S}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  unlock: `<svg ${S}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>`,
  lamp: `<svg ${S}><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>`,
  photo: `<svg ${S}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
  pack: `<svg ${S}><path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9z"/><path d="M9 6V5a3 3 0 0 1 6 0v1"/><path d="M9 13h6"/><path d="M12 10v6"/></svg>`,
  del: `<svg ${S}><path d="M18 6 6 18M6 6l12 12"/></svg>`,
};

export interface ToolbarActions {
  onConfirmPreview(): void;
  onCancelPreview(): void;
  onNudge(dx: number, dzOrDy: number): void;
  onRotatePreview(stepDeg: number): void;
  onCycleSupport(): void;
  canCycleSupport(): boolean;
  onStartMove(item: RoomItem): void;
  onRotateSelected(item: RoomItem, stepDeg: number): void;
  onResizeSelected(item: RoomItem, delta: number): void;
  onRecolorSelected(hex: string): void;
  onConnectSwitch(item: RoomItem): void;
  onChoosePhoto(item: RoomItem): void;
  onToggleHide(item: RoomItem): void;
  onToggleLock(item: RoomItem): void;
  onDuplicate(item: RoomItem): void;
  onStoreInInventory(item: RoomItem): void;
  onDelete(item: RoomItem): void;
}

function makeBtn(label: string, id: string, cls: string, onClick: () => void, aria?: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  if (cls) button.className = cls;
  button.textContent = label;
  if (aria) button.setAttribute('aria-label', aria);
  button.onclick = onClick;
  return button;
}

function makeIconBtn(
  id: string,
  iconSvg: string,
  label: string,
  onClick: () => void,
  extra?: { cls?: string; divider?: boolean; disabled?: boolean; pressed?: boolean; textContent?: string },
) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = id;
  btn.className = `item-icon-btn${extra?.cls ? ` ${extra.cls}` : ''}`;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  if (extra?.divider) btn.dataset.divider = 'true';
  if (extra?.pressed !== undefined) btn.setAttribute('aria-pressed', String(extra.pressed));
  if (extra?.disabled) btn.disabled = true;
  if (extra?.textContent !== undefined) {
    btn.textContent = extra.textContent;
    btn.dataset.lampOn = String(extra.textContent === 'Lamp: On');
  } else {
    btn.innerHTML = iconSvg;
  }
  btn.onclick = onClick;
  return btn;
}

export function createItemToolbar(actions: ToolbarActions) {
  const itemBar = document.querySelector<HTMLElement>('#itemBar')!;
  const colorTray = document.querySelector<HTMLElement>('#colorTray')!;
  const paletteRow = document.querySelector<HTMLElement>('#paletteSwatches')!;
  const customColor = document.querySelector<HTMLInputElement>('#customItemColor')!;

  for (const swatch of PALETTE) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'colorDotBtn';
    btn.style.background = swatch.hex;
    btn.setAttribute('aria-label', `Color ${swatch.label}`);
    btn.onclick = () => {
      colorTray.hidden = true;
      actions.onRecolorSelected(swatch.hex);
    };
    paletteRow.append(btn);
  }

  customColor.onchange = () => {
    colorTray.hidden = true;
    actions.onRecolorSelected(customColor.value);
  };

  function hideAll() {
    itemBar.hidden = true;
    colorTray.hidden = true;
  }

  function render(
    room: Room | null,
    selectedId: string | null,
    previewItem: RoomItem | null,
    previewValid: boolean,
  ) {
    itemBar.replaceChildren();
    if (!room) {
      hideAll();
      return;
    }

    if (previewItem) {
      colorTray.hidden = true;
      itemBar.hidden = false;
      itemBar.dataset.mode = 'preview';
      const confirm = makeBtn('✓ Confirm', 'confirmPlace', 'primary', actions.onConfirmPreview);
      confirm.disabled = !previewValid;
      itemBar.append(
        confirm,
        makeBtn('✕ Cancel', 'cancelPlace', '', actions.onCancelPreview),
        makeBtn('←', 'nudgeLeft', '', () => actions.onNudge(-1, 0), 'Move left'),
        makeBtn('→', 'nudgeRight', '', () => actions.onNudge(1, 0), 'Move right'),
        makeBtn('↑', 'nudgeUp', '', () => actions.onNudge(0, -1), 'Move up or back'),
        makeBtn('↓', 'nudgeDown', '', () => actions.onNudge(0, 1), 'Move down or forward'),
      );
      if (previewItem.support.kind !== 'wall') {
        itemBar.append(
          makeBtn('↻ 45°', 'rot45', '', () => actions.onRotatePreview(45)),
          makeBtn('↻ 90°', 'rot90', '', () => actions.onRotatePreview(90)),
        );
      }
      if (actions.canCycleSupport()) {
        itemBar.append(makeBtn('⇄ Surface', 'cycleSupport', '', actions.onCycleSupport));
      }
      return;
    }

    const selected = room.items.find(i => i.id === selectedId);
    if (!selected) {
      hideAll();
      return;
    }

    const def = getCatalogItem(selected.type)!;
    const locked = Boolean(selected.locked);
    const scale = selected.scale ?? 1;

    itemBar.hidden = false;
    itemBar.dataset.mode = 'selected';

    // Group 1: Move
    itemBar.append(
      makeIconBtn('startMove', BAR_ICONS.move, 'Move item', () => actions.onStartMove(selected), { disabled: locked }),
    );

    // Group 2: Scale − / + | Rotate | Duplicate
    itemBar.append(
      makeIconBtn('scaleDown', BAR_ICONS.minus, 'Make smaller', () => actions.onResizeSelected(selected, -0.1), {
        divider: true,
        disabled: locked || scale <= 0.501,
      }),
      makeIconBtn('scaleUp', BAR_ICONS.plus, 'Make larger', () => actions.onResizeSelected(selected, 0.1), {
        disabled: locked || scale >= 1.999,
      }),
    );

    if (selected.support.kind !== 'wall') {
      itemBar.append(
        makeIconBtn('selRot45', BAR_ICONS.rotate, 'Rotate 45°', () => actions.onRotateSelected(selected, 45), { disabled: locked }),
        makeIconBtn('selRot90', BAR_ICONS.rotate90, 'Rotate 90°', () => actions.onRotateSelected(selected, 90), { disabled: locked }),
      );
    }

    itemBar.append(
      makeIconBtn('duplicateItem', BAR_ICONS.duplicate, 'Duplicate item', () => actions.onDuplicate(selected)),
    );

    // Group 3: Color (+ optional Lamp / Photo)
    itemBar.append(
      makeIconBtn('toggleColor', BAR_ICONS.color, 'Color', () => {
        customColor.value = selected.color;
        if (loadPreferences().colorPicker === 'custom') {
          colorTray.hidden = true;
          customColor.click();
        } else {
          colorTray.hidden = !colorTray.hidden;
        }
      }, { divider: true, disabled: locked }),
    );

    if (selected.type === 'light_switch') {
      const validIds = (selected.linkedLightIds ?? []).filter(id => room.items.some(i => i.id === id && getCatalogItem(i.type)?.isLamp));
      const label = validIds.length > 0 ? `Lights: ${validIds.length}` : 'Lights: All';
      itemBar.append(
        makeIconBtn('connectSwitch', BAR_ICONS.lamp, 'Choose which lights this switch controls', () => actions.onConnectSwitch(selected), {
          cls: 'item-lamp-btn',
          textContent: label,
        }),
      );
    }

    if (def.isFrame) {
      itemBar.append(
        makeIconBtn('choosePhoto', BAR_ICONS.photo, 'Choose photo', () => actions.onChoosePhoto(selected)),
      );
    }

    // Group 4: Hide | Lock
    itemBar.append(
      makeIconBtn(
        'toggleHideItem',
        selected.hidden ? BAR_ICONS.show : BAR_ICONS.hide,
        selected.hidden ? 'Show item' : 'Hide item',
        () => actions.onToggleHide(selected),
        { divider: true, pressed: Boolean(selected.hidden) },
      ),
      makeIconBtn(
        'toggleLockItem',
        locked ? BAR_ICONS.lock : BAR_ICONS.unlock,
        locked ? 'Unlock item' : 'Lock item',
        () => actions.onToggleLock(selected),
        { pressed: locked },
      ),
    );

    // Group 5: Put in Inventory | Delete (×)
    itemBar.append(
      makeIconBtn('storeItem', BAR_ICONS.pack, 'Put in inventory', () => actions.onStoreInInventory(selected), {
        divider: true,
        disabled: locked,
      }),
      makeIconBtn('deleteItem', BAR_ICONS.del, 'Delete item', () => actions.onDelete(selected), {
        cls: 'item-del-btn',
        disabled: locked,
      }),
    );
  }

  return {
    render,
    hideColors() {
      colorTray.hidden = true;
    },
    hideAll,
  };
}
