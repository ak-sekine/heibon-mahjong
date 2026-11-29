import { jaMessages, jaYakuNames } from './ja.ts';
import type { YakuId } from '../analysis/yaku.ts';

export type MessageKey = keyof typeof jaMessages;
type ParametersOf<S extends string> = S extends `${string}{${infer Name}}${infer Tail}`
  ? Name | ParametersOf<Tail> : never;
type ArgumentsFor<K extends MessageKey> = [ParametersOf<(typeof jaMessages)[K]>] extends [never]
  ? [] : [Record<ParametersOf<(typeof jaMessages)[K]>, string | number>];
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

/** Extra resources are supplied explicitly; unsupported locales always fall back to Japanese. */
export function createI18n(locale = 'ja', resources: LocaleRegistry = {}) {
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
const current = createI18n();
export const t = current.t;
export const translateYaku = current.yaku;
export const formatNumber = current.number;
export const formatDate = current.date;
