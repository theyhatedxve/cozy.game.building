import type { CameraViewMode } from '../state/character';
import type { Room } from '../state/room';
import { nearestWalkPrompt, type ActivePose, type WalkPrompt } from '../state/walk';
import { doorMotion } from '../scene/divisionDoors';

export function createWalkHud() {
  const hud = document.querySelector<HTMLElement>('#walkHud')!;
  const exitBtn = document.querySelector<HTMLButtonElement>('#exitWalk')!;
  const noticeEl = document.querySelector<HTMLElement>('#walkNotice')!;
  const viewBtn = document.querySelector<HTMLButtonElement>('#toggleView')!;
  const actionBtn = document.querySelector<HTMLButtonElement>('#walkAction')!;
  const consumeBtn = document.querySelector<HTMLButtonElement>('#walkConsume')!;

  return {
    hud, exitBtn, noticeEl, viewBtn, actionBtn, consumeBtn,
    sync(
      room: Room | null,
      pose: ActivePose,
      cameraMode: CameraViewMode,
      occupied: (id: string, slot: 1 | 2) => boolean,
      fallbackPrompt?: WalkPrompt | null,
    ) {
      const viewLabel = cameraMode === 'third' ? 'View: Third person' : 'View: First person';
      if (viewBtn.textContent !== viewLabel) viewBtn.textContent = viewLabel;
      const prompt = (room ? nearestWalkPrompt(room, pose, occupied) : null) ?? fallbackPrompt ?? null;
      if (actionBtn.hidden !== !prompt) actionBtn.hidden = !prompt;
      const motion = prompt?.kind === 'door' ? doorMotion(prompt.key) : null;
      const label = motion ?? prompt?.label;
      if (label && actionBtn.textContent !== label) actionBtn.textContent = label;
      actionBtn.disabled = Boolean(pose.jump || motion);
      return prompt;
    },
  };
}
