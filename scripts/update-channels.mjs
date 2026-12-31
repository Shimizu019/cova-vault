// Run with node --experimental-strip-types scripts/update-channels.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compareVersions, fetchLatestRelease, isReleaseBuild, selectLatestRelease,
} from '../src/lib/about/releases.ts';

function resolveAndroidVersion(name) {
  const script = fileURLToPath(new URL('./android-version.mjs', import.meta.url));
  return spawnSync(process.execPath, [script, '--name', name], { encoding: 'utf8' });
}

test('Android codes increase in update order across beta, stable and version boundaries', () => {
  const versions = [
    '0.2.3-beta', '0.2.3-beta.1', '0.2.3-beta.2', '0.2.3-beta.11',
    '0.2.3-beta.998', '0.2.3', '0.2.4-beta', '0.2.99', '0.3.0-beta',
    '0.99.99', '1.0.0-beta', '99.99.99',
  ];
  let previousCode = 0;
  for (const [i, version] of versions.entries()) {
    const result = resolveAndroidVersion(version);
    assert.equal(result.status, 0, result.stderr);
    const [name, code] = result.stdout.trim().split(/\r?\n/);
    assert.equal(name, 'versionName=' + version);
    assert.match(code, /^versionCode=\d+$/);
    const currentCode = Number(code.split('=')[1]);
    if (i) assert.ok(compareVersions(versions[i - 1], version) < 0);
    assert.ok(currentCode > previousCode && currentCode <= 2_100_000_000, version);
    previousCode = currentCode;
  }
});

test('Android rejects alternate spellings and beta numbers that collide or overflow', () => {
  for (const name of ['0.02.3', '0.2.3-beta.0', '0.2.3-beta.01', '0.2.3-beta.999',
    '0.2.3-beta.1000', '0.2.3-beta.1.1', '0.2.3-alpha', '100.0.0']) {
    const result = resolveAndroidVersion(name);
    assert.equal(result.status, 1, name);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Unsupported version/);
  }
});

function release(tag, overrides = {}) {
  const beta = tag.includes('-beta');
  const name = `app-${beta ? 'CovaBeta' : 'CovaVault'}-${tag}.apk`;
  return {
    tag_name: tag, draft: false, prerelease: beta,
    assets: [{ name, state: 'uploaded', size: 1024 }],
    ...overrides,
  };
}

test('Capacitor identity and the web update channel use the same build inputs', async () => {
  const env = process.env;
  try {
    const cases = [
      [{}, 'beta', undefined],
      [{ GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main' }, 'beta', undefined],
      [{ COVA_VERSION_NAME: '1.2.3' }, 'stable', '1.2.3'],
      [{ COVA_VERSION_NAME: '1.2.3-beta.2' }, 'beta', '1.2.3-beta.2'],
      [{ COVA_RELEASE_TAG: 'v1.2.3' }, 'stable', '1.2.3'],
      [{ COVA_RELEASE_TAG: 'v1.2.3-beta' }, 'beta', '1.2.3-beta'],
      [{ GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.2.3' }, 'stable', '1.2.3'],
    ];
    for (const [index, [inputs, channel, version]] of cases.entries()) {
      process.env = { ...env };
      for (const key of ['COVA_VERSION_NAME', 'COVA_RELEASE_TAG', 'GITHUB_REF_NAME', 'GITHUB_REF_TYPE']) {
        delete process.env[key];
      }
      Object.assign(process.env, inputs);
      const build = await import(`../capacitor.config.ts?case=${index}`);
      assert.equal(build.releaseChannel, channel);
      assert.equal(build.releaseVersion, version);
      assert.equal(build.default.appId, channel === 'beta' ? 'com.cova.vault.beta' : 'com.cova.vault');
      assert.equal(isReleaseBuild({ tag: version ? 'v' + version : 'local', version: version ?? '0.1.1', channel }), !!version);
    }
  } finally {
    process.env = env;
  }
});

test('mixed releases stay on their own channel, even when stable has a higher version', () => {
  const mixed = [
    release('v0.3.0-beta.11', { html_url: 'https://example.org/' }),
    release('v1.0.0'), release('v0.3.0-beta.2'), release('v0.3.0-beta'), release('v0.9.9'),
  ];
  const beta = selectLatestRelease(mixed, 'beta');
  assert.equal(beta.tagName, 'v0.3.0-beta.11');
  assert.equal(beta.htmlUrl, 'https://github.com/Shimizu019/cova-vault/releases/tag/v0.3.0-beta.11');
  assert.equal(selectLatestRelease(mixed, 'stable').tagName, 'v1.0.0');
  assert.equal(selectLatestRelease([release('v1.0.0-beta.1'), release('v0.2.0')], 'stable').tagName, 'v0.2.0');
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.ok(compareVersions('v0.3.0-beta.2', '0.3.0-beta.11') < 0);
  assert.ok(compareVersions('v0.3.0-beta.1', '0.3.0-beta') > 0);
});

test('unrelated, legacy, incomplete and mismatched releases cannot become updates', () => {
  const legacy = release('v0.2.2-beta', {
    assets: [{ name: 'app-CovaVault-v0.2.2-beta.apk', state: 'uploaded', size: 1024 }],
  });
  const invalid = [
    null, {}, legacy, { ...legacy, prerelease: false }, release('v1.2.3-rc.1'),
    release('v2.0.0-beta', { prerelease: false }), release('v2.0.0', { prerelease: true }),
    release('v1.0.0/other'), release('v1.2.3', { assets: release('v1.2.2').assets }),
  ];
  for (const tag of ['v2.0.0', 'v2.0.0-beta']) {
    const [apk] = release(tag).assets;
    invalid.push(
      release(tag, { draft: true }), release(tag, { assets: [] }),
      release(tag, { assets: [{ ...apk, size: 0 }] }),
      release(tag, { assets: [{ ...apk, state: 'starter' }] }),
    );
  }
  assert.equal(selectLatestRelease([...invalid, release('v3.0.0')], 'beta'), null);
  assert.equal(selectLatestRelease([...invalid, release('v3.0.0-beta')], 'stable'), null);
  assert.throws(() => selectLatestRelease({}, 'stable'), /Invalid release list/);
});

test('pagination stays on GitHub and checks the entire feed', async (t) => {
  let page = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    page++;
    assert.equal(url, `https://api.github.com/repos/Shimizu019/cova-vault/releases?per_page=100&page=${page}`);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    if (page === 1) {
      return Response.json([release('v2.0.0')], { headers: { Link: '<https://example.org/>; rel="next"' } });
    }
    return Response.json([release('v1.1.0-beta')]);
  });
  assert.equal((await fetchLatestRelease('beta')).tagName, 'v1.1.0-beta');
  assert.equal(page, 2);
});

test('an empty channel, GitHub errors and timeouts produce different outcomes', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  assert.equal(await fetchLatestRelease('beta'), null);
  mock.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(fetchLatestRelease('stable'), /403/);
  mock.mock.mockImplementation((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  await assert.rejects(fetchLatestRelease('beta', 10), { name: 'AbortError' });
});
