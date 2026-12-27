import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { createCharacter, type CharacterRig } from '../character/rig';
import type { CameraViewMode, CharacterAppearance } from '../state/character';
import { ROOM_HEIGHT } from '../state/placement';
import { sizes, type Room } from '../state/room';
import type { ActivePose } from '../state/walk';

export function createWalkController(scene: Scene) {
  const camera = new PerspectiveCamera(62, 16 / 9, 0.08, 45);
  let rig: CharacterRig | null = null;
  let pedestal: Group | null = null;

  function clearCharacter() {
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
    camera.updateProjectionMatrix();
  }

  function setAppearance(appearance: CharacterAppearance) {
    clearCharacter();
    rig = createCharacter(appearance);
    scene.add(rig.root);
  }

  function showStudioPreview(appearance: CharacterAppearance, spinYaw: number) {
    setAppearance(appearance);
    pedestal = new Group();
    const pad = new Mesh(
      new CylinderGeometry(0.62, 0.68, 0.08, 28),
      new MeshStandardMaterial({ color: 0xe6d6be, roughness: 0.9 }),
    );
    pad.position.y = -0.04;
    pad.receiveShadow = true;
    pedestal.add(pad);
    scene.add(pedestal);

    rig!.root.position.set(0, 0, 0);
    rig!.root.rotation.y = spinYaw;
    rig!.setPose('stand', 0);
    camera.position.set(0, 1.05, 2.35);
    camera.lookAt(0, 0.85, 0);
  }

  function updateWalk(
    room: Room,
    pose: ActivePose,
    pitch: number,
    mode: CameraViewMode,
    walkPhase: number,
  ) {
    if (!rig) return;
    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.rotation.y = pose.facing;
    rig.setPose(pose.kind, walkPhase);
    rig.root.visible = mode === 'third';

    const clampedPitch = Math.max(-1.05, Math.min(1.05, pitch));
    const fx = Math.sin(pose.facing) * Math.cos(clampedPitch);
    const fy = Math.sin(clampedPitch);
    const fz = Math.cos(pose.facing) * Math.cos(clampedPitch);

    if (mode === 'first') {
      const eyeY = pose.kind === 'stand'
        ? 1.48
        : pose.kind === 'sit'
          ? pose.y + 0.68
          : pose.y + 0.36;
      camera.position.set(pose.x, eyeY, pose.z);
      camera.lookAt(pose.x + fx, eyeY + fy, pose.z + fz);
      return;
    }

    // Third-person camera trails behind facing and shortens arm near walls.
    const pivotY = pose.kind === 'stand' ? 1.24 : pose.y + 0.52;
    const desiredArm = 2.15;
    const backPitch = Math.max(-0.45, Math.min(0.75, -clampedPitch * 0.7 + 0.25));
    const dx = -Math.sin(pose.facing) * Math.cos(backPitch) * desiredArm;
    const dy = Math.sin(backPitch) * desiredArm;
    const dz = -Math.cos(pose.facing) * Math.cos(backPitch) * desiredArm;

    const [roomW, roomD] = sizes[room.size];
    const halfW = roomW / 2 - 0.14;
    const halfD = roomD / 2 - 0.14;
    let t = 1;
    if (dx > 1e-4) t = Math.min(t, (halfW - pose.x) / dx);
    else if (dx < -1e-4) t = Math.min(t, (-halfW - pose.x) / dx);
    if (dz > 1e-4) t = Math.min(t, (halfD - pose.z) / dz);
    else if (dz < -1e-4) t = Math.min(t, (-halfD - pose.z) / dz);
    if (dy > 1e-4) t = Math.min(t, (ROOM_HEIGHT - 0.14 - pivotY) / dy);
    else if (dy < -1e-4) t = Math.min(t, (0.22 - pivotY) / dy);
    t = Math.max(0.18, Math.min(1, t));

    camera.position.set(pose.x + dx * t, pivotY + dy * t, pose.z + dz * t);
    camera.lookAt(pose.x, pivotY, pose.z);
  }

  return {
    camera,
    resize,
    setAppearance,
    showStudioPreview,
    updateWalk,
    clearCharacter,
  };
}
