import { getCatalogItem, PALETTE } from '../furniture/catalog';
import type { Room, RoomItem } from '../state/room';

export interface ToolbarActions {
  onConfirmPreview(): void;
  onCancelPreview(): void;
  onNudge(dx: number, dzOrDy: number): void;
  onRotatePreview(stepDeg: number): void;
  onCycleSupport(): void;
  canCycleSupport(): boolean;
  onStartMove(item: RoomItem): void;
  onRotateSelected(item: RoomItem, stepDeg: number): void;
  onRecolorSelected(hex: string): void;
  onToggleLamp(item: RoomItem): void;
  onChoosePhoto(item: RoomItem): void;
  onDuplicate(item: RoomItem): void;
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
    itemBar.hidden = false;
    itemBar.append(makeBtn('Move', 'startMove', 'accent', () => actions.onStartMove(selected)));

    if (selected.support.kind !== 'wall') {
      itemBar.append(
        makeBtn('↻ 45°', 'selRot45', '', () => actions.onRotateSelected(selected, 45)),
        makeBtn('↻ 90°', 'selRot90', '', () => actions.onRotateSelected(selected, 90)),
      );
    }

    itemBar.append(makeBtn('Color', 'toggleColor', '', () => {
      colorTray.hidden = !colorTray.hidden;
      customColor.value = selected.color;
    }));

    if (def.isLamp) {
      const label = selected.lampOn ? 'Lamp: On' : 'Lamp: Off';
      itemBar.append(makeBtn(label, 'toggleLamp', '', () => actions.onToggleLamp(selected)));
    }

    if (def.isFrame) {
      itemBar.append(makeBtn('Choose photo', 'choosePhoto', '', () => actions.onChoosePhoto(selected)));
    }

    itemBar.append(
      makeBtn('Duplicate', 'duplicateItem', '', () => actions.onDuplicate(selected)),
      makeBtn('Delete', 'deleteItem', 'danger', () => actions.onDelete(selected)),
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
