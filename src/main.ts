import { showRoom } from './scene/view';
import { account } from './supabase/auth';
import { newRoom, type Room } from './state/room';
import { welcome } from './ui/welcome';
import { listRooms } from './ui/gallery';
import { roomSettings } from './ui/settings';

function start() {
  const canvas = document.querySelector('canvas')!;
  const view = showRoom(canvas);
  const settings = roomSettings(view);
  const login = document.querySelector<HTMLElement>('#welcome')!;
  const gallery = document.querySelector<HTMLElement>('#gallery')!;
  const editor = document.querySelector<HTMLElement>('#editor')!;
  const add = document.querySelector<HTMLButtonElement>('#new')!;
  const back = document.querySelector<HTMLButtonElement>('#back')!;
  const edit = document.querySelector<HTMLButtonElement>('#edit')!;
  let activeOwner = account();

  document.querySelector('#reset')!.addEventListener('click', view.reset);
  document.querySelector('#in')!.addEventListener('click', () => view.zoom(1.25));
  document.querySelector('#out')!.addEventListener('click', () => view.zoom(0.8));

  function enter(owner: string) {
    activeOwner = owner;
    login.hidden = true;

    function home() {
      view.clear();
      editor.hidden = true;
      canvas.hidden = true;
      gallery.hidden = false;
      void listRooms(owner, room => build(room, true));
    }

    function build(room: Room, reset = false) {
      gallery.hidden = true;
      canvas.hidden = false;
      editor.hidden = false;
      document.querySelector('#title')!.textContent = room.name;
      view.display(room, reset);
      edit.onclick = () => {
        editor.hidden = true;
        settings(owner, room, result => build(result ?? room));
      };
    }

    add.onclick = () => {
      gallery.hidden = true;
      canvas.hidden = false;
      settings(owner, newRoom(), result => result ? build(result, true) : home());
    };
    back.onclick = home;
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
