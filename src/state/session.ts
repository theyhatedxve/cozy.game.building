import { loadCharacter } from '../local/player';
import { saveSyncedRoom } from '../local/rooms';
import { accountLabel } from '../supabase/auth';
import { clearGuestPhotoCache, syncSharedPhotos, uploadSharedPhoto } from '../supabase/photos';
import { pickCursorColor, syncProfile } from '../supabase/profile';
import { connectRoomChannel, type PartnerPresence } from '../supabase/realtime';
import { applySharedEdit, readSharedRoom, setClaim, type ClaimRecord } from '../supabase/rooms';
import { endSession, joinRoom, kickGuest, leaveRoom, sendHeartbeat } from '../supabase/sessions';
import { defaultAppearance } from './character';
import { dependentChildren } from './placement';
import { publishHostSession, reconcileHostRoom } from './reconcile';
import type { Room } from './room';
import type { ActivePose } from './walk';

export type SessionRole = 'solo' | 'host' | 'guest';

export interface SessionListener {
  onRoomUpdated(room: Room, photos: Map<string, Blob>): void;
  onStateChanged(): void;
  onTerminated(reason: string): void;
}

export function createCoopSession() {
  let role: SessionRole = 'solo';
  let owner = '';
  let room: Room | null = null;
  let sessionId = '';
  let joinCode = '';
  let revision = 0;
  let claims: ClaimRecord[] = [];
  let partner: PartnerPresence | null = null;
  let partnerPose: ActivePose | null = null;
  let reconnecting = false;
  let graceDeadlineMs = 0;
  let savingNet = false;
  let photos = new Map<string, Blob>();
  let channel: ReturnType<typeof connectRoomChannel> | null = null;
  let heartbeatTimer = 0;
  let graceTimer = 0;
  let listener: SessionListener | null = null;

  const partnerName = (uid?: string) => (partner && (!uid || partner.userId === uid) ? partner.displayName : 'Partner');

  function clearTimers() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (graceTimer) clearInterval(graceTimer);
    heartbeatTimer = graceTimer = 0;
  }

  function resetState() {
    clearTimers();
    channel?.disconnect();
    channel = null;
    if (role === 'guest') clearGuestPhotoCache();
    role = 'solo';
    sessionId = joinCode = '';
    claims = [];
    partner = partnerPose = null;
    reconnecting = savingNet = false;
    graceDeadlineMs = 0;
  }

  async function refreshSnapshot() {
    if (role === 'solo' || !room || !navigator.onLine) return;
    try {
      const latest = await readSharedRoom(room.id, sessionId);
      if (!latest.multiplayerEnabled && role === 'guest') {
        resetState();
        listener?.onTerminated('The host ended the shared session.');
        return;
      }
      claims = latest.claims;
      if (latest.revision !== revision) {
        revision = latest.revision;
        room = latest.snapshot;
        photos = await syncSharedPhotos(owner, room, role, photos);
        if (role === 'host') await saveSyncedRoom(owner, room, revision, true);
        listener?.onRoomUpdated(room, photos);
      }
      listener?.onStateChanged();
    } catch (err) {
      if (role === 'guest' && /ended|Removed|expired/i.test(String(err))) {
        resetState();
        listener?.onTerminated('Your shared session ended.');
      }
    }
  }

  function setReconnectState(stale: boolean, graceSec = 60) {
    if (!stale) {
      if (reconnecting) {
        reconnecting = false;
        graceDeadlineMs = 0;
        if (graceTimer) { clearInterval(graceTimer); graceTimer = 0; }
        void refreshSnapshot();
      }
      listener?.onStateChanged();
      return;
    }
    if (!reconnecting) {
      reconnecting = true;
      graceDeadlineMs = Date.now() + graceSec * 1000;
      graceTimer = window.setInterval(() => {
        if (role === 'guest' && Date.now() >= graceDeadlineMs) {
          resetState();
          listener?.onTerminated('Host connection timed out after 60 seconds.');
          return;
        }
        listener?.onStateChanged();
      }, 1000);
    }
    listener?.onStateChanged();
  }

  async function runHeartbeat() {
    if (role === 'solo' || !room) return;
    if (!navigator.onLine) { setReconnectState(true, 60); return; }
    try {
      const hb = await sendHeartbeat(room.id, sessionId);
      claims = hb.claims;
      if (role === 'host') {
        if (!hb.guestId && partner) { partner = null; partnerPose = null; }
        else if (hb.guestId && !partner) {
          partner = { userId: hb.guestId, displayName: 'Guest', cursorColor: '#ce6542', appearance: defaultAppearance(), mode: 'build' };
        }
      }
      setReconnectState(hb.hostStale, hb.graceSeconds);
      if (hb.revision > revision) await refreshSnapshot();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (role === 'guest' && /ended|Removed|expired/i.test(msg)) {
        resetState();
        listener?.onTerminated(/Removed/i.test(msg) ? 'The host removed you from the room.' : 'The shared session ended.');
      } else {
        setReconnectState(true, 60);
      }
    }
  }

  async function openChannel(activeOwner: string, currentMode: 'build' | 'walk') {
    if (!room || !sessionId) return;
    channel?.disconnect();
    const self: PartnerPresence = {
      userId: activeOwner, displayName: accountLabel(),
      cursorColor: pickCursorColor(activeOwner), appearance: await loadCharacter(activeOwner), mode: currentMode,
    };
    channel = connectRoomChannel(room.id, sessionId, self, {
      onRevisionHint(rev) { if (rev > revision) void refreshSnapshot(); },
      onClaimsChanged() { void refreshSnapshot(); },
      onMotion(packet) { partnerPose = packet.pose; listener?.onStateChanged(); },
      onPresence(next) { partner = next; if (!next) partnerPose = null; listener?.onStateChanged(); },
      onSessionEvent(kind) {
        if (role !== 'guest') return;
        resetState();
        listener?.onTerminated(kind === 'kicked' ? 'The host removed you from this session.' : 'The host ended room sharing.');
      },
    });
    clearTimers();
    heartbeatTimer = window.setInterval(() => void runHeartbeat(), 5000);
  }

  return {
    setListener(next: SessionListener | null) { listener = next; },
    getRole: () => role,
    isActive: () => role !== 'solo',
    getJoinCode: () => joinCode,
    getPartner: () => partner,
    getPartnerPose: () => partnerPose,
    getPhotos: () => new Map(photos),
    getClaims: () => claims,
    isReconnecting: () => reconnecting,
    graceRemaining: () => (reconnecting ? Math.max(0, Math.ceil((graceDeadlineMs - Date.now()) / 1000)) : 0),
    refresh: () => runHeartbeat(),
    reconcileHostRoom,
    statusLabel(pendingRecovery = false): string {
      if (reconnecting) return `Reconnecting (${Math.max(0, Math.ceil((graceDeadlineMs - Date.now()) / 1000))}s)`;
      if (savingNet) return 'Saving…';
      if (role !== 'solo') return partner ? `Shared with ${partner.displayName}` : 'Shared · Waiting for guest';
      return pendingRecovery ? 'Recovery pending' : 'Saved on device';
    },

    async hostRoom(activeOwner: string, localRoom: Room, thumb?: string) {
      owner = activeOwner;
      const pub = await publishHostSession(owner, localRoom, thumb);
      role = 'host';
      ({ room, sessionId, joinCode, revision, photos } = pub);
      await openChannel(owner, 'build');
      listener?.onStateChanged();
      return { room, joinCode, divergedCopy: pub.divergedCopy };
    },

    async joinByCode(activeOwner: string, rawCode: string) {
      owner = activeOwner;
      await syncProfile(owner);
      const joined = await joinRoom(rawCode);
      role = 'guest';
      ({ snapshot: room, sessionId, revision } = joined);
      joinCode = '';
      photos = await syncSharedPhotos(owner, room, 'guest', new Map());
      await openChannel(owner, 'build');
      await runHeartbeat();
      return { room, photos };
    },

    itemBlocker(currentRoom: Room, itemId: string): string | null {
      if (role === 'solo') return null;
      const groupIds = new Set([itemId, ...dependentChildren(currentRoom.items, itemId).map(i => i.id)]);
      const conflict = claims.find(c => groupIds.has(c.itemId) && c.userId !== owner);
      return conflict ? `${conflict.slot === 0 ? 'Reserved' : 'Occupied'} by ${partnerName(conflict.userId)}` : null;
    },

    async claimSlot(itemId: string, slot: 0 | 1 | 2, acquire: boolean): Promise<{ ok: boolean; reason?: string }> {
      if (role === 'solo' || !room) return { ok: true };
      if (reconnecting || !navigator.onLine) return { ok: false, reason: 'Reconnecting — wait for host.' };
      const held = acquire ? claims.find(c => c.itemId === itemId && c.slot === slot && c.userId !== owner) : undefined;
      if (held) return { ok: false, reason: `In use by ${partnerName(held.userId)}.` };
      try {
        await setClaim(room.id, sessionId, itemId, slot, acquire);
        await refreshSnapshot();
        channel?.notifyClaims();
        return { ok: true };
      } catch (err) {
        await refreshSnapshot();
        return { ok: false, reason: err instanceof Error ? err.message : 'Could not reserve item.' };
      }
    },

    async uploadPhoto(photoId: string, blob: Blob) {
      if (role !== 'solo' && room) { await uploadSharedPhoto(room.id, photoId, blob); photos.set(photoId, blob); }
    },

    async commitEdit(kind: string, targetId: string | undefined, nextRoom: Room, thumb?: string, opId = crypto.randomUUID()) {
      if (role === 'solo' || !room) return { ok: false, room: nextRoom, reason: 'Not in a shared session.' };
      if (reconnecting || !navigator.onLine) return { ok: false, room, reason: 'Connection lost. Shared edits are paused.' };
      savingNet = true;
      listener?.onStateChanged();
      try {
        const res = await applySharedEdit({ roomId: room.id, sessionId, operationId: opId, expectedRevision: revision, kind, targetId, snapshot: nextRoom });
        revision = res.revision;
        room = res.snapshot;
        photos = await syncSharedPhotos(owner, room, role, photos);
        if (role === 'host') await saveSyncedRoom(owner, room, revision, true, thumb);
        if (res.stale) {
          listener?.onRoomUpdated(room, photos);
          return { ok: false, room, reason: 'Room updated by your partner. Review and retry.' };
        }
        channel?.notifyRevision(revision);
        return { ok: true, room };
      } catch (err) {
        return { ok: false, room, reason: err instanceof Error ? err.message : 'Could not save shared edit.' };
      } finally {
        savingNet = false;
        listener?.onStateChanged();
      }
    },

    setPlayerMode(mode: 'build' | 'walk') {
      if (role !== 'solo' && owner) void loadCharacter(owner).then(app => channel?.updateMode(mode, app));
    },
    broadcastMotion(pose: ActivePose) { if (role !== 'solo' && !reconnecting) channel?.sendMotion(pose); },

    async kickPartner(): Promise<string> {
      if (role !== 'host' || !room) return '';
      channel?.notifySession('kicked');
      const res = await kickGuest(room.id);
      sessionId = res.sessionId;
      joinCode = res.joinCode;
      partner = null;
      partnerPose = null;
      claims = claims.filter(c => c.userId === owner);
      await openChannel(owner, 'build');
      listener?.onStateChanged();
      return joinCode;
    },

    async stopHosting(thumb?: string): Promise<Room | null> {
      if (role !== 'host' || !room) return room;
      channel?.notifySession('ended');
      const finalState = await endSession(room.id);
      const snap = finalState.snapshot ?? room;
      photos = await syncSharedPhotos(owner, snap, 'host', photos);
      const saved = await saveSyncedRoom(owner, snap, finalState.revision || revision, false, thumb);
      resetState();
      listener?.onStateChanged();
      return saved;
    },

    async leaveSession() {
      if (role === 'guest' && room && sessionId) {
        try { await leaveRoom(room.id, sessionId); } catch { /* Ignore offline leave error */ }
      }
      resetState();
      listener?.onStateChanged();
    },
  };
}
