import { nextPlotState } from '../state/backyard';
import {
  addToInventory, emptyInventory, INVENTORY_SLOTS, loadInventory, saveInventory,
  selectInventorySlot, type PlayerInventory,
} from '../state/inventory';
import { approachStairs } from '../state/stairWalk';
import { getCatalogItem } from '../furniture/catalog';
import { loadCharacter, loadCheckpoint, saveCheckpoint } from '../local/player';
import { save } from '../local/rooms';
import { toggleDivisionDoor } from '../scene/divisionDoors';
import type { showRoom } from '../scene/view';
import type { CameraViewMode } from '../state/character';
import type { Room } from '../state/room';
import { floorCheckpointKey, roomOnFloor, type RoomFloor } from '../state/roomFloors';
import type { createCoopSession } from '../state/session';
import {
  canKeepWalkPlan, findClearFloor, findExitPoint,
  spotWorldPose, stepRelative, type ActivePose, type WalkPrompt,
} from '../state/walk';
import { playSfx } from './sound';
import { createWalkHud } from './walkHud';
import { bindWalkInputs } from './walkInput';
import { createWalkInventory } from './walkInventory';

export function walkController(
  canvas: HTMLCanvasElement,
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const { hud, exitBtn, noticeEl, viewBtn, actionBtn, sync } = createWalkHud();

  let active = false;
  let owner = '';
  let room: Room | null = null;
  let floor: RoomFloor = 1;
  let cameraMode: CameraViewMode = 'third';
  let pitch = 0;
  let walkPhase = 0;
  let climb: Exclude<ReturnType<typeof approachStairs>, 'blocked'>;
  const editBtn = document.querySelector<HTMLButtonElement>('#toggleWalkEdit')!;
  let safeStanding = { x: 0, z: 0 };
  let pose: ActivePose = { kind: 'stand', x: 0, y: 0, z: 0, facing: 0 };
  let heldClaim: { itemId: string; slot: 1 | 2 } | null = null;
  let currentPrompt: WalkPrompt | null = null;
  let inventory: PlayerInventory = emptyInventory();
  const inventoryUi = createWalkInventory(index => {
    inventory = selectInventorySlot(inventory, index);
    saveInventory(owner, inventory);
    inventoryUi.render(inventory);
    const chosen = inventory.slots[index];
    if (chosen) noticeEl.textContent = `${chosen.label} (${chosen.count})`;
  });
  let rafId = 0;
  let lastFrame = 0;
  let lastCheckpointSave = 0;
  let onExitWalk: ((updatedRoom: Room, guidance?: string) => void) | null = null;
  const broadcastMotion = () => session.broadcastMotion({ ...pose, floor });

  function persistCheckpoint() {
    if (!active || !owner || !room) return;
    lastCheckpointSave = performance.now();
    void saveCheckpoint(owner, floorCheckpointKey(room.id, floor), {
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

  const syncHud = () => { currentPrompt = sync(room, { ...pose, floor }, cameraMode, isPartnerOccupying); };

  function move(vx: number, vy: number, dist: number): number {
    if (!room || pose.kind !== 'stand') return 0;
    if (!climb && !busyAction && hud.dataset.povEdit !== 'true') {
      const route = approachStairs(room, floor, pose, vx, vy, dist);
      if (route === 'blocked') {
        noticeEl.textContent = 'The other landing is blocked. Clear it in Build Mode.';
        return 0;
      }
      climb = route;
      if (climb) {
        persistCheckpoint();
        noticeEl.textContent = '';
      }
    }
    if (climb) {
      const { moved, floor: next, ...position } = climb.advance(vx, vy, dist);
      pose = { ...pose, ...position };
      editBtn.disabled = position.climbing;
      if (!position.climbing) {
        climb = undefined;
        safeStanding = { x: pose.x, z: pose.z };
        if (next !== floor) {
          floor = next;
          room = roomOnFloor(room, 2);
          view.switchWalkFloor(room, floor);
          view.syncPartner(session.getPartner(), session.getPartnerPose());
          noticeEl.textContent = 'Floor ' + floor;
          persistCheckpoint();
        }
      }
      broadcastMotion();
      return moved;
    }
    const [nx, nz] = stepRelative(room, pose, vx, vy, dist);
    const moved = Math.hypot(nx - pose.x, nz - pose.z);
    pose = { ...pose, x: nx, z: nz };
    safeStanding = { x: nx, z: nz };
    broadcastMotion();
    return moved;
  }

  const input = bindWalkInputs(canvas, {
    isActive: () => active && !hud.hidden,
    canJump: () => !climb && hud.dataset.povEdit !== 'true' && !busyAction && pose.kind === 'stand',
    onLook(deltaYaw, deltaPitch) {
      pose.facing += deltaYaw;
      pitch = Math.max(-0.95, Math.min(0.95, pitch + deltaPitch));
      persistCheckpoint();
      broadcastMotion();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    },
    onStepTap(vx, vy) {
      if (!active || !room || pose.kind !== 'stand') return;
      move(vx, vy, 0.34);
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistCheckpoint();
  });

  window.addEventListener('keydown', event => {
    if (!active || hud.hidden || hud.dataset.povEdit === 'true') return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
    const digit = Number(event.key);
    if (digit >= 1 && digit <= INVENTORY_SLOTS) {
      inventory = selectInventorySlot(inventory, digit - 1);
      saveInventory(owner, inventory);
      inventoryUi.render(inventory);
      playSfx('click');
    }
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
    if (busyAction || input.jumping || !active || !room || !currentPrompt) return;
    busyAction = true;
    try {
    const prompt = currentPrompt;
    if (prompt.kind === 'door') {
      if (!toggleDivisionDoor(prompt.key, prompt.direction, view.redrawDoor)) return;
      playSfx('click');
      view.reachDoor(prompt.x, prompt.z);
      syncHud();
      return;
    }
    if (prompt.kind === 'plot') {
      const target = room.items.find(i => i.id === prompt.itemId);
      if (!target) return;
      const next = nextPlotState(target.plantStage ?? 'empty');
      const nextItems = room.items.map(i => (
        i.id === target.id
          ? {
            ...i,
            plantStage: next.stage === 'empty' ? undefined : next.stage,
            plantWatered: next.watered ? true : undefined,
          }
          : i
      ));
      const nextRoom = roomOnFloor({ ...room, items: nextItems }, floor);
      if (session.isActive()) {
        const res = await session.commitEdit('finish', target.id, nextRoom);
        room = roomOnFloor(res.room, floor);
        if (!res.ok) noticeEl.textContent = res.reason ?? 'Could not update garden pot.';
      } else {
        room = roomOnFloor(await save(owner, nextRoom), floor);
      }
      playSfx(next.action === 'water' ? 'click' : 'pop');
      if (next.action === 'harvest') {
        inventory = addToInventory(inventory, { id: 'plant', label: 'Harvested Plant' }, 1);
        saveInventory(owner, inventory);
        inventoryUi.render(inventory);
      }
      view.reachDoor(prompt.x, prompt.z);
      view.updateItems(room);
      noticeEl.textContent = next.action === 'plant'
        ? 'Planted'
        : next.action === 'harvest'
          ? 'Harvested plant'
          : next.stage === 'ready'
            ? 'Watered — ready to harvest'
            : 'Watered plant';
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
      return;
    }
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
      broadcastMotion();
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
      broadcastMotion();
      persistCheckpoint();
    } else if (prompt.kind === 'lamp') {
      const nextItems = room.items.map(i => (i.id === prompt.item.id ? { ...i, lampOn: !i.lampOn } : i));
      const nextRoom = roomOnFloor({ ...room, items: nextItems }, floor);
      if (session.isActive()) {
        const res = await session.commitEdit('lamp', prompt.item.id, nextRoom);
        room = roomOnFloor(res.room, floor);
        if (!res.ok) noticeEl.textContent = res.reason ?? 'Could not toggle shared lamp.';
      } else {
        room = roomOnFloor(await save(owner, nextRoom), floor);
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
    const movement = input.advance(pose, now, dt, move);
    walkPhase = movement.phase;
    if (!climb && movement.moving && now - lastCheckpointSave > 1000) persistCheckpoint();
    if (movement.broadcastJump) broadcastMotion();
    syncHud();
    view.updateWalk(pose, pitch, cameraMode, walkPhase);
    rafId = requestAnimationFrame(tick);
  }

  function exit(guidance?: string, updatedPlan?: Room) {
    if (!active || !room) return;
    releaseOccupancy();
    if (climb || pose.kind !== 'stand') {
      climb = undefined;
      editBtn.disabled = false;
      pose = { kind: 'stand', x: safeStanding.x, y: 0, z: safeStanding.z, facing: pose.facing };
    }
    broadcastMotion();
    persistCheckpoint();
    active = false;
    cancelAnimationFrame(rafId);
    input.reset();
    hud.hidden = true;
    const finalRoom = updatedPlan ?? room;
    const cb = onExitWalk;
    onExitWalk = null;
    if (!updatedPlan) view.exitWalk(finalRoom);
    cb?.(finalRoom, guidance);
  }

  exitBtn.onclick = () => exit();

  return {
    isActive: () => active,
    currentFloor: () => floor,
    exit: () => exit(),
    applySharedUpdate(updated: Room) {
      if (!active || !room) return;
      const nextPlan = roomOnFloor(updated, floor);
      if (!canKeepWalkPlan(room, nextPlan, floor, safeStanding)) {
        exit('The room layout changed. Review it in Build Mode.', nextPlan);
        return;
      }
      if (climb && !climb.stillValid(nextPlan)) {
        climb = undefined;
        editBtn.disabled = false;
        pose = { kind: 'stand', ...safeStanding, y: 0, facing: pose.facing };
        broadcastMotion();
      }
      room = nextPlan;
      view.updateItems(room);
      syncHud();
    },
    async enter(activeOwner: string, activeRoom: Room, onExit: (r: Room, floor: RoomFloor, guidance?: string) => void, nextFloor: RoomFloor = 1) {
      owner = activeOwner;
      floor = nextFloor;
      room = roomOnFloor(activeRoom, floor);
      inventory = loadInventory(owner);
      inventoryUi.render(inventory);
      onExitWalk = (updated, guidance) => onExit(roomOnFloor(updated, floor), floor, guidance);

      const [appearance, cp] = await Promise.all([
        loadCharacter(owner),
        loadCheckpoint(owner, floorCheckpointKey(room.id, floor)),
      ]);
      const clear = findClearFloor(room, cp?.x ?? 0, cp?.z ?? 0);
      if (!clear) {
        onExitWalk(room, 'No clear floor space to walk. Move or delete furniture first.');
        return;
      }

      cameraMode = cp?.cameraMode ?? 'third';
      pitch = cp?.pitch ?? 0;
      safeStanding = { x: clear.x, z: clear.z };
      pose = { kind: 'stand', x: clear.x, y: 0, z: clear.z, facing: cp?.facing ?? 0 };
      walkPhase = 0;
      input.reset();
      noticeEl.textContent = cp && clear.moved ? 'Moved to nearest clear floor.' : '';

      active = true;
      hud.hidden = false;
      session.setPlayerMode('walk');
      view.enterWalk(room, appearance, floor);
      broadcastMotion();
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, 0);
      lastFrame = performance.now();
      rafId = requestAnimationFrame(tick);
    },
  };
}
