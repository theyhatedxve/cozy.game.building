import { createClient, type Session } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
const marker = 'cozy-room:account:' + url;
const sessionKey = 'cozy-room:session:' + url;
const emailMarker = 'cozy-room:email:' + url;
let client: ReturnType<typeof createClient> | undefined;

export function getSupabase() {
  if (!configured) throw new Error('Supabase is not configured for this build.');
  client ??= createClient(url, key, {
    auth: { detectSessionInUrl: false, storageKey: sessionKey },
  });
  return client;
}

// The marker selects local saves only. Online operations require a valid SDK session.
export function account() {
  return configured ? localStorage.getItem(marker) : null;
}

export function accountLabel(): string {
  const email = configured ? localStorage.getItem(emailMarker) : null;
  if (email && email.includes('@')) return email.split('@')[0].slice(0, 24);
  const id = account();
  return id ? 'Player ' + id.slice(0, 4) : 'Player';
}

export async function requireOnlineSession(): Promise<Session> {
  if (!configured) throw new Error('Supabase is not configured for this build.');
  if (!navigator.onLine) throw new Error('Connect to the internet for live co-op.');
  const auth = getSupabase().auth;
  const { data } = await auth.getSession();
  if (data.session) {
    const expiresAt = (data.session.expires_at ?? 0) * 1000;
    if (!expiresAt || expiresAt > Date.now() + 15_000) return data.session;
  }
  const refreshed = await auth.refreshSession();
  if (refreshed.error || !refreshed.data.session) {
    throw new Error('Your online login expired. Sign in online again to share rooms.');
  }
  return refreshed.data.session;
}

export async function authenticate(email: string, password: string, signup: boolean) {
  if (!configured) throw new Error('Supabase is not configured for this build.');
  if (!navigator.onLine) throw new Error('Connect to the internet to sign in.');

  const auth = getSupabase().auth;
  const credentials = { email: email.trim(), password };
  const { data, error } = signup
    ? await auth.signUp(credentials)
    : await auth.signInWithPassword(credentials);
  if (error) throw error;
  if (!data.session) return false;
  localStorage.setItem(marker, data.session.user.id);
  localStorage.setItem(emailMarker, credentials.email);
  return true;
}

export async function signOut() {
  localStorage.removeItem(marker);
  localStorage.removeItem(emailMarker);
  try {
    if (navigator.onLine) {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' });
      return !error;
    }
    return false;
  } finally {
    await client?.auth.stopAutoRefresh();
    localStorage.removeItem(sessionKey);
    client = undefined;
  }
}
