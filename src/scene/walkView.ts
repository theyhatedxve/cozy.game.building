import { backyardPlan } from '../state/backyard';
import { balconyPlan } from '../state/balcony';
import { CylinderGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { characterActions } from './characterActions';
import { jumpHeight, type PreviewAction } from '../character/motion';
import { createCharacter, type CharacterRig } from '../character/rig';
import type { CameraViewMode, CharacterAppearance } from '../state/character';
import { dividerCameraLimit } from '../state/divisionLayout';
import { ROOM_HEIGHT } from '../state/placement';
import type { Room } from '../state/room';
import { planDimensions } from '../state/roomFloors';
import type { ActivePose } from '../state/walk';

export function createWalkController(scene: Scene, redraw: () => void) {
  const actions = characterActions(redraw);
  const camera = new PerspectiveCamera(62, 16 / 9, 0.08, 160);
  let rig: CharacterRig | null = null;
  let pedestal: Group | null = null;

  let preview: CharacterAppearance | null = null;
  let closeUp = false;
  let lastStride = 0;
  let lastStep = -Infinity;

  function clearCharacter() {
    actions.stop();
    lastStep = -Infinity;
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
    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.rotation.y = pose.kind === 'stand' ? actions.facing(pose.facing) : pose.facing;
    const jump = pose.kind === 'stand' ? pose.jump ?? 0 : 0;
    const lift = jumpHeight(jump);
    const now = performance.now();
    if (walkPhase) {
      lastStride = pose.climbing ? pose.stairPhase ?? walkPhase : walkPhase;
      lastStep = now;
    }
    const blend = Math.max(0, 1 - (now - lastStep) / 140);
    const reach = pose.kind === 'stand' && !jump ? actions.reach : 0;
    rig.setPose(pose.kind, lastStride, reach, pose.running && !pose.climbing, jump, blend, pose.climbing);
    rig.root.visible = mode !== 'first';
    if (mode === 'diorama') return;

    const clampedPitch = Math.max(-1.05, Math.min(1.05, pitch));
    const fx = Math.sin(pose.facing) * Math.cos(clampedPitch);
    const fy = Math.sin(clampedPitch);
    const fz = Math.cos(pose.facing) * Math.cos(clampedPitch);

    if (mode === 'first') {
      const eyeY = pose.kind === 'stand'
        ? pose.y + 1.48 + lift
        : pose.kind === 'sit'
          ? pose.y + 0.68
          : pose.y + 0.36;
      camera.position.set(pose.x, eyeY, pose.z);
      camera.lookAt(pose.x + fx, eyeY + fy, pose.z + fz);
      return;
    }

    // Third-person camera trails behind facing and shortens arm near walls.
    const pivotY = pose.y + (pose.kind === 'stand' ? 1.24 + lift * 0.48 : 0.52);
    if (pose.climbing) {
      // Stay in the stairwell rather than clamping to the departure floor's ceiling.
      const arm = room.stairs?.style === 'spiral' ? 0.68 : 1.14;
      const tilt = Math.max(-0.18, Math.min(0.48, 0.3 - pitch * 0.55));
      camera.position.set(pose.x - Math.sin(pose.facing) * arm, pivotY + tilt, pose.z - Math.cos(pose.facing) * arm);
      camera.lookAt(pose.x, pivotY - 0.14, pose.z);
      return;
    }
    const desiredArm = 2.15;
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
        const towardWall = dx * deck.sin + dz * deck.cos;
        if (towardWall > 0) t = Math.min(t, (distance - 0.26) / towardWall);
      }
    }
    if (dy < -1e-4) t = Math.min(t, (0.22 - pivotY) / dy);
    t = isInside
      ? dividerCameraLimit(room, pose.x, pose.z, dx, dz, Math.max(0.04, Math.min(1, t)))
      : Math.max(0.04, Math.min(1, t));
    // Avoid looking through the avatar when the camera is pinned to a wall.
    rig.root.visible = t > 0.23;

    camera.position.set(pose.x + dx * t, pivotY + dy * t, pose.z + dz * t);
    camera.lookAt(pose.x, pivotY, pose.z);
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
    clearCharacter,
  };
}
