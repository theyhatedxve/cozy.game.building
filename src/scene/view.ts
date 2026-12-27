import {
  DirectionalLight, Group, HemisphereLight, Mesh, OrthographicCamera,
  PCFShadowMap, Scene, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sizes, type Room } from '../state/room';
import { createRoom } from './room';
import { readingNook } from './readingNook';

const moods = {
  day: { sun: 0xffead1, power: 2.3, sky: 0xfff9f2, fill: 1.85, y: 7 },
  sunset: { sun: 0xff9955, power: 3.1, sky: 0xffb6ac, fill: 1.35, y: 3 },
  night: { sun: 0x9fc3ff, power: 1.3, sky: 0x93aaff, fill: 1.1, y: 5 },
};

function dispose(model: Group) {
  model.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
  });
}

export function showRoom(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const sun = new DirectionalLight();
  const fill = new HemisphereLight(0xffffff, 0xffdfcc);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.018;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, fill);

  const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 60);
  camera.position.set(7, 8, 10);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.1, 0);
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.45;
  controls.minZoom = 0.7;
  controls.maxZoom = 3;
  controls.update();
  controls.saveState();

  let model: Group | undefined;
  let cutaway: ((angle: number) => boolean) | undefined;
  let span = 8.4;

  function render() {
    if (!model || !canvas.clientWidth) return;
    if (cutaway?.(controls.getAzimuthalAngle())) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const aspect = clientWidth / clientHeight;
    const height = Math.max(3.6 + span * 0.48, span / aspect);
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
    render();
  }

  function clear() {
    if (!model) return;
    scene.remove(model);
    dispose(model);
    model = undefined;
    cutaway = undefined;
  }

  function display(room?: Room, reset = false) {
    clear();
    if (room) {
      const shell = createRoom(room);
      model = shell.model;
      cutaway = shell.cutaway;
      span = Math.hypot(...sizes[room.size]) + 1.7;
    } else {
      model = readingNook();
      span = 8.4;
    }
    controls.enabled = Boolean(room);
    scene.add(model);
    const mood = moods[room?.lighting ?? 'day'];
    canvas.dataset.mood = room?.lighting ?? 'day';
    sun.color.setHex(mood.sun);
    sun.intensity = mood.power;
    sun.position.set(3, mood.y, 4);
    fill.color.setHex(mood.sky);
    fill.intensity = mood.fill;
    renderer.shadowMap.needsUpdate = true;
    if (reset) controls.reset();
    resize();
  }

  function thumbnail() {
    render();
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

  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    render();
  });
  return {
    display, clear, thumbnail,
    reset: () => controls.reset(),
    zoom(factor: number) {
      camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * factor));
      camera.updateProjectionMatrix();
      render();
    },
  };
}
