import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FLOOR_RISE } from '../state/stairs';

// One gesture controller keeps pan, orbit and pinch consistent between lenses.
// The orthographic frame defines the rectangle at the perspective focus plane.
export function createBuildCamera(canvas: HTMLCanvasElement) {
  const frame = new OrthographicCamera(-4, 4, 4, -4, 0.1, 768);
  const perspective = new PerspectiveCamera(50, 1, 0.06, 320);
  const controls = new OrbitControls(frame, canvas);
  controls.target.set(0, 1.1, 0);
  frame.position.set(7, 8, 10).sub(controls.target).setLength(384).add(controls.target);
  controls.minPolarAngle = 0.16;
  controls.maxPolarAngle = 1.53;
  controls.minZoom = 0.7;
  controls.update();
  controls.saveState();

  const offset = new Vector3();
  let saved: { position: Vector3; target: Vector3; zoom: number } | undefined;

  function resize(aspect: number, span: number, upper: boolean, flat: boolean) {
    const shift = upper ? -FLOOR_RISE / 2 : 0;
    const height = (flat ? Math.max(3.6 + span * 0.48, span / aspect)
      : Math.max(3.6 + span * 0.5, span * 0.87, span * 1.12 / aspect)) - shift * 2;
    frame.top = height / 2 + shift;
    frame.bottom = -height / 2 + shift;
    frame.right = height / 2 * aspect;
    frame.left = -frame.right;
    controls.maxZoom = flat ? 3 : Math.max(5, height / 2.1);
    frame.zoom = Math.min(frame.zoom, controls.maxZoom);
    frame.updateProjectionMatrix();
    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();
  }

  function buildView() {
    frame.updateMatrixWorld();
    const distance = (frame.top - frame.bottom) / (2 * frame.zoom * Math.tan(MathUtils.degToRad(perspective.fov / 2)));
    perspective.quaternion.copy(frame.quaternion);
    offset.set(0, (frame.top + frame.bottom) / (2 * frame.zoom), distance).applyQuaternion(frame.quaternion);
    perspective.position.copy(controls.target).add(offset);
    perspective.position.y = Math.max(0.18, perspective.position.y);
    return perspective;
  }

  function reset() {
    controls.reset();
    controls.update();
  }

  function resetBuild() {
    controls.target.copy(controls.target0);
    frame.position.set(4.6, 5.7, 12).setLength(384).add(controls.target);
    frame.zoom = 1;
    frame.updateProjectionMatrix();
    controls.update();
  }

  function beginPhoto() {
    saved = { position: frame.position.clone(), target: controls.target.clone(), zoom: frame.zoom };
  }

  function restore() {
    if (!saved) return;
    frame.position.copy(saved.position);
    controls.target.copy(saved.target);
    frame.zoom = saved.zoom;
    saved = undefined;
    frame.updateProjectionMatrix();
    controls.update();
  }

  function zoom(factor: number) {
    frame.zoom = MathUtils.clamp(frame.zoom * factor, controls.minZoom, controls.maxZoom);
    frame.updateProjectionMatrix();
  }

  return { controls, frame, buildView, resize, reset, resetBuild, zoom, beginPhoto, restore };
}
