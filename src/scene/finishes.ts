import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Room } from '../state/room';

type Finish = Room['wallTexture'] | Room['floorTexture'];

export function pattern(finish: Finish, width: number, height: number) {
  if (finish === 'matte') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  if (finish === 'rug') {
    ctx.fillStyle = '#48302520';
    for (let i = 0; i < 256; i += 4) {
      ctx.fillRect(i, 0, 2, 256);
      ctx.fillRect(0, i, 256, 2);
    }
  } else {
    const brick = finish === 'brick';
    const wood = finish === 'wood';
    const w = wood ? 256 : 64;
    const h = brick ? 32 : 64;
    ctx.fillStyle = brick ? '#fff' : '#947860';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += h) {
      const shift = finish === 'tile' ? 0 : (y / h % 2) * w / 2;
      for (let x = -shift; x < 256; x += w) {
        const shade = (Math.abs(x + 3 * y) / 16) % 5;
        const value = (brick ? 214 : 255) - shade * 5;
        ctx.fillStyle = 'rgb(' + [value, value, value].join(',') + ')';
        const gap = wood ? 1 : 3;
        ctx.fillRect(x, y, w - gap, h - gap);
      }
      if (wood) {
        ctx.fillStyle = '#78412418';
        for (let i = 0; i < 11; i++) {
          ctx.fillRect((i * 73 + y) % 256, y + 5 * i + 3, 32 + i * 6, 1);
        }
      }
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  const metres = finish === 'wood' ? 1.6 : 2;
  texture.repeat.set(width / metres, height / metres);
  return texture;
}
