import { Scene, Vector3, type Camera } from 'three';
import { createCharacter, type CharacterRig } from '../character/rig';
import { getCatalogItem } from '../furniture/catalog';
import type { CharacterAppearance } from '../state/character';
import { itemWorldPose } from '../state/placement';
import type { Room } from '../state/room';
import type { ActivePose } from '../state/walk';
import type { PartnerPresence } from '../supabase/realtime';
import type { ClaimRecord } from '../supabase/rooms';

export interface ScreenBadge {
  key: string;
  text: string;
  color: string;
  x: number;
  y: number;
}

export function createPartnerView(scene: Scene) {
  let rig: CharacterRig | null = null;
  let lastAppearanceKey = '';
  let currentPose: ActivePose | null = null;
  let walkPhase = 0;

  function clear() {
    if (rig) {
      scene.remove(rig.root);
      rig.dispose();
      rig = null;
    }
    lastAppearanceKey = '';
    currentPose = null;
    walkPhase = 0;
  }

  function updatePartner(partner: PartnerPresence | null, targetPose: ActivePose | null) {
    if (!partner || !targetPose) {
      if (rig) rig.root.visible = false;
      currentPose = null;
      return;
    }
    const key = JSON.stringify(partner.appearance);
    if (!rig || key !== lastAppearanceKey) {
      clear();
      lastAppearanceKey = key;
      rig = createCharacter(partner.appearance as CharacterAppearance);
      scene.add(rig.root);
    }
    rig.root.visible = true;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!currentPose || reduced || currentPose.kind !== targetPose.kind) {
      currentPose = { ...targetPose };
    } else {
      const dx = targetPose.x - currentPose.x;
      const dz = targetPose.z - currentPose.z;
      const dist = Math.hypot(dx, dz);
      currentPose = {
        ...targetPose,
        x: currentPose.x + dx * 0.35,
        y: currentPose.y + (targetPose.y - currentPose.y) * 0.35,
        z: currentPose.z + dz * 0.35,
      };
      if (targetPose.kind === 'stand' && dist > 0.005) walkPhase += dist * 3.8;
      else walkPhase = 0;
    }

    rig.root.position.set(currentPose.x, currentPose.y, currentPose.z);
    rig.root.rotation.y = currentPose.facing;
    rig.setPose(currentPose.kind, reduced ? 0 : walkPhase);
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
      const headY = currentPose.kind === 'stand' ? 1.82 : currentPose.y + 1.05;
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
