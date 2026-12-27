import { account, authenticate, configured, signOut } from '../supabase/auth';

const form = document.querySelector<HTMLFormElement>('#auth')!;
const note = document.querySelector('#authNote')!;
const email = document.querySelector<HTMLInputElement>('#email')!;
const password = document.querySelector<HTMLInputElement>('#password')!;
const submit = document.querySelector<HTMLButtonElement>('#submitAuth')!;
const toggle = document.querySelector<HTMLButtonElement>('#switchAuth')!;
const logout = document.querySelector<HTMLButtonElement>('#logout')!;

export function welcome(enter: (owner: string) => void) {
  if (!configured) {
    form.hidden = true;
    note.textContent = 'This build needs Supabase configuration. See the setup guide.';
    return;
  }

  let signup = false;
  function mode(create: boolean) {
    signup = create;
    submit.textContent = signup ? 'Create account' : 'Sign in';
    toggle.textContent = signup ? 'Back to sign in' : 'Create account';
    password.autocomplete = signup ? 'new-password' : 'current-password';
    note.textContent = 'Connect for your first sign-in. Your rooms work offline after that.';
  }
  toggle.onclick = () => mode(!signup);
  form.onsubmit = async event => {
    event.preventDefault();
    form.inert = true;
    note.textContent = 'Connecting…';
    try {
      if (await authenticate(email.value, password.value, signup)) {
        form.reset();
        enter(account()!);
      } else {
        mode(false);
        password.value = '';
        note.textContent = 'Check your email for a confirmation link, then sign in here.';
      }
    } catch (error) {
      note.textContent = error instanceof Error ? error.message : 'Could not connect. Try again.';
    } finally {
      form.inert = false;
    }
  };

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
    note.textContent = 'Signed out on this device. Server sign-out could not be confirmed.';
  }
}
