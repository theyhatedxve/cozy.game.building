import { openDB, type DBSchema } from 'idb';
import { readable, type Room } from '../state/room';

interface Saves extends DBSchema {
  rooms: {
    key: [string, string];
    value: { owner: string; room: Room; thumbnail: string };
    indexes: { owner: string };
  };
}

function openSaves() {
  return openDB<Saves>('cozy-room-saves', 1, {
    upgrade(db) {
      const rooms = db.createObjectStore('rooms', { keyPath: ['owner', 'room.id'] });
      rooms.createIndex('owner', 'owner');
    },
  });
}

export async function gallery(owner: string) {
  const db = await openSaves();
  try {
    const records = await db.getAllFromIndex('rooms', 'owner', owner);
    const rooms = records.filter(record => readable(record.room));
    rooms.sort((a, b) => b.room.updatedAt.localeCompare(a.room.updatedAt));
    return { rooms, skipped: records.length - rooms.length };
  } finally {
    db.close();
  }
}

export async function save(owner: string, draft: Room, thumbnail: string) {
  const time = Math.max(Date.now(), (Date.parse(draft.updatedAt) || 0) + 1);
  const room = { ...draft, name: draft.name.trim(), updatedAt: new Date(time).toISOString() };
  if (!readable(room)) throw new Error('Check the room name and finishes.');

  const db = await openSaves();
  try {
    const tx = db.transaction('rooms', 'readwrite');
    const current = await tx.store.get([owner, room.id]);
    if (current ? !readable(current.room) || current.room.updatedAt !== draft.updatedAt : draft.updatedAt) {
      throw new Error('This save changed. Return to the gallery and reopen it.');
    }
    await Promise.all([tx.store.put({ owner, room, thumbnail }), tx.done]);
    return room;
  } finally {
    db.close();
  }
}
