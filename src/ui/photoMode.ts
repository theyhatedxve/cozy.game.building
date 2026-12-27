import type { showRoom } from '../scene/view';
import { playSfx } from './sound';

export function createPhotoMode(view: ReturnType<typeof showRoom>) {
  const hud = document.querySelector<HTMLElement>('#photoHud')!;
  const exitBtn = document.querySelector<HTMLButtonElement>('#exitPhotoMode')!;
  const captureBtn = document.querySelector<HTMLButtonElement>('#captureShot')!;
  const review = document.querySelector<HTMLElement>('#captureReview')!;
  const shotImg = document.querySelector<HTMLImageElement>('#capturedImage')!;
  const shotStatus = document.querySelector<HTMLElement>('#captureStatus')!;
  const saveBtn = document.querySelector<HTMLButtonElement>('#saveShot')!;
  const discardBtn = document.querySelector<HTMLButtonElement>('#discardShot')!;
  const overlayLabels = document.querySelector<HTMLElement>('#overlayLabels')!;

  let active = false;
  let capturedDataUrl = '';
  let roomSlug = 'cozy-room';
  let onRestore: (() => void) | null = null;

  function exit() {
    if (!active) return;
    active = false;
    capturedDataUrl = '';
    hud.hidden = true;
    review.hidden = true;
    overlayLabels.hidden = false;
    const cb = onRestore;
    onRestore = null;
    cb?.();
  }

  exitBtn.onclick = exit;

  captureBtn.onclick = () => {
    if (!active) return;
    // Hide HUD and partner labels before capturing the rendered frame.
    hud.hidden = true;
    overlayLabels.hidden = true;
    capturedDataUrl = view.capturePhoto();
    playSfx('shutter');
    shotImg.src = capturedDataUrl;
    shotStatus.textContent = 'Clean frame captured without HUD or player labels.';
    review.hidden = false;
  };

  discardBtn.onclick = () => {
    capturedDataUrl = '';
    review.hidden = true;
    hud.hidden = false;
  };

  saveBtn.onclick = () => {
    if (!capturedDataUrl) return;
    const link = document.createElement('a');
    link.href = capturedDataUrl;
    link.download = `${roomSlug}-${Date.now()}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    playSfx('pop');
    shotStatus.textContent = 'Saved screenshot to device downloads.';
  };

  return {
    isActive: () => active,
    handleBack(): boolean {
      if (!active) return false;
      if (!review.hidden) {
        discardBtn.click();
        return true;
      }
      exit();
      return true;
    },
    open(roomName: string, restorePrevView: () => void) {
      active = true;
      roomSlug = roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cozy-room';
      onRestore = restorePrevView;
      overlayLabels.hidden = true;
      review.hidden = true;
      hud.hidden = false;
    },
  };
}
