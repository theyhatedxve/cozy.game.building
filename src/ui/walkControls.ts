import { getCatalogItem } from '../furniture/catalog';
import { loadCharacter, loadCheckpoint, saveCheckpoint } from '../local/player';
import { save } from '../local/rooms';
import type { showRoom } from '../scene/view';
import type { CameraViewMode } from '../state/character';
import type { Room } from '../state/room';
import type { createCoopSession } from '../state/session';
import {
  findClearFloor, findExitPoint, nearestWalkPrompt,
  spotWorldPose, sweepPlayer, type ActivePose, type WalkPrompt,
} from '../state/walk';
import { playSfx } from './sound';
import { bindWalkInputs } from './walkInput';

const WALK_SPEED = 2.1;

export function walkController(
  canvas: HTMLCanvasElement,
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const hud = document.querySelector<HTMLElement>('#walkHud')!;
  const exitBtn = document.querySelector<HTMLButtonElement>('#exitWalk')!;
  const noticeEl = document.querySelector<HTMLElement>('#walkNotice')!;
  const viewBtn = document.querySelector<HTMLButtonElement>('#toggleView')!;
  const actionBtn = document.querySelector<HTMLButtonElement>('#walkAction')!;

  let active = false;
  let owner = '';
  let room: Room | null = null;
  let cameraMode: CameraViewMode = 'third';
  let pitch = 0;
  let walkPhase = 0;
  let safeStanding = { x: 0, z: 0 };
  let pose: ActivePose = { kind: 'stand', x: 0, y: 0, z: 0, facing: 0 };
  let heldClaim: { itemId: string; slot: 1 | 2 } | null = null;
  let currentPrompt: WalkPrompt | null = null;
  let rafId = 0;
  let lastFrame = 0;
  let lastCheckpointSave = 0;
  let onExitWalk: ((updatedRoom: Room, guidance?: string) => void) | null = null;

  function persistCheckpoint() {
    if (!active || !owner || !room) return;
    lastCheckpointSave = performance.now();
    void saveCheckpoint(owner, room.id, {
      x: safeStanding.x,
      z: safeStanding.z,
      facing: pose.facing,
      pitch,
      cameraMode,
      updatedAt: new Date().toISOString(),
    });
  }

  function releaseOccupancy() {
    if (!heldClaim) return;
    const { itemId, slot } = heldClaim;
    heldClaim = null;
    if (session.isActive()) void session.claimSlot(itemId, slot, false);
  }

  function isPartnerOccupying(itemId: string, slot: 1 | 2): boolean {
    return session.isActive() && session.getClaims().some(c => c.itemId === itemId && c.slot === slot && c.userId !== owner);
  }

  function syncHud() {
    const viewLabel = cameraMode === 'third' ? 'View: Third person' : 'View: First person';
    if (viewBtn.textContent !== viewLabel) viewBtn.textContent = viewLabel;
    currentPrompt = room ? nearestWalkPrompt(room, pose, isPartnerOccupying) : null;
    if (actionBtn.hidden !== !currentPrompt) actionBtn.hidden = !currentPrompt;
    if (currentPrompt && actionBtn.textContent !== currentPrompt.label) actionBtn.textContent = currentPrompt.label;
  }

  function stepRelative(vx: number, vy: number, dist: number): number {
    if (!room || pose.kind !== 'stand') return 0;
    const fwdX = Math.sin(pose.facing);
    const fwdZ = Math.cos(pose.facing);
    const rightX = -Math.cos(pose.facing);
    const rightZ = Math.sin(pose.facing);
    const [nx, nz] = sweepPlayer(
      room, pose.x, pose.z,
      (fwdX * vy + rightX * vx) * dist,
      (fwdZ * vy + rightZ * vx) * dist,
    );
    const moved = Math.hypot(nx - pose.x, nz - pose.z);
    pose = { ...pose, x: nx, z: nz };
    safeStanding = { x: nx, z: nz };
    session.broadcastMotion(pose);
    return moved;
  }

  const input = bindWalkInputs(canvas, {
    isActive: () => active && !hud.hidden,
    onLook(deltaYaw, deltaPitch) {
      pose.facing += deltaYaw;
      pitch = Math.max(-0.95, Math.min(0.95, pitch + deltaPitch));
      persistCheckpoint();
      session.broadcastMotion(pose);
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    },
    onStepTap(vx, vy) {
      if (!active || !room || pose.kind !== 'stand') return;
      stepRelative(vx, vy, 0.34);
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistCheckpoint();
  });

  viewBtn.onclick = () => {
    cameraMode = cameraMode === 'third' ? 'first' : 'third';
    playSfx('click');
    persistCheckpoint();
    syncHud();
    view.updateWalk(pose, pitch, cameraMode, walkPhase);
  };

  let busyAction = false;
  actionBtn.onclick = async () => {
    if (busyAction || !active || !room || !currentPrompt) return;
    busyAction = true;
    try {
    const prompt = currentPrompt;
    if (prompt.kind === 'stand') {
      if (prompt.spot) {
        const exitPt = findExitPoint(room, prompt.item, prompt.spot, safeStanding.x, safeStanding.z);
        if (!exitPt) {
          noticeEl.textContent = 'Exit is blocked. Switch to Build to clear space.';
          return;
        }
        pose = { kind: 'stand', x: exitPt[0], y: 0, z: exitPt[1], facing: pose.facing };
        safeStanding = { x: exitPt[0], z: exitPt[1] };
      } else {
        pose = { kind: 'stand', x: safeStanding.x, y: 0, z: safeStanding.z, facing: pose.facing };
      }
      releaseOccupancy();
      playSfx('click');
      noticeEl.textContent = '';
      session.broadcastMotion(pose);
      persistCheckpoint();
    } else if ((prompt.kind === 'sit' || prompt.kind === 'lie') && prompt.spot) {
      let chosenSpot = prompt.spot;
      let slot: 1 | 2 = prompt.slot ?? 1;
      if (session.isActive()) {
        let claim = await session.claimSlot(prompt.item.id, slot, true);
        const allSpots = getCatalogItem(prompt.item.type)?.spots;
        if (!claim.ok && allSpots && allSpots.length > 1) {
          const altIdx = slot === 1 ? 1 : 0;
          slot = altIdx === 1 ? 2 : 1;
          chosenSpot = allSpots[altIdx];
          claim = await session.claimSlot(prompt.item.id, slot, true);
        }
        if (!claim.ok) {
          noticeEl.textContent = claim.reason ?? 'That spot is occupied.';
          syncHud();
          return;
        }
        heldClaim = { itemId: prompt.item.id, slot };
      }
      const worldSpot = spotWorldPose(room, prompt.item, chosenSpot);
      if (!worldSpot) return;
      safeStanding = { x: pose.x, z: pose.z };
      pose = {
        kind: prompt.kind,
        itemId: prompt.item.id,
        spotId: chosenSpot.id,
        x: worldSpot.x,
        y: worldSpot.y,
        z: worldSpot.z,
        facing: worldSpot.facing,
      };
      playSfx('pop');
      noticeEl.textContent = '';
      session.broadcastMotion(pose);
      persistCheckpoint();
    } else if (prompt.kind === 'lamp') {
      const nextItems = room.items.map(i => (i.id === prompt.item.id ? { ...i, lampOn: !i.lampOn } : i));
      const nextRoom = { ...room, items: nextItems };
      if (session.isActive()) {
        const res = await session.commitEdit('lamp', prompt.item.id, nextRoom);
        room = res.room;
        if (!res.ok) noticeEl.textContent = res.reason ?? 'Could not toggle shared lamp.';
      } else {
        room = await save(owner, nextRoom);
      }
      playSfx('click');
      view.updateItems(room);
      persistCheckpoint();
    }
    syncHud();
    view.updateWalk(pose, pitch, cameraMode, walkPhase);
    } finally {
      busyAction = false;
    }
  };

  function tick(now: number) {
    if (!active || !room) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { moveX, moveY, turnDelta } = input.readAxes(dt);
    pose.facing += turnDelta;

    const mag = Math.hypot(moveX, moveY);
    if (pose.kind === 'stand' && mag > 0.04) {
      const moved = stepRelative(moveX / Math.max(1, mag), moveY / Math.max(1, mag), WALK_SPEED * dt);
      if (moved > 1e-4 && !reduced) walkPhase += moved * 5.2;
      if (now - lastCheckpointSave > 1000) persistCheckpoint();
    } else {
      walkPhase = 0;
    }

    syncHud();
    view.updateWalk(pose, pitch, cameraMode, walkPhase);
    rafId = requestAnimationFrame(tick);
  }

  function exit(guidance?: string) {
    if (!active || !room) return;
    releaseOccupancy();
    if (pose.kind !== 'stand') {
      pose = { kind: 'stand', x: safeStanding.x, y: 0, z: safeStanding.z, facing: pose.facing };
    }
    session.broadcastMotion(pose);
    persistCheckpoint();
    active = false;
    cancelAnimationFrame(rafId);
    input.reset();
    hud.hidden = true;
    const finalRoom = room;
    const cb = onExitWalk;
    onExitWalk = null;
    view.exitWalk(finalRoom);
    cb?.(finalRoom, guidance);
  }

  exitBtn.onclick = () => exit();

  return {
    isActive: () => active,
    exit: () => exit(),
    applySharedUpdate(updated: Room) {
      if (!active) return;
      room = updated;
      view.updateItems(room);
      syncHud();
    },
    async enter(activeOwner: string, activeRoom: Room, onExit: (r: Room, guidance?: string) => void) {
      owner = activeOwner;
      room = activeRoom;
      onExitWalk = onExit;

      const [appearance, cp] = await Promise.all([
        loadCharacter(owner),
        loadCheckpoint(owner, room.id),
      ]);
      const clear = findClearFloor(room, cp?.x ?? 0, cp?.z ?? 0);
      if (!clear) {
        onExit(room, 'No clear floor space to walk. Move or delete furniture first.');
        return;
      }

      cameraMode = cp?.cameraMode ?? 'third';
      pitch = cp?.pitch ?? 0;
      safeStanding = { x: clear.x, z: clear.z };
      pose = { kind: 'stand', x: clear.x, y: 0, z: clear.z, facing: cp?.facing ?? 0 };
      walkPhase = 0;
      noticeEl.textContent = cp && clear.moved ? 'Moved to nearest clear floor.' : '';

      active = true;
      hud.hidden = false;
      session.setPlayerMode('walk');
      view.enterWalk(room, appearance);
      session.broadcastMotion(pose);
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, 0);
      lastFrame = performance.now();
      rafId = requestAnimationFrame(tick);
    },
  };
}
