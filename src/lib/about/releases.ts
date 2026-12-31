/**
 * GitHub release helpers for the About section.
 *
 * Single place that knows the repository identity, the releases
 * endpoint, and how to compare semantic versions. Used by both
 * "Check for updates" (About page) and "What's new" (changelog page).
 */
import type { BuildInfo } from '../buildInfo';

type ReleaseChannel = BuildInfo['channel'];

export const REPO_OWNER = 'Shimizu019';
export const REPO_NAME = 'cova-vault';
const RELEASES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=100`;
const RELEASES_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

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

function channelOfTag(tag: string): ReleaseChannel | null {
  if (!tag.startsWith('v') || !VERSION.test(tag.slice(1))) return null;
  return tag.includes('-beta') ? 'beta' : 'stable';
}

export function isReleaseBuild(build: Pick<BuildInfo, 'tag' | 'version' | 'channel'>): boolean {
  return build.tag === `v${build.version}` && channelOfTag(build.tag) === build.channel;
}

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasChannelApk(assets: unknown, tag: string, channel: ReleaseChannel): boolean {
  // Older -beta releases shipped the stable package. Only the verified, separate
  // com.cova.vault.beta build is published under the CovaBeta filename.
  const product = channel === 'beta' ? 'CovaBeta' : 'CovaVault';
  const filename = `app-${product}-${tag}.apk`;
  return Array.isArray(assets) && assets.some((asset: unknown) =>
    isRecord(asset) && asset.name === filename && asset.state === 'uploaded'
    && typeof asset.size === 'number' && asset.size > 0,
  );
}

export function selectLatestRelease(payload: unknown, channel: ReleaseChannel): ReleaseInfo | null {
  if (!Array.isArray(payload)) throw new Error('Invalid release list');
  let latest: ReleaseInfo | null = null;
  for (const item of payload) {
    if (!isRecord(item) || item.draft !== false) continue;
    const tag = item.tag_name;
    if (typeof tag !== 'string' || channelOfTag(tag) !== channel) continue;
    if (item.prerelease !== (channel === 'beta')) continue;
    if (!hasChannelApk(item.assets, tag, channel)) continue;
    if (!latest || compareVersions(tag, latest.tagName) > 0) latest = parseRelease(item);
  }
  return latest;
}

export async function fetchLatestRelease(channel: ReleaseChannel, timeoutMs = 12000): Promise<ReleaseInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let latest: ReleaseInfo | null = null;
    // One channel can fill an entire page. Keep every request on our repository.
    for (let page = 1; ; page++) {
      const res = await fetch(`${RELEASES_API}&page=${page}`, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`GitHub API responded with ${res.status}`);
      const candidate = selectLatestRelease(await res.json(), channel);
      if (candidate && (!latest || compareVersions(candidate.tagName, latest.tagName) > 0)) latest = candidate;
      if (!res.headers.get('link')?.includes('rel="next"')) return latest;
    }
  } finally {
    clearTimeout(timer);
  }
}
