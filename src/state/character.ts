export const SKIN_TONES = [
  { id: 'porcelain', label: 'Porcelain', hex: '#f6dcc8' },
  { id: 'peach', label: 'Peach', hex: '#ecc0a1' },
  { id: 'sand', label: 'Sand', hex: '#d9a47f' },
  { id: 'honey', label: 'Honey', hex: '#c08457' },
  { id: 'chestnut', label: 'Chestnut', hex: '#8e5737' },
  { id: 'espresso', label: 'Espresso', hex: '#593421' },
] as const;

export const HAIR_STYLES = [
  { id: 'short', label: 'Short' },
  { id: 'bob', label: 'Bob' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'curls', label: 'Curls' },
  { id: 'crop', label: 'Close Crop' },
] as const;

export const HAIR_COLORS = [
  { id: 'espresso', label: 'Espresso', hex: '#2e2018' },
  { id: 'auburn', label: 'Auburn', hex: '#8a3e28' },
  { id: 'golden', label: 'Golden', hex: '#d8a24a' },
  { id: 'silver', label: 'Silver', hex: '#c7ccd1' },
  { id: 'pine', label: 'Pine', hex: '#2e5e4a' },
  { id: 'coral', label: 'Coral', hex: '#d16b56' },
] as const;

export const OUTFITS = [
  { id: 'pine', label: 'Pine Sweater', top: '#285844', bottom: '#3f4c59' },
  { id: 'apricot', label: 'Apricot Cardigan', top: '#e59a59', bottom: '#5e493a' },
  { id: 'overalls', label: 'Denim Overalls', top: '#f3e5cc', bottom: '#4d6b88' },
  { id: 'berry', label: 'Berry Hoodie', top: '#9e5463', bottom: '#3a3842' },
  { id: 'terracotta', label: 'Terracotta Tee', top: '#ce6542', bottom: '#6a5a4b' },
] as const;

export const ACCESSORIES = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'scarf', label: 'Cozy Scarf' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'headphones', label: 'Headphones' },
] as const;

export type SkinToneId = typeof SKIN_TONES[number]['id'];
export type HairStyleId = typeof HAIR_STYLES[number]['id'];
export type HairColorId = typeof HAIR_COLORS[number]['id'];
export type OutfitId = typeof OUTFITS[number]['id'];
export type AccessoryId = typeof ACCESSORIES[number]['id'];

export interface CharacterAppearance {
  skinTone: SkinToneId;
  hairStyle: HairStyleId;
  hairColor: HairColorId;
  outfit: OutfitId;
  accessory: AccessoryId;
}

export type CameraViewMode = 'third' | 'first';

export interface WalkCheckpoint {
  x: number;
  z: number;
  facing: number;
  pitch: number;
  cameraMode: CameraViewMode;
  updatedAt: string;
}

export function defaultAppearance(): CharacterAppearance {
  return {
    skinTone: 'sand',
    hairStyle: 'bob',
    hairColor: 'espresso',
    outfit: 'pine',
    accessory: 'none',
  };
}

function hasId<T extends readonly { id: string }[]>(list: T, id: unknown): id is T[number]['id'] {
  return typeof id === 'string' && list.some(entry => entry.id === id);
}

export function validAppearance(raw: unknown): raw is CharacterAppearance {
  if (!raw || typeof raw !== 'object') return false;
  const value = raw as CharacterAppearance;
  return hasId(SKIN_TONES, value.skinTone) &&
    hasId(HAIR_STYLES, value.hairStyle) &&
    hasId(HAIR_COLORS, value.hairColor) &&
    hasId(OUTFITS, value.outfit) &&
    hasId(ACCESSORIES, value.accessory);
}

export function validCheckpoint(raw: unknown): raw is WalkCheckpoint {
  if (!raw || typeof raw !== 'object') return false;
  const cp = raw as WalkCheckpoint;
  return typeof cp.x === 'number' && Number.isFinite(cp.x) &&
    typeof cp.z === 'number' && Number.isFinite(cp.z) &&
    typeof cp.facing === 'number' && Number.isFinite(cp.facing) &&
    typeof cp.pitch === 'number' && Number.isFinite(cp.pitch) &&
    (cp.cameraMode === 'first' || cp.cameraMode === 'third') &&
    typeof cp.updatedAt === 'string';
}
