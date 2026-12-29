import {
  AdditiveBlending, CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PointLight, SRGBColorSpace,
} from 'three';
import type { Room, RoomBackground } from '../state/room';

const CLOCK_KEY = 'cozy-room:app-clock';
const MINUTES_PER_DAY = 24 * 60;

interface SkyStop {
  hour: number;
  top: string;
  mid: string;
  bot: string;
  sunGlow: string;
  beamColor: string;
  beamOpacity: number;
  lightIntensity: number;
}

const SKY_STOPS: readonly SkyStop[] = [
  { hour: 0,    top: '#0f172a', mid: '#1c2b48', bot: '#2c3e5e', sunGlow: '#7b9acc', beamColor: '#8ba8d8', beamOpacity: 0.14, lightIntensity: 0.42 },
  { hour: 5.5,  top: '#243054', mid: '#7d5a73', bot: '#d98f6d', sunGlow: '#ffbc82', beamColor: '#ffbe84', beamOpacity: 0.28, lightIntensity: 1.25 },
  { hour: 7.5,  top: '#4f9fd6', mid: '#97d3ec', bot: '#e8f3f7', sunGlow: '#fff4c8', beamColor: '#fff2c4', beamOpacity: 0.26, lightIntensity: 1.15 },
  { hour: 12,   top: '#5ca9dd', mid: '#a3dcf2', bot: '#eef8fc', sunGlow: '#fffbe0', beamColor: '#fff5cf', beamOpacity: 0.24, lightIntensity: 1.05 },
  { hour: 16.5, top: '#6390c4', mid: '#c8a69e', bot: '#f5cc96', sunGlow: '#ffd485', beamColor: '#ffc87a', beamOpacity: 0.34, lightIntensity: 1.75 },
  { hour: 18,   top: '#4d5180', mid: '#c47170', bot: '#f5a569', sunGlow: '#ffe29e', beamColor: '#ff9d54', beamOpacity: 0.42, lightIntensity: 2.35 },
  { hour: 19.5, top: '#1e2745', mid: '#4e4268', bot: '#9e6268', sunGlow: '#f2a47e', beamColor: '#c98888', beamOpacity: 0.18, lightIntensity: 0.85 },
  { hour: 24,   top: '#0f172a', mid: '#1c2b48', bot: '#2c3e5e', sunGlow: '#7b9acc', beamColor: '#8ba8d8', beamOpacity: 0.14, lightIntensity: 0.42 },
];

const STARS: readonly [number, number, number, number][] = [
  [24, 24, 1.5, 0.2], [58, 36, 1.2, 1.1], [94, 18, 1.7, 2.3], [132, 32, 1.1, 0.8],
  [172, 22, 1.5, 3.0], [212, 40, 1.3, 1.7], [42, 62, 1.0, 2.7], [116, 56, 1.2, 0.5],
  [188, 66, 1.4, 1.9], [234, 28, 1.2, 2.9], [78, 76, 1.0, 1.4], [150, 74, 1.1, 3.4],
];

const tmpA = new Color();
const tmpB = new Color();

function lerpColor(hexA: string, hexB: string, t: number): string {
  tmpA.set(hexA).lerp(tmpB.set(hexB), t);
  return `#${tmpA.getHexString()}`;
}

function sampleSky(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let a = SKY_STOPS[0];
  let b = SKY_STOPS[1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (h >= SKY_STOPS[i].hour && h <= SKY_STOPS[i + 1].hour) {
      a = SKY_STOPS[i];
      b = SKY_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, b.hour - a.hour);
  const t = Math.max(0, Math.min(1, (h - a.hour) / span));
  return {
    top: lerpColor(a.top, b.top, t),
    mid: lerpColor(a.mid, b.mid, t),
    bot: lerpColor(a.bot, b.bot, t),
    sunGlow: lerpColor(a.sunGlow, b.sunGlow, t),
    beamColor: lerpColor(a.beamColor, b.beamColor, t),
    beamOpacity: a.beamOpacity + (b.beamOpacity - a.beamOpacity) * t,
    lightIntensity: a.lightIntensity + (b.lightIntensity - a.lightIntensity) * t,
  };
}

function readClockHour(fallback: Room['lighting']): number {
  try {
    const raw = Number(localStorage.getItem(CLOCK_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw < MINUTES_PER_DAY) return raw / 60;
  } catch {
    // ignore storage errors
  }
  return fallback === 'sunset' ? 17.8 : fallback === 'night' ? 22 : 10.5;
}

interface WindowBinding {
  skyMat: MeshStandardMaterial | MeshPhysicalMaterial;
  glow: PointLight;
  beamMat: MeshBasicMaterial;
  fallback: Room['lighting'];
  seeThrough?: boolean;
}

export function createWindowGlassMaterial(): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: '#c4e6f8',
    roughness: 0.04,
    metalness: 0.06,
    reflectivity: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.5,
    side: DoubleSide,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    emissive: '#ffd296',
    emissiveIntensity: 0.1,
  });
}

const W = 256;
const H = 192;
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;
let sharedTex: CanvasTexture | null = null;
let sharedBeamTex: CanvasTexture | null = null;
let activeBg: RoomBackground = 'studio';
let activeBgColor = '#c8c9e8';
let rafId: number | null = null;
let lastDraw = 0;
let renderCallback: (() => void) | null = null;
const bindings = new Set<WindowBinding>();

function ensureBeamTexture(): CanvasTexture {
  if (!sharedBeamTex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    ctx.save();
    ctx.filter = 'blur(14px)';
    const grad = ctx.createLinearGradient(0, 14, 0, 238);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.58)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.18)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(46, 16);
    ctx.lineTo(210, 16);
    ctx.lineTo(234, 236);
    ctx.lineTo(22, 236);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.filter = 'blur(7px)';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(122, 14, 12, 224);
    ctx.fillRect(26, 106, 204, 11);
    ctx.restore();

    sharedBeamTex = new CanvasTexture(c);
    sharedBeamTex.colorSpace = SRGBColorSpace;
  }
  return sharedBeamTex;
}

function drawThemeHorizon(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  nightAlpha: number,
  isSunset: boolean,
  sunGlow: string,
) {
  const tint = (dayHex: string, sunsetHex: string, nightHex: string) => {
    if (nightAlpha > 0.05) return lerpColor(isSunset ? sunsetHex : dayHex, nightHex, nightAlpha);
    return isSunset ? sunsetHex : dayHex;
  };

  if (activeBg === 'beach') {
    const seaGrad = ctx.createLinearGradient(0, H * 0.64, 0, H * 0.88);
    seaGrad.addColorStop(0, tint('#2ca6c9', '#99647a', '#162840'));
    seaGrad.addColorStop(1, tint('#59cce0', '#c98878', '#1d3752'));
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, H * 0.64, W, H * 0.24);
    ctx.fillStyle = `rgba(255, 248, 220, ${nightAlpha > 0.5 ? 0.25 : 0.45})`;
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 44 + timeSec * (6 + i)) % (W + 30)) - 15;
      ctx.fillRect(wx, H * (0.68 + (i % 3) * 0.05), 18, 2);
    }
    ctx.fillStyle = tint('#edd3a4', '#d9a47c', '#3d3e4f');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.85);
    ctx.quadraticCurveTo(W * 0.5, H * 0.8, W, H * 0.87);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    const palmCol = tint('#3d6e47', '#4a353b', '#121c29');
    const sway = Math.sin(timeSec * 1.4) * 3;
    for (const [px, dir] of [[18, 1], [W - 18, -1]] as const) {
      ctx.strokeStyle = tint('#7d5234', '#52342c', '#181d26');
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px, H);
      ctx.quadraticCurveTo(px + dir * 10, H * 0.62, px + dir * 24 + sway, H * 0.36);
      ctx.stroke();
      ctx.fillStyle = palmCol;
      const tx = px + dir * 24 + sway;
      const ty = H * 0.36;
      for (const a of [-2.4, -1.6, -0.7, 0.2, 1.0]) {
        ctx.beginPath();
        ctx.ellipse(tx + Math.cos(a) * 18, ty + Math.sin(a) * 10, 20, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (activeBg === 'garden') {
    ctx.fillStyle = tint('#7cb86e', '#828759', '#1c3029');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    ctx.quadraticCurveTo(W * 0.35, H * 0.54, W * 0.72, H * 0.68);
    ctx.quadraticCurveTo(W * 0.88, H * 0.74, W, H * 0.64);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#5ea355', '#6b7048', '#15241f');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.8);
    ctx.quadraticCurveTo(W * 0.55, H * 0.72, W, H * 0.84);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#488747', '#54593c', '#101d19');
    for (const [bx, by, br] of [[24, H * 0.86, 22], [52, H * 0.9, 18], [W - 26, H * 0.84, 26], [W - 60, H * 0.92, 18]] as const) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    if (nightAlpha < 0.7) {
      ctx.fillStyle = tint('#ffd97d', '#ffb380', '#968a5c');
      for (const [fx, fy] of [[32, H * 0.86], [76, H * 0.9], [160, H * 0.88], [218, H * 0.84]] as const) {
        ctx.beginPath();
        ctx.arc(fx, fy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (activeBg === 'lake') {
    ctx.fillStyle = tint('#6b8ea8', '#7a627a', '#1b263b');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    ctx.lineTo(48, H * 0.44);
    ctx.lineTo(98, H * 0.62);
    ctx.lineTo(164, H * 0.38);
    ctx.lineTo(222, H * 0.6);
    ctx.lineTo(W, H * 0.48);
    ctx.lineTo(W, H * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#5799ba', '#b37a78', '#152338');
    ctx.fillRect(0, H * 0.7, W, H * 0.3);
    ctx.fillStyle = sunGlow + '55';
    ctx.fillRect(W * 0.38, H * 0.74, W * 0.24, 3);
    ctx.fillRect(W * 0.42, H * 0.8, W * 0.16, 2.5);
    ctx.fillStyle = tint('#2a5443', '#362e38', '#0d171c');
    for (const [tx, th] of [[14, 46], [34, 38], [52, 32], [W - 16, 48], [W - 38, 36]] as const) {
      ctx.beginPath();
      ctx.moveTo(tx, H - th - 14);
      ctx.lineTo(tx - 13, H - 12);
      ctx.lineTo(tx + 13, H - 12);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (activeBg === 'desert') {
    ctx.fillStyle = tint('#c97a57', '#a85a4a', '#2e2433');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.74);
    ctx.lineTo(28, H * 0.56);
    ctx.lineTo(84, H * 0.56);
    ctx.lineTo(106, H * 0.72);
    ctx.lineTo(168, H * 0.72);
    ctx.lineTo(188, H * 0.52);
    ctx.lineTo(234, H * 0.52);
    ctx.lineTo(W, H * 0.7);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#e5aa6e', '#c97c52', '#3a2b38');
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78);
    ctx.quadraticCurveTo(W * 0.35, H * 0.7, W * 0.7, H * 0.82);
    ctx.quadraticCurveTo(W * 0.88, H * 0.86, W, H * 0.78);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#4e754a', '#4a3d33', '#161b21');
    ctx.fillRect(W - 42, H * 0.58, 7, 42);
    ctx.fillRect(W - 52, H * 0.68, 10, 5);
    ctx.fillRect(W - 52, H * 0.62, 5, 11);
    ctx.fillRect(W - 35, H * 0.65, 10, 5);
    ctx.fillRect(W - 30, H * 0.59, 5, 11);
    return;
  }

  if (activeBg === 'city') {
    const farBld = tint('#7c8fa6', '#69536e', '#1a2236');
    ctx.fillStyle = farBld;
    for (const [bx, bw, bh] of [[6, 30, 74], [44, 34, 92], [88, 28, 68], [134, 38, 98], [182, 32, 78], [220, 32, 86]] as const) {
      ctx.fillRect(bx, H - bh, bw, bh);
    }
    const nearBld = tint('#55657a', '#4a3a52', '#111726');
    ctx.fillStyle = nearBld;
    const buildings: readonly [number, number, number][] = [
      [0, 36, 56], [34, 28, 82], [68, 40, 62], [116, 32, 88], [156, 42, 66], [204, 52, 74],
    ];
    for (const [bx, bw, bh] of buildings) {
      ctx.fillRect(bx, H - bh, bw, bh);
      if (nightAlpha > 0.15 || isSunset) {
        const winAlpha = Math.max(nightAlpha * 0.85, isSunset ? 0.5 : 0);
        ctx.fillStyle = `rgba(255, 224, 148, ${winAlpha.toFixed(2)})`;
        for (let wy = H - bh + 8; wy < H - 10; wy += 11) {
          for (let wx = bx + 6; wx < bx + bw - 8; wx += 9) {
            if (((wx * 7 + wy * 3) % 5) !== 0) ctx.fillRect(wx, wy, 4.5, 5.5);
          }
        }
        ctx.fillStyle = nearBld;
      }
    }
  }
}

function ensureTexture(): CanvasTexture {
  if (!sharedTex) {
    sharedCanvas = document.createElement('canvas');
    sharedCanvas.width = W;
    sharedCanvas.height = H;
    sharedCtx = sharedCanvas.getContext('2d')!;
    sharedTex = new CanvasTexture(sharedCanvas);
    sharedTex.colorSpace = SRGBColorSpace;
  }
  return sharedTex;
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 16 * s, 0, Math.PI * 2);
  ctx.arc(x + 17 * s, y - 5 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 35 * s, y + 1 * s, 14 * s, 0, Math.PI * 2);
  ctx.arc(x - 15 * s, y + 3 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
}

function paintSky(timeSec: number, fallback: Room['lighting']) {
  const ctx = sharedCtx;
  if (!ctx || !sharedTex) return;
  const hour = readClockHour(fallback);
  const atm = sampleSky(hour);

  // 1. Continuous atmospheric sky gradient (blended with custom solid background color when chosen)
  const topCol = activeBg === 'solid' ? lerpColor(atm.top, activeBgColor, 0.55) : atm.top;
  const midCol = activeBg === 'solid' ? lerpColor(atm.mid, activeBgColor, 0.55) : atm.mid;
  const botCol = activeBg === 'solid' ? lerpColor(atm.bot, activeBgColor, 0.45) : atm.bot;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.55, midCol);
  grad.addColorStop(1, botCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Twinkling stars at dusk / night
  const nightAlpha = hour < 6 ? Math.max(0, 1 - hour / 6) : hour > 18.2 ? Math.min(1, (hour - 18.2) / 1.8) : 0;
  if (nightAlpha > 0.02) {
    for (const [sx, sy, sr, phase] of STARS) {
      const twinkle = 0.55 + 0.45 * Math.sin(timeSec * 2.2 + phase);
      ctx.fillStyle = `rgba(255, 250, 224, ${(nightAlpha * twinkle * 0.92).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Moving Sun arc (05:30 -> 18:30)
  if (hour >= 5.2 && hour <= 19.2) {
    const p = Math.max(0, Math.min(1, (hour - 5.2) / 14));
    const sunX = 24 + p * (W - 48);
    const sunY = H * 0.86 - Math.sin(p * Math.PI) * (H * 0.64);
    const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 56);
    halo.addColorStop(0, 'rgba(255, 250, 222, 0.96)');
    halo.addColorStop(0.32, atm.sunGlow + 'bb');
    halo.addColorStop(1, atm.sunGlow + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff9df';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Moving Moon arc at night
  if (nightAlpha > 0.08) {
    const np = hour >= 18 ? (hour - 18) / 12 : (hour + 6) / 12;
    const moonX = 36 + np * (W - 72);
    const moonY = H * 0.64 - Math.sin(np * Math.PI) * (H * 0.42);
    ctx.save();
    ctx.globalAlpha = nightAlpha;
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = atm.top;
    ctx.beginPath();
    ctx.arc(moonX + 6, moonY - 4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Soft parallax drifting clouds tinted by atmosphere
  const isSunset = hour >= 16 && hour <= 19.5;
  const isDawn = hour >= 5 && hour < 7.5;
  const cloudCol = nightAlpha > 0.55
    ? 'rgba(130, 152, 188, 0.32)'
    : isSunset || isDawn
      ? 'rgba(255, 214, 184, 0.68)'
      : 'rgba(255, 255, 255, 0.78)';
  const cloudColFar = nightAlpha > 0.55
    ? 'rgba(110, 130, 165, 0.22)'
    : isSunset || isDawn
      ? 'rgba(255, 196, 164, 0.48)'
      : 'rgba(255, 255, 255, 0.52)';

  const farX1 = ((timeSec * 5) % (W + 120)) - 60;
  const farX2 = ((timeSec * 5 + 150) % (W + 120)) - 60;
  drawCloud(ctx, farX1, H * 0.34, 0.72, cloudColFar);
  drawCloud(ctx, farX2, H * 0.58, 0.6, cloudColFar);

  const nearX1 = ((timeSec * 11 + 40) % (W + 140)) - 70;
  const nearX2 = ((timeSec * 8 + 190) % (W + 140)) - 70;
  drawCloud(ctx, nearX1, H * 0.44, 0.95, cloudCol);
  drawCloud(ctx, nearX2, H * 0.24, 0.78, cloudCol);

  // 5b. Theme-aligned horizon landscape (Beach, Garden, Lake, Desert, City)
  drawThemeHorizon(ctx, timeSec, nightAlpha, isSunset, atm.sunGlow);

  // 6. Soft diagonal glass reflection sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(68, 0);
  ctx.lineTo(0, 118);
  ctx.lineTo(0, 56);
  ctx.closePath();
  ctx.fill();

  sharedTex.needsUpdate = true;

  // Update every mounted window's light & interior floor sunbeam
  for (const b of bindings) {
    if (!b.glow.parent) {
      bindings.delete(b);
      continue;
    }
    if (b.seeThrough) {
      b.skyMat.color.set(atm.mid);
      b.skyMat.emissive.set(atm.sunGlow);
      b.skyMat.emissiveIntensity = nightAlpha > 0.6 ? 0.14 : isSunset ? 0.28 : 0.12;
      b.skyMat.opacity = nightAlpha > 0.6 ? 0.2 : isSunset ? 0.22 : 0.15;
    } else {
      b.skyMat.emissive.set(atm.sunGlow);
      b.skyMat.emissiveIntensity = nightAlpha > 0.6 ? 0.55 : isSunset ? 0.9 : 0.42;
    }
    b.glow.color.set(atm.beamColor);
    b.glow.intensity = atm.lightIntensity;
    b.beamMat.color.set(atm.beamColor);
    b.beamMat.opacity = atm.beamOpacity;
  }
}

function tick(now: number) {
  rafId = null;
  if (bindings.size === 0 || document.hidden) return;
  if (now - lastDraw >= 50) { // ~20fps smooth cloud & star animation
    lastDraw = now;
    const first = bindings.values().next().value;
    paintSky(now / 1000, first ? first.fallback : 'day');
    renderCallback?.();
  }
  rafId = requestAnimationFrame(tick);
}

export function setWindowSkyRenderer(fn: (() => void) | null) {
  renderCallback = fn;
}

export function setWindowTheme(background?: RoomBackground, backgroundColor?: string) {
  const nextBg = background ?? 'studio';
  const nextColor = backgroundColor ?? '#c8c9e8';
  if (nextBg === activeBg && nextColor === activeBgColor) return;
  activeBg = nextBg;
  activeBgColor = nextColor;
  if (bindings.size > 0) {
    const first = bindings.values().next().value;
    paintSky(performance.now() / 1000, first ? first.fallback : 'day');
    renderCallback?.();
  }
}

export function registerLiveWindow(
  skyMat: MeshStandardMaterial | MeshPhysicalMaterial,
  glow: PointLight,
  beamMat: MeshBasicMaterial,
  fallback: Room['lighting'],
  seeThrough = false,
): CanvasTexture {
  const tex = ensureTexture();
  const beamTex = ensureBeamTexture();
  if (!seeThrough) {
    skyMat.map = tex;
    skyMat.emissiveMap = tex;
  }
  beamMat.map = beamTex;
  beamMat.blending = AdditiveBlending;
  beamMat.needsUpdate = true;
  bindings.add({ skyMat, glow, beamMat, fallback, seeThrough });
  paintSky(performance.now() / 1000, fallback);
  if (rafId === null) rafId = requestAnimationFrame(tick);
  return tex;
}

export function clearStaleWindows() {
  for (const b of bindings) {
    if (!b.glow.parent) bindings.delete(b);
  }
}
