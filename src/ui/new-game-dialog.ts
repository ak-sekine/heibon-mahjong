import { t } from '../i18n/index.ts';
import type { GameRules } from '../model/rules.ts';
import { DEFAULT_GAME_RULES } from '../model/rules.ts';
import { RuleEditor, RulePreferences } from './rule-settings.ts';

/** Only explicit confirmation may reset the match; dismissal only restores focus. */
export class NewGameDialog {
  private readonly dialog = document.querySelector<HTMLDialogElement>('#new-game-dialog')!;
  private trigger: HTMLButtonElement | null = null;
  private accepted = false;
  private readonly preferences?: RulePreferences;
  private readonly ruleEditor?: RuleEditor;
  private readonly hasActiveGame: () => boolean;
  constructor(start: (rules: GameRules) => void, hasActiveGame: () => boolean = () => true,
    preferences?: RulePreferences) {
    this.hasActiveGame = hasActiveGame;
    this.preferences = preferences;
    if (preferences) this.ruleEditor = new RuleEditor('#new-game-rules-editor', preferences);
    for (const id of ['#new-game']) {
      const button = document.querySelector<HTMLButtonElement>(id)!;
      button.addEventListener('click', () => {
        if (this.dialog.open) return;
        this.preferences?.resetToLastStarted();
        this.ruleEditor?.update();
        // The header action now lives in a menu that becomes hidden as soon as
        // it is selected, so restore focus to the menu button after dismissal.
        this.trigger = id === '#new-game'
          ? document.querySelector<HTMLButtonElement>('#main-menu-toggle') ?? button
          : button;
        const activeGame = hasActiveGame();
        const question = document.querySelector<HTMLElement>('#new-game-question');
        const confirm = document.querySelector<HTMLButtonElement>('#confirm-new-game')!;
        confirm.classList.toggle('ui-button--d2', activeGame);
        confirm.classList.toggle('ui-button--a', !activeGame);
        confirm.textContent = activeGame ? t('dialog.newGame.active.confirm') : t('dialog.newGame.start.confirm');
        if (question) question.textContent = activeGame
          ? t('dialog.newGame.active.question')
          : t('dialog.newGame.start.question');
        this.dialog.showModal();
        document.querySelector<HTMLButtonElement>('#cancel-new-game')!.focus({ preventScroll: true });
      });
    }
    document.querySelector('#cancel-new-game')!.addEventListener('click', () => this.cancel());
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.cancel(); });
    this.dialog.addEventListener('close', () => {
      if (!this.accepted) {
        this.preferences?.resetToLastStarted();
        this.ruleEditor?.update();
      }
      this.accepted = false;
      this.trigger?.focus({ preventScroll: true });
      this.trigger = null;
    });
    document.querySelector('#confirm-new-game')!.addEventListener('click', () => {
      if (!this.dialog.open) return;
      const focusTarget = document.querySelector<HTMLButtonElement>('#main-menu-toggle') ?? this.trigger;
      this.trigger = null;
      this.accepted = true;
      this.dialog.close();
      start(this.preferences?.current ?? DEFAULT_GAME_RULES);
      focusTarget?.focus({ preventScroll: true });
    });
  }
  refreshLanguage(): void {
    this.ruleEditor?.refreshLanguage();
    if (!this.dialog.open) return;
    const activeGame = this.hasActiveGame();
    document.querySelector<HTMLElement>('#new-game-question')!.textContent = activeGame
      ? t('dialog.newGame.active.question') : t('dialog.newGame.start.question');
    document.querySelector<HTMLButtonElement>('#confirm-new-game')!.textContent = activeGame
      ? t('dialog.newGame.active.confirm') : t('dialog.newGame.start.confirm');
  }
  private cancel(): void {
    this.preferences?.resetToLastStarted();
    this.ruleEditor?.update();
    this.dialog.close();
    this.trigger?.focus({ preventScroll: true });
  }
}
