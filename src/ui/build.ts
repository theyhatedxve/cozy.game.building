import { getCatalogItem, type CatalogId } from '../furniture/catalog';
import { loadRoomPhotos } from '../local/media';
import { getRoomMeta } from '../local/rooms';
import type { showRoom } from '../scene/view';
import { backyardCenter, backyardPlan } from '../state/backyard';
import { createHistory } from '../state/history';
import {
  availableSupports, canDeleteItem, createDraftItem,
  nudgeItem, validatePlacement,
} from '../state/placement';
import { loadPreferences, type AppPreferences } from '../state/preferences';
import { normalizeYaw, type Room, type RoomItem } from '../state/room';
import { roomOnFloor, type RoomFloor } from '../state/roomFloors';
import type { createCoopSession } from '../state/session';
import { persistBuildEdit, persistHistoryStep } from './buildCommit';
import { stopAmbience } from './ambience';
import { createAtmosphereBar } from './atmosphereBar';
import { createBuildNavigation, createBuildStatus } from './buildStatus';
import { createCatalogPanel } from './catalogPanel';
import { createCompass } from './compass';
import { createFloorQuickMenu } from './floorQuickMenu';
import { framePhotoPicker } from './framePhoto';
import { createItemToolbar } from './itemToolbar';
import { createMoodBar } from './moodBar';
import { playSfx, type SoundEffect } from './sound';
import { createStairEditor } from './stairEditor';

export function buildEditor(
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const { isSaving, setSaving, update, showNotice } = createBuildStatus();

  const history = createHistory();
  const photosUi = framePhotoPicker();
  let owner = '';
  let room: Room | null = null;
  let floor: RoomFloor = 1;
  let photoBlobs = new Map<string, Blob>();
  let gridOn = loadPreferences().defaultGrid;
  const shouldSnap = () => gridOn && loadPreferences().snapMode === 'grid';
  let selectedId: string | null = null;
  let previewItem: RoomItem | null = null;
  let previewValid = false;
  let reservedItemId: string | null = null;
  let pendingRecovery = false;
  let onRoomChange: ((next: Room) => void) | null = null;
  const updateNavigation = createBuildNavigation(() => { gridOn = !gridOn; playSfx('click'); syncUi(); }, step => void applyHistory(step));
  const stairs = createStairEditor(
    () => isSaving() ? null : room,
    syncUi,
    next => void commitRoom('Change staircase', undefined, next, null, 'click'),
  );
  const floorMenu = createFloorQuickMenu({
    getRoom: () => room,
    isBlocked: () => isSaving() || (session.isActive() && session.isReconnecting()),
    onApply(patch, label) {
      if (!room) return 'No active room.';
      const candidate: Room = { ...room, ...patch };
      if ('floorShape' in patch && patch.floorShape === undefined) delete candidate.floorShape;
      if ('customSize' in patch && patch.customSize === undefined) delete candidate.customSize;
      if ('divisions' in patch && (!patch.divisions || patch.divisions.length === 0)) delete candidate.divisions;
      if ((patch.size && patch.size !== room.size) || patch.customSize || 'floorShape' in patch) {
        for (const item of candidate.items) {
          const check = validatePlacement(candidate, item);
          if (!check.ok) {
            const msg = check.reason ?? 'Move furniture inside before changing the room shape.';
            showNotice(msg, true);
            return msg;
          }
        }
      }
      void commitRoom(label, undefined, candidate, null, 'click');
      return undefined;
    },
  });
  const moodBar = createMoodBar(lighting => {
    if (!room || room.lighting === lighting) return;
    void commitRoom('Change lighting', undefined, { ...room, lighting }, selectedId, 'click');
  });
  const atmosphere = createAtmosphereBar({
    getRoom: () => room,
    onApply(patch, label) {
      if (!room) return;
      void commitRoom(label, undefined, { ...room, ...patch }, selectedId, 'click');
    },
  });
  const compass = createCompass(() => {
    playSfx('click');
    view.reset();
  });
  view.onRender(() => compass.update(view.getAzimuth()));

  function releaseEditClaim() {
    if (!reservedItemId) return;
    const id = reservedItemId;
    reservedItemId = null;
    if (session.isActive()) void session.claimSlot(id, 0, false);
  }

  function blockedByPartner(itemId: string): boolean {
    if (!room) return false;
    const blocker = session.itemBlocker(room, itemId);
    if (blocker) showNotice(blocker, true);
    return Boolean(blocker);
  }

  const catalogUi = createCatalogPanel({
    onPickCatalog(type: CatalogId) {
      if (!room) return;
      releaseEditClaim();
      const draft = createDraftItem(type, view.visibleWall());
      const def = getCatalogItem(type)!;
      if (def.isGardenPot) {
        const yard = backyardPlan(room);
        if (yard) {
          const [yx, yz] = backyardCenter(yard);
          draft.position = [Math.round(yx * 4) / 4, 0, Math.round(yz * 4) / 4];
        }
      }
      if (selectedId && def.supports.includes('surface')) {
        const parent = room.items.find(i => i.id === selectedId);
        const surf = parent ? getCatalogItem(parent.type)?.surfaces?.[0] : undefined;
        if (parent && surf) {
          draft.support = { kind: 'surface', itemId: parent.id, surface: surf.id };
          draft.position = [0, surf.y, surf.offsetZ ?? 0];
        }
      }
      playSfx('click');
      setPreview(draft);
    },
    onSelectRoomItem(id) {
      releaseEditClaim();
      previewItem = null;
      if (id && blockedByPartner(id)) { selectedId = null; syncUi(); return; }
      selectedId = id;
      showNotice('');
      syncUi();
    },
  });

  const toolbar = createItemToolbar({
    onConfirmPreview() {
      if (!previewItem || !room) return;
      const check = validatePlacement(room, previewItem);
      if (!check.ok) showNotice(check.reason ?? 'Invalid placement.', true);
      else void commitRoom('place', previewItem.id, { ...room, items: check.nextItems }, previewItem.id, 'pop');
    },
    onCancelPreview() { releaseEditClaim(); setPreview(null); },
    onNudge(dx, dzOrDy) { if (previewItem) setPreview(nudgeItem(previewItem, dx, dzOrDy, shouldSnap())); },
    onRotatePreview(step) {
      if (!previewItem) return;
      playSfx('rotate');
      setPreview({ ...previewItem, rotation: [0, normalizeYaw(previewItem.rotation[1] + step), 0] });
    },
    canCycleSupport: () => Boolean(room && previewItem && availableSupports(room, previewItem).length > 1),
    onCycleSupport() {
      if (!room || !previewItem) return;
      const sups = availableSupports(room, previewItem);
      const cur = JSON.stringify(previewItem.support);
      const next = sups[(sups.findIndex(s => JSON.stringify(s.support) === cur) + 1) % sups.length];
      setPreview({ ...previewItem, support: next.support, position: [...next.pos], rotation: [0, 0, 0] });
    },
    async onStartMove(item) {
      if (blockedByPartner(item.id)) return;
      if (session.isActive()) {
        const res = await session.claimSlot(item.id, 0, true);
        if (!res.ok) { showNotice(res.reason ?? 'Reserved by partner.', true); return; }
        reservedItemId = item.id;
      }
      setPreview({ ...item, position: [...item.position], rotation: [...item.rotation], support: { ...item.support } });
    },
    onRotateSelected(item, step) {
      if (!room || blockedByPartner(item.id)) return;
      const rotated: RoomItem = { ...item, rotation: [0, normalizeYaw(item.rotation[1] + step), 0] };
      const check = validatePlacement(room, rotated);
      if (!check.ok) showNotice(check.reason ?? 'Cannot rotate there.', true);
      else void commitRoom('rotate', item.id, { ...room, items: check.nextItems }, item.id, 'rotate');
    },
    onResizeSelected(item, delta) {
      if (!room || blockedByPartner(item.id)) return;
      const current = item.scale ?? 1;
      const nextScale = Math.round(Math.max(0.5, Math.min(2, current + delta)) * 10) / 10;
      if (Math.abs(nextScale - current) < 1e-4) return;
      const resized: RoomItem = { ...item, scale: nextScale === 1 ? undefined : nextScale };
      const check = validatePlacement(room, resized);
      if (!check.ok) showNotice(check.reason ?? 'Cannot resize there.', true);
      else void commitRoom('resize', item.id, { ...room, items: check.nextItems }, item.id, 'click');
    },
    onRecolorSelected(hex) {
      if (!room || !selectedId || !/^#[0-9a-f]{6}$/i.test(hex) || blockedByPartner(selectedId)) return;
      const nextItems = room.items.map(i => (i.id === selectedId ? { ...i, color: hex } : i));
      void commitRoom('recolor', selectedId, { ...room, items: nextItems }, selectedId, 'click');
    },
    onToggleLamp(item) {
      if (!room || blockedByPartner(item.id)) return;
      const nextItems = room.items.map(i => (i.id === item.id ? { ...i, lampOn: !i.lampOn } : i));
      void commitRoom('lamp', item.id, { ...room, items: nextItems }, item.id, 'click');
    },
    onToggleHide(item) {
      if (!room || blockedByPartner(item.id)) return;
      const nextItems = room.items.map(i => (i.id === item.id ? { ...i, hidden: !i.hidden } : i));
      void commitRoom(item.hidden ? 'show' : 'hide', item.id, { ...room, items: nextItems }, item.id, 'click');
    },
    onToggleLock(item) {
      if (!room || blockedByPartner(item.id)) return;
      const nextItems = room.items.map(i => (i.id === item.id ? { ...i, locked: !i.locked } : i));
      void commitRoom(item.locked ? 'unlock' : 'lock', item.id, { ...room, items: nextItems }, item.id, 'click');
    },
    onChoosePhoto(item) {
      if (!room || blockedByPartner(item.id)) return;
      photosUi.pick(
        owner, room.id,
        { shared: session.isActive(), persistLocal: session.getRole() !== 'guest', uploader: (id, blob) => session.uploadPhoto(id, blob) },
        async res => {
          if (!res || !room) return;
          photoBlobs.set(res.photoId, res.blob);
          await view.setPhotos(photoBlobs, { selectedId: item.id });
          const nextItems = room.items.map(i => (i.id === item.id ? { ...i, photoId: res.photoId } : i));
          await commitRoom('frame', item.id, { ...room, items: nextItems }, item.id, 'pop');
        },
      );
    },
    onDuplicate(item) {
      releaseEditClaim();
      setPreview({ ...item, id: crypto.randomUUID(), position: [...item.position], rotation: [...item.rotation], support: { ...item.support } });
    },
    onDelete(item) {
      if (!room || blockedByPartner(item.id)) return;
      const check = canDeleteItem(room, item.id);
      if (!check.ok) showNotice(check.reason!, true);
      else void commitRoom('delete', item.id, { ...room, items: room.items.filter(i => i.id !== item.id) }, null, 'delete');
    },
  });

  function syncUi() {
    update(session.statusLabel(pendingRecovery));
    const paused = session.isActive() && session.isReconnecting();
    updateNavigation(gridOn, !paused && history.canUndo(), !paused && history.canRedo());
    stairs.update(room, paused || Boolean(previewItem));
    if (room) {
      view.updateItems(stairs.preview() ?? room, {
        selectedId: previewItem ? null : selectedId,
        preview: previewItem ? { item: previewItem, valid: previewValid } : null,
        grid: gridOn,
      });
    }
    toolbar.render(room, paused ? null : selectedId, paused ? null : previewItem, previewValid);
    catalogUi.updateRoomItems(room, selectedId);
    floorMenu.sync();
    moodBar.update(room);
    atmosphere.sync(room, Boolean(selectedId || previewItem));
  }

  function setPreview(candidate: RoomItem | null) {
    previewItem = candidate;
    toolbar.hideColors();
    if (!candidate || !room) { previewValid = false; showNotice(''); syncUi(); return; }
    const check = validatePlacement(room, candidate);
    previewValid = check.ok;
    const label = getCatalogItem(candidate.type)?.label ?? 'Item';
    showNotice(check.ok ? `Place ${label} and confirm` : (check.reason ?? 'Invalid position'), !check.ok);
    syncUi();
  }

  async function commitRoom(kind: string, targetId: string | undefined, nextRoom: Room, nextSel: string | null, sfx: SoundEffect) {
    if (!room || isSaving()) return;
    const previous = room;
    setSaving(true);
    try {
      if (!session.isActive()) { room = nextRoom; selectedId = nextSel; previewItem = null; syncUi(); }
      const res = await persistBuildEdit({ owner, room: previous, floor, view, session, history }, kind, targetId, nextRoom, sfx);
      reservedItemId = null;
      previewItem = null;
      room = res.room;
      onRoomChange?.(room);
      if (!res.ok) { showNotice(res.reason ?? 'Could not save edit.', true); syncUi(); return; }
      selectedId = nextSel;
      showNotice('');
      syncUi();
      if (kind === 'place' && targetId) view.playPlacement(targetId);
    } catch (err) {
      room = previous;
      syncUi();
      showNotice(err instanceof Error ? err.message : 'Could not save room.', true);
    } finally {
      setSaving(false);
      update(session.statusLabel(pendingRecovery));
    }
  }

  async function applyHistory(step: 'undo' | 'redo') {
    if (!room || isSaving()) return;
    setSaving(true);
    const res = await persistHistoryStep({ owner, room, floor, view, session, history }, step)
      .finally(() => setSaving(false));
    room = res.room;
    onRoomChange?.(room);
    if (!res.ok) { if (res.blocked) showNotice(res.blocked, true); syncUi(); return; }
    selectedId = room.items.some(i => i.id === selectedId) ? selectedId : null;
    previewItem = null;
    view.display(room, false, { floor });
    await view.setPhotos(photoBlobs, { selectedId });
    syncUi();
  }

  return {
    applyPreferences(prefs: AppPreferences) {
      gridOn = prefs.defaultGrid;
      syncUi();
    },
    recordExternalEdit(label: string, before: Room, after: Room) { room = roomOnFloor(after, floor); history.record(label, roomOnFloor(before, floor), room); syncUi(); },
    showMessage: showNotice, isSaving,
    syncStatus() {
      if (session.isReconnecting()) { stairs.dismiss(); if (previewItem) { releaseEditClaim(); previewItem = null; } }
      syncUi();
    },
    async applySharedUpdate(updated: Room, nextPhotos: Map<string, Blob>) {
      if (stairs.dismiss()) showNotice('Room updated. Select the stairs to edit the latest layout.');
      room = roomOnFloor(updated, floor);
      photoBlobs = new Map(nextPhotos);
      if (selectedId && !room.items.some(i => i.id === selectedId)) selectedId = null;
      await view.setPhotos(photoBlobs, { selectedId });
      syncUi();
    },
    handleBack(): boolean {
      if (photosUi.isOpen()) { photosUi.cancel(); return true; }
      if (atmosphere.close()) return true;
      if (floorMenu.close()) return true;
      if (previewItem) { releaseEditClaim(); setPreview(null); return true; }
      if (catalogUi.isOpen()) { catalogUi.close(); return true; }
      return false;
    },
    async open(activeOwner: string, nextRoom: Room, resetCamera: boolean, onUpdate: (r: Room) => void, initialPhotos?: Map<string, Blob>, nextFloor: RoomFloor = 1, keepCamera = false) {
      stairs.dismiss();
      if (room?.id !== nextRoom.id || floor !== nextFloor) history.reset(nextRoom.id);
      owner = activeOwner;
      floor = nextFloor;
      room = roomOnFloor(nextRoom, floor);
      onRoomChange = updated => onUpdate(roomOnFloor(updated, floor));
      selectedId = null;
      previewItem = null;
      if (!keepCamera) session.setPlayerMode('build');
      showNotice('');
      if (!keepCamera) view.display(room, resetCamera, { floor });
      syncUi();
      pendingRecovery = session.getRole() === 'solo' ? (await getRoomMeta(owner, room.id)).pendingSessionRecovery : false;
      photoBlobs = initialPhotos ? new Map(initialPhotos) : await loadRoomPhotos(owner, room.id);
      await view.setPhotos(photoBlobs);
      view.setBuildCallbacks({
        onTapStair: stairs.open,
        onTapFloor(clientX, clientY) {
          if (selectedId) return;
          floorMenu.openAt(clientX, clientY);
        },
        isGridOn: shouldSnap,
        getCandidate() {
          const item = previewItem ?? (room?.items.find(i => i.id === selectedId) ?? null);
          return item?.locked ? null : item;
        },
        onTapItem(id) {
          releaseEditClaim();
          if (id) floorMenu.close();
          if (id && blockedByPartner(id)) { selectedId = null; syncUi(); return; }
          selectedId = id;
          if (id) playSfx('click');
          toolbar.hideColors();
          showNotice('');
          syncUi();
        },
        onProjectSupport(hit) {
          if (session.isActive() && session.isReconnecting()) return;
          const base = previewItem ?? room?.items.find(i => i.id === selectedId);
          if (!base || base.locked || (room?.items.some(i => i.id === base.id) && blockedByPartner(base.id))) return;
          const rot: [number, number, number] = hit.support.kind === 'wall' ? [0, 0, 0] : [...base.rotation];
          setPreview({ ...base, support: hit.support, position: hit.position, rotation: rot });
        },
      });
      syncUi();
    },
    close() {
      stairs.dismiss();
      floorMenu.close();
      atmosphere.close();
      stopAmbience();
      releaseEditClaim();
      view.setBuildCallbacks(null);
      previewItem = null;
      selectedId = null;
      catalogUi.close();
      toolbar.hideAll();
      showNotice('');
    },
  };
}
