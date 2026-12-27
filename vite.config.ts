import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (url || key) {
    if (!url || !key || new URL(url).protocol !== 'https:') {
      throw new Error('Set the HTTPS Supabase project URL and public client key together.');
    }
    if (!key.startsWith('sb_publishable_')) {
      const payload = key.split('.')[1] || '';
      if (JSON.parse(Buffer.from(payload, 'base64url').toString() || '{}').role !== 'anon') {
        throw new Error('Use only a publishable or anon key.');
      }
    }
  }
  return {};
});
