import { playSfx } from './sound';

const ONBOARD_KEY = 'cozy-room:onboarded:v1';

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  spark: `<svg ${S}><path d="m12 3 2.2 6.2L20 11.5l-5.8 2.3L12 20l-2.2-6.2L4 11.5l5.8-2.3z"/></svg>`,
  floor: `<svg ${S}><path d="M12 3 21 8l-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/></svg>`,
  catalog: `<svg ${S}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>`,
  walk: `<svg ${S}><circle cx="12" cy="5" r="2"/><path d="m9 20 3-6 3 6M6 12l6-2 6 2M12 10v4"/></svg>`,
  sun: `<svg ${S}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2"/></svg>`,
  coop: `<svg ${S}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  account: `<svg ${S}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M16 11h6"/></svg>`,
};

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARD_KEY) === 'yes';
  } catch {
    return false;
  }
}

function markOnboarded() {
  try {
    localStorage.setItem(ONBOARD_KEY, 'yes');
  } catch {
    // ignore storage failures
  }
}

export function showOnboarding(onDone: (target: 'sign-up' | 'sign-in') => void) {
  const overlay = document.createElement('section');
  overlay.id = 'onboardingScreen';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Welcome onboarding');

  const card = document.createElement('div');
  card.className = 'ob-card';
  overlay.append(card);
  document.body.append(overlay);

  let step = 0;

  function finish(target: 'sign-up' | 'sign-in') {
    markOnboarded();
    playSfx('pop');
    overlay.classList.add('is-exiting');
    window.setTimeout(() => {
      overlay.remove();
      onDone(target);
    }, 340);
  }

  function render() {
    card.replaceChildren();
    card.dataset.step = String(step);

    const dots = document.createElement('div');
    dots.className = 'ob-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('span');
      if (i === step) d.className = 'is-active';
      dots.append(d);
    }

    const body = document.createElement('div');
    body.className = 'ob-body';

    if (step === 0) {
      body.innerHTML = `
        <div class="ob-badge">${ICONS.spark}<span>About the game</span></div>
        <h2 class="ob-title">Your cozy corner of the world</h2>
        <p class="ob-sub">Cozy Room Builder is a relaxing 3D space designer where you shape rooms, place handcrafted furniture, and step inside your creations.</p>
        <ul class="ob-list">
          <li><span class="ob-ic">${ICONS.floor}</span><div><strong>Shape any room</strong><small>Resize width &amp; depth, pick L/U/T presets, or draw your own floor.</small></div></li>
          <li><span class="ob-ic">${ICONS.sun}</span><div><strong>Living atmosphere</strong><small>Watch clouds drift across day, sunset &amp; night with cozy ambient sounds.</small></div></li>
          <li><span class="ob-ic">${ICONS.coop}</span><div><strong>Decorate together</strong><small>Walk inside in 1st or 3rd person and invite a friend in live Co-op.</small></div></li>
        </ul>
      `;
    } else if (step === 1) {
      body.innerHTML = `
        <div class="ob-badge">${ICONS.catalog}<span>Quick tutorial</span></div>
        <h2 class="ob-title">Build in 3 simple steps</h2>
        <p class="ob-sub">Everything is touch- and mouse-friendly—no complicated menus required.</p>
        <ul class="ob-list">
          <li><span class="ob-ic">${ICONS.floor}</span><div><strong>1. Tap the floor</strong><small>Click empty floor anytime to change floor type, color, size, or shape.</small></div></li>
          <li><span class="ob-ic">${ICONS.catalog}</span><div><strong>2. Place &amp; customize</strong><small>Open the left Catalog, search items, then tap any piece to move, resize, rotate, or lock.</small></div></li>
          <li><span class="ob-ic">${ICONS.walk}</span><div><strong>3. Walk &amp; edit in POV</strong><small>Enter Walk Mode to explore in 1st/3rd person—and tap <em>Edit items</em> right from eye level.</small></div></li>
        </ul>
      `;
    } else {
      body.innerHTML = `
        <div class="ob-badge">${ICONS.account}<span>Step 3 of 3</span></div>
        <h2 class="ob-title">Create your cozy account</h2>
        <p class="ob-sub">Save your rooms safely on your device, customize your character, and unlock live Co-op sessions with friends.</p>
        <div class="ob-final-actions">
          <button type="button" id="obCreateAccount" class="ob-primary">Create an account <span aria-hidden="true">→</span></button>
          <button type="button" id="obSignIn" class="ob-ghost">I already have an account · Sign in</button>
        </div>
      `;
    }

    const footer = document.createElement('footer');
    footer.className = 'ob-footer';

    if (step < 2) {
      const leftBtn = document.createElement('button');
      leftBtn.type = 'button';
      leftBtn.className = 'ob-ghost';
      leftBtn.textContent = step === 0 ? 'Skip' : 'Back';
      leftBtn.onclick = () => {
        playSfx('click');
        if (step === 0) finish('sign-in');
        else { step--; render(); }
      };

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'ob-primary';
      nextBtn.innerHTML = 'Next <span aria-hidden="true">→</span>';
      nextBtn.onclick = () => {
        playSfx('click');
        step++;
        render();
      };

      footer.append(leftBtn, dots, nextBtn);
    } else {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'ob-ghost';
      backBtn.textContent = 'Back';
      backBtn.onclick = () => {
        playSfx('click');
        step--;
        render();
      };
      const spacer = document.createElement('span');
      spacer.style.width = '56px';
      footer.append(backBtn, dots, spacer);
    }

    card.append(body, footer);

    const createBtn = card.querySelector<HTMLButtonElement>('#obCreateAccount');
    if (createBtn) createBtn.onclick = () => finish('sign-up');
    const signInBtn = card.querySelector<HTMLButtonElement>('#obSignIn');
    if (signInBtn) signInBtn.onclick = () => finish('sign-in');
  }

  render();
}
