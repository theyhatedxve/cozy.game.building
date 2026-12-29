import {
  defaultAppearance,
  validAppearance,
  validCheckpoint,
  type CharacterAppearance,
  type WalkCheckpoint,
} from '../state/character';
import { openSaves } from './rooms';

// Only current wardrobe fields travel between local saves and shared profiles.
function wardrobe({ gender, skinTone, hairStyle, hairColor, outfit, accessory }: CharacterAppearance) {
  return { gender: gender ?? 'female', skinTone, hairStyle, hairColor, outfit, accessory };
}

export async function loadCharacterRecord(owner: string) {
  const db = await openSaves();
  try {
    const record = await db.get('profiles', owner);
    if (record && validAppearance(record.appearance)) return { ...record, appearance: wardrobe(record.appearance) };
    return {
      owner,
      appearance: defaultAppearance(),
      pendingSync: false,
      updatedAt: '',
    };
  } finally {
    db.close();
  }
}

export async function loadCharacter(owner: string): Promise<CharacterAppearance> {
  return (await loadCharacterRecord(owner)).appearance;
}

export async function saveCharacter(owner: string, appearance: CharacterAppearance, synced = false): Promise<void> {
  if (!validAppearance(appearance)) throw new Error('Invalid character appearance options.');
  const db = await openSaves();
  try {
    await db.put('profiles', {
      owner,
      appearance: wardrobe(appearance),
      pendingSync: !synced,
      updatedAt: new Date().toISOString(),
    });
  } finally {
    db.close();
  }
}

export async function loadCheckpoint(owner: string, roomId: string): Promise<WalkCheckpoint | null> {
  const db = await openSaves();
  try {
    const record = await db.get('checkpoints', [owner, roomId]);
    return record && validCheckpoint(record.checkpoint) ? record.checkpoint : null;
  } finally {
    db.close();
  }
}

export async function saveCheckpoint(owner: string, roomId: string, checkpoint: WalkCheckpoint): Promise<void> {
  if (!validCheckpoint(checkpoint)) return;
  const db = await openSaves();
  try {
    await db.put('checkpoints', { owner, roomId, checkpoint: { ...checkpoint } });
  } finally {
    db.close();
  }
}
