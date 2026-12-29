import { loadCharacter, saveCharacter } from '../local/player';
import type { showRoom } from '../scene/view';
import type { CharacterAppearance, Gender } from '../state/character';
import { playSfx } from './sound';

import { switchWardrobe, shuffleLook, optionContent, optionsFor, renderPaletteDots } from './characterOptions';
import { CATEGORIES, svgIcon, type CategoryKey } from './characterIcons';
import { prefersReducedMotion } from '../scene/viewPreferences';
import { loadPreferences } from '../state/preferences';
import markup from './characterStudio.html?raw';

export function characterEditor(canvas: HTMLCanvasElement, view: ReturnType<typeof showRoom>) {
  const mount = document.querySelector('#characterMount')!;
  mount.insertAdjacentHTML('beforebegin', markup);
  mount.remove();
  const zoom = document.querySelector<HTMLButtonElement>('#charZoom')!;
  const panel = document.querySelector<HTMLElement>('#characterPanel')!;
  const roomLabel = canvas.getAttribute('aria-label');
  const tabRow = document.querySelector<HTMLElement>('#charCategories')!;
  const categoryHeading = document.querySelector<HTMLElement>('#charCategoryHeading')!;
  const categoryCurrent = document.querySelector<HTMLElement>('#charCategoryCurrent')!;
  const optionsGrid = document.querySelector<HTMLElement>('#charOptions')!;
  const paletteDots = document.querySelector<HTMLElement>('#charPaletteDots')!;
  const errorEl = document.querySelector<HTMLElement>('#charError')!;
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancelCharacter')!;
  const saveBtn = document.querySelector<HTMLButtonElement>('#saveCharacter')!;
  const spinLeft = document.querySelector<HTMLButtonElement>('#spinCharLeft')!;
  const spinRight = document.querySelector<HTMLButtonElement>('#spinCharRight')!;
  const shuffleBtn = document.querySelector<HTMLButtonElement>('#shuffleCharacter')!;
  for (const action of ['walk', 'run', 'jump', 'place'] as const) {
    const button = document.querySelector<HTMLButtonElement>('[data-preview-action=' + action + ']')!;
    button.onclick = () => {
      if (!active || !draft) return;
      setZoom(false);
      view.previewAction(action);
    };
  }
  const looks = new Map<Gender, CharacterAppearance>();
  const models = panel.querySelectorAll<HTMLButtonElement>('#charGender button');
  for (const button of models) {
    button.onclick = () => {
      if (!draft || draft.gender === button.value) return;
      const gender = button.value === 'male' ? 'male' : 'female';
      looks.set(draft.gender ?? 'female', draft);
      draft = looks.get(gender) ?? switchWardrobe(draft, gender);
      optionsGrid.scrollTo(0, 0);
      playSfx('click');
      renderControls();
      setZoom(false);
    };
  }

  let reducedMotion = false;
  let closeUp = false;
  function setZoom(enabled: boolean) {
    closeUp = enabled;
    zoom.setAttribute('aria-pressed', String(enabled));
    refreshScene();
  }
  zoom.onclick = () => setZoom(!closeUp);
  let activeCategory: CategoryKey = 'skinTone';
  let draft: CharacterAppearance | null = null;
  let spinYaw = 0.35;
  let targetYaw = 0.35;
  let animFrame = 0;
  let active = false;
  let onClose: (() => void) | null = null;

  function refreshScene() {
    if (draft && active) view.showStudioCharacter(draft, spinYaw, closeUp);
  }

  function animateToYaw(nextYaw: number) {
    targetYaw = nextYaw;
    if (reducedMotion) {
      spinYaw = nextYaw;
      refreshScene();
      return;
    }
    if (animFrame) return;
    const step = () => {
      if (!active) {
        animFrame = 0;
        return;
      }
      const delta = targetYaw - spinYaw;
      if (Math.abs(delta) < 0.004) {
        spinYaw = targetYaw;
        animFrame = 0;
        refreshScene();
        return;
      }
      spinYaw += delta * 0.22;
      refreshScene();
      animFrame = requestAnimationFrame(step);
    };
    animFrame = requestAnimationFrame(step);
  }

  function renderControls() {
    if (!draft) return;
    for (const button of models) button.setAttribute('aria-pressed', String(button.value === draft.gender));
    const meta = CATEGORIES.find(c => c.key === activeCategory)!;
    const gender = draft.gender ?? 'female';
    const label = gender === 'female' ? 'Female' : 'Male';
    categoryHeading.textContent = meta.kind === 'color' ? meta.heading : label + ' ' + meta.label;
    const kind = meta.kind;
    optionsGrid.dataset.kind = kind;

    tabRow.replaceChildren();
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.id = 'charTab-' + cat.key;
      btn.setAttribute('aria-controls', optionsGrid.id);
      btn.tabIndex = cat.key === activeCategory ? 0 : -1;
      if (cat.key === activeCategory) optionsGrid.setAttribute('aria-labelledby', btn.id);
      const selected = cat.key === activeCategory;
      btn.className = selected ? 'primary' : '';
      btn.setAttribute('aria-selected', String(selected));
      btn.append(svgIcon(cat.icon));
      const label = document.createElement('span');
      label.textContent = cat.label;
      btn.append(label);
      btn.onclick = () => {
        if (activeCategory === cat.key) return;
        activeCategory = cat.key;
        setZoom(cat.key === 'hairStyle' || cat.key === 'hairColor' || cat.key === 'accessory');
        optionsGrid.scrollTop = 0;
        optionsGrid.scrollLeft = 0;
        playSfx('click');
        renderControls();
        document.getElementById(btn.id)?.focus({ preventScroll: true });
      };
      tabRow.append(btn);
    }

    const opts = optionsFor(activeCategory, gender);
    const currentValue = draft[activeCategory];
    const currentOpt = opts.find(o => o.id === currentValue);
    categoryCurrent.textContent = currentOpt?.label ?? '';

    optionsGrid.replaceChildren();
    for (const opt of opts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const chosen = opt.id === currentValue;
      btn.className = kind === 'color' ? 'char-option char-option-color' : 'char-option char-option-style';
      btn.setAttribute('aria-pressed', String(chosen));

      optionContent(btn, opt, activeCategory, chosen);
      btn.onclick = () => {
        if (!draft) return;
        draft = { ...draft, [activeCategory]: opt.id } as CharacterAppearance;
        playSfx('pop');
        renderControls();
        optionsGrid.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
        refreshScene();
      };
      optionsGrid.append(btn);
    }

    renderPaletteDots(paletteDots, draft);
  }

  tabRow.onkeydown = event => {
    const tabs = Array.from(tabRow.querySelectorAll('button'));
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0, End: tabs.length - 1,
    };
    if (keys[event.key] === undefined) return;
    event.preventDefault();
    tabs[keys[event.key]].click();
  };

  // Drag on canvas to rotate character preview.
  let dragStartX: number | null = null;
  canvas.addEventListener('pointerdown', e => {
    if (!active || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = 0;
    }
    dragStartX = e.clientX;
    canvas.dataset.dragging = 'true';
  });
  canvas.addEventListener('pointermove', e => {
    if (!active || !e.isPrimary || dragStartX === null) return;
    const dx = e.clientX - dragStartX;
    dragStartX = e.clientX;
    spinYaw += dx * 0.012;
    targetYaw = spinYaw;
    refreshScene();
  });
  canvas.addEventListener('lostpointercapture', () => {
    if (dragStartX !== null) {
      dragStartX = null;
      delete canvas.dataset.dragging;
    }
  });

  spinLeft.onclick = () => {
    playSfx('rotate');
    animateToYaw(targetYaw - Math.PI / 4);
  };
  spinRight.onclick = () => {
    playSfx('rotate');
    animateToYaw(targetYaw + Math.PI / 4);
  };
  shuffleBtn.onclick = () => {
    if (!draft) return;
    draft = shuffleLook(draft);
    playSfx('pop');
    renderControls();
    refreshScene();
    animateToYaw(0.2);
  };

  function close() {
    if (panel.inert) return;
    active = false;
    dragStartX = null;
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = 0;
    }
    delete canvas.dataset.dragging;
    panel.hidden = true;
    if (roomLabel) canvas.setAttribute('aria-label', roomLabel);
    else canvas.removeAttribute('aria-label');
    const cb = onClose;
    onClose = null;
    cb?.();
  }

  cancelBtn.onclick = () => {
    playSfx('click');
    close();
  };

  return {
    isOpen: () => active,
    close,
    async open(owner: string, done: () => void) {
      onClose = done;
      active = true;
      draft = null;
      reducedMotion = prefersReducedMotion(loadPreferences().motion);
      closeUp = false;
      zoom.setAttribute('aria-pressed', 'false');
      panel.dataset.motion = reducedMotion ? 'reduce' : 'full';
      spinYaw = 0.35;
      targetYaw = 0.35;
      activeCategory = 'skinTone';
      errorEl.textContent = '';
      const loaded = await loadCharacter(owner).catch(() => null);
      if (!active || done !== onClose) return;
      panel.hidden = false;
      canvas.setAttribute('aria-label', 'Character preview. Drag to rotate or use the turn buttons.');
      saveBtn.disabled = shuffleBtn.disabled = !loaded;
      if (!loaded) {
        errorEl.textContent = 'Could not load your character. Go back and try again.';
        tabRow.replaceChildren();
        optionsGrid.replaceChildren();
        categoryCurrent.textContent = '';
        paletteDots.replaceChildren();
        return;
      }
      looks.clear();
      draft = switchWardrobe(loaded, loaded.gender ?? 'female');
      optionsGrid.scrollTop = 0;
      optionsGrid.scrollLeft = 0;
      renderControls();
      refreshScene();

      saveBtn.onclick = async () => {
        if (!draft) return;
        panel.inert = true;
        saveBtn.textContent = 'Saving…';
        errorEl.textContent = '';
        try {
          await saveCharacter(owner, draft);
          playSfx('pop');
          panel.inert = false;
          close();
        } catch {
          errorEl.textContent = 'Could not save character on device.';
        } finally {
          panel.inert = false;
          saveBtn.textContent = 'Save look';
        }
      };
    },
  };
}
