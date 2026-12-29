import {
  defaultBackyard, type BackyardFence, type BackyardGround, type BackyardSize,
} from '../state/backyard';
import { backgrounds, defaultBackgroundColor, type Room, type RoomBackground, type UpperFloorLayout, type WallIndex } from '../state/room';
import { hasUpperFloor, upperFloorLayout } from '../state/roomFloors';
import { AMBIENCES, getAmbience, setAmbience, type AmbienceId } from './ambience';
import { UI_ICONS } from './catalogIcons';
import { playSfx } from './sound';

type AtmoMode = 'color' | 'surroundings' | 'sound';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const ATMO_ICONS = {
  palette: `<svg ${S}><path d="M12 22a10 10 0 1 1 10-10c0 2.5-2 4-4.5 4h-1.8a1.7 1.7 0 0 0-1.2 2.9c.3.3.5.7.5 1.2 0 1.1-.9 1.9-2 1.9z"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="11" cy="7" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/></svg>`,
  tree: `<svg ${S}><path d="M12 3 6 11h4l-5 7h14l-5-7h4L12 3z"/><path d="M12 18v3"/></svg>`,
  moon: `<svg ${S}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  sound: `<svg ${S}><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  floors: `<svg ${S}><path d="M12 3 3 8l9 5 9-5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 18 9 5 9-5"/></svg>`,
  backyard: `<svg ${S}><path d="M12 22v-9"/><path d="M12 13C12 8 8 5 4 5c0 4 3 8 8 8z"/><path d="M12 15c0-4 3-7 7-7 0 4-3 7-7 7z"/><path d="M3 22h18"/></svg>`,
};

const BG_SWATCHES = [
  '#c8c9e8', '#e8d7c5', '#d5e3d4', '#cfe0ea', '#edd5d2', '#ebe0b8',
  '#8c7aa9', '#b89f8d', '#7da38c', '#6e8fa8', '#b87d7d', '#c7a96d',
  '#29364a', '#1e322a', '#3a2d40', '#2b2d34', '#f4efe6', '#ffffff',
];

const SURROUNDING_ICONS: Record<RoomBackground, string> = {
  studio: `<svg ${S}><rect x="4" y="4" width="16" height="16" rx="3"/></svg>`,
  solid: `<svg ${S}><circle cx="12" cy="12" r="7"/></svg>`,
  garden: `<svg ${S}><path d="M12 3 6 11h4l-5 7h14l-5-7h4L12 3z"/><path d="M12 18v3"/></svg>`,
  lake: `<svg ${S}><path d="M3 18q3-2 6 0t6 0t6 0M9 3l-5 7h3l-4 4h12l-4-4h3L9 3zM18 7l3 6h-4"/></svg>`,
  city: `<svg ${S}><path d="M2 21h20M4 21V8h6v13M10 21V3h9v18M7 12v1m0 3v1m6-10h.5m2.5 0h.5M13 11h.5m2.5 0h.5M13 15h.5m2.5 0h.5"/></svg>`,
  beach: `<svg ${S}><circle cx="16" cy="7" r="2.5"/><path d="M3 18c3-2 6-2 9 0s6 2 9 0"/><path d="M5 14c3-1 6-1 9 0"/></svg>`,
  desert: `<svg ${S}><path d="M12 20V7"/><path d="M12 13H9a2 2 0 0 1-2-2V9"/><path d="M12 15h3a2 2 0 0 0 2-2v-2"/><path d="M4 20h16"/></svg>`,
};

const AMBIENCE_ICONS: Record<AmbienceId, string> = {
  off: `<svg ${S}><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/></svg>`,
  rain: `<svg ${S}><path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M8 19v2M12 17v4M16 19v2"/></svg>`,
  fireplace: `<svg ${S}><path d="M12 3c2 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z"/></svg>`,
  forest: `<svg ${S}><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/><path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2"/></svg>`,
  waves: `<svg ${S}><path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`,
  night: `<svg ${S}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  chimes: `<svg ${S}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
};

const LIGHTING_CYCLE: readonly Room['lighting'][] = ['day', 'sunset', 'night'];

export function createAtmosphereBar(options: {
  getRoom(): Room | null;
  onApply(patch: Partial<Pick<Room, 'background' | 'backgroundColor' | 'lighting' | 'upperFloor' | 'backyard'>>, label: string): void;
}) {
  const host = document.querySelector<HTMLElement>('#editor')!;

  const bar = document.createElement('div');
  bar.id = 'atmosphereBar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Background and atmosphere');

  const picker = document.createElement('aside');
  picker.id = 'atmospherePicker';
  picker.setAttribute('aria-label', 'Background options');
  picker.hidden = true;

  // Dedicated Second Floor Customization Pop-up Dialog
  const sfDialog = document.createElement('dialog');
  sfDialog.id = 'secondFloorDialog';
  sfDialog.setAttribute('aria-label', 'Second floor customization');
  sfDialog.addEventListener('pointerdown', e => e.stopPropagation());
  sfDialog.addEventListener('click', e => {
    if (e.target === sfDialog) sfDialog.close();
  });

  // Dedicated Backyard Design Customization Pop-up Dialog
  const byDialog = document.createElement('dialog');
  byDialog.id = 'backyardDialog';
  byDialog.setAttribute('aria-label', 'Backyard design');
  byDialog.addEventListener('pointerdown', e => e.stopPropagation());
  byDialog.addEventListener('click', e => {
    if (e.target === byDialog) byDialog.close();
  });

  picker.addEventListener('pointerdown', e => e.stopPropagation());
  picker.addEventListener('click', e => e.stopPropagation());
  bar.addEventListener('pointerdown', e => e.stopPropagation());

  let activeMode: AtmoMode | null = null;

  function renderSecondFloorDialog() {
    const room = options.getRoom();
    if (!room) return;
    const enabled = hasUpperFloor(room);
    const layout = upperFloorLayout(room);
    const curPlan = enabled ? layout : 'off';
    const curWall = room.upperFloor?.balconyWall ?? 2;
    const curPos = room.upperFloor?.balconyPosition ?? 50;

    sfDialog.innerHTML = `
      <div class="sf-card">
        <header class="sf-head">
          <div>
            <span class="sf-eyebrow">ARCHITECTURE</span>
            <h2>Second floor</h2>
          </div>
          <button type="button" class="sf-close" aria-label="Close second floor dialog">${UI_ICONS.close}</button>
        </header>
        <div class="sf-body">
          <label class="sf-field">
            <span>Second floor</span>
            <select id="sfLayoutSelect">
              <option value="off">Off</option>
              <option value="loft">Loft</option>
              <option value="balcony">Full floor + compact balcony</option>
              ${layout === 'original' ? '<option value="original">Original full floor</option>' : ''}
            </select>
          </label>
          <div class="sf-balcony-fields" ${curPlan !== 'balcony' ? 'hidden' : ''}>
            <label class="sf-field">
              <span>Balcony wall</span>
              <select id="sfWallSelect">
                <option value="2">Front</option>
                <option value="1">Left</option>
                <option value="0">Back</option>
                <option value="3">Right</option>
              </select>
            </label>
            <label class="sf-field">
              <span class="sf-slider-label">Position along wall <strong id="sfPosReadout">${curPos}%</strong></span>
              <input id="sfPosRange" type="range" min="0" max="100" step="5" value="${curPos}" />
            </label>
          </div>
        </div>
        <footer class="sf-foot">
          <button type="button" class="primary sf-done">Done</button>
        </footer>
      </div>
    `;

    const layoutSel = sfDialog.querySelector<HTMLSelectElement>('#sfLayoutSelect')!;
    const wallSel = sfDialog.querySelector<HTMLSelectElement>('#sfWallSelect')!;
    const posRange = sfDialog.querySelector<HTMLInputElement>('#sfPosRange')!;
    const posReadout = sfDialog.querySelector<HTMLElement>('#sfPosReadout')!;
    const balconyWrap = sfDialog.querySelector<HTMLElement>('.sf-balcony-fields')!;

    layoutSel.value = curPlan;
    wallSel.value = String(curWall);

    function commitUpperFloor() {
      const val = layoutSel.value;
      const nextEnabled = val !== 'off';
      const nextLayout: UpperFloorLayout = val === 'loft' || val === 'balcony' ? val : val === 'original' ? 'original' : 'loft';
      balconyWrap.hidden = val !== 'balcony';
      posReadout.textContent = `${posRange.value}%`;
      options.onApply({
        upperFloor: {
          enabled: nextEnabled,
          layout: nextLayout,
          balconyWall: Number(wallSel.value) as WallIndex,
          balconyPosition: Number(posRange.value),
        },
      }, 'Customize second floor');
      syncDock();
    }

    layoutSel.onchange = () => { playSfx('click'); commitUpperFloor(); };
    wallSel.onchange = () => { playSfx('click'); commitUpperFloor(); };
    posRange.oninput = () => { posReadout.textContent = `${posRange.value}%`; };
    posRange.onchange = () => { playSfx('click'); commitUpperFloor(); };

    sfDialog.querySelector<HTMLButtonElement>('.sf-close')!.onclick = () => { playSfx('click'); sfDialog.close(); };
    sfDialog.querySelector<HTMLButtonElement>('.sf-done')!.onclick = () => { playSfx('click'); sfDialog.close(); };
  }

  function openSecondFloorDialog() {
    close();
    renderSecondFloorDialog();
    if (!sfDialog.open) sfDialog.showModal();
  }

  function renderBackyardDialog() {
    const room = options.getRoom();
    if (!room) return;
    const cur = room.backyard ?? defaultBackyard();
    const curDoorPos = cur.doorPosition ?? 50;

    byDialog.innerHTML = `
      <div class="sf-card">
        <header class="sf-head">
          <div>
            <span class="sf-eyebrow">OUTDOOR GARDEN</span>
            <h2>Backyard design</h2>
          </div>
          <button type="button" class="sf-close" aria-label="Close backyard dialog">${UI_ICONS.close}</button>
        </header>
        <div class="sf-body">
          <label class="sf-field">
            <span>Backyard</span>
            <select id="byEnabledSelect">
              <option value="off">Off</option>
              <option value="on">Enabled</option>
            </select>
          </label>
          <div class="sf-balcony-fields" ${!cur.enabled ? 'hidden' : ''}>
            <div class="by-row">
              <label class="sf-field">
                <span>Attached wall</span>
                <select id="byWallSelect">
                  <option value="0">Back</option>
                  <option value="1">Left</option>
                  <option value="2">Front</option>
                  <option value="3">Right</option>
                </select>
              </label>
              <label class="sf-field">
                <span>Yard size</span>
                <select id="bySizeSelect">
                  <option value="compact">Compact</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </label>
            </div>
            <div class="by-row">
              <label class="sf-field">
                <span>Ground surface</span>
                <select id="byGroundSelect">
                  <option value="grass">Lush Grass</option>
                  <option value="stone">Stone Patio</option>
                  <option value="gravel">Warm Gravel</option>
                  <option value="deck">Timber Deck</option>
                </select>
              </label>
              <label class="sf-field">
                <span>Fence style</span>
                <select id="byFenceSelect">
                  <option value="picket">Wood Picket</option>
                  <option value="slat">Cedar Slats</option>
                  <option value="hedge">Garden Hedge</option>
                  <option value="stone">Low Stone</option>
                  <option value="none">Open</option>
                </select>
              </label>
            </div>
            <label class="sf-field">
              <span class="sf-slider-label">Door position along backyard <strong id="byDoorPosReadout">${curDoorPos}%</strong></span>
              <input id="byDoorPosRange" type="range" min="0" max="100" step="5" value="${curDoorPos}" />
            </label>
          </div>
        </div>
        <footer class="sf-foot">
          <button type="button" class="primary sf-done">Done</button>
        </footer>
      </div>
    `;

    const enabledSel = byDialog.querySelector<HTMLSelectElement>('#byEnabledSelect')!;
    const wallSel = byDialog.querySelector<HTMLSelectElement>('#byWallSelect')!;
    const sizeSel = byDialog.querySelector<HTMLSelectElement>('#bySizeSelect')!;
    const groundSel = byDialog.querySelector<HTMLSelectElement>('#byGroundSelect')!;
    const fenceSel = byDialog.querySelector<HTMLSelectElement>('#byFenceSelect')!;
    const doorPosRange = byDialog.querySelector<HTMLInputElement>('#byDoorPosRange')!;
    const doorPosReadout = byDialog.querySelector<HTMLElement>('#byDoorPosReadout')!;
    const fieldsWrap = byDialog.querySelector<HTMLElement>('.sf-balcony-fields')!;

    enabledSel.value = cur.enabled ? 'on' : 'off';
    wallSel.value = String(cur.wall);
    sizeSel.value = cur.size;
    groundSel.value = cur.ground;
    fenceSel.value = cur.fence;

    function commitBackyard() {
      const enabled = enabledSel.value === 'on';
      fieldsWrap.hidden = !enabled;
      doorPosReadout.textContent = `${doorPosRange.value}%`;
      options.onApply({
        backyard: {
          enabled,
          wall: Number(wallSel.value) as WallIndex,
          size: sizeSel.value as BackyardSize,
          ground: groundSel.value as BackyardGround,
          fence: fenceSel.value as BackyardFence,
          doorPosition: Number(doorPosRange.value),
        },
      }, 'Customize backyard');
      syncDock();
    }

    for (const sel of [enabledSel, wallSel, sizeSel, groundSel, fenceSel]) {
      sel.onchange = () => { playSfx('click'); commitBackyard(); };
    }
    doorPosRange.oninput = () => {
      doorPosReadout.textContent = `${doorPosRange.value}%`;
      commitBackyard();
    };
    byDialog.querySelector<HTMLButtonElement>('.sf-close')!.onclick = () => { playSfx('click'); byDialog.close(); };
    byDialog.querySelector<HTMLButtonElement>('.sf-done')!.onclick = () => { playSfx('click'); byDialog.close(); };
  }

  function openBackyardDialog() {
    close();
    renderBackyardDialog();
    if (!byDialog.open) byDialog.showModal();
  }

  function makeDockBtn(id: string, title: string, svg: string, onClick: () => void, mode?: AtmoMode) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    if (mode) btn.dataset.atmoMode = mode;
    btn.innerHTML = svg;
    btn.onclick = () => {
      playSfx('click');
      onClick();
    };
    return btn;
  }

  function toggleMode(mode: AtmoMode) {
    if (activeMode === mode && !picker.hidden) {
      close();
      return;
    }
    activeMode = mode;
    renderPicker();
    syncDock();
  }

  bar.append(
    makeDockBtn('atmoColorBtn', 'Background color', ATMO_ICONS.palette, () => toggleMode('color'), 'color'),
    makeDockBtn('atmoSceneBtn', 'Background surroundings', ATMO_ICONS.tree, () => toggleMode('surroundings'), 'surroundings'),
    makeDockBtn('atmoMoodBtn', 'Cycle Day / Sunset / Night', ATMO_ICONS.moon, () => {
      const room = options.getRoom();
      if (!room) return;
      const next = LIGHTING_CYCLE[(LIGHTING_CYCLE.indexOf(room.lighting) + 1) % LIGHTING_CYCLE.length];
      options.onApply({ lighting: next }, 'Change lighting');
    }),
    makeDockBtn('atmoSoundBtn', 'Ambient sound effects', ATMO_ICONS.sound, () => toggleMode('sound'), 'sound'),
    makeDockBtn('atmoUpperFloorBtn', 'Second floor customization', ATMO_ICONS.floors, () => openSecondFloorDialog()),
    makeDockBtn('atmoBackyardBtn', 'Backyard design', ATMO_ICONS.backyard, () => openBackyardDialog()),
  );

  host.append(bar, picker, sfDialog, byDialog);

  function syncDock() {
    bar.querySelectorAll<HTMLButtonElement>('button[data-atmo-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.atmoMode === activeMode && !picker.hidden));
    });
    const soundBtn = bar.querySelector<HTMLButtonElement>('#atmoSoundBtn');
    if (soundBtn && activeMode !== 'sound') {
      soundBtn.dataset.activeAudio = String(getAmbience() !== 'off');
    }
    const sfBtn = bar.querySelector<HTMLButtonElement>('#atmoUpperFloorBtn');
    const room = options.getRoom();
    if (sfBtn) {
      sfBtn.setAttribute('aria-pressed', String(sfDialog.open));
      sfBtn.dataset.activeAudio = String(Boolean(room && hasUpperFloor(room)));
    }
    const byBtn = bar.querySelector<HTMLButtonElement>('#atmoBackyardBtn');
    if (byBtn) {
      byBtn.setAttribute('aria-pressed', String(byDialog.open));
      byBtn.dataset.activeAudio = String(Boolean(room?.backyard?.enabled));
    }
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
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = UI_ICONS.close;
    closeBtn.onclick = () => close();

    const title = document.createElement('span');
    title.className = 'fp-title';
    title.textContent = activeMode === 'color'
      ? 'Background color'
      : activeMode === 'surroundings'
        ? 'Surroundings'
        : 'Sound effects';

    head.append(closeBtn, title);
    picker.append(head);

    if (activeMode === 'color') {
      const curColor = room.backgroundColor || defaultBackgroundColor;
      const customWrap = document.createElement('label');
      customWrap.className = 'fp-custom-color';
      const input = document.createElement('input');
      input.type = 'color';
      input.value = curColor;
      input.setAttribute('aria-label', 'Custom background color');
      input.onchange = () => {
        playSfx('click');
        options.onApply({ background: 'solid', backgroundColor: input.value }, 'Change background color');
        renderPicker();
      };
      const lbl = document.createElement('span');
      lbl.textContent = 'Custom';
      customWrap.append(input, lbl);
      picker.append(customWrap);

      const grid = document.createElement('div');
      grid.className = 'fp-color-grid';
      for (const hex of BG_SWATCHES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-swatch';
        btn.style.background = hex;
        btn.setAttribute('aria-label', `Background color ${hex}`);
        btn.setAttribute('aria-pressed', String(room.background === 'solid' && curColor.toLowerCase() === hex.toLowerCase()));
        btn.onclick = () => {
          playSfx('click');
          options.onApply({ background: 'solid', backgroundColor: hex }, 'Change background color');
          renderPicker();
        };
        grid.append(btn);
      }
      picker.append(grid);
      return;
    }

    if (activeMode === 'surroundings') {
      const grid = document.createElement('div');
      grid.className = 'fp-preset-grid';
      for (const [id, label] of Object.entries(backgrounds) as [RoomBackground, string][]) {
        if (id === 'solid') continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-preset-btn';
        btn.title = label;
        btn.setAttribute('aria-label', label);
        btn.setAttribute('aria-pressed', String((room.background ?? 'studio') === id));
        btn.innerHTML = `${SURROUNDING_ICONS[id]}<span>${label.split(' ')[0]}</span>`;
        btn.onclick = () => {
          playSfx('click');
          options.onApply({ background: id }, `Background: ${label}`);
          renderPicker();
        };
        grid.append(btn);
      }
      picker.append(grid);
      return;
    }

    // Ambient Sound Effects
    const grid = document.createElement('div');
    grid.className = 'fp-preset-grid';
    const curAmb = getAmbience();
    for (const amb of AMBIENCES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-preset-btn';
      btn.title = amb.label;
      btn.setAttribute('aria-label', amb.label);
      btn.setAttribute('aria-pressed', String(curAmb === amb.id));
      btn.innerHTML = `${AMBIENCE_ICONS[amb.id]}<span>${amb.label}</span>`;
      btn.onclick = () => {
        setAmbience(amb.id);
        renderPicker();
        syncDock();
      };
      grid.append(btn);
    }
    picker.append(grid);
  }

  function close(): boolean {
    const wasOpen = !picker.hidden;
    picker.hidden = true;
    activeMode = null;
    syncDock();
    return wasOpen;
  }

  return {
    close,
    sync(room: Room | null, hideDock = false) {
      bar.hidden = !room || hideDock;
      if (!picker.hidden) renderPicker();
      syncDock();
    },
  };
}
