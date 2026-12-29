import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CharacterAppearance } from '../state/character';
import type { ActivePose } from '../state/walk';
import { getSupabase } from './auth';

export interface PartnerPresence {
  userId: string;
  displayName: string;
  cursorColor: string;
  appearance: CharacterAppearance;
  mode: 'build' | 'walk';
}

export interface MotionPacket {
  userId: string;
  pose: ActivePose;
  seq: number;
}

export interface ChannelCallbacks {
  onRevisionHint(revision: number): void;
  onClaimsChanged(): void;
  onMotion(packet: MotionPacket): void;
  onPresence(partner: PartnerPresence | null): void;
  onSessionEvent(kind: 'kicked' | 'ended'): void;
}

export function connectRoomChannel(
  roomId: string,
  sessionId: string,
  self: PartnerPresence,
  callbacks: ChannelCallbacks,
) {
  const topic = `room:${roomId}:${sessionId}`;
  let closed = false;
  let lastSendTime = 0;
  let lastSentFloor: ActivePose['floor'];
  let sendSeq = 0;
  let lastPartnerSeq = -1;
  let channel: RealtimeChannel | null = null;
  let localBus: BroadcastChannel | null = null;

  function handleIncoming(event: string, payload: Record<string, unknown>) {
    if (closed || payload.senderId === self.userId) return;
    if (event === 'revision' && typeof payload.revision === 'number') {
      callbacks.onRevisionHint(payload.revision);
    } else if (event === 'claims') {
      callbacks.onClaimsChanged();
    } else if (event === 'session' && (payload.kind === 'kicked' || payload.kind === 'ended')) {
      callbacks.onSessionEvent(payload.kind);
    } else if (event === 'motion') {
      const packet = payload as unknown as MotionPacket;
      if (typeof packet.seq === 'number' && packet.seq > lastPartnerSeq) {
        lastPartnerSeq = packet.seq;
        callbacks.onMotion(packet);
      }
    } else if (event === 'presence') {
      if (payload.leaving) callbacks.onPresence(null);
      else callbacks.onPresence(payload.member as PartnerPresence);
    }
  }

  // Optional same-origin BroadcastChannel assists local multi-tab testing; never grants access.
  if (typeof BroadcastChannel !== 'undefined') {
    localBus = new BroadcastChannel(topic);
    localBus.onmessage = msg => {
      if (!navigator.onLine) return;
      const data = msg.data as { event?: string; payload?: Record<string, unknown> };
      if (data?.event && data.payload) handleIncoming(data.event, data.payload);
    };
  }

  try {
    const supabase = getSupabase();
    channel = supabase.channel(topic, {
      config: { private: true, broadcast: { self: false }, presence: { key: self.userId } },
    });
    channel
      .on('broadcast', { event: 'revision' }, ({ payload }) => handleIncoming('revision', payload))
      .on('broadcast', { event: 'claims' }, ({ payload }) => handleIncoming('claims', payload))
      .on('broadcast', { event: 'motion' }, ({ payload }) => handleIncoming('motion', payload))
      .on('broadcast', { event: 'session' }, ({ payload }) => handleIncoming('session', payload))
      .on('presence', { event: 'sync' }, () => {
        if (!channel || closed) return;
        const state = channel.presenceState<PartnerPresence>();
        let found: PartnerPresence | null = null;
        for (const [uid, list] of Object.entries(state)) {
          if (uid !== self.userId && list[0]) found = list[0];
        }
        callbacks.onPresence(found);
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED' && !closed) {
          void channel?.track(self);
        }
      });
  } catch {
    // Keep heartbeat synchronization active if WebSocket setup fails.
  }

  function emit(event: string, payload: Record<string, unknown>) {
    if (closed || !navigator.onLine) return;
    const message = { ...payload, senderId: self.userId };
    localBus?.postMessage({ event, payload: message });
    void channel?.send({ type: 'broadcast', event, payload: message });
  }

  emit('presence', { member: self });

  return {
    updateMode(mode: 'build' | 'walk', appearance: CharacterAppearance) {
      const updated: PartnerPresence = { ...self, mode, appearance };
      emit('presence', { member: updated });
      if (channel && !closed) void channel.track(updated);
    },
    notifyRevision(revision: number) {
      emit('revision', { revision });
    },
    notifyClaims() {
      emit('claims', {});
    },
    notifySession(kind: 'kicked' | 'ended') {
      emit('session', { kind });
    },
    sendMotion(pose: ActivePose) {
      if (closed || document.visibilityState === 'hidden') return;
      const now = performance.now();
      // Cap transient movement updates to 10 Hz per API contract.
      if (pose.floor === lastSentFloor && now - lastSendTime < 100) return;
      lastSendTime = now;
      lastSentFloor = pose.floor;
      emit('motion', { userId: self.userId, pose, seq: ++sendSeq });
    },
    disconnect() {
      if (closed) return;
      emit('presence', { leaving: true });
      closed = true;
      localBus?.close();
      localBus = null;
      if (channel) {
        void getSupabase().removeChannel(channel);
        channel = null;
      }
    },
  };
}
