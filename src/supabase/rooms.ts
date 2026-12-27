import { readable, upgradeRoom, type Room } from '../state/room';
import { getSupabase, requireOnlineSession } from './auth';

export interface ClaimRecord {
  itemId: string;
  slot: number;
  userId: string;
}

export interface SharedRoomState {
  roomId: string;
  sessionId: string | null;
  revision: number;
  multiplayerEnabled: boolean;
  snapshot: Room;
  claims: ClaimRecord[];
}

export interface EditEnvelope {
  roomId: string;
  sessionId: string;
  operationId: string;
  expectedRevision: number;
  kind: string;
  targetId?: string;
  snapshot: Room;
  changes?: Record<string, unknown>;
}

function parseSnapshot(raw: unknown): Room {
  if (!readable(raw)) throw new Error('Shared room data is unreadable.');
  return upgradeRoom(raw);
}

export async function prepareRoom(roomId: string, name: string): Promise<{ roomId: string; revision: number }> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('prepare_room', {
    p_room_id: roomId,
    p_name: name,
  } as never);
  if (error) throw new Error(error.message);
  const res = data as { roomId: string; revision: number };
  return { roomId: res.roomId, revision: Number(res.revision ?? 0) };
}

export async function readSharedRoom(roomId: string, sessionId?: string): Promise<SharedRoomState> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('read_room', {
    p_room_id: roomId,
    p_session_id: sessionId ?? null,
  } as never);
  if (error) throw new Error(error.message);
  const res = data as {
    roomId: string;
    sessionId: string | null;
    revision: number;
    multiplayerEnabled: boolean;
    snapshot: unknown;
    claims: ClaimRecord[];
  };
  return {
    roomId: res.roomId,
    sessionId: res.sessionId,
    revision: Number(res.revision),
    multiplayerEnabled: Boolean(res.multiplayerEnabled),
    snapshot: parseSnapshot(res.snapshot),
    claims: Array.isArray(res.claims) ? res.claims : [],
  };
}

export async function setClaim(
  roomId: string,
  sessionId: string,
  itemId: string,
  slot: 0 | 1 | 2,
  acquire: boolean,
): Promise<void> {
  await requireOnlineSession();
  const { error } = await getSupabase().rpc('set_claim', {
    p_room_id: roomId,
    p_session_id: sessionId,
    p_item_id: itemId,
    p_slot: slot,
    p_acquire: acquire,
  } as never);
  if (error) throw new Error(error.message);
}

export async function applySharedEdit(envelope: EditEnvelope): Promise<
  | { stale: false; operationId: string; revision: number; snapshot: Room }
  | { stale: true; revision: number; snapshot: Room }
> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('apply_edit', {
    p_envelope: envelope,
  } as never);
  if (error) throw new Error(error.message);
  const res = data as { stale?: boolean; operationId?: string; revision: number; snapshot: unknown };
  if (res.stale) {
    return { stale: true, revision: Number(res.revision), snapshot: parseSnapshot(res.snapshot) };
  }
  return {
    stale: false,
    operationId: res.operationId ?? envelope.operationId,
    revision: Number(res.revision),
    snapshot: parseSnapshot(res.snapshot),
  };
}
