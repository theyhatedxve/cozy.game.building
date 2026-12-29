import { DirectionalLight, Group, HemisphereLight, Scene, Texture } from 'three';
import { createBuildCamera } from './buildCamera';
import type { CameraViewMode, CharacterAppearance } from '../state/character';
import { sameBackyard } from '../state/backyard';
import { sameFloorShape } from '../state/floorShape';
import { sameDivisions } from '../state/roomDivisions';
import { windowCutoutSignature } from '../state/windowCutouts';
import { createRenderer, prefersReducedMotion, viewPreferences } from './viewPreferences';
import { loadPreferences } from '../state/preferences';
import type { HeldItemId } from '../character/heldItem';
import type { Room } from '../state/room';
import { activeUpperLayout, hasUpperFloor, upperFloorLayout, upperPlanOffset, type RoomFloor } from '../state/roomFloors';
import { FLOOR_RISE } from '../state/stairs';
import { sameStairSettings } from '../state/stairSettings';
import type { ActivePose } from '../state/walk';
import type { PartnerPresence } from '../supabase/realtime';
import type { ClaimRecord } from '../supabase/rooms';
import { createBackdrop } from './backdrop';
import { createHomeView } from './homeView';
import { decodePhotoTextures, disposeGroup, type PreviewState } from './items';
import { createPartnerView, type ScreenBadge } from './partnerView';
import { bindBuildPointer, type BuildPointerCallbacks } from './picking';
import { readingNook } from './readingNook';
import { createRoomLayers } from './roomLayers';
import { applyRoomLighting } from './roomLighting';
import { roomPhoto, roomThumbnail } from './snapshots';
import { createWalkController } from './walkView';
import { setWindowSkyRenderer, setWindowTheme } from './windowSky';

export interface BuildSceneState {
  selectedId?: string | null;
  preview?: PreviewState | null;
  grid?: boolean;
  floor?: RoomFloor;
}

export function showRoom(canvas: HTMLCanvasElement) {
  const renderer = createRenderer(canvas);
  const scene = new Scene();
  const backdrop = createBackdrop(scene, render);
  const layers = createRoomLayers(scene);
  const sun = new DirectionalLight();
  const fill = new HemisphereLight(0xffffff, 0xffdfcc);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.018;
  scene.add(sun, fill);

  const orbit = createBuildCamera(canvas);
  const { controls } = orbit;
  let photo: 'scene' | 'diorama' | null = null;
  let photoHideForeground = false;
  function redrawCharacter() {
    renderer.shadowMap.needsUpdate = true;
    render();
  }
  const walk = createWalkController(scene, redrawCharacter);
  const partnerLayer = createPartnerView(scene, redrawCharacter);
  let activeMode: 'orbit' | 'walk' | 'studio' | 'home' = 'orbit';
  let povEdit = false;
  let activeFloor: RoomFloor = 1;
  let currentRoom: Room | undefined;
  let nook: Group | undefined;
  let photoTextures = new Map<string, Texture>();
  let span = 8.4;
  let buildCallbacks: BuildPointerCallbacks | null = null;
  const renderListeners = new Set<() => void>();
  const home = createHomeView(canvas, scene, orbit.frame, controls, render, orbit.reset, resize, mood => {
    applyMood(mood);
    renderer.shadowMap.needsUpdate = true;
  });
  function activeCamera() {
    if (photo === 'diorama' || activeMode === 'home' || nook) return orbit.frame;
    return activeMode === 'orbit' ? orbit.buildView() : walk.camera;
  }

  function render() {
    if (!canvas.clientWidth) return;
    const camera = activeCamera();
    if (activeMode === 'orbit' || photo === 'diorama') {
      if (!layers.shell && !nook) return;
      if (layers.cutaway(controls.getAzimuthalAngle(), camera === orbit.frame ? undefined : camera.position)) {
        renderer.shadowMap.needsUpdate = true;
      }
    } else if (activeMode === 'home') {
      if (home.cutaway()) renderer.shadowMap.needsUpdate = true;
    }
    const cutawayForeground = photo ? photoHideForeground : camera !== walk.camera;
    backdrop.render(renderer, camera, camera === walk.camera, orbit.frame.zoom, cutawayForeground);
    for (const fn of renderListeners) fn();
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    orbit.resize(clientWidth / clientHeight, span, activeFloor === 2, photo === 'diorama' || activeMode === 'home' || !!nook);
    walk.resize(clientWidth, clientHeight);
    renderer.setSize(clientWidth, clientHeight, false);
    render();
  }

  function clearPhotos() {
    for (const tex of photoTextures.values()) tex.dispose();
    photoTextures = new Map();
  }

  function clear(keepBackdrop = false) {
    home.clear();
    if (!keepBackdrop) backdrop.show();
    walk.clearCharacter();
    partnerLayer.clear();
    layers.clear();
    if (nook) {
      scene.remove(nook);
      disposeGroup(nook);
      nook = undefined;
    }
    currentRoom = undefined;
    activeFloor = 1;
    span = 8.4;
    activeMode = 'orbit';
  }

  const applyMood = (lighting: Room['lighting']) => applyRoomLighting(canvas, sun, fill, lighting, span);

  function showShell(room: Room) {
    span = layers.show(room, activeMode === 'walk', controls.getAzimuthalAngle());
  }

  function updateItems(room: Room, state: BuildSceneState = {}) {
    const changed = !currentRoom || currentRoom.size !== room.size ||
      currentRoom.customSize?.[0] !== room.customSize?.[0] ||
      currentRoom.customSize?.[1] !== room.customSize?.[1] ||
      !sameFloorShape(currentRoom.floorShape, room.floorShape) ||
      !sameDivisions(currentRoom.divisions, room.divisions) || !sameDivisions(currentRoom.upperDivisions, room.upperDivisions) ||
      currentRoom.upperFloor?.balconyWall !== room.upperFloor?.balconyWall ||
      currentRoom.upperFloor?.balconyPosition !== room.upperFloor?.balconyPosition ||
      windowCutoutSignature(currentRoom) !== windowCutoutSignature(room) ||
      activeUpperLayout(currentRoom) !== activeUpperLayout(room) ||
      hasUpperFloor(currentRoom) !== hasUpperFloor(room) || upperFloorLayout(currentRoom) !== upperFloorLayout(room) ||
      (hasUpperFloor(room) && !sameStairSettings(currentRoom.stairs, room.stairs)) ||
      !sameBackyard(currentRoom.backyard, room.backyard);
    const bgChanged = changed ||
      currentRoom?.background !== room.background ||
      currentRoom?.backgroundColor !== room.backgroundColor;
    currentRoom = room;
    if (!layers.shell) return;
    if (changed) showShell(room);
    if (bgChanged) {
      backdrop.show(room);
      setWindowTheme(room?.background, room?.backgroundColor);
    }
    if (changed || canvas.dataset.mood !== room.lighting) applyMood(room.lighting);
    layers.showItems(room, photoTextures, state);
    renderer.shadowMap.needsUpdate = true;
    if (changed) resize();
    else render();
  }

  function display(room?: Room, reset = false, state: BuildSceneState = {}) {
    clear(true);
    activeFloor = state.floor ?? 1;
    backdrop.show(room);
    setWindowTheme(room?.background, room?.backgroundColor);
    if (room) {
      currentRoom = room;
      showShell(room);
      layers.showItems(room, photoTextures, state);
    } else {
      clearPhotos();
      nook = readingNook();
      scene.add(nook);
      span = 8.4;
    }
    controls.enabled = Boolean(room);
    applyMood(room?.lighting ?? 'day');
    renderer.shadowMap.needsUpdate = true;
    if (reset) orbit.resetBuild();
    resize();
  }

  async function setPhotos(blobs: Map<string, Blob>, state: BuildSceneState = {}) {
    clearPhotos();
    photoTextures = await decodePhotoTextures(blobs);
    if (currentRoom && layers.shell) updateItems(currentRoom, state);
  }

  const applyPreferences = viewPreferences(renderer, sun, controls, () => activeMode === 'home', resize, backdrop.configure);
  applyPreferences(loadPreferences());
  function showHomeDiorama() {
    clear();
    activeMode = 'home';
    span = 7.6;
    home.show(!prefersReducedMotion(loadPreferences().motion));
  }

  function showStudioCharacter(appearance: CharacterAppearance, spinYaw: number, closeUp = false) {
    if (activeMode !== 'studio') {
      clear();
      activeMode = 'studio';
      controls.enabled = false;
      applyMood('day');
      sun.position.set(-3, 4, 5);
      fill.intensity = 2.1;
    }
    walk.showStudioPreview(appearance, spinYaw, closeUp);
    renderer.shadowMap.needsUpdate = true;
    render();
  }

  function enterWalk(room: Room, appearance: CharacterAppearance, floor: RoomFloor) {
    activeMode = 'walk';
    controls.enabled = false;
    walk.setAppearance(appearance);
    switchWalkFloor(room, floor);
  }
  function switchWalkFloor(room: Room, floor: RoomFloor) {
    activeFloor = floor;
    currentRoom = room;
    partnerLayer.clear();
    backdrop.show(room);
    setWindowTheme(room?.background, room?.backgroundColor);
    showShell(room);
    applyMood(room.lighting);
    layers.showItems(room, photoTextures, {});
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  function updateWalk(pose: ActivePose, pitch: number, cameraMode: CameraViewMode, walkPhase: number) {
    if (!currentRoom || activeMode !== 'walk') return;
    walk.updateWalk(currentRoom, pose, pitch, photo === 'diorama' ? 'diorama' : cameraMode, walkPhase);
    render();
  }

  function exitWalk(room: Room, state: BuildSceneState = {}) {
    povEdit = false;
    walk.clearCharacter();
    activeMode = 'orbit';
    controls.enabled = true;
    layers.cutaway(controls.getAzimuthalAngle());
    updateItems(room, state);
  }
  function syncPartner(partner: PartnerPresence | null, pose: ActivePose | null) {
    if (pose && (pose.floor ?? 1) !== activeFloor) {
      const sign = activeFloor === 1 ? 1 : -1;
      pose = pose.climbing && activeMode === 'walk' && currentRoom && hasUpperFloor(currentRoom)
        ? { ...pose, y: pose.y + sign * FLOOR_RISE, z: pose.z + sign * upperPlanOffset(currentRoom) }
        : null;
    }
    partnerLayer.updatePartner(partner, pose);
    render();
  }
  function computeBadges(owner: string, partner: PartnerPresence | null, claims: readonly ClaimRecord[]): ScreenBadge[] {
    return partnerLayer.computeBadges(canvas, activeCamera(), currentRoom, owner, partner, claims);
  }

  bindBuildPointer(canvas, activeCamera, controls, () => ({
    active: !photo && (activeMode === 'orbit' || (activeMode === 'walk' && povEdit)),
    callbacks: buildCallbacks,
    targets: layers.pickingTargets(currentRoom),
  }));

  async function thumbnail() {
    await backdrop.ready();
    render();
    return roomThumbnail(canvas);
  }
  function setPhotoView(next: typeof photo) {
    if (next === photo) return;
    if (!photo) orbit.beginPhoto();
    const wasDiorama = photo === 'diorama';
    photo = next;
    controls.enabled = activeMode === 'orbit' || next === 'diorama';
    if (activeMode === 'walk' && wasDiorama) layers.restoreWalk();
    layers.setPhoto(Boolean(next));
    renderer.shadowMap.needsUpdate = true;
    resize();
    if (next === 'diorama') orbit.reset();
    else if (!next || wasDiorama) {
      orbit.restore();
      if (next) orbit.beginPhoto();
    }
    if (!next) photoHideForeground = false;
    render();
  }
  function setPhotoHideForeground(hidden: boolean) {
    if (photoHideForeground === hidden) return;
    photoHideForeground = hidden;
    render();
  }
  function capturePhoto(): string {
    render();
    return roomPhoto(canvas, currentRoom?.lighting);
  }

  controls.addEventListener('change', render);
  setWindowSkyRenderer(render);
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    render();
  });

  return {
    display, updateItems, setPhotos, clear, thumbnail, setPhotoView, setPhotoHideForeground, capturePhoto, applyPreferences,
    showHomeDiorama, showStudioCharacter, enterWalk, switchWalkFloor, updateWalk, exitWalk,
    syncPartner, computeBadges, previewAction: walk.previewAction,
    playPlacement(id: string) {
      const item = layers.pickingTargets(currentRoom)?.itemMeshes.find(mesh => mesh.userData.itemId === id);
      if (item) walk.playPlacement(item);
    },
    reachDoor(wx: number, wz: number) { walk.reachTarget(wx, wz); },
    kneelAt(wx: number, wz: number) { walk.kneelTarget(wx, wz); },
    washAt(wx: number, wz: number, onDone?: () => void, durationMs?: number) { walk.washAt(wx, wz, onDone, durationMs); },
    useAppliance(wx: number, wz: number, durationMs?: number) { walk.useAppliance(wx, wz, durationMs); },
    holdItem(id: HeldItemId | null) { walk.holdItem(id); },
    consumeHeld(onDone?: () => void) { walk.consumeHeld(onDone); },
    redrawDoor: redrawCharacter,
    onRender(fn: (() => void) | null) { if (fn) renderListeners.add(fn); },
    setBuildCallbacks(cb: BuildPointerCallbacks | null) { buildCallbacks = cb; },
    setPovEdit(enabled: boolean) { povEdit = enabled; },
    visibleWall: layers.visibleWall,
    getAzimuth: () => controls.getAzimuthalAngle(),
    reset() { orbit.resetBuild(); render(); },
    zoom(factor: number) {
      orbit.zoom(factor);
      render();
    },
  };
}
