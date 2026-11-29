import { t } from '../i18n/index.ts';
import type { MessageKey } from '../i18n/index.ts';
import {
  describeConfirmedRules, loadLastGameRules, normalizeGameRules, saveLastGameRules,
  type GameRules, type RulesStorage,
} from '../model/rules.ts';

const confirmedRuleIds = [
  'matchFormat', 'cpuDifficulty', 'redDora', 'kuitan', 'winCondition', 'atozuke', 'riichi', 'ippatsu',
  'uraDora', 'kanDora', 'normalDraw', 'dealerTenpaiRenchan', 'kyuushuKyuuhai', 'fourWinds', 'fourRiichi',
  'fourKans', 'agariYame', 'tenpaiYame', 'doubleYakuman', 'renhou', 'pao', 'multipleRon',
  'tripleRonAbortiveDraw', 'matchEnd',
] as const;
type ConfirmedRuleId = (typeof confirmedRuleIds)[number];

const booleanDescriptionKeys: Partial<Record<ConfirmedRuleId, keyof GameRules>> = {
  redDora: 'redDora', kuitan: 'kuitan', ippatsu: 'ippatsu', uraDora: 'uraDora', kanDora: 'kanDora',
  dealerTenpaiRenchan: 'dealerTenpaiRenchan', kyuushuKyuuhai: 'kyuushuKyuuhai', fourWinds: 'fourWinds',
  fourRiichi: 'fourRiichi', fourKans: 'fourKans', agariYame: 'agariYame', tenpaiYame: 'tenpaiYame',
  doubleYakuman: 'doubleYakuman', pao: 'pao', multipleRon: 'multipleRon',
  tripleRonAbortiveDraw: 'tripleRonAbortiveDraw',
};

function confirmedRuleVariant(id: ConfirmedRuleId, rules: GameRules): number {
  if (id === 'matchFormat' || id === 'matchEnd') return rules.matchFormat === 'tonnan' ? 1 : 2;
  if (id === 'cpuDifficulty') return rules.cpuDifficulty === 'beginner' ? 1 : rules.cpuDifficulty === 'advanced' ? 2 : 3;
  if (id === 'winCondition' || id === 'renhou') return rules.renhou === 'mangan' ? 1 : 2;
  const booleanKey = booleanDescriptionKeys[id];
  if (booleanKey) return Boolean(rules[booleanKey]) ? 1 : 2;
  return 1;
}

/** Render-facing localization; the shared rules model stays free of UI/i18n imports. */
export function describeLocalizedRules(rulesValue: unknown): readonly Readonly<{ id: ConfirmedRuleId; label: string; value: string }>[] {
  const rules = normalizeGameRules(rulesValue);
  const sourceRows = describeConfirmedRules(rules);
  if (sourceRows.length !== confirmedRuleIds.length) throw new Error('Confirmed rules description list changed; update the UI mapping.');
  return sourceRows.map((_entry, index) => {
    const id = confirmedRuleIds[index]!;
    const labelKey = `rules.confirmed.${id}.label` as MessageKey;
    const valueKey = `rules.confirmed.${id}.value${confirmedRuleVariant(id, rules)}` as MessageKey;
    const translateFixedRuleText = t as (key: MessageKey, parameters?: Record<string, string | number>) => string;
    return { id, label: translateFixedRuleText(labelKey), value: translateFixedRuleText(valueKey) };
  });
}

export class RulePreferences {
  private value: GameRules;
  private readonly storage?: RulesStorage | null;
  constructor(storage?: RulesStorage | null) { this.storage = storage; this.value = loadLastGameRules(storage); }
  get current(): GameRules { return this.value; }
  resetToLastStarted(): GameRules { this.value = loadLastGameRules(this.storage); return this.value; }
  commit(value: unknown): GameRules { this.value = normalizeGameRules(value); return this.value; }
  acceptedStart(value: unknown): GameRules {
    this.value = normalizeGameRules(value);
    saveLastGameRules(this.value, this.storage);
    return this.value;
  }
}

export function renderRulesList(root: HTMLElement, rules: unknown, label = t('rules.confirmed.current')): void {
  root.replaceChildren();
  const list = document.createElement('dl');
  list.className = 'confirmed-rules-list';
  for (const entry of describeLocalizedRules(rules)) {
    const row = document.createElement('div');
    row.className = 'confirmed-rule-row';
    const term = document.createElement('dt');
    term.textContent = entry.label;
    const description = document.createElement('dd');
    description.textContent = entry.value;
    row.append(term, description);
    list.append(row);
  }
  root.append(list);
  root.setAttribute('aria-label', label);
}

/** The same inline editor is mounted in the offline and online creation dialogs. */
export class RuleEditor {
  private readonly root: HTMLElement | null;
  private readonly formatOptions: HTMLFieldSetElement | null;
  private readonly difficultyOptions: HTMLFieldSetElement | null;
  private readonly optionalRules: HTMLFieldSetElement | null;
  private readonly fixedRules: HTMLElement | null;
  private readonly preferences: RulePreferences;
  constructor(rootSelector: string, preferences: RulePreferences) {
    this.root = document.querySelector<HTMLElement>(rootSelector);
    this.preferences = preferences;
    if (!this.root) { this.formatOptions = null; this.difficultyOptions = null; this.optionalRules = null; this.fixedRules = null; return; }
    this.formatOptions = document.createElement('fieldset');
    this.formatOptions.className = 'match-format-options';
    const legend = document.createElement('legend');
    legend.textContent = t('rules.editor.matchFormat');
    this.formatOptions.append(legend);
    for (const [value, text] of [
      ['tonpu', t('rules.format.tonpu')],
      ['tonnan', t('rules.format.tonnan')],
    ]) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `${this.root.id}-match-format`;
      input.value = value;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        const rules = normalizeGameRules({ ...this.preferences.current, matchFormat: input.value });
        this.preferences.commit(rules);
        this.renderFixedRules(rules);
      });
      label.append(input, document.createTextNode(` ${text}`));
      this.formatOptions.append(label);
    }
    this.difficultyOptions = document.createElement('fieldset');
    this.difficultyOptions.className = 'cpu-difficulty-options';
    const difficultyLegend = document.createElement('legend');
    difficultyLegend.textContent = t('rules.editor.cpuDifficulty');
    this.difficultyOptions.append(difficultyLegend);
    for (const [value, title] of [
      ['beginner', t('rules.difficulty.beginner')],
      ['standard', t('rules.difficulty.standard')],
      ['advanced', t('rules.difficulty.advanced')],
    ] as const) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio'; input.name = `${this.root.id}-cpu-difficulty`; input.value = value;
      input.addEventListener('change', () => {
        if (input.checked) this.preferences.commit({ ...this.preferences.current, cpuDifficulty: value });
      });
      label.append(input, document.createTextNode(` ${title}`));
      this.difficultyOptions.append(label);
    }
    this.optionalRules = document.createElement('fieldset');
    this.optionalRules.className = 'optional-rule-options';
    const optionalLegend = document.createElement('legend');
    optionalLegend.textContent = t('rules.editor.optional');
    this.optionalRules.append(optionalLegend);
    const options = [
      ['redDora', t('rules.options.redDora.label'), t('rules.options.redDora.description')],
      ['kuitan', t('rules.options.kuitan.label'), t('rules.options.kuitan.description')],
      ['uraDora', t('rules.options.uraDora.label'), t('rules.options.uraDora.description')],
      ['ippatsu', t('rules.options.ippatsu.label'), t('rules.options.ippatsu.description')],
      ['kanDora', t('rules.options.kanDora.label'), t('rules.options.kanDora.description')],
      ['dealerTenpaiRenchan', t('rules.options.dealerTenpaiRenchan.label'), t('rules.options.dealerTenpaiRenchan.description')],
      ['kyuushuKyuuhai', t('rules.options.kyuushuKyuuhai.label'), t('rules.options.kyuushuKyuuhai.description')],
      ['fourWinds', t('rules.options.fourWinds.label'), t('rules.options.fourWinds.description')],
      ['fourRiichi', t('rules.options.fourRiichi.label'), t('rules.options.fourRiichi.description')],
      ['fourKans', t('rules.options.fourKans.label'), t('rules.options.fourKans.description')],
      ['agariYame', t('rules.options.agariYame.label'), t('rules.options.agariYame.description')],
      ['tenpaiYame', t('rules.options.tenpaiYame.label'), t('rules.options.tenpaiYame.description')],
      ['doubleYakuman', t('rules.options.doubleYakuman.label'), t('rules.options.doubleYakuman.description')],
      ['renhou', t('rules.options.renhou.label'), t('rules.options.renhou.description')],
      ['pao', t('rules.options.pao.label'), t('rules.options.pao.description')],
      ['multipleRon', t('rules.options.multipleRon.label'), t('rules.options.multipleRon.description')],
      ['tripleRonAbortiveDraw', t('rules.options.tripleRonAbortiveDraw.label'), t('rules.options.tripleRonAbortiveDraw.description')],
    ] as const;
    for (const [key, title, hint] of options) {
      const label = document.createElement('label');
      label.className = 'optional-rule-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.ruleKey = key;
      input.addEventListener('change', () => {
        this.preferences.commit({ ...this.preferences.current, [key]: key === 'renhou'
          ? input.checked ? 'mangan' : 'off' : input.checked });
        this.renderFixedRules(this.preferences.current);
      });
      const content = document.createElement('span');
      const name = document.createElement('strong'); name.textContent = title;
      const description = document.createElement('small'); description.textContent = hint;
      content.append(name, description); label.append(input, content); this.optionalRules.append(label);
    }
    const fixedSection = document.createElement('section');
    fixedSection.className = 'rule-settings-fixed';
    const heading = document.createElement('h3');
    heading.textContent = t('rules.editor.fixed');
    this.fixedRules = document.createElement('div');
    this.fixedRules.className = 'rule-settings-fixed-list';
    fixedSection.append(heading, this.fixedRules);
    this.root.replaceChildren(this.formatOptions, this.difficultyOptions, this.optionalRules, fixedSection);
    this.update(preferences.current);
  }
  update(rules: unknown = this.preferences.current): void {
    if (!this.root || !this.formatOptions || !this.optionalRules) return;
    const normalized = normalizeGameRules(rules);
    this.formatOptions.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach(input => {
      input.checked = input.value === normalized.matchFormat;
    });
    this.difficultyOptions?.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach(input => {
      input.checked = input.value === normalized.cpuDifficulty;
    });
    this.optionalRules.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(input => {
      const key = input.dataset.ruleKey as keyof GameRules | undefined;
      if (key === 'renhou') input.checked = normalized.renhou === 'mangan';
      else if (key && key !== 'schemaVersion' && key !== 'matchFormat') input.checked = Boolean(normalized[key]);
    });
    this.renderFixedRules(normalized);
  }
  refreshLanguage(): void {
    if (!this.root || !this.formatOptions || !this.difficultyOptions || !this.optionalRules) return;
    const fixedText = t as (key: MessageKey) => string;
    this.formatOptions.querySelector('legend')!.textContent = t('rules.editor.matchFormat');
    this.formatOptions.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach(input => {
      const key = input.value === 'tonnan' ? 'rules.format.tonnan' : 'rules.format.tonpu';
      const label = input.parentElement!;
      label.lastChild!.textContent = ` ${t(key)}`;
    });
    this.difficultyOptions.querySelector('legend')!.textContent = t('rules.editor.cpuDifficulty');
    this.difficultyOptions.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach(input => {
      const key = `rules.difficulty.${input.value}` as MessageKey;
      input.parentElement!.lastChild!.textContent = ` ${fixedText(key)}`;
    });
    this.optionalRules.querySelector('legend')!.textContent = t('rules.editor.optional');
    this.optionalRules.querySelectorAll<HTMLInputElement>('input[data-rule-key]').forEach(input => {
      const key = input.dataset.ruleKey!;
      const label = input.closest('label')!;
      label.querySelector('strong')!.textContent = fixedText(`rules.options.${key}.label` as MessageKey);
      label.querySelector('small')!.textContent = fixedText(`rules.options.${key}.description` as MessageKey);
    });
    this.fixedRules?.parentElement?.querySelector('h3')?.replaceChildren(t('rules.editor.fixed'));
    this.renderFixedRules(this.preferences.current);
  }
  setDisabled(disabled: boolean): void {
    if (this.formatOptions) this.formatOptions.disabled = disabled;
    if (this.difficultyOptions) this.difficultyOptions.disabled = disabled;
    if (this.optionalRules) this.optionalRules.disabled = disabled;
  }
  private renderFixedRules(rules: GameRules): void {
    if (!this.fixedRules) return;
    const editable = new Set(['matchFormat', 'cpuDifficulty', 'redDora', 'kuitan', 'uraDora', 'ippatsu', 'kanDora', 'dealerTenpaiRenchan', 'kyuushuKyuuhai', 'fourWinds', 'fourRiichi', 'fourKans', 'agariYame', 'tenpaiYame', 'doubleYakuman', 'renhou', 'pao', 'multipleRon', 'tripleRonAbortiveDraw']);
    const rows = describeLocalizedRules(rules).filter(entry => !editable.has(entry.id));
    const list = document.createElement('dl');
    list.className = 'confirmed-rules-list';
    for (const entry of rows) {
      const row = document.createElement('div');
      row.className = 'confirmed-rule-row';
      const term = document.createElement('dt'); term.textContent = entry.label;
      const description = document.createElement('dd'); description.textContent = entry.value;
      row.append(term, description); list.append(row);
    }
    this.fixedRules.replaceChildren(list);
  }
}

let activeReadOnlyRules: { rules: unknown; source: 'online' | 'offline' } | null = null;

export function refreshOpenReadOnlyRules(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#online-rules-dialog');
  if (!dialog?.open || !activeReadOnlyRules) return;
  const { rules, source } = activeReadOnlyRules;
  document.querySelector<HTMLElement>('#online-rules-readonly-label')!.textContent =
    t(source === 'offline' ? 'rules.readonly.offline' : 'rules.readonly.online');
  renderRulesList(document.querySelector<HTMLElement>('#online-rules-list')!, rules,
    t(source === 'offline' ? 'rules.accessibility.offline' : 'rules.accessibility.online'));
}

/** Shared offline/online viewer. The legacy online IDs are kept for existing callers. */
export function openReadOnlyRules(trigger: HTMLButtonElement, rules: unknown, source: 'online' | 'offline' = 'online'): void {
  const dialog = document.querySelector<HTMLDialogElement>('#online-rules-dialog')!;
  if (dialog.open) return;
  activeReadOnlyRules = { rules, source };
  const title = document.querySelector<HTMLElement>('#online-rules-readonly-label')!;
  title.textContent = source === 'offline'
    ? t('rules.readonly.offline')
    : t('rules.readonly.online');
  const list = document.querySelector<HTMLElement>('#online-rules-list')!;
  renderRulesList(list, rules, source === 'offline' ? t('rules.accessibility.offline') : t('rules.accessibility.online'));
  const close = document.querySelector<HTMLButtonElement>('#online-rules-close')!;
  close.onclick = () => dialog.close();
  const focusTarget = source === 'offline'
    ? document.querySelector<HTMLButtonElement>('#main-menu-toggle') ?? trigger
    : trigger;
  dialog.onclose = () => { activeReadOnlyRules = null; focusTarget.focus({ preventScroll: true }); };
  dialog.showModal();
  list.scrollTop = 0;
  close.focus({ preventScroll: true });
}
