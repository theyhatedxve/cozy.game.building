import {
  DirectionalLight, Group, HemisphereLight, OrthographicCamera,
  PCFShadowMap, Scene, Texture, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraViewMode, CharacterAppearance } from '../state/character';
import { sizes, type Room } from '../state/room';
import type { ActivePose } from '../state/walk';
import type { PartnerPresence } from '../supabase/realtime';
import type { ClaimRecord } from '../supabase/rooms';
import { buildItemsLayer, decodePhotoTextures, disposeGroup, type PreviewState } from './items';
import { createPartnerView, type ScreenBadge } from './partnerView';
import { bindBuildPointer, type BuildPointerCallbacks } from './picking';
import { readingNook } from './readingNook';
import { createRoom } from './room';
import { createWalkController } from './walkView';

const moods = {
  day: { sun: 0xffead1, power: 2.3, sky: 0xfff9f2, fill: 1.85, y: 7 },
  sunset: { sun: 0xff9955, power: 3.1, sky: 0xffb6ac, fill: 1.35, y: 3 },
  night: { sun: 0x9fc3ff, power: 1.3, sky: 0x93aaff, fill: 1.1, y: 5 },
};

export interface BuildSceneState {
  selectedId?: string | null;
  preview?: PreviewState | null;
  grid?: boolean;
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

  const orthoCamera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 60);
  orthoCamera.position.set(7, 8, 10);
  const controls = new OrbitControls(orthoCamera, canvas);
  controls.target.set(0, 1.1, 0);
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.45;
  controls.minZoom = 0.7;
  controls.maxZoom = 3;
  controls.update();
  controls.saveState();

  const walk = createWalkController(scene);
  const partnerLayer = createPartnerView(scene);
  let activeMode: 'orbit' | 'walk' | 'studio' = 'orbit';
  let currentRoom: Room | undefined;
  let shell: ReturnType<typeof createRoom> | undefined;
  let nook: Group | undefined;
  let itemsLayer: ReturnType<typeof buildItemsLayer> | undefined;
  let photoTextures = new Map<string, Texture>();
  let span = 8.4;
  let buildCallbacks: BuildPointerCallbacks | null = null;
  let onAfterRender: (() => void) | null = null;

  function activeCamera() {
    return activeMode === 'orbit' ? orthoCamera : walk.camera;
  }

  function render() {
    if (!canvas.clientWidth) return;
    if (activeMode === 'orbit') {
      if (!shell && !nook) return;
      if (shell?.cutaway(controls.getAzimuthalAngle())) {
        itemsLayer?.syncCutaway();
        renderer.shadowMap.needsUpdate = true;
      }
      renderer.render(scene, orthoCamera);
    } else {
      renderer.render(scene, walk.camera);
    }
    onAfterRender?.();
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const aspect = clientWidth / clientHeight;
    const height = Math.max(3.6 + span * 0.48, span / aspect);
    orthoCamera.top = height / 2;
    orthoCamera.bottom = -orthoCamera.top;
    orthoCamera.right = orthoCamera.top * aspect;
    orthoCamera.left = -orthoCamera.right;
    orthoCamera.updateProjectionMatrix();
    walk.resize(clientWidth, clientHeight);
    renderer.setSize(clientWidth, clientHeight, false);
    render();
  }

  function clearPhotos() {
    for (const tex of photoTextures.values()) tex.dispose();
    photoTextures = new Map();
  }

  function clearItems() {
    if (!itemsLayer) return;
    scene.remove(itemsLayer.root);
    disposeGroup(itemsLayer.root);
    itemsLayer = undefined;
  }

  function clear() {
    clearItems();
    walk.clearCharacter();
    partnerLayer.clear();
    if (shell) {
      scene.remove(shell.model);
      disposeGroup(shell.model);
      shell = undefined;
    }
    if (nook) {
      scene.remove(nook);
      disposeGroup(nook);
      nook = undefined;
    }
    currentRoom = undefined;
    activeMode = 'orbit';
  }

  function applyMood(lighting: Room['lighting']) {
    const mood = moods[lighting];
    canvas.dataset.mood = lighting;
    sun.color.setHex(mood.sun);
    sun.intensity = mood.power;
    sun.position.set(3, mood.y, 4);
    fill.color.setHex(mood.sky);
    fill.intensity = mood.fill;
  }

  function updateItems(room: Room, state: BuildSceneState = {}) {
    currentRoom = room;
    if (!shell) return;
    clearItems();
    itemsLayer = buildItemsLayer(room, shell.walls, photoTextures, state.selectedId ?? null, state.preview ?? null);
    scene.add(itemsLayer.root);
    renderer.shadowMap.needsUpdate = true;
    render();
  }

  function display(room?: Room, reset = false, state: BuildSceneState = {}) {
    clear();
    activeMode = 'orbit';
    if (room) {
      currentRoom = room;
      shell = createRoom(room);
      scene.add(shell.model);
      span = Math.hypot(...sizes[room.size]) + 1.7;
      shell.cutaway(controls.getAzimuthalAngle());
      itemsLayer = buildItemsLayer(room, shell.walls, photoTextures, state.selectedId ?? null, state.preview ?? null);
      scene.add(itemsLayer.root);
    } else {
      clearPhotos();
      nook = readingNook();
      scene.add(nook);
      span = 8.4;
    }
    controls.enabled = Boolean(room);
    applyMood(room?.lighting ?? 'day');
    renderer.shadowMap.needsUpdate = true;
    if (reset) controls.reset();
    resize();
  }

  async function setPhotos(blobs: Map<string, Blob>, state: BuildSceneState = {}) {
    clearPhotos();
    photoTextures = await decodePhotoTextures(blobs);
    if (currentRoom && shell) updateItems(currentRoom, state);
  }

  function showStudioCharacter(appearance: CharacterAppearance, spinYaw: number) {
    clear();
    activeMode = 'studio';
    controls.enabled = false;
    applyMood('day');
    walk.showStudioPreview(appearance, spinYaw);
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function enterWalk(room: Room, appearance: CharacterAppearance) {
    currentRoom = room;
    if (!shell) display(room, false);
    activeMode = 'walk';
    controls.enabled = false;
    shell?.showAllWalls();
    updateItems(room);
    walk.setAppearance(appearance);
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function updateWalk(pose: ActivePose, pitch: number, cameraMode: CameraViewMode, walkPhase: number) {
    if (!currentRoom || activeMode !== 'walk') return;
    walk.updateWalk(currentRoom, pose, pitch, cameraMode, walkPhase);
    render();
  }

  function exitWalk(room: Room, state: BuildSceneState = {}) {
    walk.clearCharacter();
    activeMode = 'orbit';
    controls.enabled = true;
    if (shell) shell.cutaway(controls.getAzimuthalAngle());
    updateItems(room, state);
  }

  function syncPartner(partner: PartnerPresence | null, pose: ActivePose | null) {
    partnerLayer.updatePartner(partner, pose);
    render();
  }

  function computeBadges(owner: string, partner: PartnerPresence | null, claims: readonly ClaimRecord[]): ScreenBadge[] {
    return partnerLayer.computeBadges(canvas, activeCamera(), currentRoom, owner, partner, claims);
  }

  bindBuildPointer(canvas, orthoCamera, controls, () => ({
    active: activeMode === 'orbit',
    callbacks: buildCallbacks,
    targets: shell && itemsLayer && currentRoom
      ? {
          room: currentRoom,
          floorMesh: shell.floorMesh,
          wallMeshes: shell.wallMeshes,
          walls: shell.walls,
          itemsRoot: itemsLayer.root,
          itemMeshes: itemsLayer.itemMeshes,
          surfaceTargets: itemsLayer.surfaceTargets,
        }
      : null,
  }));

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

  function capturePhoto(): string {
    render();
    const out = document.createElement('canvas');
    out.width = canvas.width || 1280;
    out.height = canvas.height || 720;
    const ctx = out.getContext('2d')!;
    const mood = currentRoom?.lighting ?? 'day';
    ctx.fillStyle = mood === 'night' ? '#29364a' : mood === 'sunset' ? '#f4c3a2' : '#f4efe6';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    render();
  });

  return {
    display, updateItems, setPhotos, clear, thumbnail, capturePhoto,
    showStudioCharacter, enterWalk, updateWalk, exitWalk,
    syncPartner, computeBadges,
    onRender(fn: (() => void) | null) { onAfterRender = fn; },
    setBuildCallbacks(cb: BuildPointerCallbacks | null) { buildCallbacks = cb; },
    visibleWall(): 0 | 1 | 2 | 3 {
      const idx = shell?.walls.findIndex(w => w.visible) ?? 0;
      return (idx >= 0 ? idx : 0) as 0 | 1 | 2 | 3;
    },
    reset: () => controls.reset(),
    zoom(factor: number) {
      orthoCamera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, orthoCamera.zoom * factor));
      orthoCamera.updateProjectionMatrix();
      render();
    },
  };
}
