import { loadRoomPhotos } from '../local/media';
import { getRoomMeta, saveRecoveryCopy, saveSyncedRoom } from '../local/rooms';
import { publishAllLocalPhotos, syncSharedPhotos } from '../supabase/photos';
import { syncProfile } from '../supabase/profile';
import { prepareRoom, readSharedRoom } from '../supabase/rooms';
import { startSession } from '../supabase/sessions';
import type { Room } from './room';

export async function reconcileHostRoom(
  owner: string,
  localRoom: Room,
  thumb?: string,
): Promise<{ room: Room; divergedCopy?: Room }> {
  const meta = await getRoomMeta(owner, localRoom.id);
  if (!meta.pendingSessionRecovery || !navigator.onLine) return { room: localRoom };
  try {
    const remote = await readSharedRoom(localRoom.id);
    let divergedCopy: Room | undefined;
    if (meta.localDirty && remote.revision > meta.lastSharedRevision) {
      divergedCopy = await saveRecoveryCopy(owner, localRoom, thumb);
    }
    const localPhotos = await loadRoomPhotos(owner, localRoom.id);
    await syncSharedPhotos(owner, remote.snapshot, 'host', localPhotos);
    const synced = await saveSyncedRoom(owner, remote.snapshot, remote.revision, false, thumb);
    return { room: synced, divergedCopy };
  } catch {
    return { room: localRoom };
  }
}

export async function publishHostSession(
  owner: string,
  localRoom: Room,
  thumb?: string,
): Promise<{
  room: Room;
  sessionId: string;
  joinCode: string;
  revision: number;
  photos: Map<string, Blob>;
  divergedCopy?: Room;
}> {
  await syncProfile(owner);
  const rec = await reconcileHostRoom(owner, localRoom, thumb);
  let activeRoom = rec.room;
  let divergedCopy = rec.divergedCopy;

  const meta = await getRoomMeta(owner, activeRoom.id);
  await prepareRoom(activeRoom.id, activeRoom.name);
  await publishAllLocalPhotos(owner, activeRoom);

  let started = await startSession(activeRoom.id, meta.lastSharedRevision || null, activeRoom);
  if (started.diverged) {
    divergedCopy ??= await saveRecoveryCopy(owner, activeRoom, thumb);
    activeRoom = started.snapshot;
    started = await startSession(activeRoom.id, started.revision, activeRoom);
    if (started.diverged) throw new Error('Could not synchronize room revision. Try again.');
  }

  let photos = await loadRoomPhotos(owner, activeRoom.id);
  photos = await syncSharedPhotos(owner, activeRoom, 'host', photos);
  await saveSyncedRoom(owner, activeRoom, started.revision, true, thumb);

  return {
    room: activeRoom,
    sessionId: started.sessionId,
    joinCode: started.joinCode,
    revision: started.revision,
    photos,
    divergedCopy,
  };
}
