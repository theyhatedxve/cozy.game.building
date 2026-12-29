import { Scene, Vector3, type Camera } from 'three';
import { createCharacter, type CharacterRig } from '../character/rig';
import { getCatalogItem } from '../furniture/catalog';
import { itemWorldPose } from '../state/placement';
import type { Room } from '../state/room';
import { jumpHeight } from '../character/motion';
import { JUMP_MS, RUN_STRIDE, WALK_STRIDE, type ActivePose } from '../state/walk';
import type { PartnerPresence } from '../supabase/realtime';
import type { ClaimRecord } from '../supabase/rooms';

export interface ScreenBadge {
  key: string;
  text: string;
  color: string;
  x: number;
  y: number;
}

export function createPartnerView(scene: Scene, redraw: () => void) {
  let rig: CharacterRig | null = null;
  let lastAppearanceKey = '';
  let currentPose: ActivePose | null = null;
  let walkPhase = 0;
  let frame = 0;
  let lastTarget: ActivePose | null = null;

  function stopMotion() {
    cancelAnimationFrame(frame);
    lastTarget = currentPose = null;
    walkPhase = 0;
  }

  function clear() {
    stopMotion();
    if (rig) {
      scene.remove(rig.root);
      rig.dispose();
      rig = null;
    }
    lastAppearanceKey = '';
  }

  function updatePartner(partner: PartnerPresence | null, targetPose: ActivePose | null) {
    if (!partner || !targetPose) {
      if (rig) rig.root.visible = false;
      stopMotion();
      return;
    }
    const key = JSON.stringify(partner.appearance);
    if (!rig || key !== lastAppearanceKey) {
      clear();
      lastAppearanceKey = key;
      rig = createCharacter(partner.appearance);
      scene.add(rig.root);
    }
    rig.root.visible = true;

    if (targetPose === lastTarget) return;
    lastTarget = targetPose;
    cancelAnimationFrame(frame);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = targetPose;
    const now = performance.now();
    const jump = target.jump ?? 0;
    const jumpStart = !reduced && target.kind === 'stand' && Number.isFinite(jump) && jump > 0 && jump < 1
      ? now - jump * JUMP_MS : -Infinity;
    if (!currentPose || reduced || currentPose.kind !== target.kind) {
      currentPose = { ...target };
      walkPhase = 0;
    }
    let last = now;
    function advance(time: number) {
      if (!rig || !currentPose) return;
      const factor = 1 - Math.exp(-Math.max(0, time - last) / 55);
      last = time;
      const dx = target.x - currentPose.x;
      const dz = target.z - currentPose.z;
      const dy = target.y - currentPose.y;
      const distance = Math.hypot(dx, dy, dz);
      const moving = distance > 0.005;
      const running = target.running === true;
      const t = Math.max(0, (time - jumpStart) / JUMP_MS);
      const progress = t < 1 ? t : 0;
      currentPose = {
        ...target, jump: progress,
        x: moving ? currentPose.x + dx * factor : target.x,
        y: moving ? currentPose.y + dy * factor : target.y,
        z: moving ? currentPose.z + dz * factor : target.z,
      };
      if (moving && target.kind === 'stand') walkPhase += distance * factor * (running ? RUN_STRIDE : WALK_STRIDE);
      else walkPhase = 0;
      rig.root.position.set(currentPose.x, currentPose.y, currentPose.z);
      rig.root.rotation.y = currentPose.facing;
      rig.setPose(target.kind, walkPhase, 0, running && !target.climbing, progress, 1, target.climbing);
      if (moving || t < 1) frame = requestAnimationFrame(animate);
    }
    function animate(time: number) {
      advance(time);
      redraw();
    }
    advance(now);
  }

  function projectPoint(canvas: HTMLCanvasElement, camera: Camera, wx: number, wy: number, wz: number): [number, number] | null {
    const v = new Vector3(wx, wy, wz).project(camera);
    if (v.z < -1 || v.z > 1) return null;
    const x = (v.x * 0.5 + 0.5) * canvas.clientWidth;
    const y = (-v.y * 0.5 + 0.5) * canvas.clientHeight;
    if (x < 16 || x > canvas.clientWidth - 16 || y < 16 || y > canvas.clientHeight - 16) return null;
    return [Math.round(x), Math.round(y)];
  }

  function computeBadges(
    canvas: HTMLCanvasElement,
    camera: Camera,
    room: Room | undefined,
    localOwner: string,
    partner: PartnerPresence | null,
    claims: readonly ClaimRecord[],
  ): ScreenBadge[] {
    if (!room || !canvas.clientWidth) return [];
    const badges: ScreenBadge[] = [];
    const name = partner?.displayName ?? 'Partner';
    const color = partner?.cursorColor ?? '#ce6542';

    if (partner && currentPose && rig?.root.visible) {
      const headY = currentPose.kind === 'stand' ? currentPose.y + 1.88 + jumpHeight(currentPose.jump ?? 0) : currentPose.y + 1.05;
      const pt = projectPoint(canvas, camera, currentPose.x, headY, currentPose.z);
      if (pt) badges.push({ key: 'partner', text: name, color, x: pt[0], y: pt[1] });
    }

    const seenItems = new Set<string>();
    for (const claim of claims) {
      if (claim.userId === localOwner || seenItems.has(claim.itemId)) continue;
      seenItems.add(claim.itemId);
      const item = room.items.find(i => i.id === claim.itemId);
      if (!item) continue;
      const def = getCatalogItem(item.type);
      const pose = itemWorldPose(room, item);
      if (!def || !pose) continue;
      const pt = projectPoint(canvas, camera, pose.x, pose.y + def.height + 0.25, pose.z);
      if (pt) {
        const verb = claim.slot === 0 ? '✎' : '●';
        badges.push({ key: `claim:${item.id}`, text: `${verb} ${name}`, color, x: pt[0], y: pt[1] });
      }
    }
    return badges;
  }

  return { updatePartner, computeBadges, clear };
}
