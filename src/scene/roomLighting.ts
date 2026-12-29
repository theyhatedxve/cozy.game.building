import type { DirectionalLight, HemisphereLight } from 'three';
import type { Room } from '../state/room';

const moods = {
  day: { sun: 0xffead1, power: 2.3, sky: 0xfff9f2, fill: 1.85, y: 7 },
  sunset: { sun: 0xff9955, power: 3.1, sky: 0xffb6ac, fill: 1.35, y: 3 },
  night: { sun: 0x9fc3ff, power: 1.3, sky: 0x93aaff, fill: 1.1, y: 5 },
};

export function applyRoomLighting(
  canvas: HTMLCanvasElement, sun: DirectionalLight, fill: HemisphereLight, lighting: Room['lighting'], span: number,
) {
  const mood = moods[lighting];
  canvas.dataset.mood = lighting;
  sun.color.setHex(mood.sun);
  sun.intensity = mood.power;
  sun.position.set(3, mood.y, 4);
  fill.color.setHex(mood.sky);
  fill.intensity = mood.fill;
  const shadowSpan = Math.max(6, span / 2 + 1);
  Object.assign(sun.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan });
  sun.shadow.camera.updateProjectionMatrix();
}
