import type { Room } from '../state/room';
import { planDimensions, upperFloorLayout } from '../state/roomFloors';
import { stairStyles, type StairSettings } from '../state/stairSettings';
import { stairPositionLimits, stairSettingsFor } from '../state/stairs';

export function createStairControls(form: HTMLFormElement) {
  const style = form.querySelector<HTMLSelectElement>('#stairStyle')!;
  const x = form.querySelector<HTMLInputElement>('#stairX')!;
  const topZ = form.querySelector<HTMLInputElement>('#stairZ')!;
  const depth = form.querySelector<HTMLLabelElement>('#stairDepth')!;
  const hint = form.querySelector<HTMLElement>('#loftStairHint')!;
  for (const [value, stair] of Object.entries(stairStyles)) style.add(new Option(stair.label, value));

  function sync(room: Room) {
    const stairs = stairSettingsFor(room);
    const limits = stairPositionLimits(room.size, stairs.style,
      upperFloorLayout(room) === 'balcony' ? planDimensions(room) : room.customSize);
    style.value = stairs.style;
    setRange(x, limits.x, stairs.x);
    setRange(topZ, limits.topZ, stairs.topZ);
    const loft = upperFloorLayout(room) === 'loft';
    depth.hidden = loft;
    hint.hidden = !loft;
    if (loft) x.setAttribute('aria-describedby', hint.id);
    else x.removeAttribute('aria-describedby');
  }

  function read(room: Room, target: EventTarget | null): StairSettings | undefined {
    if (target === style) {
      return stairSettingsFor({ ...room, stairs: { ...stairSettingsFor(room), style: style.value as StairSettings['style'] } });
    }
    if (target === x) return { ...stairSettingsFor(room), x: x.valueAsNumber };
    if (target === topZ) return { ...stairSettingsFor(room), topZ: topZ.valueAsNumber };
    return room.stairs;
  }

  return { sync, read };
}

function setRange(input: HTMLInputElement, limits: { min: number; max: number }, value: number) {
  input.min = limits.min.toFixed(2);
  input.max = limits.max.toFixed(2);
  input.valueAsNumber = value;
}
