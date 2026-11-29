import { getLocale, t } from '../i18n/index.ts';
import type { MatchState } from '../model/match.ts';
import type { PlayerGameView } from '../online/game-view.ts';
import { onlineResultTitle, renderOnlineResultContent } from '../online/result-content.ts';

/** Visibility belongs to the UI; opening never advances or settles the game. */
export class ResultDialog {
  private result: MatchState['lastSettlement'] = null;
  private resultAvailable = false;
  private mode: 'local' | 'online' = 'local';
  private onlineKey: string | null = null;
  private locale = getLocale();
  private readonly dialog = document.querySelector<HTMLDialogElement>('#result-dialog')!;
  private readonly localReopen = document.querySelector<HTMLButtonElement>('#show-result')!;
  private readonly onlineContent = document.querySelector<HTMLElement>('#online-result-content')!;
  private readonly title = document.querySelector<HTMLElement>('#result-title')!;
  private readonly body = document.querySelector<HTMLElement>('#result-body')!;
  private reopen = this.localReopen;
  constructor() {
    document.querySelector('#view-table')!.addEventListener('click', () => this.close());
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
    this.dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('result-open');
      if (this.resultAvailable) this.reopen.focus({ preventScroll: true });
    });
  }
  update(match: MatchState): void {
    const localeChanged = this.locale !== getLocale();
    this.locale = getLocale();
    const result = match.lastSettlement;
    const sourceChanged = this.mode !== 'local';
    this.mode = 'local';
    if (sourceChanged) {
      this.onlineKey = null;
      this.onlineContent.replaceChildren();
    }
    this.onlineContent.hidden = true;
    if (!sourceChanged && !localeChanged && result === this.result) return;
    this.result = result;
    this.resultAvailable = result !== null;
    if (!result) { this.close(); return; }
    const abortiveNames = {
      'four-kans': t('result.abort.four-kans'),
      'kyuushu-kyuuhai': t('result.abort.kyuushu-kyuuhai'),
      'four-winds': t('result.abort.four-winds'),
      'four-riichi': t('result.abort.four-riichi'),
      'triple-ron': t('result.abort.triple-ron'),
    } as const;
    this.title.textContent = match.status === 'match-ended' ? t('result.title.matchEnded', { format: match.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') })
      : result.reason === 'nagashi-mangan' ? t('result.title.nagashi')
        : result.reason in abortiveNames ? t('result.title.abortive', { reason: abortiveNames[result.reason as keyof typeof abortiveNames] })
          : result.reason === 'draw' ? t('result.title.draw')
            : match.game.winResult?.winMethod === 'ron' ? t('result.title.ron') : t('result.title.tsumo');
    this.body.scrollTop = 0;
  }
  updateOnline(view: PlayerGameView | null): void {
    this.locale = getLocale();
    const sourceChanged = this.mode !== 'online';
    this.mode = 'online';
    if (sourceChanged) this.onlineKey = null;
    if (!view?.result) {
      this.onlineKey = null;
      this.resultAvailable = false;
      this.onlineContent.hidden = true;
      this.onlineContent.replaceChildren();
      if (this.dialog.open) this.close();
      return;
    }
    const key = `${getLocale()}:${view.roomCode}:${view.status}:${JSON.stringify(view.result)}`;
    if (key === this.onlineKey) return;
    this.onlineKey = key;
    this.resultAvailable = true;
    this.title.textContent = onlineResultTitle(view);
    renderOnlineResultContent(this.onlineContent, view);
    this.body.scrollTop = 0;
  }
  open(reopenButton?: HTMLButtonElement | null): void {
    if (!this.resultAvailable || this.dialog.open) return;
    if (document.querySelector<HTMLDialogElement>('#new-game-dialog')?.open) return;
    this.reopen = reopenButton ?? this.localReopen;
    this.dialog.showModal();
    document.documentElement.classList.add('result-open');
    document.querySelector<HTMLButtonElement>('#view-table')!.focus({ preventScroll: true });
  }
  close(): void {
    if (this.dialog.open) this.dialog.close();
    document.documentElement.classList.remove('result-open');
    if (this.resultAvailable) this.reopen.focus({ preventScroll: true });
  }
}
