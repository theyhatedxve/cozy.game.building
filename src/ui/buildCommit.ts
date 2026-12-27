import { save } from '../local/rooms';
import type { showRoom } from '../scene/view';
import type { createHistory } from '../state/history';
import type { Room } from '../state/room';
import type { createCoopSession } from '../state/session';
import { playSfx, type SoundEffect } from './sound';

export interface CommitContext {
  owner: string;
  room: Room;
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
  const { owner, room: previous, view, session, history } = ctx;
  if (session.isActive()) {
    const res = await session.commitEdit(kind, targetId, nextRoom, view.thumbnail());
    if (!res.ok) return { ok: false, room: res.room, reason: res.reason ?? 'Could not apply shared edit.' };
    history.record(kind, previous, res.room);
    playSfx(sfx);
    return { ok: true, room: res.room };
  }
  const saved = await save(owner, nextRoom, view.thumbnail());
  history.record(kind, previous, saved);
  playSfx(sfx);
  return { ok: true, room: saved };
}

export async function persistHistoryStep(
  ctx: CommitContext,
  step: 'undo' | 'redo',
): Promise<{ ok: boolean; room: Room; blocked?: string }> {
  const { owner, room, view, session, history } = ctx;
  const res = step === 'undo' ? history.undo(room) : history.redo(room);
  if (res.blocked) return { ok: false, room, blocked: res.blocked };
  if (!res.room) return { ok: false, room };

  if (session.isActive()) {
    const shared = await session.commitEdit(step, undefined, res.room, view.thumbnail());
    if (!shared.ok) return { ok: false, room: shared.room, blocked: shared.reason ?? 'Could not apply undo in co-op.' };
    playSfx('click');
    return { ok: true, room: shared.room };
  }

  const saved = await save(owner, res.room, view.thumbnail());
  playSfx('click');
  return { ok: true, room: saved };
}
