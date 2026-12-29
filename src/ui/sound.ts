import { loadPreferences } from '../state/preferences';

const MUTE_KEY = 'cozy-room:muted';

export type SoundEffect = 'pop' | 'click' | 'rotate' | 'delete' | 'shutter';

let audioCtx: AudioContext | null = null;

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
