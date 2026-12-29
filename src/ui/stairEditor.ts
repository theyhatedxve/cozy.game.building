import { validatePlacement } from '../state/placement';
import type { Room } from '../state/room';
import { activeUpperLayout, hasUpperFloor, roomOnFloor } from '../state/roomFloors';
import { createStairControls } from './stairControls';
import markup from './stairEditor.html?raw';

export function createStairEditor(
  getRoom: () => Room | null,
  refresh: () => void,
  commit: (room: Room) => void,
) {
  document.body.insertAdjacentHTML('beforeend', markup);
  const dialog = document.querySelector<HTMLDialogElement>('#stairEditor')!;
  const form = dialog.querySelector('form')!;
  const controls = createStairControls(form);
  const error = form.querySelector('#stairError')!;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Stairs';
  button.hidden = true;
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', dialog.id);
  document.querySelector('#reset')!.after(button);
  let draft: Room | null = null;

  function dismiss() {
    if (!dialog.open) return false;
    draft = null;
    dialog.close();
    return true;
  }

  function cancel() {
    if (dismiss()) refresh();
  }

  button.onclick = () => {
    const room = getRoom();
    if (!room || !hasUpperFloor(room) || dialog.open) return;
    draft = room;
    controls.sync(room);
    error.textContent = '';
    dialog.showModal();
  };
  form.oninput = event => {
    if (!draft) return;
    draft = { ...draft, stairs: controls.read(draft, event.target) };
    controls.sync(draft);
    error.textContent = '';
    refresh();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (!draft) return;
    if (draft === getRoom()) { cancel(); return; }
    for (const plan of [draft, roomOnFloor(draft, 2)]) {
      for (const item of plan.items) {
        const check = validatePlacement(plan, item);
        if (!check.ok) {
          const floor = activeUpperLayout(plan) ? 2 : 1;
          error.textContent = `Floor ${floor}: ${check.reason ?? 'Furniture blocks this change.'}`;
          return;
        }
      }
    }
    const next = draft;
    dismiss();
    commit(next);
  };
  form.querySelector<HTMLButtonElement>('#cancelStair')!.onclick = cancel;
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancel(); });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  });

  return {
    open: () => button.click(),
    cancel,
    dismiss,
    preview: () => draft,
    update(room: Room | null, blocked: boolean) {
      button.hidden = !room || !hasUpperFloor(room);
      button.disabled = blocked;
    },
  };
}
