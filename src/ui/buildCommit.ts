import { save } from '../local/rooms';
import type { showRoom } from '../scene/view';
import type { createHistory } from '../state/history';
import type { Room } from '../state/room';
import { roomOnFloor, type RoomFloor } from '../state/roomFloors';
import type { createCoopSession } from '../state/session';
import { playSfx, type SoundEffect } from './sound';

export interface CommitContext {
  owner: string;
  room: Room;
  floor: RoomFloor;
  view: ReturnType<typeof showRoom>;
  session: ReturnType<typeof createCoopSession>;
  history: ReturnType<typeof createHistory>;
}

export async function persistBuildEdit(
  ctx: CommitContext,
  kind: string,
  targetId: string | undefined,
  nextRoom: Room,
  sfx: SoundEffect,
): Promise<{ ok: boolean; room: Room; reason?: string }> {
  const { owner, room: previous, floor, view, session, history } = ctx;
  const snapshot = roomOnFloor(nextRoom, floor);
  if (session.isActive()) {
    const res = await session.commitEdit(kind, targetId, snapshot, await view.thumbnail());
    const updated = roomOnFloor(res.room, floor);
    if (!res.ok) return { ok: false, room: updated, reason: res.reason ?? 'Could not apply shared edit.' };
    history.record(kind, previous, updated);
    playSfx(sfx);
    return { ok: true, room: updated };
  }
  const saved = roomOnFloor(await save(owner, snapshot, await view.thumbnail()), floor);
  history.record(kind, previous, saved);
  playSfx(sfx);
  return { ok: true, room: saved };
}

export async function persistHistoryStep(
  ctx: CommitContext,
  step: 'undo' | 'redo',
): Promise<{ ok: boolean; room: Room; blocked?: string }> {
  const { owner, room, floor, view, session, history } = ctx;
  const res = step === 'undo' ? history.undo(room) : history.redo(room);
  if (res.blocked) return { ok: false, room, blocked: res.blocked };
  if (!res.room) return { ok: false, room };
  const snapshot = roomOnFloor(res.room, floor);

  if (session.isActive()) {
    const shared = await session.commitEdit(step, undefined, snapshot, await view.thumbnail());
    const updated = roomOnFloor(shared.room, floor);
    if (!shared.ok) return { ok: false, room: updated, blocked: shared.reason ?? 'Could not apply undo in co-op.' };
    playSfx('click');
    return { ok: true, room: updated };
  }

  const saved = roomOnFloor(await save(owner, snapshot, await view.thumbnail()), floor);
  playSfx('click');
  return { ok: true, room: saved };
}
