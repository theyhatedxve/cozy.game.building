import { gallery } from '../local/rooms';
import { sizes, type Room } from '../state/room';

const cards = document.querySelector('#cards')!;
const template = document.querySelector<HTMLTemplateElement>('#card')!;
const notice = document.querySelector('#notice')!;
const status = document.querySelector<HTMLElement>('#connection')!;
const homeMessage = document.querySelector('#homeMessage')!;
const roomsDialog = document.querySelector<HTMLDialogElement>('#roomsDialog')!;
const openRooms = document.querySelector<HTMLButtonElement>('#openRooms')!;

openRooms.onclick = () => {
  if (!roomsDialog.open) roomsDialog.showModal();
  roomsDialog.scrollTop = 0;
};

function connection() {
  status.textContent = navigator.onLine
    ? 'Online co-op ready'
    : 'Offline · Local rooms available';
  status.toggleAttribute('data-offline', !navigator.onLine);
}
window.addEventListener('online', connection);
window.addEventListener('offline', connection);
connection();

export async function listRooms(
  owner: string,
  resume: (room: Room, pendingRecovery: boolean) => void,
  flashMessage?: string,
) {
  cards.replaceChildren();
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

    for (const { room, thumbnail, pendingSessionRecovery } of rooms) {
      const card = template.content.cloneNode(true) as DocumentFragment;
      const image = card.querySelector('img')!;
      image.dataset.mood = room.lighting;
      if (typeof thumbnail === 'string' && thumbnail.startsWith('data:image/')) image.src = thumbnail;
      card.querySelector('h3')!.textContent = room.name;
      const recoveryTag = pendingSessionRecovery ? ' · Recovery pending' : '';
      card.querySelector('p')!.textContent = sizes[room.size].join(' × ') + ' m · ' +
        room.lighting + recoveryTag + ' · ' +
        new Date(room.updatedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
      const button = card.querySelector('button')!;
      button.setAttribute('aria-label', 'Resume ' + room.name);
      button.onclick = () => {
        roomsDialog.close();
        resume(room, pendingSessionRecovery);
      };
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
