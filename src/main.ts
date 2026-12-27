import { showRoom } from './scene/view';
import { newRoom, type Room } from './state/room';
import { createCoopSession } from './state/session';
import { account } from './supabase/auth';
import { syncProfile } from './supabase/profile';
import { buildEditor } from './ui/build';
import { characterEditor } from './ui/characterEditor';
import { listRooms } from './ui/gallery';
import { createJoinDialog } from './ui/joinDialog';
import { createPhotoMode } from './ui/photoMode';
import { createSessionPanel } from './ui/sessionPanel';
import { roomSettings } from './ui/settings';
import { bindMuteButtons } from './ui/sound';
import { walkController } from './ui/walkControls';
import { welcome } from './ui/welcome';

function start() {
  const canvas = document.querySelector('canvas')!;
  const view = showRoom(canvas);
  const session = createCoopSession();
  const settings = roomSettings(view, session);
  const builder = buildEditor(view, session);
  const charEditor = characterEditor(canvas, view);
  const walker = walkController(canvas, view, session);
  const joiner = createJoinDialog(session);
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
  const photoBuildBtn = document.querySelector<HTMLButtonElement>('#openPhotoBuild')!;
  const photoWalkBtn = document.querySelector<HTMLButtonElement>('#openPhotoWalk')!;
  const back = document.querySelector<HTMLButtonElement>('#back')!;
  const edit = document.querySelector<HTMLButtonElement>('#edit')!;
  const walkBtn = document.querySelector<HTMLButtonElement>('#enterWalk')!;
  let activeOwner = account();
  let currentRoom: Room | null = null;

  bindMuteButtons([
    document.querySelector<HTMLButtonElement>('#muteGallery')!,
    document.querySelector<HTMLButtonElement>('#muteBuild')!,
  ]);

  document.querySelector('#reset')!.addEventListener('click', view.reset);
  document.querySelector('#in')!.addEventListener('click', () => view.zoom(1.25));
  document.querySelector('#out')!.addEventListener('click', () => view.zoom(0.8));

  function enter(owner: string) {
    activeOwner = owner;
    login.hidden = true;
    void syncProfile(owner);

    function home(flash?: string) {
      if (walker.isActive()) walker.exit();
      builder.close();
      coopPanel.close();
      currentRoom = null;
      view.clear();
      editor.hidden = true;
      canvas.hidden = true;
      gallery.hidden = false;
      void listRooms(owner, (room, needsRecovery) => void resumeLocalRoom(room, needsRecovery), flash);
    }

    async function resumeLocalRoom(room: Room, needsRecovery = false) {
      if (!needsRecovery || !navigator.onLine) {
        await build(room, true);
        return;
      }
      const rec = await session.reconcileHostRoom(owner, room);
      const msg = rec.divergedCopy
        ? 'Cloud session changes were synced and your offline version was saved separately in My rooms.'
        : undefined;
      await build(rec.room, true, msg);
    }

    async function build(room: Room, reset = false, guidance?: string, initialPhotos?: Map<string, Blob>) {
      currentRoom = room;
      gallery.hidden = true;
      canvas.hidden = false;
      editor.hidden = false;
      document.querySelector('#title')!.textContent = room.name;
      await builder.open(owner, room, reset, updated => { currentRoom = updated; }, initialPhotos);
      coopPanel.sync();
      if (guidance) builder.showMessage(guidance, true);

      edit.onclick = () => {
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
        });
      };

      walkBtn.onclick = () => {
        const snapshot = currentRoom ?? room;
        builder.close();
        editor.hidden = true;
        void walker.enter(owner, snapshot, (afterWalk, walkGuidance) => {
          void build(afterWalk, false, walkGuidance);
        });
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
        else void builder.applySharedUpdate(updated, sharedPhotos);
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
      gallery.hidden = true;
      canvas.hidden = false;
      settings(owner, newRoom(), result => (result ? void build(result, true) : home()));
    };

    back.onclick = () => {
      if (session.isActive()) coopPanel.open(true);
      else home();
    };

    window.onkeydown = event => {
      if (event.key !== 'Escape') return;
      if (photos.handleBack()) return;
      if (joiner.isOpen()) joiner.close();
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

try {
  start();
} catch {
  const fatal = document.querySelector<HTMLElement>('#fatal')!;
  fatal.hidden = false;
  fatal.textContent = 'Could not start. Check WebGL 2 and device storage, then restart.';
}
