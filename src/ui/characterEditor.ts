import { loadCharacter, saveCharacter } from '../local/player';
import type { showRoom } from '../scene/view';
import {
  ACCESSORIES,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFITS,
  SKIN_TONES,
  type CharacterAppearance,
} from '../state/character';

type CategoryKey = keyof CharacterAppearance;

const CATEGORIES: readonly { key: CategoryKey; label: string }[] = [
  { key: 'skinTone', label: 'Skin' },
  { key: 'hairStyle', label: 'Hair' },
  { key: 'hairColor', label: 'Hair color' },
  { key: 'outfit', label: 'Outfit' },
  { key: 'accessory', label: 'Accessory' },
];

export function characterEditor(canvas: HTMLCanvasElement, view: ReturnType<typeof showRoom>) {
  const panel = document.querySelector<HTMLElement>('#characterPanel')!;
  const tabRow = document.querySelector<HTMLElement>('#charCategories')!;
  const optionsGrid = document.querySelector<HTMLElement>('#charOptions')!;
  const errorEl = document.querySelector<HTMLElement>('#charError')!;
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancelCharacter')!;
  const saveBtn = document.querySelector<HTMLButtonElement>('#saveCharacter')!;
  const spinLeft = document.querySelector<HTMLButtonElement>('#spinCharLeft')!;
  const spinRight = document.querySelector<HTMLButtonElement>('#spinCharRight')!;

  let activeCategory: CategoryKey = 'skinTone';
  let draft: CharacterAppearance | null = null;
  let spinYaw = 0.35;
  let active = false;
  let onClose: (() => void) | null = null;

  function refreshScene() {
    if (draft && active) view.showStudioCharacter(draft, spinYaw);
  }

  function optionsFor(key: CategoryKey): readonly { id: string; label: string; color?: string }[] {
    if (key === 'skinTone') return SKIN_TONES.map(o => ({ id: o.id, label: o.label, color: o.hex }));
    if (key === 'hairStyle') return HAIR_STYLES;
    if (key === 'hairColor') return HAIR_COLORS.map(o => ({ id: o.id, label: o.label, color: o.hex }));
    if (key === 'outfit') return OUTFITS.map(o => ({ id: o.id, label: o.label, color: o.top }));
    return ACCESSORIES;
  }

  function renderControls() {
    if (!draft) return;
    tabRow.replaceChildren();
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      const selected = cat.key === activeCategory;
      btn.className = selected ? 'primary' : '';
      btn.setAttribute('aria-selected', String(selected));
      btn.textContent = cat.label;
      btn.onclick = () => {
        activeCategory = cat.key;
        renderControls();
      };
      tabRow.append(btn);
    }

    optionsGrid.replaceChildren();
    const currentValue = draft[activeCategory];
    for (const opt of optionsFor(activeCategory)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const chosen = opt.id === currentValue;
      btn.className = chosen ? 'swatchBtn accent' : 'swatchBtn';
      btn.setAttribute('aria-pressed', String(chosen));
      if (opt.color) {
        const dot = document.createElement('span');
        dot.className = 'swatchDot';
        dot.style.background = opt.color;
        btn.append(dot);
      }
      const text = document.createElement('span');
      text.textContent = (chosen ? '✓ ' : '') + opt.label;
      btn.append(text);
      btn.onclick = () => {
        if (!draft) return;
        draft = { ...draft, [activeCategory]: opt.id } as CharacterAppearance;
        renderControls();
        refreshScene();
      };
      optionsGrid.append(btn);
    }
  }

  // Drag on canvas to rotate character preview.
  let dragStartX: number | null = null;
  canvas.addEventListener('pointerdown', e => {
    if (!active) return;
    dragStartX = e.clientX;
  });
  canvas.addEventListener('pointermove', e => {
    if (!active || dragStartX === null) return;
    const dx = e.clientX - dragStartX;
    dragStartX = e.clientX;
    spinYaw += dx * 0.012;
    refreshScene();
  });
  window.addEventListener('pointerup', () => {
    dragStartX = null;
  });

  spinLeft.onclick = () => {
    spinYaw -= Math.PI / 6;
    refreshScene();
  };
  spinRight.onclick = () => {
    spinYaw += Math.PI / 6;
    refreshScene();
  };

  function close() {
    active = false;
    panel.hidden = true;
    const cb = onClose;
    onClose = null;
    cb?.();
  }

  cancelBtn.onclick = close;

  return {
    isOpen: () => active,
    close,
    async open(owner: string, done: () => void) {
      onClose = done;
      active = true;
      spinYaw = 0.35;
      activeCategory = 'skinTone';
      errorEl.textContent = '';
      panel.hidden = false;
      draft = await loadCharacter(owner);
      renderControls();
      refreshScene();

      saveBtn.onclick = async () => {
        if (!draft) return;
        panel.inert = true;
        saveBtn.textContent = 'Saving…';
        errorEl.textContent = '';
        try {
          await saveCharacter(owner, draft);
          close();
        } catch {
          errorEl.textContent = 'Could not save character on device.';
        } finally {
          panel.inert = false;
          saveBtn.textContent = 'Save';
        }
      };
    },
  };
}
