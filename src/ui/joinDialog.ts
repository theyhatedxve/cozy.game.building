import type { Room } from '../state/room';
import type { createCoopSession } from '../state/session';
import { normalizeJoinCode } from '../supabase/sessions';
import { playSfx } from './sound';

export function createJoinDialog(session: ReturnType<typeof createCoopSession>) {
  const dialog = document.querySelector<HTMLElement>('#joinDialog')!;
  const form = document.querySelector<HTMLFormElement>('#joinForm')!;
  const input = document.querySelector<HTMLInputElement>('#joinCodeInput')!;
  const slots = Array.from(document.querySelectorAll<HTMLElement>('#joinCodeSlots .join-slot'));
  const pasteBtn = document.querySelector<HTMLButtonElement>('#pasteJoinCode')!;
  const errorEl = document.querySelector<HTMLElement>('#joinError')!;
  const noteEl = document.querySelector<HTMLElement>('#joinNote')!;
  const submitBtn = document.querySelector<HTMLButtonElement>('#submitJoin')!;
  const submitLabel = submitBtn.querySelector<HTMLSpanElement>('span')!;
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancelJoin')!;

  let activeOwner = '';
  let onJoined: ((room: Room, photos: Map<string, Blob>) => void) | null = null;

  function renderSlots() {
    const value = normalizeJoinCode(input.value);
    const activeIndex = Math.min(value.length, slots.length - 1);
    slots.forEach((slot, idx) => {
      const ch = value[idx] ?? '';
      slot.textContent = ch;
      slot.dataset.filled = ch ? 'true' : 'false';
      slot.dataset.active = idx === activeIndex ? 'true' : 'false';
    });
  }

  function syncOnlineState() {
    const online = navigator.onLine;
    noteEl.textContent = online
      ? 'Enter the 6-character code to decorate together.'
      : 'Offline · Connect to the internet to join.';
    noteEl.dataset.offline = online ? 'false' : 'true';
    submitBtn.disabled = !online;
  }

  input.oninput = () => {
    input.value = normalizeJoinCode(input.value);
    errorEl.textContent = '';
    renderSlots();
  };

  pasteBtn.onclick = async () => {
    playSfx('click');
    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizeJoinCode(text);
      if (!normalized) {
        errorEl.textContent = 'No room code found in clipboard.';
        return;
      }
      input.value = normalized;
      errorEl.textContent = '';
      renderSlots();
      input.focus();
    } catch {
      errorEl.textContent = 'Clipboard unavailable. Type the 6-character code instead.';
      input.focus();
    }
  };

  function close() {
    dialog.hidden = true;
    errorEl.textContent = '';
    input.value = '';
    renderSlots();
  }

  cancelBtn.onclick = () => {
    playSfx('click');
    close();
  };

  // Allow dismissing with Escape or clicking the backdrop outside the card.
  dialog.addEventListener('click', event => {
    if (event.target === dialog && !form.inert) close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !form.inert) close();
  });

  form.onsubmit = async event => {
    event.preventDefault();
    if (!navigator.onLine) {
      syncOnlineState();
      return;
    }
    const code = normalizeJoinCode(input.value);
    if (code.length !== 6) {
      errorEl.textContent = 'Enter all 6 letters or numbers.';
      renderSlots();
      input.focus();
      return;
    }
    form.inert = true;
    submitLabel.textContent = 'Joining…';
    errorEl.textContent = '';
    try {
      const res = await session.joinByCode(activeOwner, code);
      playSfx('pop');
      const cb = onJoined;
      close();
      cb?.(res.room, res.photos);
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : 'Could not join room. Check the code and retry.';
    } finally {
      form.inert = false;
      submitLabel.textContent = 'Join room';
    }
  };

  return {
    isOpen: () => !dialog.hidden,
    close,
    open(owner: string, joined: (room: Room, photos: Map<string, Blob>) => void) {
      activeOwner = owner;
      onJoined = joined;
      input.value = '';
      errorEl.textContent = '';
      syncOnlineState();
      renderSlots();
      dialog.hidden = false;
      input.focus();
    },
  };
}
