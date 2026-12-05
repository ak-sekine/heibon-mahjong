import { onLocaleChange, t } from '../i18n/index.ts';

const NOTICE_NAME = 'THIRD-PARTY-NOTICES.txt';

export function mountLicenseDialog(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#license-dialog');
  const openButton = document.querySelector<HTMLButtonElement>('#menu-licenses');
  const closeButton = document.querySelector<HTMLButtonElement>('#license-close');
  const status = document.querySelector<HTMLParagraphElement>('#license-status');
  const text = document.querySelector<HTMLElement>('#license-text');
  if (!dialog || !openButton || !closeButton || !status || !text) return;

  const renderLabels = (): void => {
    const title = document.querySelector<HTMLElement>('#license-title');
    if (title) title.textContent = t('html.license-title.text');
    closeButton.textContent = t('html.license-close.text');
    status.textContent = text.textContent ? '' : t('html.license-loading.text');
  };
  const close = (): void => {
    if (dialog.open) dialog.close();
  };
  const load = async (): Promise<void> => {
    status.textContent = t('html.license-loading.text');
    text.textContent = '';
    try {
      const base = new URL(import.meta.env.BASE_URL, window.location.origin);
      const response = await fetch(new URL(NOTICE_NAME, base), { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`license request failed: ${response.status}`);
      text.textContent = await response.text();
      status.textContent = '';
    } catch {
      status.textContent = t('html.license-error.text');
      text.textContent = '';
    }
  };
  openButton.addEventListener('click', () => { dialog.showModal(); void load(); });
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => document.querySelector<HTMLButtonElement>('#main-menu-toggle')?.focus({ preventScroll: true }));
  onLocaleChange(renderLabels);
  renderLabels();
}
