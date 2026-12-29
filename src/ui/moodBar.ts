import type { Room } from '../state/room';
import { playSfx } from './sound';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const MOODS: readonly { id: Room['lighting']; label: string; defaultMinute: number; svg: string }[] = [
  {
    id: 'day',
    label: 'Day',
    defaultMinute: 10 * 60, // 10:00
    svg: `<svg ${S}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.07 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/></svg>`,
  },
  {
    id: 'sunset',
    label: 'Afternoon / Sunset',
    defaultMinute: 17 * 60 + 30, // 17:30
    svg: `<svg ${S}><path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>`,
  },
  {
    id: 'night',
    label: 'Night',
    defaultMinute: 21 * 60 + 30, // 21:30
    svg: `<svg ${S}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  },
];

const CLOCK_KEY = 'cozy-room:app-clock';
const MINUTES_PER_DAY = 24 * 60;

function lightingForMinute(minute: number): Room['lighting'] {
  const h = (minute % MINUTES_PER_DAY) / 60;
  if (h >= 6 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'sunset';
  return 'night';
}

function formatClock(minute: number): string {
  const m = ((Math.floor(minute) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function loadAppMinute(): number {
  try {
    const raw = Number(localStorage.getItem(CLOCK_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw < MINUTES_PER_DAY) return raw;
  } catch {
    // ignore storage errors
  }
  return 10 * 60;
}

export function createMoodBar(onPick: (lighting: Room['lighting']) => void) {
  const host = document.querySelector<HTMLElement>('#editor')!;
  const bar = document.createElement('div');
  bar.id = 'moodBar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'In-app time & lighting');

  let appMinute = loadAppMinute();
  let autoCycle = false;
  let timerId: number | null = null;
  let lastMood: Room['lighting'] = lightingForMinute(appMinute);

  for (const mood of MOODS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.mood = mood.id;
    btn.title = mood.label;
    btn.setAttribute('aria-label', mood.label);
    btn.innerHTML = mood.svg;
    btn.onclick = () => {
      playSfx('click');
      appMinute = mood.defaultMinute;
      lastMood = mood.id;
      try { localStorage.setItem(CLOCK_KEY, String(appMinute)); } catch { /* ignore */ }
      syncClock();
      onPick(mood.id);
    };
    bar.append(btn);
  }

  const clockBtn = document.createElement('button');
  clockBtn.type = 'button';
  clockBtn.id = 'appClockBtn';
  clockBtn.title = 'Toggle simulated Day / Afternoon / Night cycle (in-app clock)';
  clockBtn.setAttribute('aria-pressed', 'false');
  bar.append(clockBtn);

  function syncClock() {
    clockBtn.textContent = `${autoCycle ? '❚❚ ' : '▶ '}${formatClock(appMinute)}`;
    clockBtn.setAttribute('aria-pressed', String(autoCycle));
    clockBtn.setAttribute(
      'aria-label',
      `In-app time ${formatClock(appMinute)}. ${autoCycle ? 'Pause' : 'Start'} automatic time cycle`,
    );
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    // Advances 15 in-app minutes every 1 second (1 full cozy day in ~96s).
    timerId = window.setInterval(() => {
      if (bar.hidden) return;
      appMinute = (appMinute + 15) % MINUTES_PER_DAY;
      try { localStorage.setItem(CLOCK_KEY, String(appMinute)); } catch { /* ignore */ }
      syncClock();
      const nextMood = lightingForMinute(appMinute);
      if (nextMood !== lastMood) {
        lastMood = nextMood;
        onPick(nextMood);
      }
    }, 1000);
  }

  clockBtn.onclick = () => {
    playSfx('click');
    autoCycle = !autoCycle;
    if (autoCycle) startTimer();
    else stopTimer();
    syncClock();
  };

  syncClock();
  host.append(bar);

  return {
    update(room: Room | null) {
      bar.hidden = !room;
      const active = room?.lighting ?? 'day';
      lastMood = active;
      bar.querySelectorAll<HTMLButtonElement>('button[data-mood]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.mood === active));
      });
      syncClock();
    },
  };
}
