import { compressPhoto, savePhoto } from '../local/media';

export function framePhotoPicker() {
  const input = document.querySelector<HTMLInputElement>('#photoInput')!;
  const dialog = document.querySelector<HTMLElement>('#photoDialog')!;
  const preview = document.querySelector<HTMLImageElement>('#photoPreview')!;
  const meta = document.querySelector<HTMLElement>('#photoMeta')!;
  const error = document.querySelector<HTMLElement>('#photoError')!;
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancelPhoto')!;
  const confirmBtn = document.querySelector<HTMLButtonElement>('#confirmPhoto')!;

  let activeUrl = '';
  let activeBlob: Blob | null = null;
  let onDone: ((result?: { photoId: string; blob: Blob }) => Promise<void> | void) | null = null;
  let activeOwner = '';
  let activeRoomId = '';
  let sharedMode = false;
  let persistLocal = true;
  let uploadShared: ((photoId: string, blob: Blob) => Promise<void>) | null = null;

  function cleanup() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = '';
    activeBlob = null;
    input.value = '';
    dialog.hidden = true;
  }

  function cancel() {
    const cb = onDone;
    onDone = null;
    cleanup();
    void cb?.(undefined);
  }

  cancelBtn.onclick = cancel;

  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) {
      cancel();
      return;
    }
    dialog.hidden = false;
    error.textContent = '';
    meta.textContent = 'Compressing photo…';
    confirmBtn.disabled = true;
    preview.hidden = true;
    try {
      const result = await compressPhoto(file);
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      activeUrl = result.previewUrl;
      activeBlob = result.blob;
      preview.src = activeUrl;
      preview.hidden = false;
      const kb = Math.max(1, Math.round(result.blob.size / 1024));
      meta.textContent = sharedMode
        ? `Compressed JPEG · ${kb} KB · Visible to your partner and retained in the host’s room.`
        : `Compressed JPEG · ${kb} KB · Saved privately on this device.`;
      confirmBtn.disabled = false;
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : 'Could not prepare that photo.';
      meta.textContent = 'Your previous frame photo is unchanged.';
      confirmBtn.disabled = true;
    }
  };

  confirmBtn.onclick = async () => {
    if (!activeBlob || !onDone) return;
    confirmBtn.disabled = true;
    error.textContent = '';
    try {
      const blob = activeBlob;
      const photoId = persistLocal
        ? await savePhoto(activeOwner, activeRoomId, blob)
        : crypto.randomUUID();
      if (sharedMode && uploadShared) {
        await uploadShared(photoId, blob);
      }
      const cb = onDone;
      onDone = null;
      cleanup();
      await cb({ photoId, blob });
    } catch (reason) {
      error.textContent = reason instanceof Error
        ? `${reason.message} Previous photo kept.`
        : 'Could not save or upload photo. Previous photo kept.';
      confirmBtn.disabled = false;
    }
  };

  return {
    isOpen: () => !dialog.hidden,
    cancel,
    pick(
      owner: string,
      roomId: string,
      options: { shared?: boolean; persistLocal?: boolean; uploader?: (photoId: string, blob: Blob) => Promise<void> },
      done: (result?: { photoId: string; blob: Blob }) => Promise<void> | void,
    ) {
      activeOwner = owner;
      activeRoomId = roomId;
      sharedMode = Boolean(options.shared);
      persistLocal = options.persistLocal ?? true;
      uploadShared = options.uploader ?? null;
      onDone = done;
      input.value = '';
      input.click();
    },
  };
}
