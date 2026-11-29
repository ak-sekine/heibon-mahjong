import { jaMessages, jaYakuNames } from './ja.ts';
import type { YakuId } from '../analysis/yaku.ts';

export type MessageKey = keyof typeof jaMessages;
type ParametersOf<S extends string> = S extends `${string}{${infer Name}}${infer Tail}`
  ? Name | ParametersOf<Tail> : never;
type ArgumentsFor<K extends MessageKey> = [ParametersOf<(typeof jaMessages)[K]>] extends [never]
  ? [] : [Record<ParametersOf<(typeof jaMessages)[K]>, string | number>];
export type MessageOverrides = Partial<Record<MessageKey, string>>;

/** Render only plain text; callers must use textContent or existing DOM escaping. */
export function createTranslator(locale: string = 'ja', overrides?: MessageOverrides) {
  const selected = locale === 'ja' ? undefined : overrides;
  return function translate<K extends MessageKey>(key: K, ...args: ArgumentsFor<K>): string {
    if (!Object.hasOwn(jaMessages, key)) throw new Error(`Unknown translation key: ${key}`);
    const fallback: string = jaMessages[key];
    const template = selected?.[key] ?? fallback;
    const names = (value: string) => [...value.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]).sort();
    if (JSON.stringify(names(template)) !== JSON.stringify(names(fallback))) throw new Error(`Invalid translation parameters: ${key}`);
    if (/[{}]/.test(template.replace(/\{[^{}]+\}/g, ''))) throw new Error(`Unexpanded translation parameter: ${key}`);
    const params = (args[0] ?? {}) as Record<string, string | number>;
    const rendered = template.replace(/\{([^{}]+)\}/g, (_match, name: string) => {
      if (!Object.hasOwn(params, name) || params[name] === undefined) throw new Error(`Missing translation parameter: ${key}.${name}`);
      return String(params[name]);
    });
    return rendered;
  };
}

export const t = createTranslator();
export function translateYaku(id: YakuId): string {
  return jaYakuNames[id];
}
export function formatNumber(value: number): string {
  return value.toLocaleString('ja-JP');
}
