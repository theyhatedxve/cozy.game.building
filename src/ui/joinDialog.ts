import type { Room } from '../state/room';
import type { createCoopSession } from '../state/session';
import { normalizeJoinCode } from '../supabase/sessions';
import { playSfx } from './sound';

export function createJoinDialog(session: ReturnType<typeof createCoopSession>) {
  const dialog = document.querySelector<HTMLElement>('#joinDialog')!;
  const form = document.querySelector<HTMLFormElement>('#joinForm')!;
  const input = document.querySelector<HTMLInputElement>('#joinCodeInput')!;
  const errorEl = document.querySelector<HTMLElement>('#joinError')!;
  const noteEl = document.querySelector<HTMLElement>('#joinNote')!;
  const submitBtn = document.querySelector<HTMLButtonElement>('#submitJoin')!;
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancelJoin')!;

  let activeOwner = '';
  let onJoined: ((room: Room, photos: Map<string, Blob>) => void) | null = null;

  function syncOnlineState() {
    const online = navigator.onLine;
    noteEl.textContent = online
      ? 'Enter your partner’s 6-character code to decorate together.'
      : 'Offline · Connect to the internet to join a shared room.';
    submitBtn.disabled = !online;
  }

  input.oninput = () => {
    input.value = normalizeJoinCode(input.value);
    errorEl.textContent = '';
  };

  function close() {
    dialog.hidden = true;
    errorEl.textContent = '';
    input.value = '';
  }

  cancelBtn.onclick = close;

  form.onsubmit = async event => {
    event.preventDefault();
    if (!navigator.onLine) {
      syncOnlineState();
      return;
    }
    const code = normalizeJoinCode(input.value);
    if (code.length !== 6) {
      errorEl.textContent = 'Enter all 6 letters or numbers.';
      input.focus();
      return;
    }
    form.inert = true;
    submitBtn.textContent = 'Joining…';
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
      submitBtn.textContent = 'Join';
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
      dialog.hidden = false;
      input.focus();
    },
  };
}
