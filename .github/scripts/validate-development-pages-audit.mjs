import assert from 'node:assert/strict';
import { NOTICE_NAME, isVerifiedViteLicense } from '../../scripts/vite-license.mjs';

export function publicPathForAsset(name) {
  assert.match(name, /^[A-Za-z0-9._/-]+$/);
  assert.ok(!name.startsWith('/') && !name.includes('..'));
  if (name === 'index.html') return '/';
  if (name.endsWith('.html')) return `/${name.slice(0, -5)}`;
  return `/${name}`;
}

export function scriptAssetsFromIndex(html) {
  const assets = [...html.matchAll(/<script[^>]+src=["'](\/assets\/[A-Za-z0-9._-]+\.js)["']/g)].map(m => m[1]);
  assert.ok(assets.length > 0, 'index.html must reference a JavaScript asset');
  return [...new Set(assets)];
}

export function validateDevelopmentJavascript(indexHtml, files, workerUrl) {
  const scripts = scriptAssetsFromIndex(indexHtml);
  for (const path of scripts) assert.ok(files.has(path), `missing referenced JavaScript: ${path}`);
  const body = scripts.map(path => files.get(path)).join('\n');
  assert.ok(body.includes(workerUrl), 'referenced JavaScript must contain the development Worker URL');
  assert.ok(!body.includes('validation.workers.dev'));
  assert.ok(!body.includes('heibon-mahjong-online.ak-sekine.workers.dev'));
  assert.ok(isVerifiedViteLicense(Buffer.from(files.get('/' + NOTICE_NAME) ?? files.get(NOTICE_NAME) ?? '')), 'missing or altered Vite license notice');
  return scripts;
}

export function validateRootPwa(files) {
  const manifest = JSON.parse(files.get('manifest.webmanifest'));
  assert.equal(manifest.id, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.start_url, '/');
  assert.match(files.get('sw.js'), /heibon-mahjong-dev-shell-[a-z0-9-]+/);
  assert.ok(isVerifiedViteLicense(Buffer.from(files.get('/' + NOTICE_NAME) ?? files.get(NOTICE_NAME) ?? '')), 'missing or altered Vite license notice');
}
