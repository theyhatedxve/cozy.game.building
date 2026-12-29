const S = 'viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const SPACE_TYPES = [
  {
    id: 'room',
    label: 'Room',
    enabled: true,
    svg: `<svg ${S}><path d="M16 4 27 10.5v11L16 28 5 21.5v-11L16 4z"/><path d="M16 17v11M5 10.5 16 17l11-6.5"/></svg>`,
  },
  {
    id: 'camper',
    label: 'Camper',
    enabled: false,
    svg: `<svg ${S}><rect x="4" y="10" width="16" height="12" rx="2"/><path d="M20 14h4l3 4v4h-7"/><circle cx="9.5" cy="23" r="2.5"/><circle cx="22.5" cy="23" r="2.5"/><rect x="8" y="13" width="6" height="4" rx="1"/></svg>`,
  },
  {
    id: 'boat',
    label: 'Boat',
    enabled: false,
    svg: `<svg ${S}><path d="M5 19h22l-3 6H8l-3-6z"/><path d="M16 6v13"/><path d="M16 7l8 10h-8"/><path d="M4 27c3 1 5-1 8 0s5-1 8 0 5-1 8 0"/></svg>`,
  },
  {
    id: 'garden',
    label: 'Garden',
    enabled: false,
    svg: `<svg ${S}><path d="M16 6c-3 4-5 7-5 10a5 5 0 0 0 10 0c0-3-2-6-5-10z"/><path d="M16 16v10M11 26h10"/></svg>`,
  },
] as const;

export function createNewRoomDialog(onPickRoom: () => void) {
  const backdrop = document.createElement('section');
  backdrop.id = 'newRoomDialog';
  backdrop.className = 'space-picker-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'spacePickerTitle');
  backdrop.hidden = true;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'closeNewRoomDialog';
  closeBtn.className = 'space-picker-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '✕';

  const card = document.createElement('div');
  card.className = 'space-picker-card';

  const title = document.createElement('h2');
  title.id = 'spacePickerTitle';
  title.textContent = 'Choose a room type';

  const row = document.createElement('div');
  row.className = 'space-picker-row';

  for (const space of SPACE_TYPES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `space-picker-tile${space.enabled ? '' : ' is-soon'}`;
    btn.dataset.spaceType = space.id;
    btn.disabled = !space.enabled;
    btn.innerHTML = `${space.svg}<span>${space.label}</span>${space.enabled ? '' : '<small>Soon</small>'}`;
    if (space.enabled) {
      btn.onclick = () => {
        close();
        onPickRoom();
      };
    }
    row.append(btn);
  }

  card.append(title, row);
  backdrop.append(closeBtn, card);
  document.body.append(backdrop);

  function close() {
    backdrop.hidden = true;
  }

  function open() {
    backdrop.hidden = false;
    backdrop.querySelector<HTMLButtonElement>('[data-space-type="room"]')?.focus();
  }

  closeBtn.onclick = close;
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  return {
    open,
    close,
    isOpen: () => !backdrop.hidden,
  };
}
