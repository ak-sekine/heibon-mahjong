import { onLocaleChange, t } from '../i18n/index.ts';
/**
 * PWA registration is kept outside game state and runs only for the real production
 * application, not the test/kan pages or local development server.
 */
export function registerPwa(): void {
  // itch.io hosts the game below a CDN subpath inside an iframe. PWA scope and
  // Service Worker update handling belong only to the GitHub Pages build.
  if (import.meta.env.MODE === 'itch') return;
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const root = import.meta.env.BASE_URL;
  if (location.pathname !== root && location.pathname !== root + 'index.html') return;

  const ownsWorker = (worker: ServiceWorker | null): boolean => worker?.scriptURL === new URL(root + 'sw.js', location.origin).href;
  let reloadRequested = false;
  let notice: HTMLElement | null = null;
  let noticeText: HTMLParagraphElement | null = null;
  let noticeButton: HTMLButtonElement | null = null;
  let updateBlocked = false;

  const renderNotice = (): void => {
    if (noticeText) noticeText.textContent = t(updateBlocked ? 'pwa.update.otherTabs' : 'pwa.update.notice');
    if (noticeButton) noticeButton.textContent = t('pwa.update.available');
  };
  onLocaleChange(renderNotice);

  const showUpdate = (registration: ServiceWorkerRegistration): void => {
    if (!ownsWorker(navigator.serviceWorker.controller) || !registration.waiting) return;
    if (!notice) {
      notice = document.createElement('section');
      notice.id = 'pwa-update-notice';
      notice.className = 'pwa-update-notice';
      notice.setAttribute('role', 'status');
      notice.setAttribute('aria-live', 'polite');
      noticeText = document.createElement('p');
      noticeText.id = 'pwa-update-status';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ui-button ui-button--a';
      noticeButton = button;
      button.setAttribute('aria-describedby', 'pwa-update-status');
      button.addEventListener('click', () => {
        const waiting = registration.waiting;
        if (!waiting) return;
        if (!window.confirm(t('pwa.update.confirm'))) return;
        reloadRequested = true;
        waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
      });
      notice.append(noticeText, button);
      document.querySelector('.app-header .main-menu-shell')?.before(notice);
      renderNotice();
    }
  };

  void navigator.serviceWorker.register(root + 'sw.js', {
    scope: root,
    updateViaCache: 'none',
  }).then(registration => {
    const checkUpdate = (): void => {
      if (registration.waiting) showUpdate(registration);
    };
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', checkUpdate);
    });
    const reclaimDevelopment = (): void => {
      if (root.endsWith('/dev/') && registration.active && !ownsWorker(navigator.serviceWorker.controller)) {
        registration.active.postMessage({ type: 'CLAIM_DEVELOPMENT_CLIENTS' });
      }
    };
    reclaimDevelopment();
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      reclaimDevelopment();
      if (reloadRequested && ownsWorker(navigator.serviceWorker.controller)) window.location.reload();
    });
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.source !== registration.waiting || event.data?.type !== 'UPDATE_BLOCKED') return;
      reloadRequested = false;
      updateBlocked = true;
      const message = t('pwa.update.otherTabs');
      renderNotice();
      window.alert(message);
    });
    const requestUpdate = (): void => { void registration.update().catch(() => { /* Offline. */ }); };
    window.addEventListener('online', requestUpdate);
    window.addEventListener('pageshow', requestUpdate);
    checkUpdate();
  }).catch(error => {
    console.warn('PWA registration failed; the browser version remains available.', error);
  });
}

registerPwa();
