import { getLocale, t, type MessageKey } from './index.ts';

function staticText(key: string): string {
  // HTML annotations are checked against the dictionary by static analysis.
  return (t as (key: MessageKey) => string)(key as MessageKey);
}

/** Translate the checked-in Japanese HTML fallback in place after startup. */
export function refreshStaticHtml(): void {
  // Verification entry pages share game templates but retain their own fixed,
  // Japanese fixture controls and page metadata.
  if (document.querySelector('#main-menu-items')) {
    document.documentElement.lang = getLocale();
    document.title = t('metadata.html.title');
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = t('metadata.html.description');
  }

  for (const element of Array.from(document.querySelectorAll<HTMLElement>('[data-i18n-text]'))) {
    const key = element.dataset.i18nText;
    if (key) element.textContent = staticText(key);
  }
  for (const element of Array.from(document.querySelectorAll<HTMLElement>('[data-i18n-prefix]'))) {
    const key = element.dataset.i18nPrefix;
    if (!key) continue;
    if (element.firstChild?.nodeType === Node.TEXT_NODE) element.firstChild.textContent = staticText(key);
    else element.prepend(document.createTextNode(staticText(key)));
  }
  for (const attribute of ['aria-label', 'title', 'placeholder'] as const) {
    const marker = `data-i18n-${attribute}`;
    for (const element of Array.from(document.querySelectorAll<HTMLElement>(`[${marker}]`))) {
      const key = element.getAttribute(marker);
      if (key) element.setAttribute(attribute, staticText(key));
    }
  }
}
