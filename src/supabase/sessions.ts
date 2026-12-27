import { readable, upgradeRoom, type Room } from '../state/room';
import { getSupabase, requireOnlineSession } from './auth';
import type { ClaimRecord } from './rooms';

let lastJoinAttempt = 0;

export function normalizeJoinCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export async function startSession(
  roomId: string,
  expectedRevision: number | null,
  snapshot: Room,
): Promise<
  | { diverged: false; roomId: string; sessionId: string; joinCode: string; revision: number }
  | { diverged: true; revision: number; snapshot: Room }
> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('start_session', {
    p_room_id: roomId,
    p_expected_revision: expectedRevision,
    p_snapshot: snapshot,
  } as never);
  if (error) throw new Error(error.message);
  const res = data as {
    diverged?: boolean;
    roomId: string;
    sessionId: string;
    joinCode: string;
    revision: number;
    snapshot?: unknown;
  };
  if (res.diverged) {
    if (!readable(res.snapshot)) throw new Error('Cloud snapshot could not be read.');
    return { diverged: true, revision: Number(res.revision), snapshot: upgradeRoom(res.snapshot) };
  }
  return {
    diverged: false,
    roomId: res.roomId,
    sessionId: res.sessionId,
    joinCode: res.joinCode,
    revision: Number(res.revision),
  };
}

export async function joinRoom(rawCode: string): Promise<{
  roomId: string;
  sessionId: string;
  revision: number;
  snapshot: Room;
}> {
  const code = normalizeJoinCode(rawCode);
  if (code.length !== 6) throw new Error('Enter a 6-character room code.');
  const now = Date.now();
  if (now - lastJoinAttempt < 1200) {
    throw new Error('Wait a moment before trying another code.');
  }
  lastJoinAttempt = now;

  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('join_room', { p_code: code } as never);
  if (error) throw new Error(error.message);
  const res = data as { roomId: string; sessionId: string; revision: number; snapshot: unknown };
  if (!readable(res.snapshot)) throw new Error('Shared room requires a newer app version.');
  return {
    roomId: res.roomId,
    sessionId: res.sessionId,
    revision: Number(res.revision),
    snapshot: upgradeRoom(res.snapshot),
  };
}

export async function sendHeartbeat(roomId: string, sessionId: string): Promise<{
  revision: number;
  hostStale: boolean;
  graceSeconds: number;
  guestId: string | null;
  claims: ClaimRecord[];
}> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('heartbeat', {
    p_room_id: roomId,
    p_session_id: sessionId,
  } as never);
  if (error) throw new Error(error.message);
  const res = data as {
    revision: number;
    hostStale: boolean;
    graceSeconds: number;
    guestId: string | null;
    claims: ClaimRecord[];
  };
  return {
    revision: Number(res.revision),
    hostStale: Boolean(res.hostStale),
    graceSeconds: Number(res.graceSeconds ?? 60),
    guestId: res.guestId ?? null,
    claims: Array.isArray(res.claims) ? res.claims : [],
  };
}

export async function leaveRoom(roomId: string, sessionId: string): Promise<void> {
  if (!navigator.onLine) return;
  await requireOnlineSession();
  await getSupabase().rpc('leave_room', { p_room_id: roomId, p_session_id: sessionId } as never);
}

export async function kickGuest(roomId: string): Promise<{ sessionId: string; joinCode: string }> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('kick_guest', { p_room_id: roomId } as never);
  if (error) throw new Error(error.message);
  return data as { sessionId: string; joinCode: string };
}

export async function endSession(roomId: string): Promise<{ revision: number; snapshot: Room | null }> {
  await requireOnlineSession();
  const { data, error } = await getSupabase().rpc('end_session', { p_room_id: roomId } as never);
  if (error) throw new Error(error.message);
  const res = data as { revision: number; snapshot?: unknown };
  return {
    revision: Number(res.revision),
    snapshot: readable(res.snapshot) ? upgradeRoom(res.snapshot) : null,
  };
}
