import {
  loadPreferences, savePreferences, type AppPreferences,
} from '../state/preferences';
import {
  APP_VERSION, checkForGitHubUpdate, formatBytes, GITHUB_REPO,
  RELEASES_PAGE_URL, triggerReleaseDownload, type UpdateCheckResult,
} from '../state/updater';
import { isMuted, playSfx, setMuted } from './sound';

type OptionsTab = 'display' | 'sound' | 'controls' | 'interface' | 'gameplay' | 'updates';

const TABS: readonly { id: OptionsTab; label: string }[] = [
  { id: 'display', label: 'Display' },
  { id: 'sound', label: 'Sound' },
  { id: 'controls', label: 'Controls' },
  { id: 'interface', label: 'Interface' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'updates', label: 'Updates' },
];

export function createOptionsDialog(onApply?: (prefs: AppPreferences) => void) {
  const backdrop = document.createElement('section');
  backdrop.id = 'optionsDialog';
  backdrop.className = 'options-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Options');
  backdrop.hidden = true;

  const shell = document.createElement('div');
  shell.className = 'options-shell';

  const tabBar = document.createElement('div');
  tabBar.className = 'options-tabs';
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', 'Settings categories');

  const card = document.createElement('div');
  card.className = 'options-card';

  const grid = document.createElement('div');
  grid.className = 'options-grid';

  const footer = document.createElement('footer');
  footer.className = 'options-footer';

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.id = 'optionsApply';
  applyBtn.className = 'opt-btn opt-apply';
  applyBtn.textContent = 'Apply';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.id = 'optionsCancel';
  cancelBtn.className = 'opt-btn';
  cancelBtn.textContent = 'Cancel';

  footer.append(applyBtn, cancelBtn);
  card.append(grid, footer);
  shell.append(tabBar, card);
  backdrop.append(shell);
  document.body.append(backdrop);

  let activeTab: OptionsTab = 'display';
  let draft: AppPreferences = loadPreferences();
  let draftMuted = isMuted();
  let draftFullscreen = Boolean(document.fullscreenElement);
  let checkingUpdate = false;
  let downloading = false;
  let updateResult: UpdateCheckResult | null = null;

  async function runUpdateCheck() {
    if (checkingUpdate) return;
    checkingUpdate = true;
    downloading = false;
    renderFields();
    updateResult = await checkForGitHubUpdate();
    checkingUpdate = false;
    renderFields();
  }

  function stepper<T>(
    label: string,
    values: readonly T[],
    current: T,
    format: (v: T) => string,
    onChange: (next: T) => void,
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'opt-field';

    const title = document.createElement('span');
    title.className = 'opt-label';
    title.textContent = label;

    const box = document.createElement('div');
    box.className = 'opt-stepper';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'opt-arrow';
    prev.setAttribute('aria-label', `Previous ${label}`);
    prev.textContent = '‹';

    const val = document.createElement('span');
    val.className = 'opt-value';
    val.textContent = format(current);

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'opt-arrow';
    next.setAttribute('aria-label', `Next ${label}`);
    next.textContent = '›';

    function step(delta: number) {
      const idx = Math.max(0, values.indexOf(current));
      const nextVal = values[(idx + delta + values.length) % values.length];
      playSfx('click');
      onChange(nextVal);
      renderFields();
    }

    prev.onclick = () => step(-1);
    next.onclick = () => step(1);

    box.append(prev, val, next);
    wrap.append(title, box);
    return wrap;
  }

  function renderTabs() {
    tabBar.replaceChildren();
    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `opt-tab${tab.id === activeTab ? ' active' : ''}`;
      btn.setAttribute('aria-selected', String(tab.id === activeTab));
      btn.textContent = tab.label;
      btn.onclick = () => {
        activeTab = tab.id;
        playSfx('click');
        renderTabs();
        if (tab.id === 'updates' && !updateResult && !checkingUpdate) {
          void runUpdateCheck();
        } else {
          renderFields();
        }
      };
      tabBar.append(btn);
    }
  }

  function renderFields() {
    grid.className = 'options-grid';
    grid.replaceChildren();

    if (activeTab === 'display') {
      grid.append(
        stepper(
          'Render quality',
          ['high', 'balanced', 'performance'] as const,
          draft.quality,
          v => (v === 'high' ? 'High quality' : v === 'balanced' ? 'Balanced' : 'Performance'),
          v => { draft.quality = v; },
        ),
        stepper(
          'Shadows',
          [true, false] as const,
          draft.shadows,
          v => (v ? 'Enabled' : 'Off'),
          v => { draft.shadows = v; },
        ),
        stepper(
          'Screen mode',
          [false, true] as const,
          draftFullscreen,
          v => (v ? 'Fullscreen' : 'Windowed'),
          v => { draftFullscreen = v; },
        ),
      );
      return;
    }

    if (activeTab === 'sound') {
      grid.append(
        stepper(
          'Sound effects',
          [false, true] as const,
          draftMuted,
          v => (v ? 'Muted' : 'On'),
          v => { draftMuted = v; },
        ),
        stepper(
          'Sound volume',
          [0, 25, 50, 75, 100] as const,
          draft.soundVolume,
          v => `${v}%`,
          v => { draft.soundVolume = v; },
        ),
      );
      return;
    }

    if (activeTab === 'controls') {
      grid.append(
        stepper(
          'Pointer sensitivity',
          [50, 75, 100, 125, 150] as const,
          draft.sensitivity,
          v => `${v}%`,
          v => { draft.sensitivity = v; },
        ),
      );
      return;
    }

    if (activeTab === 'interface') {
      grid.append(
        stepper(
          'Motion',
          ['auto', 'reduce', 'full'] as const,
          draft.motion,
          v => (v === 'auto' ? 'Auto' : v === 'reduce' ? 'Reduced' : 'Full'),
          v => { draft.motion = v; },
        ),
        stepper(
          'Grid by default',
          [true, false] as const,
          draft.defaultGrid,
          v => (v ? 'On' : 'Off'),
          v => { draft.defaultGrid = v; },
        ),
      );
      return;
    }

    if (activeTab === 'gameplay') {
      grid.className = 'options-grid';
      grid.append(
        stepper(
          'Default color selection',
          ['palette', 'custom'] as const,
          draft.colorPicker,
          v => (v === 'palette' ? 'Color Palette' : 'Custom Picker'),
          v => { draft.colorPicker = v; },
        ),
        stepper(
          'Placement snap',
          ['grid', 'free'] as const,
          draft.snapMode,
          v => (v === 'grid' ? 'Grid snap' : 'Free move'),
          v => { draft.snapMode = v; },
        ),
      );
      return;
    }

    // Updates tab — modern game updater screen
    grid.className = 'options-updates';
    const hero = document.createElement('div');
    hero.className = 'upd-hero';

    const icon = document.createElement('div');
    icon.className = 'upd-emblem';

    const copy = document.createElement('div');
    copy.className = 'upd-copy';
    const heading = document.createElement('h3');
    const sub = document.createElement('p');
    const pills = document.createElement('div');
    pills.className = 'upd-pills';
    const curPill = document.createElement('span');
    curPill.className = 'upd-pill';
    curPill.textContent = `Current v${APP_VERSION}`;
    pills.append(curPill);

    const actions = document.createElement('div');
    actions.className = 'upd-actions';

    if (checkingUpdate) {
      icon.classList.add('is-spin');
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg>`;
      heading.textContent = 'Checking GitHub Releases…';
      sub.textContent = `Looking for the latest build of ${GITHUB_REPO}.`;
    } else if (updateResult?.status === 'update-available') {
      const { release } = updateResult;
      icon.classList.add('is-available');
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 19h14"/></svg>`;
      heading.textContent = `Update available · ${release.tag}`;
      sub.textContent = release.asset
        ? `${release.asset.name}${release.asset.size ? ` · ${formatBytes(release.asset.size)}` : ''}`
        : 'Ready to download from GitHub Releases.';
      const latestPill = document.createElement('span');
      latestPill.className = 'upd-pill upd-pill-new';
      latestPill.textContent = `New ${release.tag}`;
      pills.append(latestPill);

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.id = 'downloadUpdateBtn';
      dlBtn.className = 'upd-primary-btn';
      dlBtn.textContent = downloading ? 'Starting download…' : 'Download update';
      dlBtn.disabled = downloading;
      dlBtn.onclick = () => {
        playSfx('pop');
        downloading = true;
        renderFields();
        triggerReleaseDownload(release);
        window.setTimeout(() => {
          downloading = false;
          renderFields();
        }, 1800);
      };
      actions.append(dlBtn);
    } else if (updateResult?.status === 'up-to-date') {
      const { release } = updateResult;
      icon.classList.add('is-ok');
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>`;
      heading.textContent = 'You’re up to date';
      sub.textContent = `Latest GitHub release is ${release.tag}.`;
      const recheck = document.createElement('button');
      recheck.type = 'button';
      recheck.id = 'checkUpdatesBtn';
      recheck.className = 'upd-secondary-btn';
      recheck.textContent = 'Check again';
      recheck.onclick = () => { playSfx('click'); void runUpdateCheck(); };
      actions.append(recheck);
    } else if (updateResult?.status === 'no-releases') {
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/></svg>`;
      heading.textContent = 'No releases published yet';
      sub.textContent = 'Publish a GitHub Release with your build to enable one-click downloads.';
      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.id = 'checkUpdatesBtn';
      checkBtn.className = 'upd-secondary-btn';
      checkBtn.textContent = 'Check again';
      checkBtn.onclick = () => { playSfx('click'); void runUpdateCheck(); };
      actions.append(checkBtn);
    } else if (updateResult?.status === 'error') {
      icon.classList.add('is-warn');
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>`;
      heading.textContent = 'Couldn’t check for updates';
      sub.textContent = updateResult.message;
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.id = 'checkUpdatesBtn';
      retryBtn.className = 'upd-secondary-btn';
      retryBtn.textContent = 'Try again';
      retryBtn.onclick = () => { playSfx('click'); void runUpdateCheck(); };
      actions.append(retryBtn);
    } else {
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.8 1 6.4 2.6L21 8"/><path d="M21 3v5h-5"/></svg>`;
      heading.textContent = 'Check for updates';
      sub.textContent = 'Automatically fetches the latest release from GitHub.';
      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.id = 'checkUpdatesBtn';
      checkBtn.className = 'upd-primary-btn';
      checkBtn.textContent = 'Check for updates';
      checkBtn.onclick = () => { playSfx('click'); void runUpdateCheck(); };
      actions.append(checkBtn);
    }

    copy.append(heading, sub, pills);
    hero.append(icon, copy, actions);
    grid.append(hero);

    if (updateResult && (updateResult.status === 'update-available' || updateResult.status === 'up-to-date') && updateResult.release.notes) {
      const notesCard = document.createElement('div');
      notesCard.className = 'upd-notes';
      const notesHead = document.createElement('div');
      notesHead.className = 'upd-notes-head';
      const dateStr = updateResult.release.publishedAt
        ? new Date(updateResult.release.publishedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })
        : '';
      notesHead.innerHTML = `<strong>What’s new in ${updateResult.release.tag}</strong><span>${dateStr}</span>`;
      const notesBody = document.createElement('p');
      notesBody.textContent = updateResult.release.notes;
      notesCard.append(notesHead, notesBody);
      grid.append(notesCard);
    }

    const metaRow = document.createElement('div');
    metaRow.className = 'upd-meta-row';
    const repoTag = document.createElement('span');
    repoTag.textContent = `GitHub · ${GITHUB_REPO}`;
    const ghLink = document.createElement('a');
    ghLink.href = updateResult && 'release' in updateResult ? updateResult.release.htmlUrl : RELEASES_PAGE_URL;
    ghLink.target = '_blank';
    ghLink.rel = 'noopener noreferrer';
    ghLink.textContent = 'View releases ↗';
    metaRow.append(repoTag, ghLink);
    grid.append(metaRow);
  }

  function close() {
    backdrop.hidden = true;
  }

  function open() {
    draft = loadPreferences();
    draftMuted = isMuted();
    draftFullscreen = Boolean(document.fullscreenElement);
    backdrop.hidden = false;
    renderTabs();
    renderFields();
  }

  applyBtn.onclick = () => {
    savePreferences(draft);
    setMuted(draftMuted);
    // Sync all visible mute buttons with the updated state.
    for (const id of ['muteGallery', 'muteBuild']) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.textContent = draftMuted ? 'Muted' : 'Sound: On';
        btn.setAttribute('aria-pressed', String(draftMuted));
        btn.setAttribute('aria-label', draftMuted ? 'Unmute sound effects' : 'Mute sound effects');
      }
    }
    if (draftFullscreen && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (!draftFullscreen && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
    onApply?.(draft);
    playSfx('pop');
    close();
  };

  cancelBtn.onclick = close;
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  return {
    open,
    close,
    isOpen: () => !backdrop.hidden,
  };
}
