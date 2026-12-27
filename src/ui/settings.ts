import { save } from '../local/rooms';
import type { showRoom } from '../scene/view';
import { validatePlacement } from '../state/placement';
import { floors, moods, sizes, walls, type Room } from '../state/room';
import type { createCoopSession } from '../state/session';

export function roomSettings(
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const form = document.querySelector<HTMLFormElement>('#settings')!;
  const name = form.querySelector<HTMLInputElement>('#name')!;
  const submit = form.querySelector<HTMLButtonElement>('#save')!;
  const error = form.querySelector('#saveError')!;
  const cancel = form.querySelector<HTMLButtonElement>('#cancel')!;
  const size = form.querySelector<HTMLSelectElement>('#size')!;
  const floor = form.querySelector<HTMLSelectElement>('#floorTexture')!;
  const wall = form.querySelector<HTMLSelectElement>('#wallTexture')!;
  const floorColor = form.querySelector<HTMLInputElement>('#floorColor')!;
  const wallColor = form.querySelector<HTMLInputElement>('#wallColor')!;
  const lighting = form.querySelector<HTMLSelectElement>('#lighting')!;

  for (const [value, dimensions] of Object.entries(sizes)) {
    size.add(new Option(value[0].toUpperCase() + value.slice(1) + ' · ' + dimensions.join(' × ') + ' m', value));
  }
  for (const value of floors) floor.add(new Option(value, value));
  for (const value of walls) wall.add(new Option(value, value));
  for (const value of moods) lighting.add(new Option(value, value));

  return function open(owner: string, original: Room, close: (room?: Room) => void) {
    const creating = !original.updatedAt;
    const isGuest = !creating && session.getRole() === 'guest';
    form.hidden = false;
    form.querySelector('#panelTitle')!.textContent = creating ? 'New room' : 'Finishes & light';
    form.querySelector<HTMLElement>('#sizeLabel')!.hidden = !creating;
    name.readOnly = isGuest;
    submit.textContent = creating ? 'Create' : 'Save';
    error.textContent = '';
    name.value = original.name;
    size.value = original.size;
    floor.value = original.floorTexture;
    wall.value = original.wallTexture;
    floorColor.value = original.floorColor;
    wallColor.value = original.wallColor;
    lighting.value = original.lighting;
    form.querySelector('#fields')!.scrollTop = 0;
    if (creating) view.display(original, true);

    function draft(): Room {
      return {
        ...original,
        name: isGuest ? original.name : name.value.trim(),
        size: size.value as Room['size'],
        floorTexture: floor.value as Room['floorTexture'],
        wallTexture: wall.value as Room['wallTexture'],
        floorColor: floorColor.value,
        wallColor: wallColor.value,
        lighting: lighting.value as Room['lighting'],
      };
    }

    form.oninput = event => {
      error.textContent = '';
      if (event.target !== name) view.display(draft(), event.target === size);
    };

    cancel.onclick = () => {
      form.hidden = true;
      close(creating ? undefined : original);
    };

    form.onsubmit = async event => {
      event.preventDefault();
      if (!name.value.trim()) {
        error.textContent = 'Enter a room name.';
        name.focus();
        return;
      }
      const next = draft();
      for (const item of next.items) {
        const check = validatePlacement(next, item);
        if (!check.ok) {
          error.textContent = check.reason ?? 'Existing furniture does not fit.';
          return;
        }
      }
      form.inert = true;
      submit.textContent = 'Saving…';
      try {
        if (!creating && session.isActive()) {
          const shared = await session.commitEdit('finish', undefined, next, view.thumbnail());
          if (!shared.ok) throw new Error(shared.reason ?? 'Could not save shared finishes.');
          form.hidden = true;
          close(shared.room);
          return;
        }
        const room = await save(owner, next, view.thumbnail());
        form.hidden = true;
        close(room);
      } catch (reason) {
        error.textContent = reason instanceof Error && !(reason instanceof DOMException)
          ? reason.message : 'Could not save. Check device storage and try again.';
        error.scrollIntoView({ block: 'nearest' });
      } finally {
        form.inert = false;
        submit.textContent = creating ? 'Create' : 'Save';
      }
    };
  };
}
