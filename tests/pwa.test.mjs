import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildPwa, DEV_PWA_BASE, DEV_ROOT_PWA_BASE, makeIcon, PWA_BASE, serviceWorkerSource } from '../scripts/build-pwa.mjs';
import { LEGACY_DEVELOPMENT_CACHE_PREFIX, LEGACY_DEVELOPMENT_SCOPE, removeLegacyDevelopmentScope } from '../scripts/legacy-dev-scope-migration.mjs';

test('manifest is scoped to GitHub Pages and has all Android icon purposes', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.id, PWA_BASE);
  assert.equal(manifest.start_url, PWA_BASE);
  assert.equal(manifest.scope, PWA_BASE);
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(new Set(manifest.icons.map(icon => icon.purpose)), new Set(['any', 'maskable']));
  assert.deepEqual(manifest.icons.map(({ src, sizes, purpose }) => [src, sizes, purpose]), [
    ['icons/icon-192.png', '192x192', 'any'],
    ['icons/icon-512.png', '512x512', 'any'],
    ['icons/icon-maskable-512.png', '512x512', 'maskable'],
  ]);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="%BASE_URL%icons\/icon-180\.png"/);
});

test('PWA registration is explicitly disabled in the itch.io build mode', () => {
  const registration = readFileSync(new URL('../src/pwa/register.ts', import.meta.url), 'utf8');
  assert.match(registration, /import\.meta\.env\.MODE === 'itch'\) return/);
});

test('provided PWA icon PNGs have the requested dimensions', () => {
  for (const [name, size] of [
    ['icon-180.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['icon-maskable-512.png', 512],
  ]) {
    const icon = readFileSync(new URL(`../public/icons/${name}`, import.meta.url));
    assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name} PNG signature`);
    assert.equal(icon.readUInt32BE(16), size, `${name} width`);
    assert.equal(icon.readUInt32BE(20), size, `${name} height`);
  }
});

test('generated icons are valid RGBA PNGs with correct dimensions', () => {
  for (const size of [180, 192, 512]) {
    const icon = makeIcon(size);
    assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(icon.readUInt32BE(16), size);
    assert.equal(icon.readUInt32BE(20), size);
    assert.equal(icon[25], 6);
  }
  assert.notDeepEqual(makeIcon(512, true), makeIcon(512, false));
});

test('offline shell uses a content-versioned cache and never caches Worker traffic', () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'heibon-pwa-'));
  try {
    mkdirSync(path.join(tmp, 'assets'));
    writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><title>app</title>');
    writeFileSync(path.join(tmp, 'manifest.webmanifest'), readFileSync(new URL('../public/manifest.webmanifest', import.meta.url)));
    writeFileSync(path.join(tmp, 'assets', 'app-abc.js'), 'console.log(1)');
    writeFileSync(path.join(tmp, 'assets', 'app-def.css'), 'body{}');

    const first = buildPwa(tmp);
    assert.deepEqual(readFileSync(path.join(tmp, 'THIRD-PARTY-NOTICES.txt')), readFileSync('node_modules/vite/LICENSE.md'));
    const worker = readFileSync(path.join(tmp, 'sw.js'), 'utf8');
    assert(first.urls.includes(PWA_BASE));
    assert(first.urls.includes(PWA_BASE + 'assets/app-abc.js'));
    assert(first.urls.includes(PWA_BASE + 'THIRD-PARTY-NOTICES.txt'));
    assert.match(worker, /THIRD-PARTY-NOTICES\.txt/);
    assert(first.urls.includes(PWA_BASE + 'icons/icon-192.png'));
    assert.match(worker, /request\.mode === 'navigate'/);
    assert.match(worker, /new Request\(url, \{ cache: 'reload' \}\)/);
    assert.match(worker, /new Request\(request, \{ cache: 'no-store' \}\)/);
    assert.match(worker, /await fetch\(new Request\(request, \{ cache: 'no-store' \}\)\)/);
    assert.match(worker, /url\.origin !== self\.location\.origin/);
    assert.match(worker, /ACTIVATE_UPDATE/);
    assert.match(worker, /scoped\.length > 1/);
    assert(!worker.includes('workers.dev'));
    assert(!worker.includes('api/rooms'));
    assert.match(worker, /await self\.skipWaiting\(\)/); // Only inside the message handler.

    const second = buildPwa(tmp);
    assert.equal(first.cacheName, second.cacheName, 'identical build assets must retain the cache key');
    writeFileSync(path.join(tmp, 'assets', 'app-abc.js'), 'console.log(2)');
    const third = buildPwa(tmp);
    assert.notEqual(first.cacheName, third.cacheName, 'a new bundle must yield a new cache key');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('PWA build preserves the supplied icons and precaches each icon URL', () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'heibon-pwa-icons-'));
  const iconNames = ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
  try {
    mkdirSync(path.join(tmp, 'assets'));
    mkdirSync(path.join(tmp, 'icons'));
    writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><title>app</title>');
    writeFileSync(path.join(tmp, 'manifest.webmanifest'), readFileSync(new URL('../public/manifest.webmanifest', import.meta.url)));
    writeFileSync(path.join(tmp, 'assets', 'app-abc.js'), 'console.log(1)');
    writeFileSync(path.join(tmp, 'assets', 'app-def.css'), 'body{}');
    for (const name of iconNames) {
      writeFileSync(
        path.join(tmp, 'icons', name),
        readFileSync(new URL(`../public/icons/${name}`, import.meta.url)),
      );
    }

    const result = buildPwa(tmp);
    const worker = readFileSync(path.join(tmp, 'sw.js'), 'utf8');
    for (const name of iconNames) {
      const url = PWA_BASE + 'icons/' + name;
      assert(result.urls.includes(url), `${url} is in the precache URL list`);
      assert(worker.includes(JSON.stringify(url)), `${url} is embedded in the Service Worker`);
      assert.deepEqual(
        readFileSync(path.join(tmp, 'icons', name)),
        readFileSync(new URL(`../public/icons/${name}`, import.meta.url)),
        `${name} is preserved byte for byte`,
      );
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('generated Service Worker ignores unrelated requests', () => {
  const source = serviceWorkerSource('test-cache', [PWA_BASE]);
  assert.match(source, /request\.method !== 'GET'/);
  assert.match(source, /url\.pathname\.startsWith\(ROOT\)/);
  assert.match(source, /if \(!PATHS\.has\(url\.pathname\)\) return/);
  assert.match(source, /return await cache\.match\(ROOT\) \|\| Response\.error\(\)/);
});

test('development root-base candidate is isolated from production and legacy /dev/', () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'heibon-pwa-dev-root-'));
  try {
    mkdirSync(path.join(tmp, 'assets'));
    writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><title>dev</title>');
    writeFileSync(path.join(tmp, 'manifest.webmanifest'), readFileSync(new URL('../public/manifest.webmanifest', import.meta.url)));
    writeFileSync(path.join(tmp, 'assets', 'app.js'), 'console.log(1)');
    writeFileSync(path.join(tmp, 'assets', 'app.css'), 'body{}');
    const result = buildPwa(tmp, 'development', { base: DEV_ROOT_PWA_BASE });
    const manifest = JSON.parse(readFileSync(path.join(tmp, 'manifest.webmanifest'), 'utf8'));
    const worker = readFileSync(path.join(tmp, 'sw.js'), 'utf8');
    assert.equal(manifest.id, DEV_ROOT_PWA_BASE);
    assert.equal(manifest.start_url, DEV_ROOT_PWA_BASE);
    assert.equal(manifest.scope, DEV_ROOT_PWA_BASE);
    assert.equal(manifest.name, 'Heibon Mahjong DEV');
    assert(result.urls.every(url => url.startsWith(DEV_ROOT_PWA_BASE)));
    assert(result.urls.includes('/THIRD-PARTY-NOTICES.txt'));
    assert.deepEqual(readFileSync(path.join(tmp, 'THIRD-PARTY-NOTICES.txt')), readFileSync('node_modules/vite/LICENSE.md'));
    assert.match(worker, /heibon-mahjong-dev-shell-/);
    assert.doesNotMatch(worker, new RegExp(DEV_PWA_BASE.replaceAll('/', '\\/')));
    assert.doesNotMatch(worker, /workers\.dev|api\/rooms/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('legacy /dev/ migration fixture removes only its exact same-origin scope and cache prefix', async () => {
  const origin = 'https://dev-pages.example.invalid';
  const removed = [], deleted = [];
  const registration = (scope, script) => ({ scope, active: { scriptURL: script }, unregister: async () => removed.push(scope) });
  const registrations = [
    registration(`${origin}${LEGACY_DEVELOPMENT_SCOPE}`, `${origin}${LEGACY_DEVELOPMENT_SCOPE}sw.js`),
    registration(`${origin}${PWA_BASE}`, `${origin}${PWA_BASE}sw.js`),
    registration(`${origin}${LEGACY_DEVELOPMENT_SCOPE}`, `${origin}/other/sw.js`),
    registration(`https://other.example.invalid${LEGACY_DEVELOPMENT_SCOPE}`, `https://other.example.invalid${LEGACY_DEVELOPMENT_SCOPE}sw.js`),
  ];
  const cacheStorage = { keys: async () => [
    `${LEGACY_DEVELOPMENT_CACHE_PREFIX}${'a'.repeat(20)}`, 'heibon-mahjong-shell-production',
    `${LEGACY_DEVELOPMENT_CACHE_PREFIX}not-a-valid-cache`, 'unrelated',
  ], delete: async name => { deleted.push(name); return true; } };
  await removeLegacyDevelopmentScope({ registrations: { getRegistrations: async () => registrations }, cacheStorage, location: { origin, pathname: LEGACY_DEVELOPMENT_SCOPE }, expectedOrigin: origin });
  assert.deepEqual(removed, [`${origin}${LEGACY_DEVELOPMENT_SCOPE}`]);
  assert.deepEqual(deleted, [`${LEGACY_DEVELOPMENT_CACHE_PREFIX}${'a'.repeat(20)}`]);
});

test('legacy migration refuses production, lookalike, and foreign-origin pages before reading browser state', async () => {
  let reads = 0;
  const untouched = { getRegistrations: async () => { reads += 1; return []; } };
  const cacheStorage = { keys: async () => { reads += 1; return []; } };
  for (const location of [
    { origin: 'https://pages.example.invalid', pathname: PWA_BASE },
    { origin: 'https://pages.example.invalid', pathname: '/heibon-mahjong/development/' },
    { origin: 'https://other.example.invalid', pathname: LEGACY_DEVELOPMENT_SCOPE },
  ]) {
    assert.equal(await removeLegacyDevelopmentScope({ registrations: untouched, cacheStorage, location, expectedOrigin: 'https://pages.example.invalid' }), false);
  }
  assert.equal(reads, 0);
});
