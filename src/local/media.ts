import { openSaves } from './rooms';

const MAX_EDGE = 1280;
const MAX_BYTES = 1024 * 1024;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode that image file.'));
    };
    img.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode photo.'));
    }, 'image/jpeg', quality);
  });
}

export async function compressPhoto(file: File): Promise<{ blob: Blob; previewUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose a PNG, JPEG or WebP image.');
  }
  const img = await loadImage(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) throw new Error('That image has invalid dimensions.');

  const targetAspect = 0.82;
  const srcAspect = srcW / srcH;
  let cropW = srcW;
  let cropH = srcH;
  if (srcAspect > targetAspect * 1.35) cropW = Math.round(srcH * targetAspect * 1.2);
  else if (srcAspect < targetAspect * 0.65) cropH = Math.round(srcW / (targetAspect * 0.8));
  const sx = Math.floor((srcW - cropW) / 2);
  const sy = Math.floor((srcH - cropH) / 2);

  const scale = Math.min(1, MAX_EDGE / Math.max(cropW, cropH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(cropW * scale));
  canvas.height = Math.max(16, Math.round(cropH * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffcf6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

  let blob = await canvasToJpeg(canvas, 0.82);
  if (blob.size > MAX_BYTES) blob = await canvasToJpeg(canvas, 0.62);
  if (blob.size > MAX_BYTES) throw new Error('Photo is still larger than 1 MB after compression.');
  return { blob, previewUrl: URL.createObjectURL(blob) };
}

export async function savePhoto(owner: string, roomId: string, blob: Blob, fixedId?: string): Promise<string> {
  const photoId = fixedId ?? crypto.randomUUID();
  const db = await openSaves();
  try {
    await db.put('photos', {
      owner,
      roomId,
      photoId,
      blob,
      createdAt: new Date().toISOString(),
    });
    return photoId;
  } finally {
    db.close();
  }
}

export async function loadRoomPhotos(owner: string, roomId: string): Promise<Map<string, Blob>> {
  const db = await openSaves();
  try {
    const records = await db.getAllFromIndex('photos', 'room', [owner, roomId]);
    const map = new Map<string, Blob>();
    for (const record of records) {
      if (record.blob instanceof Blob) map.set(record.photoId, record.blob);
    }
    return map;
  } finally {
    db.close();
  }
}
