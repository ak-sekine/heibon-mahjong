import { environmentStorageKey } from '../environment.ts';

/** A locale belongs to the device, never to a match or an online room. */
export type SupportedLocale = 'ja' | 'en';
export const LOCALE_STORAGE_KEY = environmentStorageKey('heibon-mahjong.locale');

export type LocaleStorage = Pick<Storage, 'getItem' | 'setItem'>;
type LocaleOptions = {
  storage?: LocaleStorage | null;
  languages?: readonly string[];
  language?: string;
};

function storedLocale(value: unknown): SupportedLocale | null {
  return value === 'ja' || value === 'en' ? value : null;
}

/** Browser language tags may have a region, while a saved choice must be exact. */
export function supportedBrowserLocale(tag: unknown): SupportedLocale | null {
  if (typeof tag !== 'string') return null;
  const primary = /^([a-z]{2})(?:-|$)/i.exec(tag.trim())?.[1].toLowerCase();
  return primary === 'ja' || primary === 'en' ? primary : null;
}

/** The first supported entry in browser preference order wins. */
export function resolveLocale(savedValue: unknown, languages: readonly string[]): SupportedLocale {
  const saved = storedLocale(savedValue);
  if (saved) return saved;
  for (const language of languages) {
    const supported = supportedBrowserLocale(language);
    if (supported) return supported;
  }
  return 'ja';
}

function browserStorage(): LocaleStorage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

function browserLanguages(): readonly string[] {
  // Node's navigator.language reflects the CI host, not a game browser.
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return [];
  try { if (navigator.languages?.length) return navigator.languages; } catch { /* Use the single language below. */ }
  try { return navigator.language ? [navigator.language] : []; } catch { return []; }
}

/** Startup must remain playable if storage is unavailable or holds stale data. */
export function getPreferredLocale(options: LocaleOptions = {}): SupportedLocale {
  const storage = options.storage === undefined ? browserStorage() : options.storage;
  let saved: unknown = null;
  try { saved = storage?.getItem(LOCALE_STORAGE_KEY) ?? null; } catch { /* Browser privacy settings may deny access. */ }
  const languages = options.languages ?? (options.language ? [options.language] : browserLanguages());
  return resolveLocale(saved, languages);
}

/** Only an explicit user choice writes a preference. A write failure is harmless. */
export function saveLocale(locale: SupportedLocale, storage: LocaleStorage | null = browserStorage()): void {
  if (locale !== 'ja' && locale !== 'en') throw new Error(`Unsupported locale: ${String(locale)}`);
  try { storage?.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* Storage is optional in iframes/private mode. */ }
}
