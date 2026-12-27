import { account, authenticate, configured, signOut } from '../supabase/auth';

const signInScreen = document.querySelector<HTMLElement>('#signInScreen')!;
const signUpScreen = document.querySelector<HTMLElement>('#signUpScreen')!;
const signInNote = document.querySelector<HTMLElement>('#authNote')!;
const signUpNote = document.querySelector<HTMLElement>('#signUpNote')!;
const signInEmail = document.querySelector<HTMLInputElement>('#email')!;
const signUpEmail = document.querySelector<HTMLInputElement>('#signUpEmail')!;
const welcomePanel = document.querySelector<HTMLElement>('#welcome')!;
const logout = document.querySelector<HTMLButtonElement>('#logout')!;

function showAuthScreen(focusHeading: boolean) {
  const signup = configured && location.hash === '#sign-up';
  signInScreen.hidden = signup;
  signUpScreen.hidden = !signup;
  if (signup && !signUpEmail.value) signUpEmail.value = signInEmail.value;
  welcomePanel.scrollTop = 0;
  if (focusHeading && !welcomePanel.hidden) {
    (signup ? signUpScreen : signInScreen).querySelector('h1')!.focus({ preventScroll: true });
  }
}

function showMessage(note: HTMLElement, message: string, error = false) {
  note.toggleAttribute('data-error', error);
  note.textContent = message;
}

export function welcome(enter: (owner: string) => void) {
  const signInForm = signInScreen.querySelector('form')!;
  const signUpForm = signUpScreen.querySelector('form')!;
  showAuthScreen(false);
  if (!configured) {
    signInForm.hidden = true;
    signInScreen.querySelector('footer')!.hidden = true;
    showMessage(signInNote, 'This build needs Supabase configuration. See the setup guide.', true);
    return;
  }

  let pending = false;
  window.addEventListener('hashchange', () => showAuthScreen(true));

  function bindForm(form: HTMLFormElement, note: HTMLElement, signup: boolean) {
    form.onsubmit = async event => {
      event.preventDefault();
      if (pending) return;
      pending = true;
      const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
      const password = form.elements.namedItem('password') as HTMLInputElement;
      const submit = form.querySelector<HTMLButtonElement>('button')!;
      submit.disabled = true;
      form.setAttribute('aria-busy', 'true');
      showMessage(note, signup ? 'Creating your account…' : 'Signing in…');

      try {
        if (await authenticate(email, password.value, signup)) {
          form.reset();
          if (location.hash === '#sign-up' || location.hash === '#sign-in') {
            history.replaceState(null, '', location.pathname + location.search);
          }
          enter(account()!);
        } else {
          form.reset();
          signInEmail.value = email;
          history.replaceState(null, '', '#sign-in');
          showAuthScreen(true);
          showMessage(signInNote, 'Check your email for a confirmation link, then sign in here.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not connect. Try again.';
        showMessage(note, message, true);
      } finally {
        submit.disabled = false;
        form.removeAttribute('aria-busy');
        pending = false;
      }
    };
  }

  bindForm(signInForm, signInNote, false);
  bindForm(signUpForm, signUpNote, true);

  logout.onclick = async () => {
    document.querySelector('main')!.inert = true;
    try {
      if (!await signOut()) sessionStorage.setItem('logout-local', 'yes');
    } finally {
      location.reload();
    }
  };
  if (sessionStorage.getItem('logout-local')) {
    sessionStorage.removeItem('logout-local');
    showMessage(signInNote, 'Signed out on this device. Server sign-out could not be confirmed.');
  } else if (!navigator.onLine) {
    showMessage(signInNote, 'Connect to the internet for your first sign-in.');
  }
}
