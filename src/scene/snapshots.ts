export function roomThumbnail(canvas: HTMLCanvasElement) {
  const image = document.createElement('canvas');
  image.width = 360;
  image.height = 220;
  const ctx = image.getContext('2d')!;
  const scale = Math.min(image.width / canvas.width, image.height / canvas.height);
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  ctx.drawImage(canvas, (360 - width) / 2, (220 - height) / 2, width, height);
  return image.toDataURL('image/webp', 0.8);
}

export function roomPhoto(canvas: HTMLCanvasElement, mood = 'day') {
  const out = document.createElement('canvas');
  out.width = canvas.width || 1280;
  out.height = canvas.height || 720;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = mood === 'night' ? '#29364a' : mood === 'sunset' ? '#f4c3a2' : '#f4efe6';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
