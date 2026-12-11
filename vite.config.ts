// @ts-ignore Node built-ins are available to Vite config execution; this project does not install @types/node.
import { execFileSync } from 'node:child_process';
// @ts-ignore Node built-ins are available to Vite config execution; this project does not install @types/node.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { jaMessages } from './src/i18n/ja.ts';
// @ts-ignore Node built-ins are available to Vite config execution; this project does not install @types/node.
import process from 'node:process';

const SEARCH_CONSOLE_VERIFICATION_FILE = 'googled32e3a4b8c023b61.html';

export default defineConfig(({ mode }) => {
  let gitSha = 'unknown';
  try { gitSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* Unavailable in source archives and development sandboxes. */ }
  let appVersion = 'unknown';
  try { appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string }).version ?? 'unknown'; } catch { /* Version is optional. */ }
  const buildTimeUtc = new Date().toISOString();
  const buildInfo = { gitSha, buildTimeUtc, appVersion, mode, schemaVersion: 2, buildId: `${gitSha}@${buildTimeUtc}` };
  const isItchBuild = mode === 'itch';
  const isDevelopmentPages = mode === 'development-pages';
  const isDevelopmentRootBuild = isDevelopmentPages && process.env.VITE_DEVELOPMENT_PAGES_ROOT_BASE === 'true';
  if (isDevelopmentPages) {
    const api = process.env.VITE_ONLINE_API_URL;
    if (!api || !/^https:\/\/heibon-mahjong-online-dev\.[a-z0-9-]+\.workers\.dev$/.test(api)) {
      throw new Error('Development Pages requires the explicit HTTPS development Worker URL.');
    }
  }
  if (isItchBuild) {
    const onlineApiUrl = process.env.VITE_ONLINE_API_URL;
    if (!onlineApiUrl) throw new Error('Set VITE_ONLINE_API_URL to the deployed HTTPS Worker URL before building the itch.io package.');
    let parsedOnlineApiUrl: URL;
    try { parsedOnlineApiUrl = new URL(onlineApiUrl); }
    catch { throw new Error('VITE_ONLINE_API_URL must be an absolute HTTPS URL.'); }
    if (parsedOnlineApiUrl.protocol !== 'https:') throw new Error('VITE_ONLINE_API_URL must use HTTPS.');
  }
  const input: Record<string, string> = isItchBuild
    ? { main: 'index.html' }
    : { main: 'index.html', kanTest: 'kan-test.html', test: 'test.html', callTest: 'call-test.html' };
  return {
    base: isItchBuild ? './' : isDevelopmentPages ? (isDevelopmentRootBuild ? '/' : '/heibon-mahjong/dev/') : '/heibon-mahjong/',
    plugins: [{
      name: 'production-search-console-verification',
      generateBundle: function () {
        if (isDevelopmentPages || isItchBuild) return;
        this.emitFile({
          type: 'asset',
          fileName: SEARCH_CONSOLE_VERIFICATION_FILE,
          source: readFileSync(new URL(`./${SEARCH_CONSOLE_VERIFICATION_FILE}`, import.meta.url)),
        });
      },
    }, {
      name: 'development-pages-identity',
      transformIndexHtml: (html, context) => {
        if (!context.filename.endsWith('/index.html')) return html;
        // Keep the checked-in initial HTML as a usable Japanese fallback; build output uses the resource.
        const escapeAttribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
        const escapeText = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
        const localized = html
          .replace(/<html lang="[^"]*">/u, `<html lang="${escapeAttribute(jaMessages['metadata.html.lang'])}">`)
          .replace(/(<meta name="description" content=")[^"]*("\s*\/>)/u, (_match, start: string, end: string) => `${start}${escapeAttribute(jaMessages['metadata.html.description'])}${end}`)
          .replace(/<title>[^<]*<\/title>/u, `<title>${escapeText(jaMessages['metadata.html.title'])}</title>`);
        const menuLabels = {
          'new-game': jaMessages['menu.offline.new'],
          'menu-offline-rules': jaMessages['menu.offline.rules'],
          'river-test-open': jaMessages['menu.river.test'],
          'online-create-open': jaMessages['menu.online.create'],
          'online-join-open': jaMessages['menu.online.join'],
          'menu-room': jaMessages['menu.online.room'],
          'menu-diagnostics': jaMessages['menu.diagnostics'],
        };
        let rendered = localized;
        for (const [id, label] of Object.entries(menuLabels)) {
          const pattern = new RegExp(`(<button\\b[^>]*\\bid="${id}"[^>]*>)[^<]*(<\\/button>)`, 'u');
          if (!pattern.test(rendered)) throw new Error(`Missing HTML menu item: ${id}`);
          rendered = rendered.replace(pattern, (_match, start: string, end: string) => `${start}${escapeText(label)}${end}`);
        }
        for (const [id, label] of Object.entries({
          'main-menu-toggle': jaMessages['menu.accessibility.open'],
          'main-menu-items': jaMessages['menu.accessibility.navigation'],
        })) {
          const pattern = new RegExp(`(<[^>]*\\bid="${id}"[^>]*\\saria-label=")[^"]*(")`, 'u');
          if (!pattern.test(rendered)) throw new Error(`Missing HTML accessible label: ${id}`);
          rendered = rendered.replace(pattern, (_match, start: string, end: string) => `${start}${escapeAttribute(label)}${end}`);
        }
        // Annotated initial HTML remains readable without JavaScript. The checked-in
        // text is a Japanese fallback; every annotation is validated in tests.
        const resource = (key: string): string => {
          if (!Object.hasOwn(jaMessages, key)) throw new Error(`Unknown HTML translation key: ${key}`);
          return jaMessages[key as keyof typeof jaMessages];
        };
        rendered = rendered.replace(/<([a-z][\w-]*)([^<>]*\bdata-i18n-text="([^"]+)"[^<>]*)>([^<>]*)<\/\1>/giu,
          (_match, tag: string, attrs: string, key: string) => `<${tag}${attrs}>${escapeText(resource(key))}</${tag}>`);
        rendered = rendered.replace(/<([a-z][\w-]*)([^<>]*\bdata-i18n-prefix="([^"]+)"[^<>]*)>([^<>]*)/giu,
          (_match, tag: string, attrs: string, key: string) => `<${tag}${attrs}>${escapeText(resource(key))}`);
        rendered = rendered.replace(/<([a-z][\w-]*)([^<>]*\bdata-i18n-(?:aria-label|title|placeholder)="[^"]+"[^<>]*)>/giu,
          (_match, tag: string, attrs: string) => {
            const localizedAttrs = attrs.replace(/\bdata-i18n-(aria-label|title|placeholder)="([^"]+)"/gu,
              (marker: string, name: string, key: string) => {
                const pattern = new RegExp(`(\\s${name}=")([^"]*)(")`, 'u');
                if (!pattern.test(attrs)) throw new Error(`Missing HTML attribute ${name}: ${key}`);
                attrs = attrs.replace(pattern, (_old: string, start: string, _value: string, end: string) => `${start}${escapeAttribute(resource(key))}${end}`);
                return marker;
              });
            // The first pass discovers markers; attrs holds the rewritten source.
            void localizedAttrs;
            return `<${tag}${attrs}>`;
          });
        const pageHtml = isDevelopmentPages
          ? rendered.replace('<title>Heibon Mahjong</title>', '<meta name="apple-mobile-web-app-title" content="Heibon Mahjong DEV" /><title>Heibon Mahjong DEV</title>')
          : rendered;
        // Keep the validated annotations in the built HTML so the client can
        // retranslate static text and accessible attributes without reloading.
        return pageHtml;
      },
    }],
    define: { __APP_BUILD_INFO__: JSON.stringify(buildInfo), __HEIBON_ENV__: JSON.stringify(isDevelopmentPages ? 'development' : 'production') },
    build: {
      rollupOptions: { input },
    },
  };
});
