// Migration fixture for a future root-base cutover. This module is intentionally
// not imported by the current application or build; wiring it is a separate cutover.
export const LEGACY_DEVELOPMENT_SCOPE = '/heibon-mahjong/dev/';
export const LEGACY_DEVELOPMENT_CACHE_PREFIX = 'heibon-mahjong-dev-shell-';

/**
 * Remove only the old same-origin /dev/ registration and its development caches.
 * No storage APIs are accessed, and unrelated registrations/caches are retained.
 */
export async function removeLegacyDevelopmentScope({ registrations, cacheStorage, location }) {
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
    if (name.startsWith(LEGACY_DEVELOPMENT_CACHE_PREFIX)) await cacheStorage.delete(name);
  }
}
