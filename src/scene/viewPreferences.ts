import { type DirectionalLight, WebGLRenderer, PCFShadowMap } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { AppPreferences } from '../state/preferences';

export function prefersReducedMotion(motion: AppPreferences['motion']): boolean {
  if (motion === 'reduce') return true;
  if (motion === 'full') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function viewPreferences(
  renderer: WebGLRenderer, sun: DirectionalLight, controls: OrbitControls,
  isHome: () => boolean, resize: () => void, configureWeather: (prefs: AppPreferences) => void,
) {
  return function applyPreferences(prefs: AppPreferences) {
    configureWeather(prefs);
    const maxDpr = prefs.quality === 'high' ? 2 : prefs.quality === 'balanced' ? 1.35 : 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
    renderer.shadowMap.enabled = prefs.shadows;
    sun.castShadow = prefs.shadows;
    const sens = prefs.sensitivity / 100;
    controls.rotateSpeed = sens;
    controls.zoomSpeed = sens;
    if (isHome()) {
      controls.autoRotate = !prefersReducedMotion(prefs.motion);
    }
    renderer.shadowMap.needsUpdate = true;
    resize();
  };
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  return renderer;
}
