import { Raycaster, Vector2, type OrthographicCamera, type Scene } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { playSfx } from '../ui/sound';
import { createHomeDiorama, type HomeDiorama } from './homeDiorama';
import { disposeGroup } from './items';
import type { Room } from '../state/room';

export function createHomeView(
  canvas: HTMLCanvasElement, scene: Scene, orthoCamera: OrthographicCamera, controls: OrbitControls,
  render: () => void, resetOrbit: () => void, resize: () => void,
  updateMood: (mood: Room['lighting']) => void,
) {
  let homeDiorama: HomeDiorama | undefined;
  let homeRafId: number | null = null;
  const homeRaycaster = new Raycaster();
  const homeNdc = new Vector2();

  function clear() {
    if (homeRafId !== null) {
      cancelAnimationFrame(homeRafId);
      homeRafId = null;
    }
    controls.autoRotate = false;
    controls.enableDamping = false;
    if (homeDiorama) {
      scene.remove(homeDiorama.group);
      disposeGroup(homeDiorama.group);
      homeDiorama = undefined;
    }
  }

  function show(autoRotate: boolean) {
    homeDiorama = createHomeDiorama();
    // Slight rightward balance on wide desktop screens so left menu rail & 3D room compose cleanly
    homeDiorama.group.position.x = canvas.clientWidth > 760 ? 1.0 : 0;
    scene.add(homeDiorama.group);
    controls.enabled = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.45;
    resetOrbit();
    controls.target.set(canvas.clientWidth > 760 ? 0.6 : 0, 0.9, 0);
    controls.update();
    updateMood(homeDiorama.getMood());
    resize();

    const startTime = performance.now();
    function tick(now: number) {
      if (!homeDiorama) {
        homeRafId = null;
        return;
      }
      if (!document.hidden) {
        homeDiorama.update((now - startTime) / 1000);
        controls.update();
        render();
      }
      homeRafId = requestAnimationFrame(tick);
    }
    homeRafId = requestAnimationFrame(tick);
  }

  let homeDown: [number, number] | null = null;
  canvas.addEventListener('pointerdown', e => {
    if (homeDiorama && e.isPrimary) homeDown = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointerup', e => {
    if (!homeDiorama || !homeDown) {
      homeDown = null;
      return;
    }
    const moved = Math.hypot(e.clientX - homeDown[0], e.clientY - homeDown[1]);
    homeDown = null;
    if (moved > 8) return;
    const rect = canvas.getBoundingClientRect();
    homeNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    homeNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    homeRaycaster.setFromCamera(homeNdc, orthoCamera);
    const hits = homeRaycaster.intersectObject(homeDiorama.group, true);
    const hit = hits.find(h => h.object.visible && h.object.userData.homeInteract);
    if (!hit) return;
    const res = homeDiorama.handleTap(hit.object);
    if (!res) return;
    playSfx(res.sfx);
    if (res.mood) updateMood(res.mood);
    render();
  });


  return { show, clear, cutaway: () => homeDiorama?.cutaway(controls.getAzimuthalAngle()) };
}
