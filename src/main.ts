import { save } from './local/rooms';
import { showRoom } from './scene/view';
import { loadPreferences } from './state/preferences';
import { newRoom, type Room } from './state/room';
import { hasUpperFloor, type RoomFloor } from './state/roomFloors';
import { createCoopSession } from './state/session';
import { account } from './supabase/auth';
import { syncProfile } from './supabase/profile';
import { buildEditor } from './ui/build';
import { characterEditor } from './ui/characterEditor';
import { listRooms } from './ui/gallery';
import { createJoinDialog } from './ui/joinDialog';
import { createNewRoomDialog } from './ui/newRoomDialog';
import { hasCompletedOnboarding, showOnboarding } from './ui/onboarding';
import { createOptionsDialog } from './ui/optionsDialog';
import { createPhotoMode } from './ui/photoMode';
import { createSessionPanel } from './ui/sessionPanel';
import { roomSettings } from './ui/settings';
import { bindMuteButtons, playSfx } from './ui/sound';
import { walkController } from './ui/walkControls';
import { welcome } from './ui/welcome';

function start() {
  const canvas = document.querySelector('canvas')!;
  const view = showRoom(canvas);
  const session = createCoopSession();
  const settings = roomSettings(view, session);
  const charEditor = characterEditor(canvas, view);
  const walker = walkController(canvas, view, session, wardrobeItemId => {
    if (!activeOwner) return;
    setPovEditMode(false);
    builder.close();
    walker.pauseForStudio();
    void charEditor.open(activeOwner, () => {
      void syncProfile(activeOwner!);
      void walker.resumeFromStudio(wardrobeItemId);
    });
  });
  const builder = buildEditor(view, session, () => walker.getPose(), () => walker.refreshInventory());
  const joiner = createJoinDialog(session);
  document.documentElement.dataset.motion = loadPreferences().motion;
  const options = createOptionsDialog(prefs => {
    document.documentElement.dataset.motion = prefs.motion;
    view.applyPreferences(prefs);
    builder.applyPreferences(prefs);
  });
  const newRoomPicker = createNewRoomDialog(() => {
    if (!activeOwner) return;
    const room = { ...newRoom(), name: 'My Room', size: 'small' as const };
    void save(activeOwner, room)
      .then(saved => startRoom?.(saved))
      .catch(() => startRoom?.(room));
  });
  let startRoom: ((room: Room) => Promise<void>) | null = null;
  let showHome: (() => void) | null = null;
  const coopPanel = createSessionPanel(view, session);
  const photos = createPhotoMode(view);

  const login = document.querySelector<HTMLElement>('#welcome')!;
  const gallery = document.querySelector<HTMLElement>('#gallery')!;
  const editor = document.querySelector<HTMLElement>('#editor')!;
  const walkHud = document.querySelector<HTMLElement>('#walkHud')!;
  const settingsForm = document.querySelector<HTMLElement>('#settings')!;
  const add = document.querySelector<HTMLButtonElement>('#new')!;
  const openChar = document.querySelector<HTMLButtonElement>('#openCharacter')!;
  const openJoin = document.querySelector<HTMLButtonElement>('#openJoin')!;
  const openCoop = document.querySelector<HTMLButtonElement>('#openCoop')!;
  const openOptions = document.querySelector<HTMLButtonElement>('#openOptions')!;
  const photoBuildBtn = document.querySelector<HTMLButtonElement>('#openPhotoBuild')!;
  const photoWalkBtn = document.querySelector<HTMLButtonElement>('#openPhotoWalk')!;
  const back = document.querySelector<HTMLButtonElement>('#back')!;
  const edit = document.querySelector<HTMLButtonElement>('#edit')!;
  const walkBtn = document.querySelector<HTMLButtonElement>('#enterWalk')!;
  const walkEditBtn = document.querySelector<HTMLButtonElement>('#toggleWalkEdit')!;
  const floorSelect = document.querySelector<HTMLSelectElement>('#roomFloor')!;
  let activeOwner = account();
  function setPovEditMode(enabled: boolean) {
    view.setPovEdit(enabled);
    walkEditBtn.setAttribute('aria-pressed', String(enabled));
    walkEditBtn.textContent = enabled ? 'Done' : 'Edit items';
    walkHud.dataset.povEdit = String(enabled);
    editor.dataset.povEdit = String(enabled);
    const catalogPanel = document.querySelector<HTMLElement>('#catalogPanel')!;
    if (enabled) {
      editor.hidden = false;
      catalogPanel.hidden = false;
      document.querySelector('#openCatalog')?.setAttribute('aria-expanded', 'true');
    } else {
      editor.hidden = true;
      catalogPanel.hidden = true;
      document.querySelector('#openCatalog')?.setAttribute('aria-expanded', 'false');
    }
  }
  let currentRoom: Room | null = null;

  bindMuteButtons([
    document.querySelector<HTMLButtonElement>('#muteGallery')!,
    document.querySelector<HTMLButtonElement>('#muteBuild')!,
  ]);

  document.querySelector('#reset')!.addEventListener('click', view.reset);
  document.querySelector('#in')!.addEventListener('click', () => view.zoom(1.25));
  document.querySelector('#out')!.addEventListener('click', () => view.zoom(0.8));

  function enter(owner: string) {
    let floor: RoomFloor = 1;
    activeOwner = owner;
    login.hidden = true;
    void syncProfile(owner);

    function home(flash?: string) {
      photos.exit();
      if (walker.isActive()) walker.exit();
      builder.close();
      coopPanel.close();
      currentRoom = null;
      editor.hidden = true;
      canvas.hidden = false;
      gallery.hidden = false;
      view.showHomeDiorama();
      void listRooms(owner, (room, needsRecovery) => void resumeLocalRoom(room, needsRecovery), flash);
    }

    async function resumeLocalRoom(room: Room, needsRecovery = false) {
      if (!needsRecovery || !navigator.onLine) {
        await build(room, true, undefined, undefined, true);
        return;
      }
      const rec = await session.reconcileHostRoom(owner, room);
      const msg = rec.divergedCopy
        ? 'Cloud session changes were synced and your offline version was saved separately in My rooms.'
        : undefined;
      await build(rec.room, true, msg, undefined, true);
    }

    async function build(room: Room, reset = false, guidance?: string, initialPhotos?: Map<string, Blob>, startInWalk = false) {
      photos.exit();
      if (!walker.isActive()) walkHud.hidden = true;
      if (currentRoom?.id !== room.id || !hasUpperFloor(room)) floor = 1;
      currentRoom = room;
      gallery.hidden = true;
      canvas.hidden = false;
      editor.hidden = false;
      document.querySelector<HTMLElement>('#catalogPanel')!.hidden = false;
      document.querySelector('#openCatalog')?.setAttribute('aria-expanded', 'true');
      document.querySelector('#title')!.textContent = room.name;
      floorSelect.hidden = !hasUpperFloor(room);
      floorSelect.value = String(floor);
      floorSelect.disabled = true;
      try {
        await builder.open(owner, room, reset, updated => {
          currentRoom = updated;
          floorSelect.hidden = !hasUpperFloor(updated);
        }, initialPhotos, floor);
      } finally {
        floorSelect.disabled = false;
      }
      coopPanel.sync();
      if (guidance) builder.showMessage(guidance, true);

      edit.onclick = () => {
        if (builder.isSaving()) return;
        const snapshot = currentRoom ?? room;
        builder.close();
        editor.hidden = true;
        settings(owner, snapshot, result => {
          const next = result ?? snapshot;
          void build(next, false).then(() => {
            if (result && result.updatedAt !== snapshot.updatedAt) {
              builder.recordExternalEdit('Change finishes', snapshot, result);
            }
          });
        }, floor);
      };

      walkBtn.onclick = () => {
        if (builder.isSaving()) return;
        const snapshot = currentRoom ?? room;
        builder.close();
        editor.hidden = true;
        setPovEditMode(false);
        void walker.enter(owner, snapshot, (afterWalk, walkedFloor, walkGuidance) => {
          setPovEditMode(false);
          view.setBuildCallbacks(null);
          floor = walkedFloor;
          void build(afterWalk, false, walkGuidance);
        }, floor, updated => {
          currentRoom = updated;
        });
      };

      if (startInWalk && !walker.isActive()) {
        walkBtn.click();
      }

      walkEditBtn.onclick = async () => {
        if (!walker.isActive() || !currentRoom) return;
        const next = walkHud.dataset.povEdit !== 'true';
        if (!next) {
          setPovEditMode(false);
          builder.close();
          if (walker.isActive()) walker.syncRoom(currentRoom);
          return;
        }
        setPovEditMode(true);
        const liveRoom = walker.getRoom() ?? currentRoom;
        currentRoom = liveRoom;
        const sessionPhotos = session.isActive() ? session.getPhotos() : undefined;
        await builder.open(owner, liveRoom, false, updated => {
          currentRoom = updated;
          if (walker.isActive()) walker.syncRoom(updated);
        }, sessionPhotos, walker.currentFloor(), true);
        view.setPovEdit(true);
      };
    }

    coopPanel.bindContext(
      owner,
      () => currentRoom,
      (next, notice) => {
        currentRoom = next;
        void build(next, false, notice);
      },
      reason => home(reason),
    );

    session.setListener({
      onRoomUpdated(updated, sharedPhotos) {
        currentRoom = updated;
        document.querySelector('#title')!.textContent = updated.name;
        if (walker.isActive()) walker.applySharedUpdate(updated);
        else if (floor === 2 && !hasUpperFloor(updated)) {
          builder.close();
          settingsForm.hidden = true;
          void build(updated, true, 'Floor 2 is off. You are on Floor 1.', sharedPhotos);
        } else {
          floorSelect.hidden = !hasUpperFloor(updated);
          void builder.applySharedUpdate(updated, sharedPhotos);
        }
      },
      onStateChanged() {
        builder.syncStatus();
        coopPanel.sync();
      },
      onTerminated(reason) {
        home(reason);
      },
    });

    openChar.onclick = () => {
      gallery.hidden = true;
      canvas.hidden = false;
      void charEditor.open(owner, () => {
        void syncProfile(owner);
        home();
      });
    };

    openJoin.onclick = () => {
      joiner.open(owner, (joinedRoom, sharedPhotos) => {
        void build(joinedRoom, true, undefined, sharedPhotos);
      });
    };

    openCoop.onclick = () => coopPanel.open(false);
    openOptions.onclick = () => options.open();

    floorSelect.onchange = () => {
      const snapshot = currentRoom;
      const nextFloor = floorSelect.value === '2' ? 2 : 1;
      if (builder.isSaving() || !snapshot || !hasUpperFloor(snapshot)) {
        floorSelect.value = String(floor);
        return;
      }
      if (nextFloor === floor) return;
      builder.close();
      floor = nextFloor;
      const sessionPhotos = session.isActive() ? session.getPhotos() : undefined;
      void build(snapshot, false, undefined, sessionPhotos);
    };

    photoBuildBtn.onclick = () => {
      if (!currentRoom) return;
      editor.hidden = true;
      photos.open(currentRoom.name, () => { editor.hidden = false; });
    };

    photoWalkBtn.onclick = () => {
      if (!currentRoom) return;
      walkHud.hidden = true;
      photos.open(currentRoom.name, () => { walkHud.hidden = false; });
    };

    add.onclick = () => {
      startRoom = r => build(r, true, undefined, undefined, true);
      showHome = () => home();
      newRoomPicker.open();
    };

    back.onclick = () => {
      if (session.isActive()) coopPanel.open(true);
      else home();
    };

    window.onkeydown = event => {
      if (event.key !== 'Escape') return;
      if (photos.handleBack()) return;
      if (newRoomPicker.isOpen()) newRoomPicker.close();
      else if (options.isOpen()) options.close();
      else if (joiner.isOpen()) joiner.close();
      else if (coopPanel.isOpen()) coopPanel.close();
      else if (!settingsForm.hidden) document.querySelector<HTMLButtonElement>('#cancel')!.click();
      else if (charEditor.isOpen()) charEditor.close();
      else if (walker.isActive()) walker.exit();
      else if (!editor.hidden) {
        if (!builder.handleBack()) {
          if (session.isActive()) coopPanel.open(true);
          else home();
        }
      }
    };

    home();
  }

  welcome(enter);
  if (activeOwner) enter(activeOwner);
  else {
    login.hidden = false;
    view.display(undefined, true);
  }
  window.addEventListener('storage', () => {
    if (account() !== activeOwner) location.reload();
  });
}

function runBootLoader() {
  const loader = document.getElementById('appLoader');
  const fill = document.getElementById('loaderFill');
  const stage = document.getElementById('loaderStage');
  const pct = document.getElementById('loaderPct');
  if (!loader || !fill || !stage || !pct) return;

  loader.hidden = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.dataset.motion === 'reduce';

  const steps: readonly [number, string, number][] = reduced
    ? [[100, 'Ready!', 120]]
    : [
      [18, 'Preparing 3D studio…', 180],
      [44, 'Warming up lighting & sky…', 300],
      [74, 'Arranging furniture catalog…', 340],
      [94, 'Loading your cozy spaces…', 280],
      [100, 'Welcome home!', 220],
    ];

  let idx = 0;
  function next() {
    if (idx >= steps.length) {
      loader!.classList.add('is-done');
      window.setTimeout(() => loader!.remove(), 400);
      return;
    }
    const [target, label, delay] = steps[idx++];
    fill!.style.width = `${target}%`;
    stage!.textContent = label;
    pct!.textContent = `${target}%`;
    window.setTimeout(next, delay);
  }
  window.requestAnimationFrame(next);
}

function showSplashScreen() {
  const splash = document.getElementById('splashScreen');
  if (!splash) return;
  splash.hidden = false;

  let dismissed = false;
  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    playSfx('pop');
    window.removeEventListener('keydown', onKey);
    splash!.classList.add('is-exiting');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.motion === 'reduce';
    window.setTimeout(() => {
      splash!.remove();
      if (account()) {
        // Existing signed-in user: run Loading Screen into the 3D Home Screen
        runBootLoader();
      } else {
        document.getElementById('appLoader')?.remove();
        if (!hasCompletedOnboarding()) {
          showOnboarding(target => {
            location.hash = target === 'sign-up' ? '#sign-up' : '#sign-in';
          });
        }
      }
    }, reduced ? 120 : 580);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    }
  }

  splash.addEventListener('click', dismiss, { once: true });
  window.addEventListener('keydown', onKey);
}

try {
  start();
  showSplashScreen();
} catch {
  document.getElementById('appLoader')?.remove();
  document.getElementById('splashScreen')?.remove();
  const fatal = document.querySelector<HTMLElement>('#fatal')!;
  fatal.hidden = false;
  fatal.textContent = 'Could not start. Check WebGL 2 and device storage, then restart.';
}
