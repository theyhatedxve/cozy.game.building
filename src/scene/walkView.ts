import { backyardPlan } from '../state/backyard';
import { balconyPlan } from '../state/balcony';
import { CylinderGeometry, DirectionalLight, Group, MathUtils, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { characterActions } from './characterActions';
import { jumpHeight, type PreviewAction } from '../character/motion';
import { createCharacter, type CharacterRig } from '../character/rig';
import type { HeldItemId } from '../character/heldItem';
import type { CameraViewMode, CharacterAppearance } from '../state/character';
import { dividerCameraLimit } from '../state/divisionLayout';
import { ROOM_HEIGHT } from '../state/placement';
import { loadPreferences } from '../state/preferences';
import type { Room } from '../state/room';
import { planDimensions } from '../state/roomFloors';
import type { ActivePose } from '../state/walk';
import { prefersReducedMotion } from './viewPreferences';

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function createWalkController(scene: Scene, redraw: () => void) {
  const actions = characterActions(redraw);
  const camera = new PerspectiveCamera(62, 16 / 9, 0.04, 160);
  const eyePos = new Vector3();
  const smoothCamPos = new Vector3();
  const smoothLookAt = new Vector3();
  const desiredCamPos = new Vector3();
  const desiredLookAt = new Vector3();
  let camInitialized = false;
  let lastCamMode: string | null = null;
  let lastCamTime = 0;
  let currentFov = 62;
  let rig: CharacterRig | null = null;
  let pedestal: Group | null = null;

  let preview: CharacterAppearance | null = null;
  let closeUp = false;
  let lastStride = 0;
  let lastStep = -Infinity;

  function clearCharacter() {
    actions.stop();
    lastStep = -Infinity;
    camInitialized = false;
    lastCamMode = null;
    currentFov = 62;
    preview = null;
    camera.fov = 62;
    camera.updateProjectionMatrix();
    if (rig) {
      scene.remove(rig.root);
      rig.dispose();
      rig = null;
    }
    if (pedestal) {
      scene.remove(pedestal);
      pedestal.traverse(obj => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      pedestal = null;
    }
  }

  function resize(width: number, height: number) {
    if (!width || !height) return;
    camera.aspect = width / height;
    if (preview) frameStudio();
    camera.updateProjectionMatrix();
  }

  function frameStudio() {
    const focus = closeUp ? 1.4 : 0.98;
    const height = closeUp ? Math.max(1.13, 0.93 / camera.aspect) : Math.max(2.55, 1.36 / camera.aspect);
    const distance = 3.9;
    camera.fov = 360 / Math.PI * Math.atan(height / (2 * distance));
    camera.position.set(0, focus + (closeUp ? 0.12 : 0.46), distance);
    camera.lookAt(0, focus, 0);
    camera.updateProjectionMatrix();
  }

  function setAppearance(appearance: CharacterAppearance) {
    clearCharacter();
    rig = createCharacter(appearance);
    scene.add(rig.root);
  }

  function showStudioPreview(appearance: CharacterAppearance, spinYaw: number, zoom: boolean) {
    if (preview !== appearance) {
      setAppearance(appearance);
      preview = appearance;
    }
    if (zoom && !closeUp) actions.stop();
    closeUp = zoom;
    if (!pedestal) createPedestal();
    rig!.root.rotation.y = spinYaw;
    frameStudio();
  }

  function createPedestal() {
    pedestal = new Group();
    // A warm edge light separates hair and dark fabrics from the wardrobe.
    const rim = new DirectionalLight(0xffddaf, 1.55);
    rim.position.set(2.4, 2.8, -3);
    pedestal.add(rim);

    // Deep pine/walnut outer base ring.
    const base = new Mesh(
      new CylinderGeometry(0.595, 0.615, 0.052, 40),
      new MeshStandardMaterial({ color: 0x795337, roughness: 0.72, metalness: 0.08 }),
    );
    base.position.y = -0.075;
    base.receiveShadow = true;
    pedestal.add(base);

    // Warm brass/apricot bevel trim ring.
    const trim = new Mesh(
      new CylinderGeometry(0.56, 0.595, 0.028, 40),
      new MeshStandardMaterial({ color: 0xe3b17c, roughness: 0.48, metalness: 0.18 }),
    );
    trim.position.y = -0.036;
    trim.receiveShadow = true;
    pedestal.add(trim);

    // Warm oat turntable top platform.
    const pad = new Mesh(
      new CylinderGeometry(0.54, 0.56, 0.044, 40),
      new MeshStandardMaterial({ color: 0xf1e5d0, roughness: 0.88 }),
    );
    pad.position.y = -0.022;
    pad.receiveShadow = true;
    pedestal.add(pad);

    scene.add(pedestal);
  }

  function updateWalk(
    room: Room,
    pose: ActivePose,
    pitch: number,
    mode: CameraViewMode | 'diorama',
    walkPhase: number,
  ) {
    if (!rig) return;
    const now = performance.now();
    const dt = lastCamTime ? Math.min(0.05, Math.max(0.001, (now - lastCamTime) / 1000)) : 0.016;
    lastCamTime = now;
    const reduced = prefersReducedMotion(loadPreferences().motion);

    const bodyYaw = pose.bodyYaw ?? pose.facing;
    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.rotation.y = pose.kind === 'stand' ? actions.facing(bodyYaw) : bodyYaw;
    const jump = pose.kind === 'stand' ? pose.jump ?? 0 : 0;
    const lift = jumpHeight(jump);
    if (walkPhase) {
      lastStride = pose.climbing ? pose.stairPhase ?? walkPhase : walkPhase;
      lastStep = now;
    }
    const blend = Math.max(0, 1 - (now - lastStep) / 140);
    const reach = pose.kind === 'stand' && !jump ? actions.reach : 0;
    const isFirst = mode === 'first';
    rig.setFirstPerson(isFirst);

    // Head-only look yaw: when panning while standing still, only the head turns toward the camera's look direction.
    // If orbiting all the way around to the front (|diff| > 1.35 rad), smoothly ease head back to natural forward.
    const rawDiff = wrapAngle(pose.facing - bodyYaw);
    let headYaw = 0;
    if (pose.kind === 'stand' && !pose.climbing && reach < 0.1) {
      if (Math.abs(rawDiff) <= 1.25) {
        headYaw = rawDiff;
      } else {
        const backFade = 1 - MathUtils.smoothstep(Math.abs(rawDiff), 1.25, 2.05);
        headYaw = Math.sign(rawDiff) * 1.1 * backFade;
      }
    }

    rig.setPose(
      pose.kind,
      lastStride,
      reach,
      pose.running && !pose.climbing,
      jump,
      blend,
      pose.climbing,
      actions.consume,
      headYaw,
      pose.turnBank ?? 0,
      actions.consumeCycle,
      pose.kind === 'stand' && !jump ? actions.bend : 0,
      pose.kind === 'stand' && !jump ? actions.wash : 0,
      actions.washCycle,
    );
    rig.root.visible = true;
    if (mode === 'diorama') return;

    const clampedPitch = Math.max(-1.05, Math.min(1.05, pitch));
    if (lastCamMode !== mode) {
      camInitialized = false;
      lastCamMode = mode;
    }

    if (isFirst) {
      if (Math.abs(currentFov - 62) > 0.05) {
        currentFov = 62;
        camera.fov = 62;
        camera.updateProjectionMatrix();
      }
      // Follow the character's animated eyeSocket so leaning forward (pouring/using appliances), sitting, jumping & walking
      // naturally move the camera with the body and never clip into the neck or shoulders!
      rig.getEyeWorldPosition(eyePos);
      const workPitch = Math.max(-1.05, Math.min(1.05, clampedPitch - reach * 0.22));
      const wfx = Math.sin(pose.facing) * Math.cos(workPitch);
      const wfy = Math.sin(workPitch);
      const wfz = Math.cos(pose.facing) * Math.cos(workPitch);
      camera.position.copy(eyePos);
      camera.lookAt(eyePos.x + wfx, eyePos.y + wfy, eyePos.z + wfz);
      return;
    }

    // Dynamic run momentum: subtle FOV & pull-back expansion when running (disabled under reduced motion)
    const isMoving = blend > 0.05 && pose.kind === 'stand' && !pose.climbing;
    const targetFov = (!reduced && isMoving && pose.running) ? 67 : 62;
    const nextFov = reduced ? targetFov : MathUtils.lerp(currentFov, targetFov, 1 - Math.exp(-dt * 6));
    if (Math.abs(nextFov - currentFov) > 0.01) {
      currentFov = nextFov;
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }

    // Third-person camera trails behind facing and shortens arm near walls.
    const pivotY = pose.y + (pose.kind === 'stand' ? 1.24 + lift * 0.48 : 0.52);
    if (pose.climbing) {
      const arm = room.stairs?.style === 'spiral' ? 0.68 : 1.14;
      const tilt = Math.max(-0.18, Math.min(0.48, 0.3 - pitch * 0.55));
      camera.position.set(pose.x - Math.sin(pose.facing) * arm, pivotY + tilt, pose.z - Math.cos(pose.facing) * arm);
      camera.lookAt(pose.x, pivotY - 0.14, pose.z);
      camInitialized = false;
      return;
    }
    const desiredArm = (!reduced && isMoving && pose.running) ? 2.42 : 2.15;
    const backPitch = Math.max(-0.45, Math.min(0.75, -clampedPitch * 0.7 + 0.25));
    const dx = -Math.sin(pose.facing) * Math.cos(backPitch) * desiredArm;
    const dy = Math.sin(backPitch) * desiredArm;
    const dz = -Math.cos(pose.facing) * Math.cos(backPitch) * desiredArm;

    const [roomW, roomD] = planDimensions(room);
    const halfW = roomW / 2 - 0.14;
    const halfD = roomD / 2 - 0.14;
    const isInside = Math.abs(pose.x) <= roomW / 2 && Math.abs(pose.z) <= roomD / 2;
    let t = 1;
    if (isInside) {
      if (dx > 1e-4) t = Math.min(t, (halfW - pose.x) / dx);
      else if (dx < -1e-4) t = Math.min(t, (-halfW - pose.x) / dx);
      if (dz > 1e-4) t = Math.min(t, (halfD - pose.z) / dz);
      else if (dz < -1e-4) t = Math.min(t, (-halfD - pose.z) / dz);
      if (dy > 1e-4) t = Math.min(t, (ROOM_HEIGHT - 0.14 - pivotY) / dy);
    }
    if (!isInside) {
      const deck = balconyPlan(room) ?? backyardPlan(room);
      if (deck) {
        const distance = (deck.x - pose.x) * deck.sin + (deck.z - pose.z) * deck.cos;
        const along = (pose.x - deck.x) * deck.cos - (pose.z - deck.z) * deck.sin;
        const towardWall = dx * deck.sin + dz * deck.cos;
        if (distance > 0.05 && Math.abs(along) <= deck.width / 2 + 0.5 && towardWall > 0) {
          t = Math.min(t, Math.max(0.28, (distance - 0.26) / towardWall));
        }
      }
    }
    if (dy < -1e-4) t = Math.min(t, (0.22 - pivotY) / dy);
    t = isInside
      ? dividerCameraLimit(room, pose.x, pose.z, dx, dz, Math.max(0.04, Math.min(1, t)))
      : Math.max(0.04, Math.min(1, t));
    // Avoid looking through the avatar when the camera is pinned to a wall.
    rig.root.visible = t > 0.23;

    // Subtle directional lead in front of the character's walking direction
    const lead = (!reduced && isMoving) ? (pose.running ? 0.22 : 0.12) * blend : 0;
    desiredCamPos.set(pose.x + dx * t, pivotY + dy * t, pose.z + dz * t);
    desiredLookAt.set(pose.x + Math.sin(bodyYaw) * lead, pivotY, pose.z + Math.cos(bodyYaw) * lead);

    if (!camInitialized || reduced || t < 0.4) {
      smoothCamPos.copy(desiredCamPos);
      smoothLookAt.copy(desiredLookAt);
      camInitialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-dt * 11);
      const lookAlpha = 1 - Math.exp(-dt * 14);
      smoothCamPos.lerp(desiredCamPos, posAlpha);
      smoothLookAt.lerp(desiredLookAt, lookAlpha);
    }

    camera.position.copy(smoothCamPos);
    camera.lookAt(smoothLookAt);
  }

  return {
    camera,
    resize,
    setAppearance,
    showStudioPreview,
    updateWalk,
    previewAction(action: PreviewAction) {
      if (rig && preview) actions.preview(rig, action);
    },
    playPlacement(item: Group) { actions.place(item, rig); },
    reachTarget(wx: number, wz: number) { actions.reachAt(wx, wz, rig); },
    kneelTarget(wx: number, wz: number) { actions.kneelAt(wx, wz, rig); },
    washAt(wx: number, wz: number, onDone?: () => void, durationMs?: number) { actions.washAt(wx, wz, rig, onDone, durationMs); },
    useAppliance(wx: number, wz: number, durationMs?: number) { actions.useAppliance(wx, wz, rig, durationMs); },
    holdItem(id: HeldItemId | null) { rig?.holdItem(id); redraw(); },
    consumeHeld(onDone?: () => void) { actions.consumeHeld(rig, onDone); },
    clearCharacter,
  };
}
