export const stairStyles = {
  timber: { label: 'Closed timber', width: 1.3 },
  open: { label: 'Open riser', width: 1.3 },
  wide: { label: 'Wide timber', width: 1.8 },
  spiral: { label: 'Spiral', width: 0.9 },
  lShape: { label: 'L-shaped', width: 1.3 },
  uShape: { label: 'U-shaped', width: 1.25 },
} as const;

export interface StairSettings {
  readonly style: keyof typeof stairStyles;
  readonly x: number;
  readonly topZ: number;
}

export function validStairSettings(value: unknown): value is StairSettings {
  if (!value || typeof value !== 'object') return false;
  const stairs = value as StairSettings;
  return typeof stairs.style === 'string' && Object.hasOwn(stairStyles, stairs.style) &&
    Number.isFinite(stairs.x) && Number.isFinite(stairs.topZ);
}

export function sameStairSettings(a?: StairSettings, b?: StairSettings) {
  return a?.style === b?.style && a?.x === b?.x && a?.topZ === b?.topZ;
}
