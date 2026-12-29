import type { showRoom } from '../scene/view';
import type { Room } from '../state/room';
import type { createCoopSession } from '../state/session';
import { playSfx } from './sound';

export function createSessionPanel(
  view: ReturnType<typeof showRoom>,
  session: ReturnType<typeof createCoopSession>,
) {
  const modal = document.querySelector<HTMLElement>('#sessionDialog')!;
  const body = document.querySelector<HTMLElement>('#sessionBody')!;
  const errorEl = document.querySelector<HTMLElement>('#sessionError')!;
  const closeBtn = document.querySelector<HTMLButtonElement>('#closeSession')!;
  const reconnectOverlay = document.querySelector<HTMLElement>('#reconnectOverlay')!;
  const reconnectText = document.querySelector<HTMLElement>('#reconnectText')!;
  const reconnectLeave = document.querySelector<HTMLButtonElement>('#reconnectLeave')!;
  const overlayLabels = document.querySelector<HTMLElement>('#overlayLabels')!;
  const badgeElements = new Map<string, HTMLSpanElement>();

  let activeOwner = '';
  let getRoom: (() => Room | null) | null = null;
  let onRoomReplaced: ((next: Room, notice?: string) => void) | null = null;
  let onExitToGallery: ((reason?: string) => void) | null = null;

  function makeBtn(label: string, id: string, cls: string, onClick: () => void) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    if (cls) btn.className = cls;
    btn.textContent = label;
    btn.onclick = onClick;
    return btn;
  }

  function renderModal() {
    if (modal.hidden) return;
    body.replaceChildren();
    const role = session.getRole();
    const partner = session.getPartner();

    if (role === 'solo') {
      const p = document.createElement('p');
      p.textContent = navigator.onLine
        ? 'Publish this room to invite one partner with a private 6-character code. Edits stay in your save.'
        : 'Offline · Connect to the internet to host a live co-op session.';
      const shareBtn = makeBtn('Enable sharing', 'startSharing', 'primary', async () => {
        const room = getRoom?.();
        if (!room) return;
        shareBtn.disabled = true;
        shareBtn.textContent = 'Publishing…';
        errorEl.textContent = '';
        try {
          const res = await session.hostRoom(activeOwner, room, await view.thumbnail());
          playSfx('pop');
          const msg = res.divergedCopy
            ? 'Previous cloud edits were restored and your offline version was saved separately in My rooms.'
            : undefined;
          onRoomReplaced?.(res.room, msg);
          renderModal();
        } catch (err) {
          errorEl.textContent = err instanceof Error ? err.message : 'Could not publish room.';
          shareBtn.disabled = false;
          shareBtn.textContent = 'Enable sharing';
        }
      });
      shareBtn.disabled = !navigator.onLine;
      body.append(p, shareBtn);
      return;
    }

    if (role === 'host') {
      const codeBox = document.createElement('div');
      codeBox.id = 'activeJoinCode';
      codeBox.className = 'codeBox';
      codeBox.textContent = session.getJoinCode();

      const copyBtn = makeBtn('Copy code', 'copyJoinCode', '', () => {
        void navigator.clipboard?.writeText(session.getJoinCode());
        copyBtn.textContent = 'Copied!';
      });

      const guestNote = document.createElement('p');
      guestNote.textContent = partner
        ? `Guest connected: ${partner.displayName}`
        : 'Waiting for your partner to join with this code.';

      body.append(codeBox, copyBtn, guestNote);

      if (partner) {
        body.append(makeBtn(`Remove ${partner.displayName}`, 'kickGuestBtn', 'accent', async () => {
          errorEl.textContent = '';
          try {
            await session.kickPartner();
            renderModal();
          } catch (err) {
            errorEl.textContent = err instanceof Error ? err.message : 'Could not remove guest.';
          }
        }));
      }

      body.append(makeBtn('End sharing', 'endSharingBtn', 'danger', async () => {
        errorEl.textContent = '';
        try {
          const finalRoom = await session.stopHosting(await view.thumbnail());
          modal.hidden = true;
          if (finalRoom) onRoomReplaced?.(finalRoom);
        } catch (err) {
          errorEl.textContent = err instanceof Error ? err.message : 'Could not end sharing cleanly.';
        }
      }));
      return;
    }

    const status = document.createElement('p');
    status.textContent = partner
      ? `Connected with host ${partner.displayName}. Shared changes save to the host’s room.`
      : 'Connected to shared room.';
    const leaveBtn = makeBtn('Leave shared room', 'leaveSessionBtn', 'danger', async () => {
      await session.leaveSession();
      modal.hidden = true;
      onExitToGallery?.('Left the shared room.');
    });
    body.append(status, leaveBtn);
  }

  function syncReconnectAndBadges() {
    const recon = session.isReconnecting() && session.isActive();
    reconnectOverlay.hidden = !recon;
    if (recon) {
      reconnectText.textContent = `Host unreachable · Edits paused (${session.graceRemaining()}s remaining)`;
    }
    view.syncPartner(session.getPartner(), session.getPartnerPose());
    renderModal();
  }

  function renderBadges() {
    if (overlayLabels.hidden) return;
    const badges = session.isActive()
      ? view.computeBadges(activeOwner, session.getPartner(), session.getClaims())
      : [];
    const visible = new Set<string>();
    for (const badge of badges) {
      visible.add(badge.key);
      let element = badgeElements.get(badge.key);
      if (!element) {
        element = document.createElement('span');
        element.className = 'sceneBadge';
        badgeElements.set(badge.key, element);
        overlayLabels.append(element);
      }
      if (element.textContent !== badge.text) element.textContent = badge.text;
      element.style.background = badge.color;
      element.style.left = `${badge.x}px`;
      element.style.top = `${badge.y}px`;
    }
    for (const [key, element] of badgeElements) {
      if (!visible.has(key)) {
        element.remove();
        badgeElements.delete(key);
      }
    }
  }

  reconnectLeave.onclick = async () => {
    if (session.getRole() === 'host') await session.stopHosting();
    else await session.leaveSession();
    reconnectOverlay.hidden = true;
    onExitToGallery?.('Left the interrupted session.');
  };

  closeBtn.onclick = () => { modal.hidden = true; };
  view.onRender(renderBadges);

  return {
    isOpen: () => !modal.hidden,
    close: () => { modal.hidden = true; },
    sync: syncReconnectAndBadges,
    bindContext(
      owner: string,
      roomGetter: () => Room | null,
      replaced: (next: Room, notice?: string) => void,
      exitGallery: (reason?: string) => void,
    ) {
      activeOwner = owner;
      getRoom = roomGetter;
      onRoomReplaced = replaced;
      onExitToGallery = exitGallery;
    },
    open(promptExit = false) {
      errorEl.textContent = promptExit
        ? (session.getRole() === 'host' ? 'End sharing before returning to My rooms.' : 'Leave the shared room to return to My rooms.')
        : '';
      modal.hidden = false;
      renderModal();
      if (session.isActive()) void session.refresh().then(renderModal);
    },
  };
}
