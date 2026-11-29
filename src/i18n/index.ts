import { jaMessages, jaYakuNames } from './ja.ts';
import { enMessages, enYakuNames } from './en.ts';
import { getPreferredLocale, saveLocale } from './locale.ts';
import type { SupportedLocale } from './locale.ts';
import type { YakuId } from '../analysis/yaku.ts';

export type MessageKey = keyof typeof jaMessages;
type ParametersOf<S extends string> = S extends `${string}{${infer Name}}${infer Tail}`
  ? Name | ParametersOf<Tail> : never;
type ArgumentsFor<K extends MessageKey> = [ParametersOf<(typeof jaMessages)[K]>] extends [never]
  ? [] : [Record<ParametersOf<(typeof jaMessages)[K]>, string | number>];
export type NoArgMessageKey = { [K in MessageKey]: ArgumentsFor<K> extends [] ? K : never }[MessageKey];
export type MessageOverrides = Partial<Record<MessageKey, string>>;

export type LocaleResource = Readonly<{
  intlLocale: string;
  messages?: MessageOverrides;
  yaku?: Partial<Record<YakuId, string>>;
}>;
export type LocaleRegistry = Readonly<Record<string, LocaleResource>>;

function placeholders(template: string): string[] {
  const result = [...template.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]).sort();
  if (/[{}]/.test(template.replace(/\{[^{}]+\}/g, ''))) throw new Error('Unexpanded translation parameter');
  if (result.some(name => !/^[A-Za-z][A-Za-z0-9_]*$/.test(name))) throw new Error('Invalid translation parameter name');
  return result;
}

/** Registration validates malformed resources separately from missing entries. */
export function validateLocaleResource(resource: LocaleResource): void {
  new Intl.NumberFormat(resource.intlLocale);
  for (const [key, value] of Object.entries(resource.messages ?? {})) {
    if (!Object.hasOwn(jaMessages, key)) throw new Error(`Unknown translation key: ${key}`);
    if (typeof value !== 'string' || value.length === 0) throw new Error(`Invalid translation value: ${key}`);
    if (JSON.stringify(placeholders(value)) !== JSON.stringify(placeholders(jaMessages[key as MessageKey]))) {
      throw new Error(`Invalid translation parameters: ${key}`);
    }
  }
  for (const [key, value] of Object.entries(resource.yaku ?? {})) {
    if (!Object.hasOwn(jaYakuNames, key) || typeof value !== 'string' || value.length === 0 || /[{}]/.test(value)) {
      throw new Error(`Invalid yaku translation: ${key}`);
    }
  }
}

/** Product locales are complete; partial resources remain available to test fallback behavior. */
export function validateCompleteLocaleResource(resource: LocaleResource): void {
  validateLocaleResource(resource);
  for (const key of Object.keys(jaMessages) as MessageKey[]) {
    if (!Object.hasOwn(resource.messages ?? {}, key)) throw new Error(`Missing translation key: ${key}`);
  }
  for (const key of Object.keys(jaYakuNames) as YakuId[]) {
    if (!Object.hasOwn(resource.yaku ?? {}, key)) throw new Error(`Missing yaku translation: ${key}`);
  }
}

const productResources = {
  en: { intlLocale: 'en-US', messages: enMessages, yaku: enYakuNames },
} satisfies LocaleRegistry;
validateCompleteLocaleResource(productResources.en);

/** Extra resources are supplied explicitly; unsupported locales always fall back to Japanese. */
export function createI18n(locale = 'ja', resources: LocaleRegistry = productResources) {
  const selected = locale !== 'ja' && Object.hasOwn(resources, locale) ? resources[locale] : undefined;
  if (selected) validateLocaleResource(selected);
  const intlLocale = selected?.intlLocale ?? 'ja-JP';
  const t = function translate<K extends MessageKey>(key: K, ...args: ArgumentsFor<K>): string {
    if (!Object.hasOwn(jaMessages, key)) throw new Error(`Unknown translation key: ${key}`);
    const fallback: string = jaMessages[key];
    const template = selected?.messages?.[key] ?? fallback;
    placeholders(template);
    const params = (args[0] ?? {}) as Record<string, string | number>;
    return template.replace(/\{([^{}]+)\}/g, (_match, name: string) => {
      if (!Object.hasOwn(params, name) || params[name] === undefined) throw new Error(`Missing translation parameter: ${key}.${name}`);
      return String(params[name]);
    });
  };
  return {
    locale: selected ? locale : 'ja', t,
    yaku: (id: YakuId): string => selected?.yaku?.[id] ?? jaYakuNames[id],
    number: (value: number): string => value.toLocaleString(intlLocale),
    date: (value: Date, options?: Intl.DateTimeFormatOptions): string => value.toLocaleString(intlLocale, options),
  };
}

/** Returns text, never HTML: callers retain textContent or escaping. */
export function createTranslator(locale = 'ja', overrides?: MessageOverrides) {
  return createI18n(locale, overrides ? { [locale]: { intlLocale: 'ja-JP', messages: overrides } } : {}).t;
}
let current = createI18n(getPreferredLocale());
const localeListeners = new Set<() => void>();

export function getLocale(): SupportedLocale { return current.locale as SupportedLocale; }

/** An explicit choice updates only this device and never changes a game or room state. */
export function setLocale(locale: SupportedLocale): void {
  if (locale !== 'ja' && locale !== 'en') throw new Error(`Unsupported locale: ${String(locale)}`);
  saveLocale(locale);
  if (current.locale === locale) return;
  current = createI18n(locale);
  for (const listener of [...localeListeners]) listener();
}

export function onLocaleChange(listener: () => void): () => void {
  localeListeners.add(listener);
  return () => { localeListeners.delete(listener); };
}

/** Stable function references resolve the active locale at call time. */
export const t = <K extends MessageKey>(key: K, ...args: ArgumentsFor<K>): string => current.t(key, ...args);
export const translateYaku = (id: YakuId): string => current.yaku(id);
export const formatNumber = (value: number): string => current.number(value);
export const formatDate = (value: Date, options?: Intl.DateTimeFormatOptions): string => current.date(value, options);
