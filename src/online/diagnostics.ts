import { formatDate, onLocaleChange, t } from '../i18n/index.ts';
import { diagnosticLog, getBuildInfo, sanitizeDiagnosticMessage, type AppBuildInfo, type DiagnosticLog } from './diagnostics-core.ts';
export * from './diagnostics-core.ts';

export type OriginDiagnosticInfo = {
  executionOrigin: string;
  executionHost: string;
  insideIframe: string;
  buildMode: string;
  apiOrigin: string;
  buildSha: string;
  buildId: string;
};

/** Collect only public origin/build metadata. Never inspect the URL path, query, or fragment. */
export function getOriginDiagnosticInfo(options: {
  origin: string;
  hostname: string;
  insideIframe: string;
  mode: string;
  apiUrl?: string;
  buildInfo?: AppBuildInfo;
}): OriginDiagnosticInfo {
  const buildInfo = options.buildInfo ?? getBuildInfo();
  let apiOrigin = t('diagnostics.unset');
  try {
    if (options.apiUrl) {
      const parsedApiUrl = new URL(options.apiUrl);
      if (!['http:', 'https:'].includes(parsedApiUrl.protocol) || parsedApiUrl.origin === 'null') throw new TypeError('Unsupported API URL scheme');
      apiOrigin = parsedApiUrl.origin;
    }
  } catch { apiOrigin = t('diagnostics.unavailable'); }
  const buildMode = options.mode === 'itch' ? 'itch' : options.mode === 'development' ? 'development' : 'Pages';
  const executionOrigin = options.origin === 'null'
    ? t('diagnostics.opaqueOrigin')
    : options.origin;
  return {
    executionOrigin,
    executionHost: options.hostname || t('diagnostics.noHost'),
    insideIframe: options.insideIframe,
    buildMode,
    apiOrigin,
    buildSha: buildInfo.gitSha,
    buildId: buildInfo.buildId,
  };
}

export function describeIframeContext(self: unknown, readTop: () => unknown): string {
  try { return self !== readTop() ? t('diagnostics.yes') : t('diagnostics.no'); }
  catch { return t('diagnostics.iframeSecurityError'); }
}

function readInsideIframe(): string { return describeIframeContext(window.self, () => window.top); }

function currentOriginDiagnosticInfo(runtime: { mode?: string; apiUrl?: string } = {}): OriginDiagnosticInfo {
  try {
    return getOriginDiagnosticInfo({
      origin: String(window.location.origin),
      hostname: String(window.location.hostname),
      insideIframe: readInsideIframe(),
      mode: runtime.mode ?? getBuildInfo().mode,
      apiUrl: runtime.apiUrl,
    });
  } catch {
    return getOriginDiagnosticInfo({
      origin: t('diagnostics.unavailable'), hostname: t('diagnostics.unavailable'),
      insideIframe: t('diagnostics.iframeUnknown'), mode: runtime.mode ?? getBuildInfo().mode,
      apiUrl: runtime.apiUrl,
    });
  }
}

export function formatOriginDiagnosticInfo(info: OriginDiagnosticInfo): string {
  return [
    'HEIBON MAHJONG Origin Diagnostics',
    `Execution Origin: ${info.executionOrigin}`,
    `Execution Host: ${info.executionHost}`,
    `Inside iframe: ${info.insideIframe}`,
    `Build Mode: ${info.buildMode}`,
    `API Origin: ${info.apiOrigin}`,
    `Build SHA: ${info.buildSha}`,
    `Build ID: ${info.buildId}`,
    'HTTP Request Origin: 未確認（ブラウザーJavaScriptから実際のヘッダーは読めません）',
    'WebSocket Request Origin: 未確認（ブラウザーJavaScriptから実際のHandshakeヘッダーは読めません）',
  ].join('\n');
}

export function mountDiagnosticDialog(
  log: DiagnosticLog = diagnosticLog,
  snapshot?: () => Record<string, unknown> | null,
  runtime: { mode?: string; apiUrl?: string } = {},
): void {
  const dialog = document.querySelector<HTMLDialogElement>('#diagnostic-dialog');
  const list = document.querySelector<HTMLElement>('#diagnostic-entries');
  const count = document.querySelector<HTMLElement>('#diagnostic-count');
  const status = document.querySelector<HTMLElement>('#diagnostic-status');
  const build = document.querySelector<HTMLElement>('#diagnostic-build-info');
  const originInfo = document.querySelector<HTMLElement>('#diagnostic-origin-info');
  if (!dialog || !list || !count || !status) return;
  const buildInfo = getBuildInfo();
  const renderBuild = (): void => {
    if (build) build.textContent = t('diagnostics.build', { sha: buildInfo.gitSha, time: buildInfo.buildTimeUtc, version: buildInfo.appVersion, mode: buildInfo.mode, schema: buildInfo.schemaVersion });
  };
  let originDiagnostics = currentOriginDiagnosticInfo(runtime);
  const renderOrigin = (): void => {
    originDiagnostics = currentOriginDiagnosticInfo(runtime);
    try {
      if (originInfo) {
      originInfo.replaceChildren();
      const title = document.createElement('h3');
      title.textContent = t('diagnostics.originTitle');
      const executionOrigin = document.createElement('strong');
      executionOrigin.id = 'diagnostic-execution-origin';
      executionOrigin.textContent = originDiagnostics.executionOrigin;
      const details = document.createElement('pre');
      details.textContent = [
        t('diagnostics.host', { value: originDiagnostics.executionHost }),
        t('diagnostics.iframe', { value: originDiagnostics.insideIframe }),
        t('diagnostics.mode', { value: originDiagnostics.buildMode }),
        `API Origin: ${originDiagnostics.apiOrigin}`,
        `Build SHA: ${originDiagnostics.buildSha}`,
        `Build ID: ${originDiagnostics.buildId}`,
        t('diagnostics.httpUnknown'),
        t('diagnostics.wsUnknown'),
      ].join('\n');
      originInfo.append(title, executionOrigin, details);
      }
    } catch { /* Origin diagnostics cannot prevent the game from mounting. */ }
  };
  renderBuild();
  renderOrigin();
  const render = () => {
    const entries = log.all();
    const wasAtBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      const row = document.createElement('article');
      row.className = `diagnostic-entry diagnostic-${entry.level.toLowerCase()}`;
      const header = document.createElement('p');
      const date = new Date(entry.timestamp);
      const localDate = formatDate(date, { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      header.textContent = `${localDate}.${String(date.getUTCMilliseconds()).padStart(3, '0')} JST · ${entry.level} · ${entry.event}`;
      const detail = document.createElement('pre');
      detail.textContent = Object.keys(entry.details).length ? JSON.stringify(entry.details, null, 2) : '—';
      row.append(header, detail);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
    count.textContent = t('diagnostics.count', { count: entries.length });
    if (wasAtBottom) list.scrollTop = list.scrollHeight;
  };
  onLocaleChange(() => {
    renderBuild();
    renderOrigin();
    if (dialog.open) { render(); status.textContent = ''; }
  });
  let unsub: (() => void) | null = null;
  document.querySelector<HTMLButtonElement>('#menu-diagnostics')?.addEventListener('click', () => {
    try { const state = snapshot?.(); if (state) log.record('INFO', 'local_game_diagnostic_snapshot', state); } catch { /* Snapshot collection is observational and isolated. */ }
    render(); status.textContent = ''; dialog.showModal(); unsub = log.subscribe(render);
  });
  document.querySelector<HTMLButtonElement>('#diagnostic-close')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { unsub?.(); unsub = null; });
  dialog.addEventListener('close', () => document.querySelector<HTMLButtonElement>('#main-menu-toggle')?.focus({ preventScroll: true }));
  dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
  document.querySelector<HTMLButtonElement>('#diagnostic-clear')?.addEventListener('click', () => {
    if (window.confirm(t('diagnostics.clear.confirm'))) { log.clear(); status.textContent = t('diagnostics.clear.done'); }
  });
  document.querySelector<HTMLButtonElement>('#diagnostic-copy')?.addEventListener('click', () => {
    const safeEntries = log.all().map(entry => {
      const details = Object.fromEntries(Object.entries(entry.details)
        .filter(([key]) => !/(?:token|ticket|authorization|cookie|password|secret|room.?code|participant)/iu.test(key))
        .map(([key, value]) => [key, typeof value === 'string' ? sanitizeDiagnosticMessage(value) : value]));
      return `${entry.timestamp} ${entry.level} ${entry.event} ${JSON.stringify(details)}`;
    }).join('\n');
    const text = `${formatOriginDiagnosticInfo(originDiagnostics)}\n\n${safeEntries}`;
    void copyText(text).then(ok => { status.textContent = ok ? t('diagnostics.copy.done') : t('diagnostics.copy.failed'); });
  });
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* Try the iOS-compatible selection fallback. */ }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text; textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed'; textarea.style.opacity = '0';
    document.body.append(textarea); textarea.select(); textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy'); textarea.remove();
    return copied;
  } catch { return false; }
}
