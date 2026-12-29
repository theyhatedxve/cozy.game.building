import { loadPreferences } from '../state/preferences';
import { isMuted } from './sound';

export type AmbienceId = 'off' | 'rain' | 'fireplace' | 'forest' | 'waves' | 'night' | 'chimes';

export const AMBIENCES: readonly { id: AmbienceId; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'rain', label: 'Soft Rain' },
  { id: 'fireplace', label: 'Fireplace' },
  { id: 'forest', label: 'Pine Wind' },
  { id: 'waves', label: 'Ocean' },
  { id: 'night', label: 'Night' },
  { id: 'chimes', label: 'Warm Pad' },
];

let ctx: AudioContext | null = null;
let currentId: AmbienceId = 'off';
let activeNodes: AudioNode[] = [];
let activeTimer: number | null = null;

function stopCurrent() {
  if (activeTimer !== null) {
    window.clearInterval(activeTimer);
    activeTimer = null;
  }
  for (const node of activeNodes) {
    try {
      if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
        (node as AudioBufferSourceNode).stop();
      }
      node.disconnect();
    } catch {
      // ignore already-stopped nodes
    }
  }
  activeNodes = [];
}

function makeNoiseBuffer(audio: AudioContext, seconds = 2): AudioBuffer {
  const len = audio.sampleRate * seconds;
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Soft pink/brownish noise for cozy warmth
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 2.8;
  }
  return buf;
}

export function getAmbience(): AmbienceId {
  return currentId;
}

export function setAmbience(id: AmbienceId) {
  stopCurrent();
  currentId = id;
  if (id === 'off' || isMuted()) return;
  const vol = loadPreferences().soundVolume / 100;
  if (vol <= 0 || typeof AudioContext === 'undefined') return;

  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

  const master = ctx.createGain();
  master.gain.value = 0.22 * vol;
  master.connect(ctx.destination);
  activeNodes.push(master);

  if (id === 'rain' || id === 'forest' || id === 'waves' || id === 'fireplace') {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, 3);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.6;
    } else if (id === 'forest') {
      filter.type = 'lowpass';
      filter.frequency.value = 520;
    } else if (id === 'waves') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 0.11 * vol;
      lfo.connect(lfoGain);
      lfoGain.connect(master.gain);
      lfo.start();
      activeNodes.push(lfo, lfoGain);
    } else {
      // fireplace warm rumble + soft crackle ticks
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      activeTimer = window.setInterval(() => {
        if (!ctx || isMuted() || currentId !== 'fireplace') return;
        const pop = ctx.createOscillator();
        const g = ctx.createGain();
        pop.type = 'triangle';
        pop.frequency.setValueAtTime(1600 + Math.random() * 1400, ctx.currentTime);
        g.gain.setValueAtTime(0.03 * vol, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0005, ctx.currentTime + 0.03);
        pop.connect(g);
        g.connect(ctx.destination);
        pop.start();
        pop.stop(ctx.currentTime + 0.035);
      }, 420);
    }

    src.connect(filter);
    filter.connect(master);
    src.start();
    activeNodes.push(src, filter);
    return;
  }

  if (id === 'night') {
    // Gentle soft twilight cricket pulse
    activeTimer = window.setInterval(() => {
      if (!ctx || isMuted() || currentId !== 'night') return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 3900 + Math.random() * 240;
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.015 * vol, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    }, 1150);
    return;
  }

  if (id === 'chimes') {
    // Warm cozy pentatonic pad
    const freqs = [220, 277.18, 329.63];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.value = 0.055 * vol;
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      activeNodes.push(osc, g);
    }
  }
}

export function stopAmbience() {
  stopCurrent();
  currentId = 'off';
}
