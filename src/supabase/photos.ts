import { loadRoomPhotos, savePhoto } from '../local/media';
import type { Room } from '../state/room';
import { allRoomItems } from '../state/roomFloors';
import { getSupabase, requireOnlineSession } from './auth';

const BUCKET = 'room-photos';
const guestCache = new Map<string, Blob>();

export function clearGuestPhotoCache() {
  guestCache.clear();
}

export async function uploadSharedPhoto(
  roomId: string,
  photoId: string,
  blob: Blob,
): Promise<string> {
  const session = await requireOnlineSession();
  const userId = session.user.id;
  const objectPath = `${roomId}/${userId}/${photoId}.jpg`;
  const supabase = getSupabase();

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(objectPath, blob, { contentType: 'image/jpeg', upsert: false });
  if (uploadError && !/already exists|duplicate/i.test(uploadError.message)) {
    throw new Error('Could not upload photo to shared storage.');
  }

  const { error: regError } = await supabase.rpc('register_photo', {
    p_photo_id: photoId,
    p_room_id: roomId,
    p_object_path: objectPath,
  } as never);
  if (regError) throw new Error(regError.message || 'Could not register shared photo.');
  return objectPath;
}

export async function publishAllLocalPhotos(owner: string, room: Room): Promise<void> {
  const needed = new Set(allRoomItems(room).map(i => i.photoId).filter((id): id is string => Boolean(id)));
  if (!needed.size) return;
  const local = await loadRoomPhotos(owner, room.id);
  for (const photoId of needed) {
    const blob = local.get(photoId);
    if (blob) await uploadSharedPhoto(room.id, photoId, blob);
  }
}

export async function syncSharedPhotos(
  owner: string,
  room: Room,
  role: 'host' | 'guest',
  existing: Map<string, Blob>,
): Promise<Map<string, Blob>> {
  const result = new Map(existing);
  const needed = [...new Set(allRoomItems(room).map(i => i.photoId).filter((id): id is string => Boolean(id)))];
  const missing = needed.filter(id => !result.has(id) && !(role === 'guest' && guestCache.has(id)));

  for (const id of needed) {
    if (!result.has(id) && role === 'guest' && guestCache.has(id)) {
      result.set(id, guestCache.get(id)!);
    }
  }
  if (!missing.length || !navigator.onLine) return result;

  try {
    await requireOnlineSession();
    const supabase = getSupabase();
    const { data } = await supabase
      .from('room_photos')
      .select('id, object_path')
      .eq('room_id', room.id)
      .in('id', missing);
    const rows = (data as { id: string; object_path: string }[] | null) ?? [];
    for (const row of rows) {
      const dl = await supabase.storage.from(BUCKET).download(row.object_path);
      if (dl.error || !dl.data) continue;
      result.set(row.id, dl.data);
      if (role === 'host') await savePhoto(owner, room.id, dl.data, row.id);
      else guestCache.set(row.id, dl.data);
    }
  } catch {
    // Keep existing local photos if shared media download fails.
  }
  return result;
}
