import { getHeldItemDef, type HeldItemId } from '../character/heldItem';
import { nextPlotState } from '../state/backyard';
import {
  addConsumableToInventory, addToInventory, consumeInventorySlot, dropInventorySlot, emptyInventory, INVENTORY_SLOTS,
  loadInventory, moveSlotBetweenHotbarAndBackpack, saveInventory, selectInventorySlot,
  type PlayerInventory,
} from '../state/inventory';
import { snapValue, validatePlacement } from '../state/placement';
import { approachStairs } from '../state/stairWalk';
import { getCatalogItem } from '../furniture/catalog';
import { loadCharacter, loadCheckpoint, saveCheckpoint } from '../local/player';
import { save } from '../local/rooms';
import { GRILL_RECIPES, interactAppliance, OVEN_DISHES, startApplianceCycle, stopAllAppliances, STOVE_RECIPES, type RangeMode } from '../scene/applianceEffects';
import { animateWardrobeDoors, setWardrobeDoorsOpen, toggleDivisionDoor } from '../scene/divisionDoors';
import { animateShowerDoor, isWaterFixtureRunning, setSinkWashState, setWaterFixtureRunning, stopAllWaterFixtures } from '../scene/waterEffects';
import { getDrawerCount, isDrawerOpen, toggleDrawer } from '../scene/storageEffects';
import { prefersReducedMotion } from '../scene/viewPreferences';
import { loadPreferences } from '../state/preferences';
import type { showRoom } from '../scene/view';
import type { CameraViewMode, WalkCheckpoint } from '../state/character';
import { normalizeYaw, type Room, type RoomItem } from '../state/room';
import { floorCheckpointKey, roomOnFloor, type RoomFloor } from '../state/roomFloors';
import type { createCoopSession } from '../state/session';
import {
  canKeepWalkPlan, findClearFloor, findExitPoint,
  spotWorldPose, stepRelative, type ActivePose, type WalkPrompt,
} from '../state/walk';
import { playSfx, startWaterAudio, stopWaterAudio } from './sound';
import { createWalkHud } from './walkHud';
import { bindWalkInputs } from './walkInput';
import { createWalkInventory } from './walkInventory';

export function walkController(
  canvas: HTMLCanvasElement,
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
  onOpenWardrobe?: (wardrobeItemId: string) => void,
) {
  const { hud, exitBtn, noticeEl, viewBtn, actionBtn, consumeBtn, sync } = createWalkHud();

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
  let heldSlotIndex: number | null = null;

  // Cozy Oven Dish Picker dialog (lets the player choose what to put into the oven!)
  const ovenDialog = document.createElement('dialog');
  ovenDialog.id = 'ovenDialog';
  ovenDialog.setAttribute('aria-label', 'Choose what to bake');
  ovenDialog.addEventListener('pointerdown', e => e.stopPropagation());
  ovenDialog.addEventListener('click', e => {
    if (e.target === ovenDialog) {
      playSfx('click');
      ovenDialog.close();
    }
  });
  hud.append(ovenDialog);

  function openOvenPicker(onPick: (dishId: HeldItemId, mode: RangeMode) => void) {
    let activeTab: RangeMode = 'stove';
    const renderPicker = () => {
      const list = activeTab === 'stove' ? STOVE_RECIPES : OVEN_DISHES;
      const itemsHtml = list.map(dish => {
        const def = getHeldItemDef(dish.id);
        return `<button type="button" class="oven-dish-btn" data-dish="${dish.id}">
          <span class="oven-dish-icon">${def?.iconSvg ?? ''}</span>
          <span class="oven-dish-text"><strong>${dish.label}</strong><span>${dish.desc}</span></span>
        </button>`;
      }).join('');
      ovenDialog.innerHTML = `
        <div class="bp-card">
          <header class="bp-head">
            <div>
              <span class="bp-eyebrow">${activeTab === 'stove' ? 'STOVETOP · COOK' : 'OVEN · BAKE'}</span>
              <h2>${activeTab === 'stove' ? 'Cook on Stove' : 'Bake in Oven'}</h2>
            </div>
            <button type="button" class="bp-close" aria-label="Close kitchen range menu">✕</button>
          </header>
          <div class="bp-actions" style="margin-top:10px">
            <button type="button" id="rangeTabStove" class="${activeTab === 'stove' ? 'bp-btn-primary' : 'bp-btn'}">Stove (Cook)</button>
            <button type="button" id="rangeTabOven" class="${activeTab === 'oven' ? 'bp-btn-primary' : 'bp-btn'}">Oven (Bake)</button>
          </div>
          <div class="oven-list">${itemsHtml}</div>
        </div>
      `;
      ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
        playSfx('click');
        ovenDialog.close();
      };
      ovenDialog.querySelector<HTMLButtonElement>('#rangeTabStove')!.onclick = () => {
        if (activeTab === 'stove') return;
        playSfx('click');
        activeTab = 'stove';
        renderPicker();
      };
      ovenDialog.querySelector<HTMLButtonElement>('#rangeTabOven')!.onclick = () => {
        if (activeTab === 'oven') return;
        playSfx('click');
        activeTab = 'oven';
        renderPicker();
      };
      ovenDialog.querySelectorAll<HTMLButtonElement>('.oven-dish-btn').forEach(btn => {
        btn.onclick = () => {
          const dishId = btn.dataset.dish as HeldItemId;
          ovenDialog.close();
          onPick(dishId, activeTab);
        };
      });
    };
    renderPicker();
    ovenDialog.showModal();
  }

  function openGrillPicker(onPick: (dishId: HeldItemId) => void) {
    const itemsHtml = GRILL_RECIPES.map(dish => {
      const def = getHeldItemDef(dish.id);
      return `<button type="button" class="oven-dish-btn" data-dish="${dish.id}">
        <span class="oven-dish-icon">${def?.iconSvg ?? ''}</span>
        <span class="oven-dish-text"><strong>${dish.label}</strong><span>${dish.desc}</span></span>
      </button>`;
    }).join('');
    ovenDialog.innerHTML = `
      <div class="bp-card">
        <header class="bp-head">
          <div>
            <span class="bp-eyebrow">IHAW-IHAW · BBQ GRILL</span>
            <h2>What would you like to grill?</h2>
          </div>
          <button type="button" class="bp-close" aria-label="Close grill menu">✕</button>
        </header>
        <div class="oven-list" style="max-height:52vh;overflow-y:auto">${itemsHtml}</div>
      </div>
    `;
    ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
      playSfx('click');
      ovenDialog.close();
    };
    ovenDialog.querySelectorAll<HTMLButtonElement>('.oven-dish-btn').forEach(btn => {
      btn.onclick = () => {
        const dishId = btn.dataset.dish as HeldItemId;
        ovenDialog.close();
        onPick(dishId);
      };
    });
    ovenDialog.showModal();
  }

  function countItemInInventory(itemId: HeldItemId): number {
    return inventory.slots.reduce((sum, s) => sum + (s?.kind === 'consumable' && s.itemId === itemId ? s.count : 0), 0);
  }

  function consumeFirstMatchingItem(itemId: HeldItemId): boolean {
    const idx = inventory.slots.findIndex(s => s?.kind === 'consumable' && s.itemId === itemId);
    if (idx === -1) return false;
    inventory = consumeInventorySlot(inventory, idx);
    saveInventory(owner, inventory);
    inventoryUi.render(inventory);
    if (heldSlotIndex === idx && !inventory.slots[idx]) heldSlotIndex = null;
    syncHeldItem();
    return true;
  }

  async function saveUpdatedRoomItem(targetId: string, updater: (item: RoomItem) => RoomItem) {
    if (!room) return;
    const nextItems = room.items.map(i => (i.id === targetId ? updater(i) : i));
    const nextRoom = roomOnFloor({ ...room, items: nextItems }, floor);
    if (session.isActive()) {
      const res = await session.commitEdit('finish', targetId, nextRoom);
      room = roomOnFloor(res.room, floor);
    } else {
      room = roomOnFloor(await save(owner, nextRoom), floor);
    }
    onWalkRoomChange?.(roomOnFloor(room, floor));
    view.updateItems(room);
    if (active) view.updateWalk(pose, pitch, cameraMode, walkPhase);
  }

  function openWashTimerPicker(onPick: (seconds: 10 | 30 | 60) => void) {
    const choices: { sec: 10 | 30 | 60; title: string; desc: string }[] = [
      { sec: 10, title: '10 Seconds · Quick Wash', desc: 'Fast refresh rinse cycle' },
      { sec: 30, title: '30 Seconds · Normal Wash', desc: 'Standard everyday laundry cycle' },
      { sec: 60, title: '60 Seconds · Deep Wash', desc: 'Thorough warm soak & heavy spin' },
    ];
    ovenDialog.innerHTML = `
      <div class="bp-card">
        <header class="bp-head">
          <div>
            <span class="bp-eyebrow">WASHING MACHINE · TIMER</span>
            <h2>Choose wash duration</h2>
          </div>
          <button type="button" class="bp-close" aria-label="Close wash timer">✕</button>
        </header>
        <div class="oven-list">
          ${choices.map(ch => `<button type="button" class="oven-dish-btn" data-wash-sec="${ch.sec}">
            <span class="oven-dish-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6"/></svg></span>
            <span class="oven-dish-text"><strong>${ch.title}</strong><span>${ch.desc}</span></span>
          </button>`).join('')}
        </div>
      </div>
    `;
    ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
      playSfx('click');
      ovenDialog.close();
    };
    ovenDialog.querySelectorAll<HTMLButtonElement>('[data-wash-sec]').forEach(btn => {
      btn.onclick = () => {
        const sec = Number(btn.dataset.washSec) as 10 | 30 | 60;
        ovenDialog.close();
        onPick(sec);
      };
    });
    ovenDialog.showModal();
  }

  function openClothingRackDialog(rackItem: RoomItem, wx: number, wz: number) {
    const renderRack = () => {
      const current = room?.items.find(i => i.id === rackItem.id) ?? rackItem;
      const hung: ('wet' | 'dry')[] = current.hungClothes !== undefined ? [...current.hungClothes] : ['dry', 'dry'];
      const wetCount = countItemInInventory('wet_clothes');
      const dryCount = countItemInInventory('dry_clothes');
      const canHangMore = hung.length < 6;
      const hungHtml = hung.length === 0
        ? '<p style="opacity:.7;font-size:13px;margin:8px 0">No clothes hanging yet. Wash or dry laundry to hang it here!</p>'
        : hung.map((state, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.06);margin-bottom:6px">
            <span style="font-size:13px"><strong>Garment ${idx + 1}</strong> · ${state === 'wet' ? '💧 Wet (Air-Drying)' : '✨ Fresh & Dry'}</span>
            <div style="display:flex;gap:6px">
              ${state === 'wet' ? `<button type="button" class="bp-btn" data-rack-dry="${idx}" style="padding:4px 8px;font-size:12px">Finish Drying</button>` : ''}
              <button type="button" class="bp-btn" data-rack-take="${idx}" style="padding:4px 8px;font-size:12px">Take Off</button>
            </div>
          </div>
        `).join('');

      ovenDialog.innerHTML = `
        <div class="bp-card">
          <header class="bp-head">
            <div>
              <span class="bp-eyebrow">CLOTHING RACK · ${hung.length}/6 HUNG</span>
              <h2>Hang &amp; Air-Dry Clothes</h2>
            </div>
            <button type="button" class="bp-close" aria-label="Close clothing rack">✕</button>
          </header>
          <div class="oven-list" style="max-height:54vh;overflow-y:auto">
            <button type="button" class="oven-dish-btn" id="rackHangDry" ${dryCount > 0 && canHangMore ? '' : 'disabled'}>
              <span class="oven-dish-icon">${getHeldItemDef('dry_clothes')?.iconSvg ?? ''}</span>
              <span class="oven-dish-text"><strong>Hang Fresh Dry Clothes (${dryCount} in bag)</strong><span>${canHangMore ? 'Hang neatly on a wooden hanger' : 'Rack is full (6/6)'}</span></span>
            </button>
            <button type="button" class="oven-dish-btn" id="rackHangWet" ${wetCount > 0 && canHangMore ? '' : 'disabled'}>
              <span class="oven-dish-icon">${getHeldItemDef('wet_clothes')?.iconSvg ?? ''}</span>
              <span class="oven-dish-text"><strong>Hang Wet Laundry to Air-Dry (${wetCount} in bag)</strong><span>${canHangMore ? 'Hang straight from the washing machine' : 'Rack is full (6/6)'}</span></span>
            </button>
            <div style="margin-top:10px">${hungHtml}</div>
          </div>
        </div>
      `;
      ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
        playSfx('click');
        ovenDialog.close();
      };
      ovenDialog.querySelector<HTMLButtonElement>('#rackHangDry')!.onclick = async () => {
        if (!canHangMore || !consumeFirstMatchingItem('dry_clothes')) return;
        view.reachDoor(wx, wz);
        playSfx('pop');
        await saveUpdatedRoomItem(rackItem.id, it => ({ ...it, hungClothes: [...hung, 'dry'] }));
        noticeEl.textContent = 'Hung fresh dry clothes on the rack!';
        renderRack();
      };
      ovenDialog.querySelector<HTMLButtonElement>('#rackHangWet')!.onclick = async () => {
        if (!canHangMore || !consumeFirstMatchingItem('wet_clothes')) return;
        view.reachDoor(wx, wz);
        playSfx('pop');
        await saveUpdatedRoomItem(rackItem.id, it => ({ ...it, hungClothes: [...hung, 'wet'] }));
        noticeEl.textContent = 'Hung wet laundry on the rack to air-dry!';
        renderRack();
      };
      ovenDialog.querySelectorAll<HTMLButtonElement>('[data-rack-dry]').forEach(btn => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.rackDry);
          const next = [...hung];
          next[idx] = 'dry';
          view.reachDoor(wx, wz);
          playSfx('ding');
          await saveUpdatedRoomItem(rackItem.id, it => ({ ...it, hungClothes: next }));
          noticeEl.textContent = 'Air-dried clothes are now fresh and dry!';
          renderRack();
        };
      });
      ovenDialog.querySelectorAll<HTMLButtonElement>('[data-rack-take]').forEach(btn => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.rackTake);
          const taken = hung[idx];
          const next = hung.filter((_, i) => i !== idx);
          const outId: HeldItemId = taken === 'wet' ? 'wet_clothes' : 'dry_clothes';
          inventory = addConsumableToInventory(inventory, outId, 1).inv;
          saveInventory(owner, inventory);
          inventoryUi.render(inventory);
          view.reachDoor(wx, wz);
          playSfx('pop');
          await saveUpdatedRoomItem(rackItem.id, it => ({ ...it, hungClothes: next }));
          noticeEl.textContent = taken === 'wet' ? 'Took Wet Laundry off the rack.' : 'Took Fresh Dry Clothes off the rack!';
          renderRack();
        };
      });
    };
    renderRack();
    ovenDialog.showModal();
  }

  function openStorageDialog(storageItem: RoomItem, label: string, wx: number, wz: number) {
    const renderStorage = () => {
      const current = room?.items.find(i => i.id === storageItem.id) ?? storageItem;
      const drawerCount = getDrawerCount(storageItem.id);
      const stored = current.storedItems ?? [];
      const bagItems: { slotIdx: number; itemId: HeldItemId; label: string; count: number }[] = [];
      inventory.slots.forEach((s, idx) => {
        if (s?.kind === 'consumable') bagItems.push({ slotIdx: idx, itemId: s.itemId, label: s.label, count: s.count });
      });

      const drawersHtml = drawerCount > 0
        ? `<div style="margin-bottom:12px">
            <div style="font-size:11px;letter-spacing:.08em;opacity:.7;margin-bottom:6px">DRAWERS (${drawerCount})</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${Array.from({ length: drawerCount }, (_, i) => {
                const open = isDrawerOpen(storageItem.id, i);
                return `<button type="button" class="${open ? 'bp-btn-primary' : 'bp-btn'}" data-drw="${i}" style="padding:6px 10px;font-size:12px">Drawer ${i + 1}: ${open ? 'Close' : 'Open'}</button>`;
              }).join('')}
            </div>
          </div>`
        : '';

      const storedHtml = stored.length === 0
        ? '<p style="opacity:.7;font-size:13px;margin:4px 0 10px">Empty — store items from your bag below.</p>'
        : stored.map((s, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(255,255,255,0.06);margin-bottom:6px">
            <span style="font-size:13px"><strong>${s.label}</strong> ×${s.count}</span>
            <button type="button" class="bp-btn" data-take-stored="${idx}" style="padding:4px 10px;font-size:12px">Take</button>
          </div>
        `).join('');

      const bagHtml = bagItems.length === 0
        ? '<p style="opacity:.7;font-size:13px;margin:4px 0">No storable items in your bag.</p>'
        : bagItems.map(b => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(255,255,255,0.04);margin-bottom:6px">
            <span style="font-size:13px"><strong>${b.label}</strong> ×${b.count}</span>
            <button type="button" class="bp-btn-primary" data-store-slot="${b.slotIdx}" style="padding:4px 10px;font-size:12px">Store</button>
          </div>
        `).join('');

      ovenDialog.innerHTML = `
        <div class="bp-card">
          <header class="bp-head">
            <div>
              <span class="bp-eyebrow">CABINET &amp; DRAWER STORAGE</span>
              <h2>${label}</h2>
            </div>
            <button type="button" class="bp-close" aria-label="Close storage">✕</button>
          </header>
          <div style="margin-top:10px;max-height:54vh;overflow-y:auto">
            ${drawersHtml}
            <div style="font-size:11px;letter-spacing:.08em;opacity:.7;margin-bottom:6px">STORED INSIDE</div>
            ${storedHtml}
            <div style="font-size:11px;letter-spacing:.08em;opacity:.7;margin:10px 0 6px">YOUR BAG</div>
            ${bagHtml}
          </div>
        </div>
      `;
      ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
        playSfx('click');
        ovenDialog.close();
      };
      ovenDialog.querySelectorAll<HTMLButtonElement>('[data-drw]').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.drw);
          const nowOpen = toggleDrawer(storageItem.id, idx, view.redrawDoor);
          view.reachDoor(wx, wz);
          playSfx('click');
          noticeEl.textContent = `${nowOpen ? 'Opened' : 'Closed'} Drawer ${idx + 1}.`;
          renderStorage();
        };
      });
      ovenDialog.querySelectorAll<HTMLButtonElement>('[data-store-slot]').forEach(btn => {
        btn.onclick = async () => {
          const slotIdx = Number(btn.dataset.storeSlot);
          const slot = inventory.slots[slotIdx];
          if (!slot || slot.kind !== 'consumable') return;
          inventory = consumeInventorySlot(inventory, slotIdx);
          saveInventory(owner, inventory);
          inventoryUi.render(inventory);
          if (heldSlotIndex === slotIdx && !inventory.slots[slotIdx]) heldSlotIndex = null;
          syncHeldItem();
          view.reachDoor(wx, wz);
          playSfx('pop');
          await saveUpdatedRoomItem(storageItem.id, it => {
            const list = [...(it.storedItems ?? [])];
            const existing = list.findIndex(e => e.itemId === slot.itemId);
            if (existing >= 0) list[existing] = { ...list[existing], count: list[existing].count + 1 };
            else list.push({ itemId: slot.itemId, label: slot.label, count: 1 });
            return { ...it, storedItems: list };
          });
          noticeEl.textContent = `Stored ${slot.label} in ${label}.`;
          renderStorage();
        };
      });
      ovenDialog.querySelectorAll<HTMLButtonElement>('[data-take-stored]').forEach(btn => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.takeStored);
          const entry = stored[idx];
          if (!entry) return;
          inventory = addConsumableToInventory(inventory, entry.itemId as HeldItemId, 1).inv;
          saveInventory(owner, inventory);
          inventoryUi.render(inventory);
          view.reachDoor(wx, wz);
          playSfx('pop');
          await saveUpdatedRoomItem(storageItem.id, it => {
            const list = [...(it.storedItems ?? [])];
            if (!list[idx]) return it;
            if (list[idx].count > 1) list[idx] = { ...list[idx], count: list[idx].count - 1 };
            else list.splice(idx, 1);
            return { ...it, storedItems: list.length ? list : undefined };
          });
          noticeEl.textContent = `Took ${entry.label} from ${label}.`;
          renderStorage();
        };
      });
    };
    renderStorage();
    ovenDialog.showModal();
  }

  function openSinkPicker(sinkItem: RoomItem, label: string, onPick: (action: 'hands' | 'plate' | 'mug' | 'toggle') => void) {
    const dirtyPlates = countItemInInventory('dirty_plate');
    const dirtyMugs = countItemInInventory('dirty_mug');
    const running = isWaterFixtureRunning(sinkItem.id);
    const options: { id: 'hands' | 'plate' | 'mug' | 'toggle'; title: string; desc: string; icon: string }[] = [
      {
        id: 'hands',
        title: 'Wash Hands',
        desc: 'Lather with soap & rinse under warm water',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5C9.5 6 7 8.5 7 12a5 5 0 0 0 10 0c0-3.5-2.5-6-5-9.5z" fill="#9ad8f5"/><circle cx="17.5" cy="6.5" r="1.5" fill="#e5f6ff"/></svg>',
      },
      {
        id: 'plate',
        title: dirtyPlates > 0 ? `Wash Plate (${dirtyPlates} dirty)` : 'Wash Plate',
        desc: dirtyPlates > 0 ? 'Scrub & rinse a dirty plate from your bag' : 'Scrub and rinse a soapy plate in the basin',
        icon: getHeldItemDef('dirty_plate')?.iconSvg ?? '',
      },
      {
        id: 'mug',
        title: dirtyMugs > 0 ? `Wash Mug (${dirtyMugs} dirty)` : 'Wash Mug',
        desc: dirtyMugs > 0 ? 'Scrub & rinse a dirty mug from your bag' : 'Scrub and rinse a soapy mug under the tap',
        icon: getHeldItemDef('dirty_mug')?.iconSvg ?? '',
      },
      {
        id: 'toggle',
        title: running ? 'Turn Faucet Off' : 'Turn Faucet On',
        desc: running ? 'Shut off the running tap water' : 'Let the faucet run in the sink',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10h8a4 4 0 0 1 4 4v2"/><path d="M9 6h4"/><path d="M11 6v4"/><path d="M17 20v1"/></svg>',
      },
    ];
    ovenDialog.innerHTML = `
      <div class="bp-card">
        <header class="bp-head">
          <div>
            <span class="bp-eyebrow">SINK · WATER &amp; WASHING</span>
            <h2>${label}</h2>
          </div>
          <button type="button" class="bp-close" aria-label="Close sink menu">✕</button>
        </header>
        <div class="oven-list">
          ${options.map(o => `<button type="button" class="oven-dish-btn" data-sink-act="${o.id}">
            <span class="oven-dish-icon">${o.icon}</span>
            <span class="oven-dish-text"><strong>${o.title}</strong><span>${o.desc}</span></span>
          </button>`).join('')}
        </div>
      </div>
    `;
    ovenDialog.querySelector<HTMLButtonElement>('.bp-close')!.onclick = () => {
      playSfx('click');
      ovenDialog.close();
    };
    ovenDialog.querySelectorAll<HTMLButtonElement>('[data-sink-act]').forEach(btn => {
      btn.onclick = () => {
        const act = btn.dataset.sinkAct as 'hands' | 'plate' | 'mug' | 'toggle';
        ovenDialog.close();
        onPick(act);
      };
    });
    ovenDialog.showModal();
  }

  function syncHeldItem() {
    const slot = heldSlotIndex !== null ? inventory.slots[heldSlotIndex] : null;
    if (slot && slot.kind === 'consumable') {
      const def = getHeldItemDef(slot.itemId);
      view.holdItem(slot.itemId);
      if (def) {
        consumeBtn.textContent = def.actionLabel;
        consumeBtn.hidden = false;
        consumeBtn.disabled = busyAction;
        return;
      }
    }
    heldSlotIndex = null;
    view.holdItem(null);
    consumeBtn.hidden = true;
  }

  function handleHotbarSelect(index: number) {
    const wasSelected = inventory.selected === index;
    inventory = selectInventorySlot(inventory, index);
    saveInventory(owner, inventory);
    inventoryUi.render(inventory);
    const chosen = inventory.slots[index];
    if (chosen?.kind === 'consumable') {
      if (wasSelected && heldSlotIndex === index) {
        // Clicking the currently held consumable in the hotbar hides / puts it away!
        heldSlotIndex = null;
        noticeEl.textContent = `Put away ${chosen.label}`;
      } else {
        heldSlotIndex = index;
        noticeEl.textContent = `Holding ${chosen.label}`;
      }
    } else {
      heldSlotIndex = null;
      if (chosen) noticeEl.textContent = `${chosen.label} (${chosen.count})`;
    }
    syncHeldItem();
    syncHud();
    if (active) view.updateWalk(pose, pitch, cameraMode, walkPhase);
  }

  consumeBtn.onclick = () => {
    if (busyAction || !active || heldSlotIndex === null) return;
    const slotIdx = heldSlotIndex;
    const slot = inventory.slots[slotIdx];
    if (!slot || slot.kind !== 'consumable') {
      syncHeldItem();
      return;
    }
    const def = getHeldItemDef(slot.itemId);
    if (!def) return;
    if (def.verb === 'wash') {
      noticeEl.textContent = `Walk up to a sink to wash your ${def.label.toLowerCase()}!`;
      playSfx('click');
      return;
    }
    busyAction = true;
    consumeBtn.disabled = true;
    playSfx('pop');
    noticeEl.textContent = def.verb === 'drink' ? `Drinking ${def.label}…` : `Eating ${def.label}…`;
    view.consumeHeld(() => {
      inventory = consumeInventorySlot(inventory, slotIdx);
      // Leave a dirty mug or dirty plate to wash at any sink!
      if (def.verb === 'drink') {
        inventory = addConsumableToInventory(inventory, 'dirty_mug', 1).inv;
      } else if (def.grip === 'plate' || def.grip === 'bowl') {
        inventory = addConsumableToInventory(inventory, 'dirty_plate', 1).inv;
      }
      saveInventory(owner, inventory);
      inventoryUi.render(inventory);
      if (!inventory.slots[slotIdx]) heldSlotIndex = null;
      busyAction = false;
      noticeEl.textContent = def.verb === 'drink' ? `Refreshing ${def.label}!` : `Delicious ${def.label}!`;
      syncHeldItem();
      syncHud();
      if (active) view.updateWalk(pose, pitch, cameraMode, walkPhase);
    });
  };

  async function placeFromInventorySlot(slotIndex: number) {
    if (!active || !room || pose.kind !== 'stand' || busyAction) return;
    const slot = inventory.slots[slotIndex];
    if (!slot || slot.kind !== 'furniture') return;
    const def = getCatalogItem(slot.itemType);
    if (!def) return;
    if (!def.supports.includes('floor')) {
      noticeEl.textContent = `${slot.label} must be placed on a wall or surface in Edit items.`;
      return;
    }

    const dist = Math.max(1.05, def.depth / 2 + 0.55);
    const sin = Math.sin(pose.facing);
    const cos = Math.cos(pose.facing);
    const yaw = normalizeYaw(Math.round((pose.facing * 180 / Math.PI) / 45) * 45);
    const offsets: [number, number][] = [
      [0, 0],
      [0, 0.5],
      [Math.max(0.85, def.width), 0],
      [-Math.max(0.85, def.width), 0],
      [0, 1.0],
    ];

    let placedItem: RoomItem | null = null;
    let placedItems: RoomItem[] | null = null;
    let lastReason = 'No clear space in front of you.';

    for (const [side, extraFwd] of offsets) {
      const d = dist + extraFwd;
      const fx = snapValue(pose.x + sin * d + cos * side, false);
      const fz = snapValue(pose.z + cos * d - sin * side, false);
      const candidate: RoomItem = {
        id: crypto.randomUUID(),
        type: slot.itemType,
        support: { kind: 'floor' },
        position: [fx, 0, fz],
        rotation: [0, yaw, 0],
        color: slot.color,
        photoId: slot.photoId ?? null,
        lampOn: Boolean(slot.lampOn),
        ...(slot.scale !== undefined ? { scale: slot.scale } : {}),
        ...(slot.plantStage ? { plantStage: slot.plantStage } : {}),
        ...(slot.plantWatered ? { plantWatered: true } : {}),
      };
      const check = validatePlacement(room, candidate);
      if (check.ok) {
        placedItem = candidate;
        placedItems = check.nextItems;
        break;
      }
      if (check.reason) lastReason = check.reason;
    }

    if (!placedItem || !placedItems) {
      noticeEl.textContent = lastReason;
      return;
    }

    busyAction = true;
    try {
      const nextRoom = roomOnFloor({ ...room, items: placedItems }, floor);
      if (session.isActive()) {
        const res = await session.commitEdit('place', placedItem.id, nextRoom);
        room = roomOnFloor(res.room, floor);
        if (!res.ok) {
          noticeEl.textContent = res.reason ?? 'Could not place item.';
          return;
        }
      } else {
        room = roomOnFloor(await save(owner, nextRoom), floor);
      }
      inventory = consumeInventorySlot(inventory, slotIndex);
      saveInventory(owner, inventory);
      inventoryUi.render(inventory);
      onWalkRoomChange?.(roomOnFloor(room, floor));
      playSfx('pop');
      view.reachDoor(placedItem.position[0], placedItem.position[2]);
      view.updateItems(room);
      noticeEl.textContent = `Placed ${slot.label}`;
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    } finally {
      busyAction = false;
    }
  }

  const inventoryUi = createWalkInventory({
    onSelectHotbar(index) {
      handleHotbarSelect(index);
    },
    onPlaceFromSlot(index) {
      void placeFromInventorySlot(index);
    },
    onMoveSlot(index) {
      inventory = moveSlotBetweenHotbarAndBackpack(inventory, index);
      saveInventory(owner, inventory);
      inventoryUi.render(inventory);
      syncHeldItem();
      syncHud();
    },
    onDropSlot(index) {
      inventory = dropInventorySlot(inventory, index, false);
      saveInventory(owner, inventory);
      inventoryUi.render(inventory);
      syncHeldItem();
      syncHud();
    },
  });
  let rafId = 0;
  let lastFrame = 0;
  let lastCheckpointSave = 0;
  const cachedCheckpoints = new Map<string, WalkCheckpoint>();
  let onExitWalk: ((updatedRoom: Room, guidance?: string) => void) | null = null;
  let onWalkRoomChange: ((updatedRoom: Room) => void) | null = null;
  const broadcastMotion = () => session.broadcastMotion({ ...pose, floor });

  function persistCheckpoint() {
    if (!active || !owner || !room) return;
    lastCheckpointSave = performance.now();
    const key = floorCheckpointKey(room.id, floor);
    const cp: WalkCheckpoint = {
      x: safeStanding.x,
      z: safeStanding.z,
      facing: pose.facing,
      pitch,
      cameraMode,
      updatedAt: new Date().toISOString(),
    };
    cachedCheckpoints.set(`${owner}:${key}`, cp);
    void saveCheckpoint(owner, key, cp);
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

  const syncHud = () => {
    const selectedSlot = pose.kind === 'stand' && !climb ? inventory.slots[inventory.selected] : null;
    const fallbackPrompt: WalkPrompt | null = selectedSlot?.kind === 'furniture'
      ? { kind: 'place_inv', label: `Place ${selectedSlot.label}`, slotIndex: inventory.selected }
      : null;
    currentPrompt = sync(room, { ...pose, floor }, cameraMode, isPartnerOccupying, fallbackPrompt);
  };

  function move(vx: number, vy: number, dist: number): number {
    if (!room || pose.kind !== 'stand' || pose.itemId) return 0;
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
    let nextBodyYaw = pose.bodyYaw ?? pose.facing;
    let turnBank = (pose.turnBank ?? 0) * 0.8;
    if (moved > 1e-4) {
      // Smoothly turn the character's body into the actual walk/run travel direction (left, right, diagonal, back)
      const moveYaw = Math.atan2(nx - pose.x, nz - pose.z);
      const diff = Math.atan2(Math.sin(moveYaw - nextBodyYaw), Math.cos(moveYaw - nextBodyYaw));
      const rate = pose.running ? 0.24 : 0.18;
      nextBodyYaw += diff * rate;
      turnBank = Math.max(-0.09, Math.min(0.09, -diff * (pose.running ? 0.14 : 0.08)));
    }
    pose = { ...pose, x: nx, z: nz, bodyYaw: nextBodyYaw, turnBank };
    safeStanding = { x: nx, z: nz };
    broadcastMotion();
    return moved;
  }

  const input = bindWalkInputs(canvas, {
    isActive: () => active && !hud.hidden,
    canJump: () => !climb && hud.dataset.povEdit !== 'true' && !busyAction && pose.kind === 'stand' && !pose.itemId,
    onLook(deltaYaw, deltaPitch) {
      pose.facing += deltaYaw;
      pitch = Math.max(-0.95, Math.min(0.95, pitch + deltaPitch));
      // When panning while idle in Third Person, keep bodyYaw planted so only the head turns!
      // In First Person, gently bring bodyYaw along if looking past natural neck range (~60 deg).
      const curBody = pose.bodyYaw ?? pose.facing;
      if (cameraMode === 'first') {
        const diff = Math.atan2(Math.sin(pose.facing - curBody), Math.cos(pose.facing - curBody));
        const limit = 1.05;
        if (Math.abs(diff) > limit) {
          pose.bodyYaw = curBody + (diff - Math.sign(diff) * limit);
        } else {
          pose.bodyYaw = curBody;
        }
      } else {
        pose.bodyYaw = curBody;
      }
      persistCheckpoint();
      broadcastMotion();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
    },
    onStepTap(vx, vy) {
      if (!active || !room || pose.kind !== 'stand' || pose.itemId) return;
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
      playSfx('click');
      handleHotbarSelect(digit - 1);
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
    if (prompt.kind === 'place_inv') {
      busyAction = false;
      await placeFromInventorySlot(prompt.slotIndex);
      return;
    }
    if (prompt.kind === 'door') {
      if (!toggleDivisionDoor(prompt.key, prompt.direction, view.redrawDoor)) return;
      playSfx('click');
      view.reachDoor(prompt.x, prompt.z);
      syncHud();
      return;
    }
    if (prompt.kind === 'sink') {
      const sinkLabel = getCatalogItem(prompt.item.type)?.label ?? 'Sink';
      openSinkPicker(prompt.item, sinkLabel, action => {
        if (!active) return;
        if (action === 'toggle') {
          const nextRunning = !isWaterFixtureRunning(prompt.item.id);
          setSinkWashState(prompt.item.id, nextRunning, 'none', view.redrawDoor);
          if (nextRunning) startWaterAudio('tub');
          else stopWaterAudio();
          view.reachDoor(prompt.x, prompt.z);
          playSfx('click');
          noticeEl.textContent = nextRunning ? `${sinkLabel} faucet running.` : `${sinkLabel} faucet turned off.`;
          syncHud();
          return;
        }
        const wasRunning = isWaterFixtureRunning(prompt.item.id);
        const prop = action === 'plate' ? 'plate' : action === 'mug' ? 'mug' : 'none';
        busyAction = true;
        consumeBtn.disabled = true;
        setSinkWashState(prompt.item.id, true, prop, view.redrawDoor);
        startWaterAudio('tub');
        playSfx('pop');
        noticeEl.textContent = action === 'hands'
          ? 'Washing hands with warm soapy water…'
          : action === 'plate'
            ? 'Scrubbing and rinsing plate…'
            : 'Scrubbing and rinsing mug…';
        view.washAt(prompt.x, prompt.z, () => {
          busyAction = false;
          setSinkWashState(prompt.item.id, wasRunning, 'none', view.redrawDoor);
          if (!wasRunning) stopWaterAudio();
          if (action === 'plate') {
            const cleaned = consumeFirstMatchingItem('dirty_plate');
            noticeEl.textContent = cleaned ? 'Plate sparkling clean!' : 'Rinsed plate sparkling clean!';
          } else if (action === 'mug') {
            const cleaned = consumeFirstMatchingItem('dirty_mug');
            noticeEl.textContent = cleaned ? 'Mug sparkling clean!' : 'Rinsed mug sparkling clean!';
          } else {
            noticeEl.textContent = 'Hands squeaky clean!';
          }
          playSfx('pop');
          syncHeldItem();
          syncHud();
          if (active) view.updateWalk(pose, pitch, cameraMode, walkPhase);
        });
      });
      return;
    }
    if (prompt.kind === 'rack') {
      pose = { ...pose, facing: Math.atan2(prompt.x - pose.x, prompt.z - pose.z), bodyYaw: Math.atan2(prompt.x - pose.x, prompt.z - pose.z) };
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
      openClothingRackDialog(prompt.item, prompt.x, prompt.z);
      return;
    }
    if (prompt.kind === 'storage') {
      const storageLabel = getCatalogItem(prompt.item.type)?.label ?? 'Cabinet';
      pose = { ...pose, facing: Math.atan2(prompt.x - pose.x, prompt.z - pose.z), bodyYaw: Math.atan2(prompt.x - pose.x, prompt.z - pose.z) };
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
      openStorageDialog(prompt.item, storageLabel, prompt.x, prompt.z);
      return;
    }
    if (prompt.kind === 'appliance') {
      const giveOutputToCharacter = (itemId: HeldItemId, msg: string) => {
        const added = addConsumableToInventory(inventory, itemId, 1);
        inventory = added.inv;
        saveInventory(owner, inventory);
        inventoryUi.render(inventory);
        if (added.slotIndex >= 0 && added.slotIndex < INVENTORY_SLOTS) {
          heldSlotIndex = added.slotIndex;
        }
        playSfx('pop');
        if (active) {
          noticeEl.textContent = msg;
          syncHeldItem();
          syncHud();
          view.updateWalk(pose, pitch, cameraMode, walkPhase);
        }
      };

      const onReady = (readyMsg: string) => {
        playSfx('ding');
        if (active) {
          noticeEl.textContent = readyMsg;
          syncHud();
        }
      };

      pose = { ...pose, facing: Math.atan2(prompt.x - pose.x, prompt.z - pose.z), bodyYaw: Math.atan2(prompt.x - pose.x, prompt.z - pose.z) };
      view.updateWalk(pose, pitch, cameraMode, walkPhase);

      const res = interactAppliance(prompt.item.id, prompt.applianceKind, view.redrawDoor, {
        onReady,
        onCollected: giveOutputToCharacter,
      });

      if (res.action === 'needs_oven_dish') {
        openOvenPicker((dishId, rangeMode) => {
          if (!active) return;
          view.useAppliance(prompt.x, prompt.z, 1350);
          playSfx('pop');
          const started = startApplianceCycle(prompt.item.id, 'oven_stove', view.redrawDoor, onReady, dishId, rangeMode);
          noticeEl.textContent = started.notice;
          syncHud();
        });
        return;
      }

      if (res.action === 'needs_grill_dish') {
        openGrillPicker(dishId => {
          if (!active) return;
          view.useAppliance(prompt.x, prompt.z, 1350);
          playSfx('pop');
          const started = startApplianceCycle(prompt.item.id, 'bbq_grill', view.redrawDoor, onReady, dishId);
          noticeEl.textContent = started.notice;
          syncHud();
        });
        return;
      }

      if (res.action === 'needs_washer_timer') {
        openWashTimerPicker(seconds => {
          if (!active) return;
          view.useAppliance(prompt.x, prompt.z, 1350);
          playSfx('pop');
          const started = startApplianceCycle(prompt.item.id, 'washing_machine', view.redrawDoor, onReady, 'wet_clothes', undefined, seconds * 1000);
          noticeEl.textContent = started.notice;
          syncHud();
        });
        return;
      }

      if (res.action === 'needs_dryer_clothes') {
        if (!consumeFirstMatchingItem('wet_clothes')) {
          playSfx('click');
          noticeEl.textContent = 'Wash clothes in the Washing Machine first to get Wet Laundry!';
          syncHud();
          return;
        }
        view.useAppliance(prompt.x, prompt.z, 1350);
        playSfx('pop');
        const started = startApplianceCycle(prompt.item.id, 'dryer', view.redrawDoor, onReady, 'dry_clothes');
        noticeEl.textContent = started.notice;
        syncHud();
        return;
      }

      view.useAppliance(prompt.x, prompt.z, res.action === 'pouring' ? 1150 : 1350);
      playSfx(res.action === 'stopped' ? 'click' : 'pop');
      noticeEl.textContent = res.notice;
      syncHud();
      return;
    }
    if (prompt.kind === 'wardrobe') {
      const reduced = prefersReducedMotion(loadPreferences().motion);
      pose = { ...pose, facing: Math.atan2(prompt.x - pose.x, prompt.z - pose.z), bodyYaw: Math.atan2(prompt.x - pose.x, prompt.z - pose.z) };
      persistCheckpoint();
      view.updateWalk(pose, pitch, cameraMode, walkPhase);
      view.reachDoor(prompt.x, prompt.z);
      playSfx('click');
      noticeEl.textContent = 'Opening wardrobe…';
      await animateWardrobeDoors(prompt.item.id, true, view.redrawDoor, reduced ? 0 : 600);
      if (!active) return;
      if (!reduced) {
        // Brief beat to admire the open wardrobe interior, then warm fade into Character Customization
        await new Promise(r => setTimeout(r, 180));
        if (!active) return;
        const veil = document.createElement('div');
        veil.style.cssText = 'position:fixed;inset:0;z-index:999;background:#f4efe6;opacity:0;pointer-events:none;transition:opacity 200ms ease;';
        document.body.append(veil);
        void veil.offsetWidth;
        veil.style.opacity = '1';
        await new Promise(r => setTimeout(r, 210));
        noticeEl.textContent = '';
        onOpenWardrobe?.(prompt.item.id);
        requestAnimationFrame(() => {
          veil.style.opacity = '0';
          setTimeout(() => veil.remove(), 220);
        });
      } else {
        noticeEl.textContent = '';
        onOpenWardrobe?.(prompt.item.id);
      }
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
      onWalkRoomChange?.(roomOnFloor(room, floor));
      playSfx(next.action === 'water' ? 'click' : 'pop');
      if (next.action === 'harvest') {
        inventory = addToInventory(inventory, { id: 'plant', label: 'Harvested Plant' }, 1);
        saveInventory(owner, inventory);
        inventoryUi.render(inventory);
      }
      view.kneelAt(prompt.x, prompt.z);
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
      const isWaterFixture = prompt.item.type === 'shower_stall' || prompt.item.type === 'wall_shower'
        || prompt.item.type === 'bathtub' || prompt.item.type === 'clawfoot_tub';
      const isStall = prompt.item.type === 'shower_stall';
      const reduced = prefersReducedMotion(loadPreferences().motion);
      if (isWaterFixture) {
        setWaterFixtureRunning(prompt.item.id, false, view.redrawDoor);
        stopWaterAudio();
      }
      if (prompt.spot) {
        const exitPt = findExitPoint(room, prompt.item, prompt.spot, safeStanding.x, safeStanding.z);
        if (!exitPt) {
          noticeEl.textContent = 'Exit is blocked. Switch to Build to clear space.';
          return;
        }
        if (isStall) await animateShowerDoor(prompt.item.id, true, view.redrawDoor, reduced ? 0 : 320);
        pose = { kind: 'stand', x: exitPt[0], y: 0, z: exitPt[1], facing: pose.facing };
        safeStanding = { x: exitPt[0], z: exitPt[1] };
        if (isStall) void animateShowerDoor(prompt.item.id, false, view.redrawDoor, reduced ? 0 : 340);
      } else {
        pose = { kind: 'stand', x: safeStanding.x, y: 0, z: safeStanding.z, facing: pose.facing };
      }
      releaseOccupancy();
      playSfx('click');
      noticeEl.textContent = '';
      broadcastMotion();
      persistCheckpoint();
    } else if ((prompt.kind === 'sit' || prompt.kind === 'lie' || prompt.kind === 'shower') && prompt.spot) {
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
      const isShower = prompt.kind === 'shower';
      const isTub = prompt.item.type === 'bathtub' || prompt.item.type === 'clawfoot_tub';
      const isStall = prompt.item.type === 'shower_stall';
      const reduced = prefersReducedMotion(loadPreferences().motion);
      if (isStall) {
        view.reachDoor(worldSpot.x, worldSpot.z);
        playSfx('click');
        await animateShowerDoor(prompt.item.id, true, view.redrawDoor, reduced ? 0 : 360);
      }
      const nextKind: ActivePose['kind'] = prompt.kind === 'shower' ? 'stand' : prompt.kind;
      safeStanding = { x: pose.x, z: pose.z };
      pose = {
        kind: nextKind,
        itemId: prompt.item.id,
        spotId: chosenSpot.id,
        x: worldSpot.x,
        y: worldSpot.y,
        z: worldSpot.z,
        facing: worldSpot.facing,
        bodyYaw: worldSpot.facing,
        turnBank: 0,
      };
      if (isShower) {
        setWaterFixtureRunning(prompt.item.id, true, view.redrawDoor);
        startWaterAudio('shower');
        if (isStall) void animateShowerDoor(prompt.item.id, false, view.redrawDoor, reduced ? 0 : 340);
      } else if (isTub) {
        setWaterFixtureRunning(prompt.item.id, true, view.redrawDoor);
        startWaterAudio('tub');
      }
      playSfx('pop');
      noticeEl.textContent = '';
      broadcastMotion();
      persistCheckpoint();
    } else if (prompt.kind === 'switch') {
      const targets = new Set(prompt.targetIds);
      const nextItems = room.items.map(i => (
        i.id === prompt.item.id || targets.has(i.id)
          ? { ...i, lampOn: prompt.nextOn }
          : i
      ));
      const nextRoom = roomOnFloor({ ...room, items: nextItems }, floor);
      if (session.isActive()) {
        const res = await session.commitEdit('lamp', prompt.item.id, nextRoom);
        room = roomOnFloor(res.room, floor);
        if (!res.ok) noticeEl.textContent = res.reason ?? 'Could not flip light switch.';
      } else {
        room = roomOnFloor(await save(owner, nextRoom), floor);
      }
      onWalkRoomChange?.(roomOnFloor(room, floor));
      playSfx('click');
      view.reachDoor(prompt.x, prompt.z);
      view.updateItems(room);
      const count = prompt.targetIds.length;
      noticeEl.textContent = count > 0
        ? `${prompt.nextOn ? 'Turned on' : 'Turned off'} ${count} ${count === 1 ? 'light' : 'lights'}`
        : (prompt.nextOn ? 'Switch On' : 'Switch Off');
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
    if (!movement.moving && pose.turnBank) {
      pose.turnBank *= Math.exp(-dt * 10);
      if (Math.abs(pose.turnBank) < 0.002) pose.turnBank = 0;
    }
    if (!climb && movement.moving && now - lastCheckpointSave > 1000) persistCheckpoint();
    if (movement.broadcastJump) broadcastMotion();
    syncHud();
    view.updateWalk(pose, pitch, cameraMode, walkPhase);
    rafId = requestAnimationFrame(tick);
  }

  function exit(guidance?: string, updatedPlan?: Room) {
    if (!active || !room) return;
    stopAllWaterFixtures();
    stopAllAppliances();
    stopWaterAudio();
    releaseOccupancy();
    if (climb || pose.kind !== 'stand' || pose.itemId) {
      climb = undefined;
      editBtn.disabled = false;
      pose = { kind: 'stand', x: safeStanding.x, y: 0, z: safeStanding.z, facing: pose.facing };
    }
    broadcastMotion();
    persistCheckpoint();
    active = false;
    cancelAnimationFrame(rafId);
    input.reset();
    inventoryUi.closeDialog();
    if (ovenDialog.open) ovenDialog.close();
    heldSlotIndex = null;
    consumeBtn.hidden = true;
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
    getPose: () => (active ? { ...pose } : null),
    getRoom: () => (room ? roomOnFloor(room, floor) : null),
    syncRoom(updated: Room) {
      if (!active || !room) return;
      room = roomOnFloor(updated, floor);
      view.updateItems(room);
      syncHud();
    },
    refreshInventory() {
      if (!owner) return;
      inventory = loadInventory(owner);
      inventoryUi.render(inventory);
      if (active) syncHud();
    },
    exit: () => exit(),
    pauseForStudio() {
      if (!active || !room) return;
      stopAllWaterFixtures();
      stopAllAppliances();
      stopWaterAudio();
      persistCheckpoint();
      active = false;
      cancelAnimationFrame(rafId);
      input.reset();
      inventoryUi.closeDialog();
      if (ovenDialog.open) ovenDialog.close();
      consumeBtn.hidden = true;
      hud.hidden = true;
    },
    async resumeFromStudio(wardrobeItemId?: string) {
      if (!room || !owner) return;
      const appearance = await loadCharacter(owner);
      active = true;
      hud.hidden = false;
      session.setPlayerMode('walk');
      view.enterWalk(room, appearance, floor);
      syncHeldItem();
      if (wardrobeItemId) setWardrobeDoorsOpen(wardrobeItemId, true);
      broadcastMotion();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, 0);
      lastFrame = performance.now();
      rafId = requestAnimationFrame(tick);
      if (wardrobeItemId) {
        const reduced = prefersReducedMotion(loadPreferences().motion);
        void animateWardrobeDoors(wardrobeItemId, false, view.redrawDoor, reduced ? 0 : 440);
      }
    },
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
    async enter(
      activeOwner: string,
      activeRoom: Room,
      onExit: (r: Room, floor: RoomFloor, guidance?: string) => void,
      nextFloor: RoomFloor = 1,
      onRoomUpdate?: (r: Room) => void,
    ) {
      owner = activeOwner;
      floor = nextFloor;
      room = roomOnFloor(activeRoom, floor);
      inventory = loadInventory(owner);
      inventoryUi.render(inventory);
      onWalkRoomChange = onRoomUpdate ?? null;
      onExitWalk = (updated, guidance) => {
        onWalkRoomChange = null;
        onExit(roomOnFloor(updated, floor), floor, guidance);
      };

      const cpKey = floorCheckpointKey(room.id, floor);
      const cached = cachedCheckpoints.get(`${owner}:${cpKey}`) ?? null;
      const [appearance, storedCp] = await Promise.all([
        loadCharacter(owner),
        cached ? Promise.resolve(cached) : loadCheckpoint(owner, cpKey),
      ]);
      const cp = cached ?? storedCp;
      const clear = findClearFloor(room, cp?.x ?? 0, cp?.z ?? 0);
      if (!clear) {
        onExitWalk(room, 'No clear floor space to walk. Move or delete furniture first.');
        return;
      }

      cameraMode = cp?.cameraMode ?? 'third';
      pitch = cp?.pitch ?? 0;
      safeStanding = { x: clear.x, z: clear.z };
      const initFacing = cp?.facing ?? 0;
      pose = { kind: 'stand', x: clear.x, y: 0, z: clear.z, facing: initFacing, bodyYaw: initFacing, turnBank: 0 };
      walkPhase = 0;
      input.reset();
      noticeEl.textContent = cp && clear.moved ? 'Moved to nearest clear floor.' : '';

      active = true;
      hud.hidden = false;
      session.setPlayerMode('walk');
      view.enterWalk(room, appearance, floor);
      heldSlotIndex = null;
      syncHeldItem();
      broadcastMotion();
      persistCheckpoint();
      syncHud();
      view.updateWalk(pose, pitch, cameraMode, 0);
      lastFrame = performance.now();
      rafId = requestAnimationFrame(tick);
    },
  };
}
