import { getCatalogItem, type CatalogId } from '../furniture/catalog';
import { loadRoomPhotos } from '../local/media';
import { getRoomMeta } from '../local/rooms';
import type { showRoom } from '../scene/view';
import { createHistory } from '../state/history';
import {
  availableSupports, canDeleteItem, createDraftItem,
  nudgeItem, validatePlacement,
} from '../state/placement';
import { normalizeYaw, type Room, type RoomItem } from '../state/room';
import type { createCoopSession } from '../state/session';
import { persistBuildEdit, persistHistoryStep } from './buildCommit';
import { createCatalogPanel } from './catalogPanel';
import { framePhotoPicker } from './framePhoto';
import { createItemToolbar } from './itemToolbar';
import { playSfx, type SoundEffect } from './sound';

export function buildEditor(
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const statusEl = document.querySelector<HTMLElement>('#saveStatus')!;
  const noticeEl = document.querySelector<HTMLElement>('#buildNotice')!;
  const undoBtn = document.querySelector<HTMLButtonElement>('#undoBtn')!;
  const redoBtn = document.querySelector<HTMLButtonElement>('#redoBtn')!;
  const gridBtn = document.querySelector<HTMLButtonElement>('#gridToggle')!;

  const history = createHistory();
  const photosUi = framePhotoPicker();
  let owner = '';
  let room: Room | null = null;
  let photoBlobs = new Map<string, Blob>();
  let gridOn = true;
  let selectedId: string | null = null;
  let previewItem: RoomItem | null = null;
  let previewValid = false;
  let reservedItemId: string | null = null;
  let pendingRecovery = false;
  let onRoomChange: ((next: Room) => void) | null = null;

  function showNotice(text = '', isError = false) {
    noticeEl.hidden = !text;
    noticeEl.textContent = text;
    noticeEl.dataset.error = String(isError);
  }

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
    onNudge(dx, dzOrDy) { if (previewItem) setPreview(nudgeItem(previewItem, dx, dzOrDy, gridOn)); },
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
    statusEl.textContent = session.statusLabel(pendingRecovery);
    const paused = session.isActive() && session.isReconnecting();
    undoBtn.disabled = paused || !history.canUndo();
    redoBtn.disabled = paused || !history.canRedo();
    gridBtn.textContent = gridOn ? 'Grid: On' : 'Grid: Off';
    gridBtn.setAttribute('aria-pressed', String(gridOn));
    if (room) {
      view.updateItems(room, {
        selectedId: previewItem ? null : selectedId,
        preview: previewItem ? { item: previewItem, valid: previewValid } : null,
        grid: gridOn,
      });
    }
    toolbar.render(room, paused ? null : selectedId, paused ? null : previewItem, previewValid);
    catalogUi.updateRoomItems(room, selectedId);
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
    if (!room) return;
    const previous = room;
    statusEl.textContent = 'Saving…';
    try {
      if (!session.isActive()) { room = nextRoom; selectedId = nextSel; previewItem = null; syncUi(); }
      const res = await persistBuildEdit({ owner, room: previous, view, session, history }, kind, targetId, nextRoom, sfx);
      reservedItemId = null;
      previewItem = null;
      room = res.room;
      onRoomChange?.(room);
      if (!res.ok) { showNotice(res.reason ?? 'Could not save edit.', true); syncUi(); return; }
      selectedId = nextSel;
      showNotice('');
      syncUi();
    } catch (err) {
      room = previous;
      syncUi();
      statusEl.textContent = 'Save failed';
      showNotice(err instanceof Error ? err.message : 'Could not save room.', true);
    }
  }

  async function applyHistory(step: 'undo' | 'redo') {
    if (!room) return;
    const res = await persistHistoryStep({ owner, room, view, session, history }, step);
    room = res.room;
    onRoomChange?.(room);
    if (!res.ok) { if (res.blocked) showNotice(res.blocked, true); syncUi(); return; }
    selectedId = room.items.some(i => i.id === selectedId) ? selectedId : null;
    previewItem = null;
    view.display(room, false);
    await view.setPhotos(photoBlobs, { selectedId });
    syncUi();
  }

  gridBtn.onclick = () => { gridOn = !gridOn; playSfx('click'); syncUi(); };
  undoBtn.onclick = () => void applyHistory('undo');
  redoBtn.onclick = () => void applyHistory('redo');

  return {
    recordExternalEdit(label: string, before: Room, after: Room) { history.record(label, before, after); room = after; syncUi(); },
    showMessage: showNotice,
    syncStatus() { if (previewItem && session.isReconnecting()) { releaseEditClaim(); previewItem = null; } syncUi(); },
    async applySharedUpdate(updated: Room, nextPhotos: Map<string, Blob>) {
      room = updated;
      photoBlobs = new Map(nextPhotos);
      if (selectedId && !room.items.some(i => i.id === selectedId)) selectedId = null;
      await view.setPhotos(photoBlobs, { selectedId });
      syncUi();
    },
    handleBack(): boolean {
      if (photosUi.isOpen()) { photosUi.cancel(); return true; }
      if (previewItem) { releaseEditClaim(); setPreview(null); return true; }
      if (catalogUi.isOpen()) { catalogUi.close(); return true; }
      return false;
    },
    async open(activeOwner: string, nextRoom: Room, resetCamera: boolean, onUpdate: (r: Room) => void, initialPhotos?: Map<string, Blob>) {
      if (room?.id !== nextRoom.id) history.reset(nextRoom.id);
      owner = activeOwner;
      room = nextRoom;
      onRoomChange = onUpdate;
      selectedId = null;
      previewItem = null;
      session.setPlayerMode('build');
      showNotice('');
      view.display(room, resetCamera);
      syncUi();
      pendingRecovery = session.getRole() === 'solo' ? (await getRoomMeta(owner, room.id)).pendingSessionRecovery : false;
      photoBlobs = initialPhotos ? new Map(initialPhotos) : await loadRoomPhotos(owner, room.id);
      await view.setPhotos(photoBlobs);
      view.setBuildCallbacks({
        isGridOn: () => gridOn,
        getCandidate: () => previewItem ?? (room?.items.find(i => i.id === selectedId) ?? null),
        onTapItem(id) {
          releaseEditClaim();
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
          if (!base || (room?.items.some(i => i.id === base.id) && blockedByPartner(base.id))) return;
          const rot: [number, number, number] = hit.support.kind === 'wall' ? [0, 0, 0] : [...base.rotation];
          setPreview({ ...base, support: hit.support, position: hit.position, rotation: rot });
        },
      });
      syncUi();
    },
    close() {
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
