export const APP_VERSION = '0.2.0';
export const GITHUB_REPO = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || 'theyhatedxve/cozy.game.building';
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;

export interface ReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

export interface ReleaseInfo {
  version: string;
  tag: string;
  title: string;
  notes: string;
  publishedAt: string;
  htmlUrl: string;
  asset: ReleaseAsset | null;
  downloadUrl: string;
}

export type UpdateCheckResult =
  | { status: 'update-available'; release: ReleaseInfo }
  | { status: 'up-to-date'; release: ReleaseInfo }
  | { status: 'no-releases' }
  | { status: 'error'; message: string };

function normalizeVersion(tag: string): string {
  return tag.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function pickBestAsset(assets: readonly ReleaseAsset[]): ReleaseAsset | null {
  if (!assets.length) return null;
  const ua = navigator.userAgent.toLowerCase();
  const isAndroid = ua.includes('android');
  const isWindows = ua.includes('win');
  const isMac = ua.includes('mac');

  const matchExt = (exts: string[]) =>
    assets.find(a => exts.some(ext => a.name.toLowerCase().endsWith(ext))) ?? null;

  if (isAndroid) return matchExt(['.apk']) ?? assets[0];
  if (isWindows) return matchExt(['.exe', '.msi', '.zip']) ?? assets[0];
  if (isMac) return matchExt(['.dmg', '.pkg', '.zip']) ?? assets[0];
  return matchExt(['.apk', '.zip', '.tar.gz']) ?? assets[0];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function checkForGitHubUpdate(): Promise<UpdateCheckResult> {
  if (!navigator.onLine) {
    return { status: 'error', message: 'You are offline. Connect to the internet to check GitHub Releases.' };
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (res.status === 404) {
      return { status: 'no-releases' };
    }
    if (!res.ok) {
      return { status: 'error', message: `GitHub returned status ${res.status}. Please try again shortly.` };
    }
    const data = await res.json() as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      zipball_url?: string;
      assets?: ReleaseAsset[];
    };
    const tag = data.tag_name ?? '';
    const version = normalizeVersion(tag) || APP_VERSION;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const best = pickBestAsset(assets);
    const release: ReleaseInfo = {
      version,
      tag: tag || `v${version}`,
      title: (data.name || tag || `Release ${version}`).trim(),
      notes: (data.body || '').trim(),
      publishedAt: data.published_at ?? '',
      htmlUrl: data.html_url || RELEASES_PAGE_URL,
      asset: best,
      downloadUrl: best?.browser_download_url || data.zipball_url || data.html_url || RELEASES_PAGE_URL,
    };
    if (compareSemver(version, APP_VERSION) > 0) {
      return { status: 'update-available', release };
    }
    return { status: 'up-to-date', release };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Could not reach GitHub Releases.',
    };
  }
}

export function triggerReleaseDownload(release: ReleaseInfo): void {
  const link = document.createElement('a');
  link.href = release.downloadUrl;
  link.rel = 'noopener noreferrer';
  if (release.asset) link.download = release.asset.name;
  else link.target = '_blank';
  document.body.append(link);
  link.click();
  link.remove();
}
