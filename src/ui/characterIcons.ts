import type { CharacterAppearance } from '../state/character';

export type CategoryKey = Exclude<keyof CharacterAppearance, 'gender'>;

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgIcon(paths: string[], viewBox = '0 0 24 24', fill = 'none'): SVGSVGElement {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('fill', fill);
  el.setAttribute('stroke', 'currentColor');
  el.setAttribute('stroke-width', '1.9');
  el.setAttribute('stroke-linecap', 'round');
  el.setAttribute('stroke-linejoin', 'round');
  el.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    el.append(p);
  }
  return el;
}

export const CATEGORIES: readonly { key: CategoryKey; label: string; heading: string; kind: 'color' | 'style'; icon: string[] }[] = [
  {
    key: 'skinTone',
    label: 'Skin',
    heading: 'Skin tone',
    kind: 'color',
    icon: ['M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z', 'M5 20.5a7 7 0 0 1 14 0'],
  },
  {
    key: 'hairStyle',
    label: 'Hair',
    heading: 'Hairstyle',
    kind: 'style',
    icon: ['M6 12c0-4 2.7-7 6-7s6 3 6 7', 'M6 11c-.8 1.5-.8 4.2 0 5.5', 'M18 11c.8 1.5.8 4.2 0 5.5', 'M9 17.5c1.8 1 4.2 1 6 0'],
  },
  {
    key: 'hairColor',
    label: 'Hair color',
    heading: 'Hair color',
    kind: 'color',
    icon: ['M12 3.5c3.5 4 6 7 6 10a6 6 0 1 1-12 0c0-3 2.5-6 6-10Z'],
  },
  {
    key: 'outfit',
    label: 'Outfit',
    heading: 'Outfit',
    kind: 'style',
    icon: ['M9 4 6 6.5 3.5 10l3.2 2L8 9.8V20h8V9.8l1.3 2.2 3.2-2L18 6.5 15 4a3 3 0 0 1-6 0Z'],
  },
  {
    key: 'accessory',
    label: 'Accessory',
    heading: 'Accessory',
    kind: 'style',
    icon: ['M3 12h2.5a3 3 0 0 1 6 0h1a3 3 0 0 1 6 0H21', 'M5.5 12a3 3 0 0 0 6 0', 'M12.5 12a3 3 0 0 0 6 0'],
  },
];

export function checkBadge(): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = 'char-check';
  badge.setAttribute('aria-hidden', 'true');
  const icon = svgIcon(['m5 12 4.5 4.5L19 7']);
  icon.setAttribute('stroke-width', '3');
  badge.append(icon);
  return badge;
}
