import { save } from '../local/rooms';
import type { showRoom } from '../scene/view';
import { validatePlacement } from '../state/placement';
import { backgrounds, defaultBackgroundColor, floors, moods, sizeLabels, sizes, supportsUpperFloor, walls, type Room } from '../state/room';
import { hasUpperFloor, roomOnFloor, upperFloorLayout, type RoomFloor } from '../state/roomFloors';
import type { createCoopSession } from '../state/session';
import settingsMarkup from './roomSettings.html?raw';

export function roomSettings(
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const mount = document.querySelector<HTMLTemplateElement>('#roomSettingsMount')!;
  mount.insertAdjacentHTML('beforebegin', settingsMarkup);
  mount.remove();
  const form = document.querySelector<HTMLFormElement>('#settings')!;
  const name = form.querySelector<HTMLInputElement>('#name')!;
  const submit = form.querySelector<HTMLButtonElement>('#save')!;
  const error = form.querySelector('#saveError')!;
  const cancel = form.querySelector<HTMLButtonElement>('#cancel')!;
  const size = form.querySelector<HTMLSelectElement>('#size')!;
  const sizeFloorHint = form.querySelector<HTMLElement>('#sizeFloorHint')!;
  const upperFloorLabel = form.querySelector<HTMLElement>('#upperFloorLabel')!;
  const upperFloorPlan = form.querySelector<HTMLSelectElement>('#upperFloorPlan')!;
  const balconyControls = form.querySelector<HTMLElement>('#balconyControls')!;
  const balconyWall = form.querySelector<HTMLSelectElement>('#balconyWall')!;
  const balconyPosition = form.querySelector<HTMLInputElement>('#balconyPosition')!;
  const floor = form.querySelector<HTMLSelectElement>('#floorTexture')!;
  const wall = form.querySelector<HTMLSelectElement>('#wallTexture')!;
  const floorColor = form.querySelector<HTMLInputElement>('#floorColor')!;
  const wallColor = form.querySelector<HTMLInputElement>('#wallColor')!;
  const lighting = form.querySelector<HTMLSelectElement>('#lighting')!;
  const background = form.querySelector<HTMLSelectElement>('#roomBackground')!;
  const backgroundColor = form.querySelector<HTMLInputElement>('#backgroundColor')!;
  const syncBackgroundColor = () => { backgroundColor.hidden = background.value !== 'solid'; };

  for (const value of Object.keys(sizes) as Room['size'][]) {
    size.add(new Option(sizeLabels[value] + ' · ' + sizes[value].join(' × ') + ' m', value));
  }
  for (const value of floors) floor.add(new Option(value, value));
  for (const value of walls) wall.add(new Option(value, value));
  for (const value of moods) lighting.add(new Option(value, value));
  for (const [value, label] of Object.entries(backgrounds)) background.add(new Option(label, value));

  return function open(owner: string, original: Room, close: (room?: Room) => void, activeFloor: RoomFloor = 1) {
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
    const existingLayout = creating ? 'balcony' : upperFloorLayout(original);
    const loft = new Option('Loft', 'loft');
    upperFloorPlan.replaceChildren(new Option('Off', 'off'), loft, new Option('Full floor + compact balcony', 'balcony'));
    if (existingLayout === 'original') upperFloorPlan.add(new Option('Original full floor', 'original'));
    upperFloorPlan.value = !creating && hasUpperFloor(original) ? existingLayout : 'off';
    balconyWall.value = String(original.upperFloor?.balconyWall ?? 2);
    balconyPosition.value = String(original.upperFloor?.balconyPosition ?? 50);
    function syncUpperFloor() {
      const selectedSize = size.value as Room['size'];
      const [width, depth] = sizes[selectedSize];
      loft.text = `Loft · ${width} × ${depth / 2} m`;
      upperFloorLabel.hidden = !supportsUpperFloor(selectedSize);
      balconyControls.hidden = upperFloorPlan.value !== 'balcony';
      sizeFloorHint.hidden = upperFloorLabel.hidden || upperFloorPlan.value === 'off';
    }
    syncUpperFloor();
    floor.value = original.floorTexture;
    wall.value = original.wallTexture;
    floorColor.value = original.floorColor;
    wallColor.value = original.wallColor;
    lighting.value = original.lighting;
    background.value = original.background ?? 'studio';
    backgroundColor.value = original.backgroundColor ?? defaultBackgroundColor;
    syncBackgroundColor();
    form.querySelector('#fields')!.scrollTop = 0;
    if (creating) view.display(original, true);
    let previewFloor = activeFloor;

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
        background: background.value as Room['background'],
        backgroundColor: background.value === 'solid' ? backgroundColor.value : original.backgroundColor,
        upperFloor: !supportsUpperFloor(size.value as Room['size']) ? undefined : {
          enabled: upperFloorPlan.value !== 'off',
          balconyWall: Number(balconyWall.value) as 0 | 1 | 2 | 3,
          balconyPosition: balconyPosition.valueAsNumber,
          layout: upperFloorPlan.value === 'loft' || upperFloorPlan.value === 'balcony'
            ? upperFloorPlan.value
            : existingLayout,
        },
      };
    }

    form.oninput = event => {
      error.textContent = '';
      if (event.target === size || event.target === upperFloorPlan) syncUpperFloor();
      if (event.target === background) syncBackgroundColor();
      if (event.target !== name) {
        const next = draft();
        if (!hasUpperFloor(next) || event.target === size) previewFloor = 1;
        else if (event.target === upperFloorPlan || event.target === balconyWall || event.target === balconyPosition) previewFloor = 2;
        const reset = event.target === size || event.target === upperFloorPlan;
        view.display(roomOnFloor(next, previewFloor), reset, { floor: previewFloor });
      }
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
      for (const plan of [next, ...(hasUpperFloor(next) ? [roomOnFloor(next, 2)] : [])]) {
        for (const item of plan.items) {
          const check = validatePlacement(plan, item);
          if (!check.ok) {
            error.textContent = plan !== next
              ? 'Move furniture on Floor 2 before changing the layout. ' + (check.reason ?? '')
              : check.reason ?? 'Existing furniture does not fit.';
            return;
          }
        }
      }
      form.inert = true;
      submit.textContent = 'Saving…';
      try {
        if (!creating && session.isActive()) {
          const shared = await session.commitEdit('finish', undefined, next, await view.thumbnail());
          if (!shared.ok) throw new Error(shared.reason ?? 'Could not save shared finishes.');
          form.hidden = true;
          close(shared.room);
          return;
        }
        const room = await save(owner, next, await view.thumbnail());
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
