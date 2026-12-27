import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
const marker = 'cozy-room:account:' + url;
const sessionKey = 'cozy-room:session:' + url;
let client: ReturnType<typeof createClient> | undefined;

function getClient() {
  client ??= createClient(url, key, {
    auth: { detectSessionInUrl: false, storageKey: sessionKey },
  });
  return client;
}

// The marker selects local saves only. Online operations require the SDK session.
export function account() {
  return configured ? localStorage.getItem(marker) : null;
}

export async function authenticate(email: string, password: string, signup: boolean) {
  if (!configured) throw new Error('Supabase is not configured for this build.');
  if (!navigator.onLine) throw new Error('Connect to the internet to sign in.');

  const auth = getClient().auth;
  const credentials = { email: email.trim(), password };
  const { data, error } = signup
    ? await auth.signUp(credentials)
    : await auth.signInWithPassword(credentials);
  if (error) throw error;
  if (!data.session) return false;
  localStorage.setItem(marker, data.session.user.id);
  return true;
}

export async function signOut() {
  localStorage.removeItem(marker);
  try {
    if (navigator.onLine) {
      const { error } = await getClient().auth.signOut({ scope: 'local' });
      return !error;
    }
    return false;
  } finally {
    await client?.auth.stopAutoRefresh();
    localStorage.removeItem(sessionKey);
    client = undefined;
  }
}
