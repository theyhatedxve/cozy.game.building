import { gallery } from '../local/rooms';
import { sizes, type Room } from '../state/room';

const cards = document.querySelector('#cards')!;
const template = document.querySelector<HTMLTemplateElement>('#card')!;
const notice = document.querySelector('#notice')!;
const status = document.querySelector('#connection')!;

function connection() {
  status.textContent = navigator.onLine
    ? 'Saved on this device'
    : 'Offline · You can still create and edit rooms on this device.';
}
window.addEventListener('online', connection);
window.addEventListener('offline', connection);
connection();

export async function listRooms(owner: string, resume: (room: Room) => void) {
  cards.replaceChildren();
  notice.textContent = 'Opening your rooms…';
  try {
    const { rooms, skipped } = await gallery(owner);
    notice.textContent = skipped ? 'Some saves require another app version. They are unchanged.' : '';
    if (!rooms.length && !skipped) {
      notice.textContent = 'Your gallery is empty. Choose New room to start your first space.';
    }
    for (const { room, thumbnail } of rooms) {
      const card = template.content.cloneNode(true) as DocumentFragment;
      const image = card.querySelector('img')!;
      image.dataset.mood = room.lighting;
      if (typeof thumbnail === 'string' && thumbnail.startsWith('data:image/')) image.src = thumbnail;
      card.querySelector('h2')!.textContent = room.name;
      card.querySelector('p')!.textContent = sizes[room.size].join(' × ') + ' m · ' +
        room.lighting + ' · ' + new Date(room.updatedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
      const button = card.querySelector('button')!;
      button.setAttribute('aria-label', 'Resume ' + room.name);
      button.onclick = () => resume(room);
      cards.append(card);
    }
  } catch {
    notice.textContent = 'Could not read device storage. ';
    const retry = document.createElement('button');
    retry.textContent = 'Retry';
    retry.onclick = () => listRooms(owner, resume);
    notice.append(retry);
  }
}
