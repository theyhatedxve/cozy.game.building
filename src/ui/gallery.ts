import { gallery } from '../local/rooms';
import { sizes, type Room } from '../state/room';
import { hasUpperFloor, planDimensions } from '../state/roomFloors';
import libraryMarkup from './roomLibrary.html?raw';

const mount = document.querySelector<HTMLTemplateElement>('#roomLibraryMount')!;
mount.insertAdjacentHTML('beforebegin', libraryMarkup);
mount.remove();

const cards = document.querySelector('#cards')!;
const template = document.querySelector<HTMLTemplateElement>('#card')!;
const notice = document.querySelector('#notice')!;
const countEl = document.querySelector<HTMLElement>('#roomsCount')!;
const status = document.querySelector<HTMLElement>('#connection')!;
const homeMessage = document.querySelector('#homeMessage')!;
const roomsDialog = document.querySelector<HTMLDialogElement>('#roomsDialog')!;
const openRooms = document.querySelector<HTMLButtonElement>('#openRooms')!;

openRooms.onclick = () => {
  if (!roomsDialog.open) roomsDialog.showModal();
  roomsDialog.scrollTop = 0;
};

roomsDialog.addEventListener('click', event => {
  if (event.target === roomsDialog) roomsDialog.close();
});

function connection() {
  status.textContent = navigator.onLine
    ? 'Online co-op ready'
    : 'Offline · Local rooms available';
  status.toggleAttribute('data-offline', !navigator.onLine);
}
window.addEventListener('online', connection);
window.addEventListener('offline', connection);
connection();

function fallbackThumb(room: Room): string {
  const bg = room.lighting === 'night' ? '%231e2c3e' : room.lighting === 'sunset' ? '%23493a38' : '%232d453b';
  const floor = encodeURIComponent(room.floorColor || '#c98e5b');
  const wall = encodeURIComponent(room.wallColor || '#8aa899');
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 220'%3E%3Crect width='360' height='220' fill='${bg}'/%3E%3Cpolygon points='180,46 278,96 278,142 180,92' fill='${wall}' opacity='0.88'/%3E%3Cpolygon points='180,46 82,96 82,142 180,92' fill='${wall}' opacity='0.68'/%3E%3Cpolygon points='180,92 278,142 180,192 82,142' fill='${floor}'/%3E%3C/svg%3E`;
}

function moodBadgeLabel(lighting: Room['lighting']): string {
  if (lighting === 'sunset') return 'Sunset';
  if (lighting === 'night') return 'Night';
  return 'Day';
}

export async function listRooms(
  owner: string,
  resume: (room: Room, pendingRecovery: boolean) => void,
  flashMessage?: string,
) {
  cards.replaceChildren();
  countEl.textContent = '';
  notice.textContent = 'Opening your rooms…';
  homeMessage.textContent = flashMessage ?? '';
  try {
    const { rooms, skipped } = await gallery(owner);
    const messages: string[] = [];
    if (skipped) messages.push('Some saves require another app version. They are unchanged.');
    if (!rooms.length && !skipped) {
      messages.push('No rooms yet. Choose New room to start decorating.');
    }
    notice.textContent = messages.join(' ');
    countEl.textContent = rooms.length ? `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}` : '';

    rooms.forEach(({ room, thumbnail, pendingSessionRecovery }, index) => {
      const frag = template.content.cloneNode(true) as DocumentFragment;
      const article = frag.querySelector('article')!;
      if (index === 0) article.classList.add('is-latest');

      const media = frag.querySelector<HTMLElement>('.home-room-media')!;
      const image = frag.querySelector('img')!;
      image.dataset.mood = room.lighting;
      image.src = typeof thumbnail === 'string' && thumbnail.startsWith('data:image/')
        ? thumbnail
        : fallbackThumb(room);

      const badges = frag.querySelector('.home-room-badges')!;
      if (index === 0) {
        const latest = document.createElement('span');
        latest.className = 'room-badge room-badge-latest';
        latest.textContent = 'Last played';
        badges.append(latest);
      }
      const moodTag = document.createElement('span');
      moodTag.className = `room-badge room-badge-${room.lighting}`;
      moodTag.textContent = moodBadgeLabel(room.lighting);
      badges.append(moodTag);

      if (hasUpperFloor(room)) {
        const floorsTag = document.createElement('span');
        floorsTag.className = 'room-badge';
        floorsTag.textContent = '2 floors';
        badges.append(floorsTag);
      }
      if (pendingSessionRecovery) {
        const recTag = document.createElement('span');
        recTag.className = 'room-badge room-badge-warn';
        recTag.textContent = 'Recovery';
        badges.append(recTag);
      }

      frag.querySelector('h3')!.textContent = room.name;
      const [w, d] = room.customSize ?? planDimensions(room) ?? sizes[room.size];
      const when = new Date(room.updatedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
      frag.querySelector('p')!.textContent = `${w} × ${d} m · ${when}`;

      const openThisRoom = () => {
        roomsDialog.close();
        resume(room, pendingSessionRecovery);
      };

      media.onclick = openThisRoom;
      const button = frag.querySelector('button')!;
      if (index === 0) button.classList.add('primary');
      button.setAttribute('aria-label', 'Resume ' + room.name);
      button.onclick = openThisRoom;

      cards.append(frag);
    });
  } catch {
    notice.textContent = 'Could not read device storage. ';
    const retry = document.createElement('button');
    retry.textContent = 'Retry';
    retry.onclick = () => listRooms(owner, resume);
    notice.append(retry);
  }
}
