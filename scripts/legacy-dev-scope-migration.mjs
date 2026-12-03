// Migration fixture for a future root-base cutover. This module is intentionally
// not imported by the current application or build; wiring it is a separate cutover.
export const LEGACY_DEVELOPMENT_SCOPE = '/heibon-mahjong/dev/';
export const LEGACY_DEVELOPMENT_CACHE_PREFIX = 'heibon-mahjong-dev-shell-';
const LEGACY_CACHE = new RegExp(`^${LEGACY_DEVELOPMENT_CACHE_PREFIX}[a-f0-9]{20}$`);

/**
 * Remove only the old same-origin /dev/ registration and its development caches.
 * No storage APIs are accessed, and unrelated registrations/caches are retained.
 */
export async function removeLegacyDevelopmentScope({ registrations, cacheStorage, location, expectedOrigin }) {
  if (location.origin !== expectedOrigin ||
      ![LEGACY_DEVELOPMENT_SCOPE, `${LEGACY_DEVELOPMENT_SCOPE}index.html`].includes(location.pathname)) return false;
  const origin = location.origin;
  const expectedScript = `${origin}${LEGACY_DEVELOPMENT_SCOPE}sw.js`;
  const expectedScope = `${origin}${LEGACY_DEVELOPMENT_SCOPE}`;
  const current = await registrations.getRegistrations();
  for (const registration of current) {
    const scope = registration.scope;
    const script = registration.active?.scriptURL ?? registration.waiting?.scriptURL ?? registration.installing?.scriptURL;
    if (scope === expectedScope && script === expectedScript) await registration.unregister();
  }
  const names = await cacheStorage.keys();
  for (const name of names) {
    if (LEGACY_CACHE.test(name)) await cacheStorage.delete(name);
  }
  return true;
}
