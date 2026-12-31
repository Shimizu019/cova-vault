#!/usr/bin/env node
/**
 * Cova Vault — canonical Android version resolver.
 *
 * WHY THIS EXISTS
 * ---------------
 * Each app keeps its own application ID and signing certificate. Increase
 * versionCode for every distributed build of that app.
 *
 * Each numeric version has 1,000 codes. The unnumbered beta comes first,
 * then beta.1 through beta.998, then stable. The next patch starts a new
 * block, so the tag order matches the in-app update checker.
 *
 * USAGE
 * -----
 *   node scripts/android-version.mjs --name 0.2.3-beta.1
 *     versionName=0.2.3-beta.1
 *     versionCode=203001
 *
 *   node scripts/android-version.mjs --name 0.2.3-beta --format json
 *   node scripts/android-version.mjs --self-test
 *
 * The default `keyvalue` output is written straight into $GITHUB_OUTPUT.
 */

import process from 'node:process';

const NAME_PATTERN = /^(0|[1-9]\d?)\.(0|[1-9]\d?)\.(0|[1-9]\d?)(-beta(?:\.([1-9]\d{0,2}))?)?$/;
const CODES_PER_VERSION = 1000;
const STABLE_OFFSET = CODES_PER_VERSION - 1;
const MAX_VERSION_CODE = 2_100_000_000;

const USAGE = [
  'Usage:',
  '  node scripts/android-version.mjs --name <version> [--code <int>] [--format keyvalue|json]',
  '',
  'Examples:',
  '  node scripts/android-version.mjs --name 0.2.3-beta.1',
  '    versionName=0.2.3-beta.1',
  '    versionCode=203001',
].join('\n');

/** @returns {{major:number,minor:number,patch:number,offset:number}|null} */
export function parseVersionName(name) {
  const match = NAME_PATTERN.exec(String(name ?? '').trim());
  if (!match) return null;
  const [, major, minor, patch, beta, number] = match;
  const offset = beta ? Number(number ?? 0) : STABLE_OFFSET;
  if (beta && offset >= STABLE_OFFSET) return null;
  return { major: Number(major), minor: Number(minor), patch: Number(patch), offset };
}

/**
 * Deterministic, monotonic versionCode for a release version name.
 * Returns null when the name is not a supported semantic version.
 */
export function versionCodeFromName(name) {
  const parts = parseVersionName(name);
  if (!parts) return null;
  const { major, minor, patch, offset } = parts;
  const code = (major * 10000 + minor * 100 + patch) * CODES_PER_VERSION + offset;
  return code > 0 ? code : null;
}

function fail(message) {
  console.error(`[android-version] ${message}`);
  console.error(USAGE);
  process.exit(1);
}

function parseArgs(argv) {
  const args = { name: null, code: null, format: 'keyvalue', selfTest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    switch (token) {
      case '--name':
        args.name = argv[++i] ?? null;
        break;
      case '--code':
        args.code = argv[++i] ?? null;
        break;
      case '--format':
        args.format = argv[++i] ?? 'keyvalue';
        break;
      case '--self-test':
        args.selfTest = true;
        break;
      case '--help':
      case '-h':
        console.log(USAGE);
        process.exit(0);
        break;
      default:
        fail(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function selfTest() {
  const cases = [
    ['0.2.3-beta', 203000],
    ['0.2.3-beta.1', 203001],
    ['0.2.3-beta.2', 203002],
    ['0.2.3-beta.998', 203998],
    ['0.2.3', 203999],
    ['0.2.4-beta', 204000],
    ['0.99.99', 9999999],
    ['1.0.0-beta', 10000000],
    ['99.99.99', 999999999],
  ];

  let failed = 0;
  let previous = -1;
  for (const [name, expected] of cases) {
    const actual = versionCodeFromName(name);
    if (actual !== expected) {
      console.error(`[android-version] self-test FAIL: ${name} -> ${actual} (expected ${expected})`);
      failed += 1;
    }
    if (typeof actual === 'number' && actual <= previous) {
      console.error(`[android-version] self-test FAIL: ${name} is not greater than the previous version`);
      failed += 1;
    }
    if (typeof actual === 'number') previous = actual;
  }

  for (const invalid of ['', 'v0.1.9', '1.2', 'abc', '0.1.9.4', '1.200.0', '1.0.0-beta.0', '1.0.0-beta.999']) {
    if (versionCodeFromName(invalid) !== null) {
      console.error(`[android-version] self-test FAIL: "${invalid}" should be rejected`);
      failed += 1;
    }
  }

  if (failed > 0) {
    console.error(`[android-version] self-test finished with ${failed} failure(s).`);
    process.exit(1);
  }
  console.log('[android-version] self-test passed.');
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.selfTest) {
    selfTest();
    return;
  }

  if (!args.name) fail('--name is required (for example: --name 0.1.9-beta)');

  const versionName = args.name.trim();
  const derived = versionCodeFromName(versionName);
  if (derived === null) {
    fail(`Unsupported version "${versionName}". Use MAJOR.MINOR.PATCH (each 0-99), optionally followed by -beta or -beta.1 through -beta.${STABLE_OFFSET - 1}. Omit leading zeros.`);
  }

  let versionCode = derived;
  if (args.code !== null) {
    const explicit = String(args.code).trim();
    if (!/^\d+$/.test(explicit)) fail(`--code must be a positive integer, got "${explicit}".`);
    versionCode = Number(explicit);
  }
  if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > MAX_VERSION_CODE) {
    fail(`versionCode must be an integer from 1 to ${MAX_VERSION_CODE}, got "${versionCode}".`);
  }

  if (args.format === 'json') {
    console.log(JSON.stringify({ versionName, versionCode }));
    return;
  }
  if (args.format !== 'keyvalue') {
    fail(`Unsupported --format "${args.format}" (expected keyvalue or json).`);
  }

  console.log(`versionName=${versionName}`);
  console.log(`versionCode=${versionCode}`);
}

main();
