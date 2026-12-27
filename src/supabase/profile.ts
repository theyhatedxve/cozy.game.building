import { loadCharacterRecord, saveCharacter } from '../local/player';
import { validAppearance, type CharacterAppearance } from '../state/character';
import { accountLabel, configured, getSupabase, requireOnlineSession } from './auth';

const CURSOR_COLORS = ['#285844', '#ce6542', '#5b6e82', '#9e5463', '#d9a441'];

export function pickCursorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

export async function syncProfile(owner: string): Promise<CharacterAppearance> {
  const local = await loadCharacterRecord(owner);
  if (!configured || !navigator.onLine) return local.appearance;

  try {
    await requireOnlineSession();
    const supabase = getSupabase();
    if (local.pendingSync || !local.updatedAt) {
      const { error } = await supabase.rpc('save_profile', {
        p_display_name: accountLabel(),
        p_cursor_color: pickCursorColor(owner),
        p_appearance: local.appearance,
        p_expected_updated_at: null,
      } as never);
      if (!error) await saveCharacter(owner, local.appearance, true);
      return local.appearance;
    }

    const { data } = await supabase
      .from('profiles')
      .select('appearance')
      .eq('id', owner)
      .maybeSingle();
    const remote = (data as { appearance?: unknown } | null)?.appearance;
    if (remote && validAppearance(remote)) {
      await saveCharacter(owner, remote, true);
      return remote;
    }
  } catch {
    // Offline or unreachable backend keeps the local character profile intact.
  }
  return local.appearance;
}
