import { SKIN_TONES, HAIR_COLORS, HAIR_STYLES, OUTFITS, ACCESSORIES, wardrobeFor, type Gender, type CharacterAppearance } from '../state/character';
import { svgIcon, checkBadge, type CategoryKey } from './characterIcons';

type OptionItem = { id: string; label: string; color?: string };

export function optionsFor(key: CategoryKey, gender: Gender): readonly OptionItem[] {
  if (key === 'skinTone') return SKIN_TONES.map(o => ({ id: o.id, label: o.label, color: o.hex }));
  if (key === 'hairColor') return HAIR_COLORS.map(o => ({ id: o.id, label: o.label, color: o.hex }));
  return wardrobeFor(gender)[key];
}

export function switchWardrobe(draft: CharacterAppearance, gender: Gender): CharacterAppearance {
  const fits = wardrobeFor(gender);
  return {
    ...draft, gender,
    hairStyle: fits.hairStyle.some(o => o.id === draft.hairStyle) ? draft.hairStyle : fits.hairStyle[0].id,
    outfit: fits.outfit.some(o => o.id === draft.outfit) ? draft.outfit : fits.outfit[0].id,
    accessory: fits.accessory.some(o => o.id === draft.accessory) ? draft.accessory : 'none',
  };
}

export function renderPaletteDots(paletteDots: HTMLElement, draft: CharacterAppearance) {
  const skinHex = SKIN_TONES.find(s => s.id === draft.skinTone)?.hex ?? '#d9a47f';
  const hairHex = HAIR_COLORS.find(h => h.id === draft.hairColor)?.hex ?? '#2e2018';
  const outfit = OUTFITS.find(o => o.id === draft.outfit) ?? OUTFITS[0];
  paletteDots.replaceChildren();
  for (const hex of [skinHex, hairHex, outfit.top, outfit.bottom]) {
    const dot = document.createElement('span');
    dot.style.background = hex;
    paletteDots.append(dot);
  }
}

export function optionContent(btn: HTMLButtonElement, opt: OptionItem, activeCategory: CategoryKey, chosen: boolean) {
  if (opt.color) {
    const well = document.createElement('span');
    well.className = 'char-color-well';
    well.style.background = opt.color;
    btn.append(well);
  } else {
    const badge = document.createElement('span');
    badge.className = 'char-style-badge';
    badge.setAttribute('aria-hidden', 'true');
    if (opt.id === 'none') {
      badge.append(svgIcon(['M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'M7 17 17 7']));
    } else {
      // Each row of the Blender atlas follows the wardrobe order.
      const atlas = activeCategory === 'hairStyle' ? HAIR_STYLES : activeCategory === 'outfit' ? OUTFITS : ACCESSORIES;
      const index = atlas.findIndex(entry => entry.id === opt.id);
      const row = activeCategory === 'hairStyle' ? 0 : activeCategory === 'outfit' ? 1 : 2;
      badge.classList.add('char-thumbnail');
      badge.style.backgroundPosition = (index * 12.5) + '% ' + (row * 50) + '%';
    }
    btn.append(badge);
  }

  const text = document.createElement('span');
  text.className = 'char-option-label';
  text.textContent = opt.label;
  btn.append(text);
  if (chosen) btn.append(checkBadge());
}

function pickOther<T extends { id: string }>(list: readonly T[], current: string): T['id'] {
  if (list.length <= 1) return list[0].id;
  const pool = list.filter(o => o.id !== current);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function shuffleLook(draft: CharacterAppearance): CharacterAppearance {
  const fits = wardrobeFor(draft.gender);
  return {
    ...draft,
    skinTone: pickOther(SKIN_TONES, draft.skinTone),
    hairStyle: pickOther(fits.hairStyle, draft.hairStyle),
    hairColor: pickOther(HAIR_COLORS, draft.hairColor),
    outfit: pickOther(fits.outfit, draft.outfit),
    accessory: pickOther(fits.accessory, draft.accessory),
  };
}
