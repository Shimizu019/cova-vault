/**
 * GitHub release helpers for the About section.
 *
 * Single place that knows the repository identity, the releases
 * endpoint, and how to compare semantic versions. Used by both
 * "Check for updates" (About page) and "What's new" (changelog page).
 */

export const REPO_OWNER = 'Shimizu019';
export const REPO_NAME = 'cova-vault';
const RELEASES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=100`;
export const RELEASES_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

export interface ReleaseInfo {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string;
}

export function parseRelease(payload: Record<string, unknown>): ReleaseInfo {
  const tagName = typeof payload.tag_name === 'string' ? payload.tag_name : '';
  return {
    tagName,
    name: typeof payload.name === 'string' && payload.name ? payload.name : tagName,
    body: typeof payload.body === 'string' ? payload.body : '',
    htmlUrl: `${RELEASES_PAGE}/tag/${encodeURIComponent(tagName)}`,
    publishedAt: typeof payload.published_at === 'string' ? payload.published_at : '',
  };
}

export function normalizeVersion(v: string): string {
  return v.replace(/^[vV]/, '').trim();
}

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-beta(?:\.(\d+))?)?$/;

function toParts(v: string): number[] {
  const version = normalizeVersion(v);
  const match = VERSION.exec(version);
  if (!match) throw new Error('Unsupported release version');
  // Stable follows all beta builds of the same numeric version.
  return [
    Number(match[1]), Number(match[2]), Number(match[3]),
    version.includes('-beta') ? 0 : 1, Number(match[4] ?? 0),
  ];
}

/** Compare the stable and beta tags supported by Cova. */
export function compareVersions(a: string, b: string): number {
  const x = toParts(a);
  const y = toParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

export function selectLatestRelease(payload: unknown, includeBeta: boolean): ReleaseInfo {
  let latest: ReleaseInfo | undefined;
  if (!Array.isArray(payload)) throw new Error('Invalid release list');
  for (const item of payload) {
    if (!item || typeof item !== 'object' || item.draft !== false) continue;
    const tag = item.tag_name;
    if (typeof tag !== 'string' || !VERSION.test(normalizeVersion(tag))) continue;
    // Some older beta tags were published without GitHub's prerelease flag.
    if (typeof item.prerelease !== 'boolean') continue;
    if (!includeBeta && (item.prerelease || tag.includes('-beta'))) continue;
    if (item.prerelease && !tag.includes('-beta')) continue;
    if (!latest || compareVersions(tag, latest.tagName) > 0) latest = parseRelease(item);
  }
  if (!latest) throw new Error('No supported release found');
  return latest;
}

export async function fetchLatestRelease(installedVersion: string, timeoutMs = 12000): Promise<ReleaseInfo> {
  const includeBeta = installedVersion.includes('-beta');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`);
    return selectLatestRelease(await res.json(), includeBeta);
  } finally {
    window.clearTimeout(timer);
  }
}
