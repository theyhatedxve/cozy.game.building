import { openDB, type DBSchema } from 'idb';
import { type CharacterAppearance, type WalkCheckpoint } from '../state/character';
import { readable, upgradeRoom, type Room, type StoredRoom } from '../state/room';

export interface RoomRecord {
  owner: string;
  room: StoredRoom;
  thumbnail: string;
  previous?: StoredRoom;
  lastSharedRevision?: number;
  pendingSessionRecovery?: boolean;
  localDirty?: boolean;
}

export interface Saves extends DBSchema {
  rooms: {
    key: [string, string];
    value: RoomRecord;
    indexes: { owner: string };
  };
  photos: {
    key: [string, string, string];
    value: { owner: string; roomId: string; photoId: string; blob: Blob; createdAt: string };
    indexes: { room: [string, string] };
  };
  profiles: {
    key: string;
    value: { owner: string; appearance: CharacterAppearance; pendingSync: boolean; updatedAt: string };
  };
  checkpoints: {
    key: [string, string];
    value: { owner: string; roomId: string; checkpoint: WalkCheckpoint };
  };
}

export function openSaves() {
  return openDB<Saves>('cozy-room-saves', 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const rooms = db.createObjectStore('rooms', { keyPath: ['owner', 'room.id'] });
        rooms.createIndex('owner', 'owner');
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains('photos')) {
          const photos = db.createObjectStore('photos', { keyPath: ['owner', 'roomId', 'photoId'] });
          photos.createIndex('room', ['owner', 'roomId']);
        }
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'owner' });
        }
        if (!db.objectStoreNames.contains('checkpoints')) {
          db.createObjectStore('checkpoints', { keyPath: ['owner', 'roomId'] });
        }
      }
    },
  });
}

export async function gallery(owner: string) {
  const db = await openSaves();
  try {
    const records = await db.getAllFromIndex('rooms', 'owner', owner);
    const valid = records.filter(record => readable(record.room));
    const rooms = valid.map(record => ({
      owner: record.owner,
      room: upgradeRoom(record.room),
      thumbnail: record.thumbnail,
      pendingSessionRecovery: Boolean(record.pendingSessionRecovery),
      lastSharedRevision: record.lastSharedRevision ?? 0,
    }));
    rooms.sort((a, b) => b.room.updatedAt.localeCompare(a.room.updatedAt));
    return { rooms, skipped: records.length - valid.length };
  } finally {
    db.close();
  }
}

export async function getRoomMeta(owner: string, roomId: string) {
  const db = await openSaves();
  try {
    const cur = await db.get('rooms', [owner, roomId]);
    return {
      lastSharedRevision: cur?.lastSharedRevision ?? 0,
      pendingSessionRecovery: Boolean(cur?.pendingSessionRecovery),
      localDirty: Boolean(cur?.localDirty),
    };
  } finally {
    db.close();
  }
}

export async function save(owner: string, draft: Room, thumbnail?: string) {
  const time = Math.max(Date.now(), (Date.parse(draft.updatedAt) || 0) + 1);
  const room: Room = {
    ...draft,
    schemaVersion: 2,
    name: draft.name.trim(),
    updatedAt: new Date(time).toISOString(),
  };
  if (!readable(room)) throw new Error('Check the room name, finishes and furniture.');

  const db = await openSaves();
  try {
    const tx = db.transaction('rooms', 'readwrite');
    const current = await tx.store.get([owner, room.id]);
    if (current && !readable(current.room)) {
      throw new Error('This save uses a newer app version and cannot be overwritten.');
    }
    if (current ? current.room.updatedAt !== draft.updatedAt : Boolean(draft.updatedAt)) {
      throw new Error('This save changed. Return to the gallery and reopen it.');
    }
    const previous = current
      ? (current.room.schemaVersion < room.schemaVersion ? (current.previous ?? current.room) : current.previous)
      : undefined;
    const next: RoomRecord = {
      owner,
      room,
      thumbnail: thumbnail ?? current?.thumbnail ?? '',
      lastSharedRevision: current?.lastSharedRevision,
      pendingSessionRecovery: current?.pendingSessionRecovery,
      localDirty: Boolean(current?.lastSharedRevision),
      ...(previous ? { previous } : {}),
    };
    await Promise.all([tx.store.put(next), tx.done]);
    return room;
  } finally {
    db.close();
  }
}

export async function saveSyncedRoom(
  owner: string,
  snapshot: Room,
  revision: number,
  pendingSessionRecovery: boolean,
  thumbnail?: string,
): Promise<Room> {
  const clean: Room = { ...upgradeRoom(snapshot), name: snapshot.name.trim().slice(0, 48) || 'Shared room' };
  if (!readable(clean)) throw new Error('Shared room snapshot is invalid.');
  const db = await openSaves();
  try {
    const tx = db.transaction('rooms', 'readwrite');
    const current = await tx.store.get([owner, clean.id]);
    await Promise.all([
      tx.store.put({
        owner,
        room: clean,
        thumbnail: thumbnail ?? current?.thumbnail ?? '',
        previous: current?.previous,
        lastSharedRevision: revision,
        pendingSessionRecovery,
        localDirty: false,
      }),
      tx.done,
    ]);
    return clean;
  } finally {
    db.close();
  }
}

export async function saveRecoveryCopy(owner: string, localRoom: Room, thumbnail?: string): Promise<Room> {
  const suffix = ' (Recovery)';
  const trimmed = localRoom.name.trim().slice(0, 48 - suffix.length);
  const copy: Room = {
    ...upgradeRoom(localRoom),
    id: crypto.randomUUID(),
    name: (trimmed || 'Room') + suffix,
    updatedAt: '',
  };
  return save(owner, copy, thumbnail);
}
