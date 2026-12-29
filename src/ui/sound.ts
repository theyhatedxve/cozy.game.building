import { loadPreferences } from '../state/preferences';

const MUTE_KEY = 'cozy-room:muted';

export type SoundEffect = 'pop' | 'click' | 'rotate' | 'delete' | 'shutter' | 'ding';

let audioCtx: AudioContext | null = null;
let waterNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

export function startWaterAudio(kind: 'shower' | 'tub' = 'shower'): void {
  stopWaterAudio();
  if (isMuted()) return;
  const vol = loadPreferences().soundVolume / 100;
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Gentle synthesized pink/bandpass water noise (no external audio assets required)
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.92 * b0 + white * 0.08;
    data[i] = b0 * 2.2;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = kind === 'shower' ? 1450 : 920;
  filter.Q.value = kind === 'shower' ? 0.65 : 1.1;

  const gain = ctx.createGain();
  const target = (kind === 'shower' ? 0.045 : 0.032) * vol;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(target, ctx.currentTime + 0.25);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
  waterNodes = { src, gain };
}

export function stopWaterAudio(): void {
  if (!waterNodes) return;
  const { src, gain } = waterNodes;
  waterNodes = null;
  try {
    const ctx = getAudioContext();
    if (ctx) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      setTimeout(() => {
        try { src.stop(); } catch { /* ignore */ }
      }, 220);
    } else {
      src.stop();
    }
  } catch {
    // ignore already-stopped audio source
  }
}

export function isMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === 'yes';
}

export function setMuted(muted: boolean): void {
  if (muted) localStorage.setItem(MUTE_KEY, 'yes');
  else localStorage.removeItem(MUTE_KEY);
}

function getAudioContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  audioCtx ??= new AudioContext();
  if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function playSfx(effect: SoundEffect): void {
  if (isMuted()) return;
  const vol = loadPreferences().soundVolume / 100;
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  if (effect === 'pop') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.08 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.1);
  } else if (effect === 'click') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    gain.gain.setValueAtTime(0.05 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.start(now);
    osc.stop(now + 0.045);
  } else if (effect === 'rotate') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.linearRampToValueAtTime(460, now + 0.07);
    gain.gain.setValueAtTime(0.06 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (effect === 'delete') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.12);
    gain.gain.setValueAtTime(0.07 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.start(now);
    osc.stop(now + 0.13);
  } else if (effect === 'ding') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1165, now + 0.36);
    gain.gain.setValueAtTime(0.09 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    osc.start(now);
    osc.stop(now + 0.38);
  } else {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.06);
    gain.gain.setValueAtTime(0.05 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}

export function bindMuteButtons(buttons: readonly HTMLButtonElement[]) {
  function sync() {
    const muted = isMuted();
    for (const btn of buttons) {
      btn.textContent = muted ? 'Muted' : 'Sound: On';
      btn.setAttribute('aria-pressed', String(muted));
      btn.setAttribute('aria-label', muted ? 'Unmute sound effects' : 'Mute sound effects');
    }
  }
  for (const btn of buttons) {
    btn.onclick = () => {
      setMuted(!isMuted());
      sync();
      if (!isMuted()) playSfx('click');
    };
  }
  sync();
}
