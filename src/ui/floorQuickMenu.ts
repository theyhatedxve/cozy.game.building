import { activeUpperLayout } from '../state/roomFloors';
import {
  cellsFromRect, sameFloorShape, SHAPE_PRESETS,
  type ShapePreset,
} from '../state/floorShape';
import {
  applyDoorStyleToDivisions, cycleDivision, DIVISION_DOOR_STYLES, DIVISION_GRID,
  DIVISION_PRESETS, divisionKey, sameDivisions, type DivisionDoorStyle,
} from '../state/roomDivisions';
import { floors, sizes, type Room } from '../state/room';
import { FLOOR_PATTERN_ICONS, UI_ICONS } from './catalogIcons';
import { playSfx } from './sound';

type FloorPanelMode = 'type' | 'color' | 'size' | 'divisions';

const FLOOR_SWATCHES = [
  '#e8dfd1', '#d8a36c', '#c99363', '#a6744c', '#7d5438', '#523828',
  '#d8c3a5', '#c8b8a6', '#a8b5a2', '#7d9e89', '#587564', '#3f5448',
  '#d9e2ec', '#9bb1c4', '#6d8399', '#e5b8a1', '#cf846a', '#a85a47',
  '#e3cfa6', '#d6b267', '#b38b47', '#c4b8c7', '#8e8294', '#4e4b52',
];

const SIZE_PRESETS: readonly { label: string; w: number; d: number }[] = [
  { label: 'Compact', w: 6, d: 6 },
  { label: 'Cozy', w: 8, d: 6 },
  { label: 'Studio', w: 10, d: 8 },
  { label: 'Spacious', w: 14, d: 12 },
  { label: 'Hall', w: 18, d: 14 },
  { label: 'Grand', w: 24, d: 18 },
];

function presetSvg(preset: ShapePreset): string {
  const cells = preset.cells ?? cellsFromRect(8, 6);
  const rects = cells.map(k => {
    const [c, r] = k.split(',').map(Number);
    return `<rect x="${2 + c * 4.5}" y="${2 + r * 4.5}" width="4.1" height="4.1" rx="0.6" fill="currentColor"/>`;
  }).join('');
  return `<svg viewBox="0 0 32 32" aria-hidden="true">${rects}</svg>`;
}

export function createFloorQuickMenu(options: {
  getRoom(): Room | null;
  isBlocked(): boolean;
  onApply(patch: Partial<Pick<Room, 'floorTexture' | 'floorColor' | 'size' | 'customSize' | 'floorShape' | 'divisions'>>, label: string): string | undefined;
}) {
  const host = document.querySelector<HTMLElement>('#editor')!;

  const menu = document.createElement('div');
  menu.id = 'floorQuickMenu';
  menu.setAttribute('role', 'toolbar');
  menu.setAttribute('aria-label', 'Floor options');
  menu.hidden = true;

  const picker = document.createElement('aside');
  picker.id = 'floorPicker';
  picker.setAttribute('aria-label', 'Floor customization');
  picker.hidden = true;

  host.append(menu, picker);
  picker.addEventListener('pointerdown', e => e.stopPropagation());
  picker.addEventListener('click', e => e.stopPropagation());
  menu.addEventListener('pointerdown', e => e.stopPropagation());

  let activeMode: FloorPanelMode | null = null;
  let activeDoorStyle: DivisionDoorStyle = 'wood';
  let lastError = '';

  function makeIconBtn(mode: FloorPanelMode, label: string, svg: string) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.floorAction = mode;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(activeMode === mode));
    btn.innerHTML = svg;
    btn.onclick = event => {
      event.stopPropagation();
      playSfx('click');
      if (activeMode === mode && !picker.hidden) {
        activeMode = null;
        picker.hidden = true;
      } else {
        activeMode = mode;
        renderPicker();
      }
      syncMenuActive();
    };
    return btn;
  }

  function syncMenuActive() {
    menu.querySelectorAll<HTMLButtonElement>('button[data-floor-action]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.floorAction === activeMode));
    });
  }

  function renderMenuButtons() {
    menu.replaceChildren(
      makeIconBtn('type', 'Floor type', UI_ICONS.floorType),
      makeIconBtn('color', 'Floor color', UI_ICONS.floorColor),
      makeIconBtn('size', 'Room size & shape', UI_ICONS.roomSize),
      makeIconBtn('divisions', 'Room divisions', UI_ICONS.roomDivisions),
    );
  }

  function renderPicker() {
    const room = options.getRoom();
    if (!room || !activeMode) {
      picker.hidden = true;
      return;
    }
    picker.hidden = false;
    picker.replaceChildren();

    const head = document.createElement('div');
    head.className = 'fp-head';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fp-close';
    closeBtn.setAttribute('aria-label', 'Close floor panel');
    closeBtn.innerHTML = UI_ICONS.close;
    closeBtn.onclick = () => close();

    const title = document.createElement('span');
    title.className = 'fp-title';
    title.textContent = activeMode === 'type'
      ? 'Floor type'
      : activeMode === 'color'
        ? 'Floor color'
        : activeMode === 'divisions'
          ? (activeUpperLayout(room) ? 'Floor 2 divisions' : 'Floor 1 divisions')
          : 'Size & shape';

    head.append(closeBtn, title);
    picker.append(head);

    if (activeMode === 'type') {
      const grid = document.createElement('div');
      grid.className = 'fp-pattern-grid';
      for (const tex of floors) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-sticker';
        btn.setAttribute('aria-pressed', String(room.floorTexture === tex));
        btn.title = tex;
        btn.innerHTML = `${FLOOR_PATTERN_ICONS[tex]}<span>${tex}</span>`;
        btn.onclick = () => {
          playSfx('click');
          options.onApply({ floorTexture: tex }, 'Change floor type');
          renderPicker();
        };
        grid.append(btn);
      }
      picker.append(grid);
      return;
    }

    if (activeMode === 'color') {
      const customWrap = document.createElement('label');
      customWrap.className = 'fp-custom-color';
      const customLabel = document.createElement('span');
      customLabel.textContent = 'Custom';
      const input = document.createElement('input');
      input.type = 'color';
      input.value = room.floorColor;
      input.setAttribute('aria-label', 'Custom floor color');
      input.onchange = () => {
        playSfx('click');
        options.onApply({ floorColor: input.value }, 'Change floor color');
        renderPicker();
      };
      customWrap.append(input, customLabel);
      picker.append(customWrap);

      const grid = document.createElement('div');
      grid.className = 'fp-color-grid';
      for (const hex of FLOOR_SWATCHES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-swatch';
        btn.style.background = hex;
        btn.setAttribute('aria-label', `Floor color ${hex}`);
        btn.setAttribute('aria-pressed', String(room.floorColor.toLowerCase() === hex.toLowerCase()));
        btn.onclick = () => {
          playSfx('click');
          options.onApply({ floorColor: hex }, 'Change floor color');
          renderPicker();
        };
        grid.append(btn);
      }
      picker.append(grid);
      return;
    }

    if (activeMode === 'divisions') {
      const hint = document.createElement('p');
      hint.className = 'fp-div-hint';
      hint.innerHTML = 'Tap lines to add built-in walls:<br><strong>Wall</strong> → <strong>Doorway</strong> → <strong>Open</strong>';
      picker.append(hint);

      const divMap = new Map((room.divisions ?? []).map(d => [divisionKey(d), d.style]));
      const plan = document.createElement('div');
      plan.className = 'fp-div-plan';
      plan.setAttribute('role', 'group');
      plan.setAttribute('aria-label', 'Room interior wall divisions');

      const zones = document.createElement('div');
      zones.className = 'fp-div-zones';
      for (let i = 0; i < DIVISION_GRID * DIVISION_GRID; i++) {
        const z = document.createElement('span');
        z.className = 'fp-div-zone';
        zones.append(z);
      }
      plan.append(zones);

      for (let col = 1; col < DIVISION_GRID; col++) {
        for (let row = 0; row < DIVISION_GRID; row++) {
          const style = divMap.get(divisionKey({ axis: 'v', col, row })) ?? 'none';
          const seg = document.createElement('button');
          seg.type = 'button';
          seg.className = 'fp-div-edge fp-div-v';
          seg.dataset.state = style;
          seg.style.left = `${(col / DIVISION_GRID) * 100}%`;
          seg.style.top = `${(row / DIVISION_GRID) * 100}%`;
          seg.style.height = `${100 / DIVISION_GRID}%`;
          seg.setAttribute('aria-label', `Vertical wall col ${col} row ${row + 1}: ${style}`);
          seg.onclick = () => {
            const live = options.getRoom();
            if (!live) return;
            playSfx('click');
            const next = cycleDivision(live.divisions, 'v', col, row, activeDoorStyle);
            options.onApply({ divisions: next.length ? next : undefined }, 'Update room divisions');
            renderPicker();
          };
          plan.append(seg);
        }
      }

      for (let row = 1; row < DIVISION_GRID; row++) {
        for (let col = 0; col < DIVISION_GRID; col++) {
          const style = divMap.get(divisionKey({ axis: 'h', col, row })) ?? 'none';
          const seg = document.createElement('button');
          seg.type = 'button';
          seg.className = 'fp-div-edge fp-div-h';
          seg.dataset.state = style;
          seg.style.top = `${(row / DIVISION_GRID) * 100}%`;
          seg.style.left = `${(col / DIVISION_GRID) * 100}%`;
          seg.style.width = `${100 / DIVISION_GRID}%`;
          seg.setAttribute('aria-label', `Horizontal wall row ${row} col ${col + 1}: ${style}`);
          seg.onclick = () => {
            const live = options.getRoom();
            if (!live) return;
            playSfx('click');
            const next = cycleDivision(live.divisions, 'h', col, row, activeDoorStyle);
            options.onApply({ divisions: next.length ? next : undefined }, 'Update room divisions');
            renderPicker();
          };
          plan.append(seg);
        }
      }

      picker.append(plan);

      const legend = document.createElement('div');
      legend.className = 'fp-div-legend';
      legend.innerHTML = '<span><i class="wall"></i>Wall</span><span><i class="doorway"></i>Door</span>';
      picker.append(legend);

      // Door style selector for divider doorways
      const curDoorStyle = room.divisions?.find(d => d.style === 'doorway')?.doorStyle ?? activeDoorStyle;
      activeDoorStyle = curDoorStyle;
      const doorLabel = document.createElement('span');
      doorLabel.className = 'fp-section-label';
      doorLabel.textContent = 'Divider door';
      picker.append(doorLabel);

      const doorGrid = document.createElement('div');
      doorGrid.className = 'fp-door-grid';
      for (const ds of DIVISION_DOOR_STYLES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-size-chip';
        btn.setAttribute('aria-pressed', String(activeDoorStyle === ds.id));
        btn.innerHTML = `<strong>${ds.label}</strong>`;
        btn.onclick = () => {
          playSfx('click');
          activeDoorStyle = ds.id;
          const live = options.getRoom();
          if (live?.divisions?.some(d => d.style === 'doorway')) {
            const next = applyDoorStyleToDivisions(live.divisions, ds.id);
            options.onApply({ divisions: next }, `Divider door: ${ds.label}`);
          }
          renderPicker();
        };
        doorGrid.append(btn);
      }
      picker.append(doorGrid);

      const presetLabel = document.createElement('span');
      presetLabel.className = 'fp-section-label';
      presetLabel.textContent = 'Layout presets';
      picker.append(presetLabel);

      const presetGrid = document.createElement('div');
      presetGrid.className = 'fp-size-presets';
      for (const preset of DIVISION_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-size-chip';
        const presetDivs = preset.divisions.map(d =>
          d.style === 'doorway'
            ? { ...d, doorStyle: preset.id === 'garage' ? ('garage' as DivisionDoorStyle) : activeDoorStyle }
            : { ...d },
        );
        const active = sameDivisions(room.divisions, presetDivs);
        btn.setAttribute('aria-pressed', String(active));
        btn.innerHTML = `<strong>${preset.label}</strong>`;
        btn.onclick = () => {
          playSfx('click');
          if (preset.id === 'garage') activeDoorStyle = 'garage';
          options.onApply({ divisions: presetDivs.length ? presetDivs : undefined }, `Layout: ${preset.label}`);
          renderPicker();
        };
        presetGrid.append(btn);
      }
      picker.append(presetGrid);
      return;
    }

    // --- Fixed Width & Depth steppers (reads live room state to prevent stale-closure shrinks) ---
    const [curW, curD] = room.customSize ?? sizes[room.size];
    const customBox = document.createElement('div');
    customBox.className = 'fp-dim-box';

    function makeDimRow(label: string, axis: 0 | 1, value: number) {
      const row = document.createElement('div');
      row.className = 'fp-dim-row';
      const name = document.createElement('span');
      name.textContent = label;
      const ctrl = document.createElement('div');
      ctrl.className = 'fp-dim-ctrl';

      function applyDelta(delta: number) {
        const live = options.getRoom();
        if (!live) return;
        const [lw, ld] = live.customSize ?? sizes[live.size];
        const nextW = axis === 0 ? Math.max(4, Math.min(28, Math.round(lw + delta))) : lw;
        const nextD = axis === 1 ? Math.max(4, Math.min(28, Math.round(ld + delta))) : ld;
        if (nextW === lw && nextD === ld) return;
        playSfx('click');
        lastError = options.onApply({ customSize: [nextW, nextD], floorShape: undefined }, 'Resize room') ?? '';
        renderPicker();
      }

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `Decrease ${label}`);
      minus.disabled = value <= 4;
      minus.onclick = () => applyDelta(-1);

      const readout = document.createElement('strong');
      readout.textContent = `${value}m`;

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `Increase ${label}`);
      plus.disabled = value >= 28;
      plus.onclick = () => applyDelta(1);

      ctrl.append(minus, readout, plus);
      row.append(name, ctrl);
      return row;
    }

    customBox.append(
      makeDimRow('Width', 0, curW),
      makeDimRow('Depth', 1, curD),
    );
    picker.append(customBox);

    const errorEl = document.createElement('p');
    errorEl.className = 'fp-error';
    errorEl.setAttribute('role', 'alert');
    errorEl.textContent = lastError;
    if (lastError) picker.append(errorEl);

    // --- Shape Presets Sticker Grid (L, U, T, Cross, Alcove, Z-Step, Box) ---
    const presetLabel = document.createElement('span');
    presetLabel.className = 'fp-section-label';
    presetLabel.textContent = 'Shape presets';
    picker.append(presetLabel);

    const presetGrid = document.createElement('div');
    presetGrid.className = 'fp-preset-grid';
    for (const preset of SHAPE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-preset-btn';
      btn.title = preset.label;
      btn.setAttribute('aria-label', preset.label);
      const isSelected = preset.cells
        ? sameFloorShape(room.floorShape, preset.cells)
        : !room.floorShape;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.innerHTML = `${presetSvg(preset)}<span>${preset.label}</span>`;
      btn.onclick = () => {
        playSfx('click');
        lastError = options.onApply(
          { floorShape: preset.cells ? [...preset.cells] : undefined },
          `Shape: ${preset.label}`,
        ) ?? '';
        renderPicker();
      };
      presetGrid.append(btn);
    }
    picker.append(presetGrid);

    // --- Size Presets below Shape Presets ---
    const sizeLabel = document.createElement('span');
    sizeLabel.className = 'fp-section-label';
    sizeLabel.textContent = 'Size presets';
    picker.append(sizeLabel);

    const sizeGrid = document.createElement('div');
    sizeGrid.className = 'fp-size-presets';
    for (const sp of SIZE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-size-chip';
      const active = !room.floorShape && curW === sp.w && curD === sp.d;
      btn.setAttribute('aria-pressed', String(active));
      btn.innerHTML = `<strong>${sp.label}</strong><span>${sp.w}×${sp.d}m</span>`;
      btn.onclick = () => {
        playSfx('click');
        lastError = options.onApply({ customSize: [sp.w, sp.d], floorShape: undefined }, `Size: ${sp.label}`) ?? '';
        renderPicker();
      };
      sizeGrid.append(btn);
    }
    picker.append(sizeGrid);
  }

  function openAt(clientX: number, clientY: number) {
    if (options.isBlocked() || !options.getRoom()) return;
    renderMenuButtons();
    menu.hidden = false;
    const menuW = 188;
    const menuH = 48;
    const left = Math.max(12, Math.min(window.innerWidth - menuW - 12, clientX - menuW / 2));
    const top = Math.max(60, Math.min(window.innerHeight - menuH - 68, clientY - menuH - 12));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    playSfx('click');
  }

  function close(): boolean {
    const wasOpen = !menu.hidden || !picker.hidden;
    menu.hidden = true;
    picker.hidden = true;
    activeMode = null;
    lastError = '';
    return wasOpen;
  }

  function sync() {
    if (!picker.hidden) renderPicker();
  }

  return {
    openAt,
    close,
    sync,
    isOpen: () => !menu.hidden || !picker.hidden,
  };
}
