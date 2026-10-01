/**
 * GitHub release helpers for the About section.
 *
 * Single place that knows the repository identity, the "latest release"
 * endpoint, and how to compare semantic versions. Used by both
 * "Check for updates" (About page) and "What's new" (changelog page).
 */

export const REPO_OWNER = 'Shimizu019';
export const REPO_NAME = 'cova-vault';
export const RELEASES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

export interface ReleaseInfo {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string;
}

export function parseRelease(payload: Record<string, unknown>): ReleaseInfo {
  return {
    tagName: typeof payload.tag_name === 'string' ? payload.tag_name : '',
    name:
      typeof payload.name === 'string' && payload.name
        ? payload.name
        : typeof payload.tag_name === 'string'
          ? payload.tag_name
          : 'Latest release',
    body: typeof payload.body === 'string' ? payload.body : '',
    htmlUrl: typeof payload.html_url === 'string' ? payload.html_url : RELEASES_PAGE,
    publishedAt: typeof payload.published_at === 'string' ? payload.published_at : '',
  };
}

export function normalizeVersion(v: string): string {
  return v.replace(/^[vV]/, '').trim();
}

function toParts(v: string): number[] {
  return normalizeVersion(v)
    .split(/[.+-]/)
    .map((n) => parseInt(n, 10))
    .map((n) => (Number.isNaN(n) ? 0 : n));
}

/** -1 if a < b, 0 if equal, 1 if a > b. Non-numeric segments count as 0. */
export function compareVersions(a: string, b: string): number {
  const x = toParts(a);
  const y = toParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

export async function fetchLatestRelease(timeoutMs = 12000): Promise<ReleaseInfo> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`);
    const payload = (await res.json()) as Record<string, unknown>;
    return parseRelease(payload);
  } finally {
    window.clearTimeout(timer);
  }
}
