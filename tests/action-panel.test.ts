import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TILE_KINDS, ordinaryTile } from '../src/model/tile.ts';
import { diagnosticLog } from '../src/online/diagnostics.ts';
import { CandidateSelection } from '../src/ui/candidate-selection.ts';
import {
  ACTION_PANEL_TEMPLATE_PARTS,
  ActionPanel,
  type ActionPanelHandler,
  type ActionPanelOptions,
  type ActionChoiceOption,
  actionChoicesForDisplay,
  type ActionPanelEvent,
  type ActionPanelState,
  type ActionPanelPart,
  type ActionPanelTrace,
} from '../src/ui/action-panel.ts';

class FakeClassList {
  readonly values = new Set<string>();
  add(...names: string[]): void { names.forEach(name => this.values.add(name)); }
  toggle(name: string, force?: boolean): void {
    if (force ?? !this.values.has(name)) this.values.add(name);
    else this.values.delete(name);
  }
  remove(...names: string[]): void { names.forEach(name => this.values.delete(name)); }
}

class FakeElement {
  id = '';
  open = false;
  hidden = false;
  disabled = false;
  focused = false;
  textContent = '';
  innerHTML = '';
  className = '';
  type = '';
  tabIndex = 0;
  parent: FakeElement | null = null;
  get parentElement(): FakeElement | null { return this.parent; }
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly styleValues = new Map<string, string>();
  readonly style = { setProperty: (name: string, value: string) => { this.styleValues.set(name, value); },
    removeProperty: (name: string) => { this.styleValues.delete(name); } };
  readonly children: unknown[] = [];
  readonly content: { firstElementChild: FakeElement };
  readonly classList = new FakeClassList();
  readonly listeners = new Map<string, (event: Event) => void>();
  scrolled = false;

  private readonly documentLike: { activeElement: FakeElement | null };
  getClientRects(): readonly object[] { return [{}]; }
  getBoundingClientRect(): DOMRect { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 } as DOMRect; }
  constructor(documentLike: { activeElement: FakeElement | null }) {
    this.documentLike = documentLike;
    this.content = { firstElementChild: this };
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.children.flatMap(child => child instanceof FakeElement
      ? [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)] : []);
  }
  querySelector(selector: string): FakeElement | null { return this.querySelectorAll(selector)[0] ?? null; }
  matches(selector: string): boolean {
    if (selector === '[data-panel-part]') return Boolean(this.dataset.panelPart);
    if (selector === 'button[data-action-choice]:not(:disabled)') return Boolean(this.dataset.actionChoice) && !this.disabled;
    return false;
  }
  addEventListener(name: string, callback: (event: Event) => void): void { this.listeners.set(name, callback); }
  showModal(): void { this.open = true; }
  close(): void { this.open = false; }
  replaceChildren(...children: unknown[]): void {
    for (const child of this.children) if (child instanceof FakeElement) child.parent = null;
    this.children.splice(0, this.children.length, ...children);
    for (const child of children) if (child instanceof FakeElement) child.parent = this;
  }
  append(...children: unknown[]): void {
    for (const child of children) {
      if (child instanceof FakeElement && child.parent) {
        const siblings = child.parent.children;
        const index = siblings.indexOf(child);
        if (index >= 0) siblings.splice(index, 1);
      }
    }
    this.children.push(...children);
    for (const child of children) if (child instanceof FakeElement) child.parent = this;
  }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  focus(): void { this.focused = true; this.documentLike.activeElement = this; }
  blur(): void { this.focused = false; if (this.documentLike.activeElement === this) this.documentLike.activeElement = null; }
  scrollIntoView(): void { this.scrolled = true; }
  contains(candidate: unknown): boolean {
    for (let node = candidate instanceof FakeElement ? candidate : null; node; node = node.parent) if (node === this) return true;
    return false;
  }
  closest(selector: string): FakeElement | null {
    if (selector.includes('data-action-choice') && this.dataset.actionChoice) return this;
    if (selector.includes('data-panel-action') && this.dataset.panelAction) return this;
    return this.parent?.closest(selector) ?? null;
  }
}

function panelFixture(handler: ActionPanelHandler = () => {}, options: ActionPanelOptions = {}) {
  const queried = new Map<string, FakeElement>();
  const doc = {
    activeElement: null as FakeElement | null,
    createElement: (_tag: string) => new FakeElement(doc),
    createTextNode: (text: string) => text,
    documentElement: { classList: new FakeClassList() },
    querySelector: (selector: string) => queried.get(selector) ?? null,
  };
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalElement = Object.getOwnPropertyDescriptor(globalThis, 'Element');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  Object.defineProperty(globalThis, 'Element', { configurable: true, value: FakeElement });
  const root = new FakeElement(doc);
  root.dataset.panelPart = 'root';
  const parts = new Map<string, FakeElement>();
  const parents: Record<string, string> = {
    'call-status': 'call-controls', 'call-pon': 'call-controls', 'call-kan': 'call-controls', 'call-chi': 'call-controls', 'pass-call': 'call-controls',
    'candidate-options': 'candidate-controls', 'candidate-back': 'candidate-controls',
    'action-status': 'normal-controls', 'discard': 'normal-controls', 'riichi': 'normal-controls', 'tsumo': 'normal-controls',
    'kan-toggle': 'normal-controls', 'kyuushu': 'normal-controls', 'round-actions': 'normal-controls',
    'ron-status': 'ron-controls', ron: 'ron-controls', 'pass-ron': 'ron-controls',
    'show-result': 'round-actions', 'next-round': 'round-actions',
  };
  for (const part of ACTION_PANEL_TEMPLATE_PARTS) {
    if (part === 'root') continue;
    const node = new FakeElement(doc);
    node.dataset.panelPart = part;
    if (part === 'candidate-back') node.textContent = '戻る';
    if (['call-controls', 'candidate-controls', 'normal-controls', 'ron-controls', 'round-actions'].includes(part)) node.hidden = true;
    parts.set(part, node);
  }
  for (const [part, node] of parts) {
    const parent = parts.get(parents[part] ?? '') ?? root;
    node.parent = parent;
    parent.children.push(node);
  }
  const panel = new ActionPanel(root as unknown as HTMLElement, handler, options);
  return {
    panel,
    root,
    parts,
    restore() {
      if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
      else Reflect.deleteProperty(globalThis, 'document');
      if (originalElement) Object.defineProperty(globalThis, 'Element', originalElement);
      else Reflect.deleteProperty(globalThis, 'Element');
    },
  };
}

function state(overrides: Partial<ActionPanelState> = {}): ActionPanelState {
  const labels: Record<ActionPanelPart, string> = {
    discard: '打牌する', riichi: 'リーチ', tsumo: 'ツモ和了', kyuushu: '九種九牌', 'kan-toggle': 'カン',
    'call-pon': 'ポン', 'call-kan': 'カン', 'call-chi': 'チー',
    ron: 'ロン和了', 'pass-ron': '見逃す', 'pass-call': '見送る',
    'next-round': '次の局へ', 'show-result': '局の結果', 'show-match-result': '順位確認',
  };
  const buttons = Object.fromEntries(Object.entries(labels).map(([part, label]) => [part, {
    visible: false, enabled: false, label,
  }])) as ActionPanelState['buttons'];
  return {
    buttons,
    actionStatus: '牌を選択してください。',
    progressing: false,
    callGroup: { visible: false, status: '', options: [] },
    kanGroup: { visible: false, status: '', options: [] },
    ronGroup: { visible: false, status: '' },
    roundActionsVisible: false,
    ronPending: false,
    gameEnded: false,
    resultAvailable: false,
    ...overrides,
  };
}

test('immediate CandidateSelection uses the option operation when the group default differs', () => {
  const fixture = panelFixture();
  try {
    const choices: unknown[] = [];
    const selection = new CandidateSelection(fixture.parts.get('candidate-controls')! as unknown as HTMLElement,
      fixture.parts.get('candidate-options')! as unknown as HTMLElement, choice => choices.push(choice));
    selection.show([{ id: 'kakan-only', label: '加カン', operationType: 'kakan', tiles: [], enabled: true }],
      'ankan', false, 'select');
    assert.deepEqual(choices, [{ id: 'kakan-only', operationType: 'kakan', candidateId: 'kakan-1', button: null }]);
  } finally { fixture.restore(); }
});

for (const operation of ['ankan', 'kakan'] as const) {
  test(`single ${operation} commits only on Kan press, preserves input trace and recovers without automatic retry`, () => {
    const events: ActionPanelEvent[] = [];
    const traces: ActionPanelTrace[] = [];
    const fixture = panelFixture((event, trace) => { events.push(event); traces.push(trace); });
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { scrollX: 0, scrollY: 0 } });
    diagnosticLog.clear();
    try {
      const option: ActionChoiceOption = { id: 'private-kan-option', operationType: operation,
        label: operation === 'ankan' ? '暗カン' : '加カン', tiles: [], enabled: true };
      const ready = state({
        buttons: { ...state().buttons, 'kan-toggle': { visible: true, enabled: true, label: 'カン' } },
        kanGroup: { visible: false, status: '', options: [option] },
      });
      const toggle = fixture.parts.get('kan-toggle')!;
      const click = () => fixture.root.listeners.get('click')!({ target: toggle, detail: 1 } as unknown as Event);
      fixture.panel.update(ready);
      fixture.panel.update(ready);
      assert.deepEqual(events, [], 'rendering legal candidates must never declare kan');
      fixture.root.listeners.get('pointerdown')!({ target: toggle } as unknown as Event);
      click();
      click();
      assert.deepEqual(events, [{ type: 'select-kan', optionId: option.id }]);
      assert.equal(fixture.parts.get('candidate-controls')!.hidden, true);
      assert.equal(fixture.parts.get('candidate-back')!.hidden, true);
      assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
      assert.equal(fixture.root.classList.values.has('candidate-active'), false);
      assert.equal(toggle.disabled, true);
      const pointer = diagnosticLog.all().find(entry => entry.event === 'action_panel_pointer_received');
      assert.equal(traces[0]!.operationId, pointer!.details.operationId);
      assert.equal(traces[0]!.actionType, operation);
      assert.equal(traces[0]!.candidateId, `${operation}-1`);
      assert.equal(JSON.stringify(diagnosticLog.all()).includes(option.id), false);

      fixture.panel.update({ ...ready, progressing: true, actionStatus: 'server pending',
        buttons: { ...ready.buttons, 'kan-toggle': { visible: true, enabled: false, label: 'カン' } },
        kanGroup: { ...ready.kanGroup, options: [{ ...option, enabled: false }] } });
      click();
      assert.equal(events.length, 1, 'pending render must not execute again');
      for (const notice of ['操作が拒否されました。', '操作がタイムアウトしました。']) {
        const before = events.length;
        fixture.panel.update({ ...ready, actionStatus: notice });
        assert.equal(events.length, before, 'recovery render must not retry automatically');
        assert.equal(toggle.disabled, false);
        assert.equal(toggle.attributes.has('aria-busy'), false);
        click();
        assert.equal(events.length, before + 1, 'retry requires another button press');
      }
    } finally {
      if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
      else Reflect.deleteProperty(globalThis, 'window');
      diagnosticLog.clear(); fixture.restore();
    }
  });
}

test('Kan press ignores zero executable options and preserves distinct mixed kan candidates', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  try {
    const options: ActionChoiceOption[] = [
      { id: 'ankan-a', operationType: 'ankan', label: '暗カン', tiles: [], enabled: true },
      { id: 'kakan-b', operationType: 'kakan', label: '加カン', tiles: [], enabled: true },
    ];
    const ready = state({ buttons: { ...state().buttons, 'kan-toggle': { visible: true, enabled: true, label: 'カン' } } });
    const click = (part: string) => fixture.root.listeners.get('click')!({ target: fixture.parts.get(part)! } as unknown as Event);
    for (const unavailable of [[], options.map(option => ({ ...option, enabled: false }))]) {
      fixture.panel.update({ ...ready, kanGroup: { visible: false, status: '', options: unavailable } });
      click('kan-toggle');
      assert.deepEqual(events, []);
    }
    fixture.panel.update({ ...ready, kanGroup: { visible: false, status: '', options } });
    click('kan-toggle');
    assert.deepEqual(events, [{ type: 'kan-toggle' }]);
    fixture.panel.update({ ...ready, kanGroup: { visible: true, status: '', options } });
    const buttons = fixture.parts.get('candidate-options')!.children as FakeElement[];
    assert.deepEqual(buttons.map(button => button.dataset.candidateId), ['ankan-1', 'kakan-2']);
    fixture.root.listeners.get('click')!({ target: buttons[1] } as unknown as Event);
    assert.deepEqual(events.at(-1), { type: 'select-kan', optionId: 'kakan-b' });
  } finally { fixture.restore(); }
});

test('ActionPanel applies visibility, availability, labels, groups, messages, and mode-independent classes', () => {
  const fixture = panelFixture();
  try {
    fixture.panel.update(state({
      buttons: {
        ...state().buttons,
        discard: { visible: true, enabled: false, label: '打牌する' },
        riichi: { visible: true, enabled: true, label: 'リーチ' },
        tsumo: { visible: false, enabled: false, label: 'ツモ和了' },
      },
      callGroup: { visible: true, status: '鳴き判断の残り 10 秒です。', options: [] },
      actionStatus: '操作を選択してください。',
      ronPending: true,
      resultAvailable: true,
    }));

    assert.equal(fixture.parts.get('discard')!.hidden, false);
    assert.equal(fixture.parts.get('discard')!.disabled, true);
    assert.equal(fixture.parts.get('discard')!.textContent, '打牌する');
    assert.equal(fixture.parts.get('riichi')!.hidden, false);
    assert.equal(fixture.parts.get('riichi')!.disabled, false);
    assert.equal(fixture.parts.get('tsumo')!.hidden, true);
    assert.equal(fixture.parts.get('call-controls')!.hidden, false);
    assert.equal(fixture.parts.get('call-status')!.textContent, '鳴き判断の残り 10 秒です。');
    assert.equal(fixture.parts.get('action-status')!.textContent, '操作を選択してください。');
    assert.equal(fixture.root.classList.values.has('ron-pending'), true);
    assert.equal(fixture.root.classList.values.has('result-available'), true);

    fixture.panel.update(state({ buttons: {
      ...state().buttons,
      discard: { visible: true, enabled: true, label: 'ツモ切り' },
    } }));
    assert.equal(fixture.parts.get('discard')!.disabled, false);
    assert.equal(fixture.parts.get('discard')!.textContent, 'ツモ切り');
    assert.equal(fixture.parts.get('call-controls')!.hidden, true);
  } finally { fixture.restore(); }
});

test('ActionPanel keeps one countdown in the decision group while it updates and clears', () => {
  const fixture = panelFixture();
  const remaining = '鳴き判断の残り';
  const visibleCountdowns = () => ['call-status', 'ron-status', 'action-status']
    .filter(part => fixture.parts.get(part)!.textContent.includes(remaining));
  try {
    const option: ActionChoiceOption = { id: 'chi-1', label: 'チー', operationType: 'chi', tiles: [], enabled: true };
    fixture.panel.update(state({
      buttons: { ...state().buttons, 'pass-call': { visible: true, enabled: true, label: '見送る' } },
      callGroup: { visible: true, status: '鳴き判断の残り 10 秒です。', options: [option] },
      actionStatus: '鳴き判断を待っています。',
    }));
    assert.deepEqual(visibleCountdowns(), ['call-status']);
    assert.equal(fixture.parts.get('call-status')!.textContent, '鳴き判断の残り 10 秒です。');
    assert.equal(fixture.parts.get('pass-call')!.textContent, '見送る');

    fixture.panel.update(state({
      buttons: { ...state().buttons, 'pass-call': { visible: true, enabled: true, label: '見送る' } },
      callGroup: { visible: true, status: '鳴き判断の残り 9 秒です。', options: [option] },
      actionStatus: '鳴き判断を待っています。',
    }));
    assert.deepEqual(visibleCountdowns(), ['call-status']);
    assert.equal(fixture.parts.get('call-status')!.textContent, '鳴き判断の残り 9 秒です。');

    fixture.panel.update(state());
    assert.deepEqual(visibleCountdowns(), []);
    assert.equal(fixture.parts.get('call-status')!.textContent, '');
    assert.equal(fixture.parts.get('call-controls')!.hidden, true);

    fixture.panel.update(state({
      ronGroup: { visible: true, status: 'ロン判断の残り 12 秒です。' },
      actionStatus: 'ロン判断を待っています。',
    }));
    assert.deepEqual(['ron-status', 'action-status'].filter(part => fixture.parts.get(part)!.textContent.includes('判断の残り')), ['ron-status']);

    fixture.panel.update(state());
    assert.equal(fixture.parts.get('ron-status')!.textContent, '');
    fixture.panel.update(state({
      callGroup: { visible: true, status: '鳴き判断の残り 15 秒です。', options: [option] },
      actionStatus: '鳴き判断を待っています。',
    }));
    assert.deepEqual(visibleCountdowns(), ['call-status']);
  } finally { fixture.restore(); }
});

test('ActionPanel delegates a single call candidate directly and locks duplicate taps while pending', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  try {
    const option: ActionChoiceOption = { id: 'call-1', label: 'ポン', operationType: 'pon', tiles: [], enabled: false };
    fixture.panel.update(state({
      buttons: {
        ...state().buttons,
        discard: { visible: true, enabled: false, label: '打牌する' },
        'pass-call': { visible: true, enabled: false, label: '見送る' },
      },
      callGroup: { visible: true, status: '回答を待っています。', options: [option] },
    }));
    const click = (target: FakeElement) => fixture.root.listeners.get('click')!({ target } as unknown as Event);
    click(fixture.parts.get('discard')!);
    click(fixture.parts.get('pass-call')!);
    click(fixture.parts.get('call-pon')!);
    assert.deepEqual(events, []);

    fixture.panel.update(state({
      buttons: { ...state().buttons, discard: { visible: true, enabled: true, label: '打牌する' } },
      callGroup: { visible: true, status: '', options: [{ ...option, enabled: true }] },
    }));
    const callButton = fixture.parts.get('call-pon')!;
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0, 'call candidates stay hidden until their type is selected');
    click(fixture.parts.get('discard')!);
    click(callButton);
    assert.deepEqual(events, [{ type: 'discard' }, { type: 'select-call', optionId: 'call-1' }]);
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0, 'single candidate selection does not open the candidate screen');
    assert.equal(fixture.parts.get('candidate-back')!.hidden, true, 'single candidate selection does not expose Back');
    click(callButton);
    assert.deepEqual(events, [{ type: 'discard' }, { type: 'select-call', optionId: 'call-1' }]);
    assert.equal(fixture.parts.get('action-status')!.focused, true);
  } finally { fixture.restore(); }
});

test('single chi and pon choices are selected by the pressed type with mixed option order', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  try {
    fixture.panel.update(state({ callGroup: { visible: true, status: '', options: [
      { id: 'pon-only', label: 'ポン', operationType: 'pon', tiles: [], enabled: true },
      { id: 'chi-only', label: 'チー', operationType: 'chi', tiles: [], enabled: true },
    ] } }));
    assert.deepEqual(events, [], 'candidates are not auto-selected before a button press');
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('call-chi')! } as unknown as Event);
    assert.deepEqual(events, [{ type: 'select-call', optionId: 'chi-only' }]);
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
    assert.equal(fixture.parts.get('candidate-back')!.hidden, true);

    fixture.panel.update(state());
    fixture.panel.update(state({ callGroup: { visible: true, status: '', options: [
      { id: 'pon-only', label: 'ポン', operationType: 'pon', tiles: [], enabled: true },
      { id: 'chi-1', label: 'チー', operationType: 'chi', tiles: [], enabled: true },
      { id: 'chi-2', label: 'チー', operationType: 'chi', tiles: [], enabled: true },
    ] } }));
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('call-pon')! } as unknown as Event);
    assert.deepEqual(events, [
      { type: 'select-call', optionId: 'chi-only' },
      { type: 'select-call', optionId: 'pon-only' },
    ], 'a single pon is immediate even when another type has multiple candidates');
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
  } finally { fixture.restore(); }
});

test('call candidate selection does not block a legal kan choice', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  try {
    fixture.panel.update(state({
      kanGroup: { visible: true, status: 'カンする面子を選択', options: [
        { id: 'ankan-1', label: '暗カン', operationType: 'ankan', tiles: [], enabled: true },
      ] },
    }));
    const kanChoice = fixture.parts.get('candidate-options')!.children[0] as FakeElement;
    assert.equal(fixture.parts.get('normal-controls')!.hidden, true, 'candidate selection hides all normal controls');
    fixture.root.listeners.get('click')!({ target: kanChoice } as unknown as Event);
    assert.deepEqual(events, [{ type: 'select-kan', optionId: 'ankan-1' }]);
  } finally { fixture.restore(); }
});

test('a multi-option call shows inline candidates for one type and Escape returns without answering', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  const face = (rank: 1 | 2) => ordinaryTile(TILE_KINDS.find(kind => kind.category === 'suited' && kind.suit === 'man' && kind.rank === rank)!);
  const options: ActionChoiceOption[] = [
    { id: 'pon-1', label: 'ポン', operationType: 'pon', tiles: [{ id: 'face-a', tile: face(1) }], enabled: true },
    { id: 'pon-2', label: 'ポン', operationType: 'pon', tiles: [{ id: 'face-b', tile: face(2) }], enabled: true },
    { id: 'chi-1', label: 'チー', operationType: 'chi', tiles: [], enabled: true },
  ];
  try {
    fixture.panel.update(state({ callGroup: { visible: true, status: '', options } }));
    const clickRoot = (target: FakeElement) => fixture.root.listeners.get('click')!({ target } as unknown as Event);
    clickRoot(fixture.parts.get('call-pon')!);
    let shown = fixture.parts.get('candidate-options')!.children as FakeElement[];
    assert.equal(shown.length, 2);
    assert.deepEqual(shown.map(option => option.dataset.candidateId), ['pon-1', 'pon-2']);
    assert.ok(shown.every(option => option.attributes.has('aria-label')));
    assert.ok(shown.every(option => option.dataset.optionId === undefined), 'physical option IDs stay in the component state, outside the DOM');
    assert.equal(fixture.parts.get('call-pon')!.hidden, true);
    assert.equal(fixture.parts.get('call-chi')!.hidden, true);
    assert.equal(fixture.parts.get('call-controls')!.hidden, true);
    assert.equal(fixture.parts.get('normal-controls')!.hidden, true);
    assert.equal(fixture.parts.get('candidate-back')!.textContent, '戻る');
    assert.equal(fixture.parts.get('candidate-back')!.hidden, false);
    assert.equal(fixture.parts.get('pass-call')!.hidden, true, 'pass is only available on the call-type screen');

    fixture.root.listeners.get('keydown')!({ key: 'Escape', preventDefault() {} } as unknown as Event);
    assert.deepEqual(events, [], 'returning to call types leaves the decision unanswered');
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
    assert.equal(fixture.parts.get('candidate-back')!.hidden, true);
    assert.equal(fixture.parts.get('pass-call')!.hidden, false);
    assert.equal(fixture.parts.get('call-pon')!.hidden, false);
    assert.equal(fixture.parts.get('call-controls')!.hidden, false);
    assert.equal(fixture.parts.get('normal-controls')!.hidden, false);
    clickRoot(fixture.parts.get('call-pon')!);
    shown = fixture.parts.get('candidate-options')!.children as FakeElement[];
    const chosen = shown.find(button => button.dataset.candidateId === 'pon-2')!;
    fixture.root.listeners.get('click')!({ target: chosen, detail: 1 } as unknown as Event);
    assert.deepEqual(events, [{ type: 'select-call', optionId: 'pon-2' }]);
    assert.equal(fixture.parts.get('candidate-back')!.disabled, true, 'candidate submission disables Back until the operation resolves');
    fixture.root.listeners.get('click')!({ target: chosen, detail: 1 } as unknown as Event);
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('candidate-back')! } as unknown as Event);
    fixture.root.listeners.get('keydown')!({ key: 'Escape', preventDefault() {} } as unknown as Event);
    assert.deepEqual(events, [{ type: 'select-call', optionId: 'pon-2' }], 'pending candidates cannot be confirmed or backed out twice');
  } finally {
    fixture.panel.update(state());
    fixture.restore();
  }
});

test('inline candidate selection only shows back; returning restores pass without answering', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  const face = (rank: 1 | 2) => ordinaryTile(TILE_KINDS.find(kind => kind.category === 'suited' && kind.suit === 'man' && kind.rank === rank)!);
  const options: ActionChoiceOption[] = [
    { id: 'chi-1', label: 'チー', operationType: 'chi', tiles: [{ id: 'one', tile: face(1) }], enabled: true },
    { id: 'chi-2', label: 'チー', operationType: 'chi', tiles: [{ id: 'two', tile: face(2) }], enabled: true },
  ];
  try {
    fixture.panel.clear();
    assert.equal(fixture.parts.get('candidate-back')!.textContent, '戻る', 'clearing a game must preserve the static back label');
    fixture.panel.update(state({
      buttons: { ...state().buttons, 'pass-call': { visible: true, enabled: true, label: '見送る' } },
      callGroup: { visible: true, status: '残り10秒', options },
    }));
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('call-chi')! } as unknown as Event);

    assert.equal(fixture.parts.get('candidate-back')!.hidden, false);
    assert.equal(fixture.parts.get('pass-call')!.hidden, true);
    assert.deepEqual(events, [], 'opening candidate selection does not answer the call window');

    fixture.root.listeners.get('click')!({ target: fixture.parts.get('candidate-back')! } as unknown as Event);
    assert.equal(fixture.parts.get('call-chi')!.hidden, false);
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
    assert.equal(fixture.parts.get('pass-call')!.hidden, false);
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('pass-call')! } as unknown as Event);
    assert.deepEqual(events, [{ type: 'pass-call' }]);
  } finally { fixture.restore(); }
});

test('ActionPanel marks pending static and dynamic actions busy, then clears the state on recovery', () => {
  let progressing = true;
  const fixture = panelFixture(() => {}, { getContext: () => ({ progressing }) });
  const option: ActionChoiceOption = { id: 'call-1', label: 'ポン', operationType: 'pon', tiles: [], enabled: false };
  try {
    fixture.panel.update(state({
      buttons: { ...state().buttons, discard: { visible: true, enabled: false, label: '打牌する' } },
      callGroup: { visible: true, status: '送信しています…', options: [option] },
    }));
    const discard = fixture.parts.get('discard')!;
    const call = fixture.parts.get('call-pon')!;
    assert.equal(discard.disabled, true);
    assert.equal(discard.attributes.get('aria-busy'), 'true');
    assert.equal(call.disabled, true);
    assert.equal(call.attributes.get('aria-busy'), 'true');
    assert.equal(call.hidden, false);

    progressing = false;
    fixture.panel.update(state({
      buttons: { ...state().buttons, discard: { visible: true, enabled: true, label: '打牌する' } },
      callGroup: { visible: true, status: '', options: [{ ...option, enabled: true }] },
    }));
    assert.equal(discard.attributes.has('aria-busy'), false);
    const recoveredCall = fixture.parts.get('call-pon')!;
    assert.equal(recoveredCall.disabled, false);
    assert.equal(recoveredCall.attributes.has('aria-busy'), false);
  } finally { fixture.restore(); }
});

test('every legal call and kan candidate receives the same primary role', () => {
  const fixture = panelFixture();
  const choices = (prefix: string, labels: string[]): ActionChoiceOption[] => labels.map((label, index) => ({
    id: `${prefix}-${index}`, label, operationType: ({ 'ポン': 'pon', 'チー': 'chi', '大明カン': 'daiminkan', '暗カン': 'ankan', '加カン': 'kakan' } as const)[label as 'ポン' | 'チー' | '大明カン' | '暗カン' | '加カン'], tiles: [], enabled: true,
  }));
  try {
    fixture.panel.update(state({ callGroup: { visible: true, status: '', options: choices('call', ['ポン', 'チー', '大明カン']) } }));
    for (const part of ['call-pon', 'call-kan', 'call-chi']) assert.equal(fixture.parts.get(part)!.hidden, false, `${part} is a visible type button`);
    fixture.panel.update(state({ kanGroup: { visible: true, status: '', options: choices('kan', ['暗カン', '加カン']) } }));
    const options = fixture.parts.get('candidate-options')!.children as FakeElement[];
    assert.equal(options.length, 2);
    assert.ok(options.every(button => button.className === 'candidate-option-button ui-button ui-button--a'));
    assert.ok(options.every(button => button.children.every(child => child instanceof FakeElement)));
    assert.equal(fixture.parts.get('candidate-back')!.textContent, '戻る');
    assert.equal(fixture.parts.get('normal-controls')!.hidden, true);
  } finally { fixture.restore(); }
});

test('call panel diagnostics correlate displayed choices and clicks without retaining internal tile IDs', () => {
  const events: ActionPanelEvent[] = [];
  const traces: Array<{ operationId: number; candidateId?: string; actionType: string }> = [];
  const fixture = panelFixture((event, trace) => { events.push(event); traces.push(trace); }, {
    getContext: () => ({ phase: 'awaiting-call', progressing: false }),
  });
  diagnosticLog.clear();
  try {
    const face = (rank: 5 | 6) => ordinaryTile(TILE_KINDS.find(kind => kind.category === 'suited' && kind.suit === 'man' && kind.rank === rank)!);
    const options: ActionChoiceOption[] = [
      { id: 'chi:man-5:private-tile-a', label: 'チー', operationType: 'chi', tiles: [{ id: 'private-a', tile: face(5) }], enabled: true },
      { id: 'chi:man-5:private-tile-b', label: 'チー', operationType: 'chi', tiles: [{ id: 'private-b', tile: face(6) }], enabled: true },
      { id: 'pon:man-5:private-tile-c', label: 'ポン', operationType: 'pon', tiles: [], enabled: true },
    ];
    fixture.panel.update(state({
      buttons: { ...state().buttons, 'pass-call': { visible: true, enabled: true, label: '見送る' } },
      callGroup: { visible: true, status: '', options },
    }));
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('call-chi')!, detail: 1 } as unknown as Event);
    const button = fixture.parts.get('candidate-options')!.children[0] as FakeElement;
    fixture.root.listeners.get('pointerdown')!({ target: button } as unknown as Event);
    fixture.root.listeners.get('click')!({ target: button, detail: 1 } as unknown as Event);

    assert.deepEqual(events, [{ type: 'select-call', optionId: options[0]!.id }]);
    assert.equal(typeof traces[0]?.operationId, 'number');
    assert.equal(traces[0]?.candidateId, 'chi-1');
    assert.equal(traces[0]?.actionType, 'chi');
    const entries = diagnosticLog.all();
    const displayed = entries.find(entry => entry.event === 'action_panel_displayed' && entry.details.panelType === 'candidate');
    const pointer = entries.find(entry => entry.event === 'action_panel_pointer_received' && entry.details.candidateId === 'chi-1');
    const click = entries.filter(entry => entry.event === 'action_panel_click_received' && entry.details.candidateId === 'chi-1').at(-1);
    assert.equal(displayed?.details.panelType, 'candidate');
    assert.equal(displayed?.details.actionType, 'chi');
    assert.equal(displayed?.details.candidateCount, 2);
    assert.equal(pointer?.details.operationId, click?.details.operationId);
    assert.equal(click?.details.candidateId, 'chi-1');
    assert.equal(click?.details.phase, 'awaiting-call');
    assert.equal(fixture.parts.get('candidate-options')!.dataset.signature?.includes('private'), false, 'DOM signatures must not expose physical option or tile IDs');
    assert.equal(JSON.stringify(entries).includes('private-tile'), false);
  } finally {
    diagnosticLog.clear();
    fixture.restore();
  }
});

test('ActionPanel manages ron focus and result actions centrally', () => {
  const fixture = panelFixture();
  try {
    fixture.panel.update(state({
      buttons: { ...state().buttons, ron: { visible: true, enabled: true, label: 'ロン和了' } },
      ronGroup: { visible: true, status: '' },
      roundActionsVisible: true,
    }));
    assert.equal(fixture.parts.get('ron')!.focused, true);
    assert.equal(fixture.parts.get('ron-controls')!.hidden, false);
    assert.equal(fixture.parts.get('ron-status')!.hidden, true);
    assert.equal(fixture.parts.get('round-actions')!.hidden, false);

    fixture.panel.update(state());
    assert.equal(fixture.parts.get('ron-controls')!.hidden, true);
    assert.equal(fixture.parts.get('ron')!.focused, false);
  } finally { fixture.restore(); }
});

test('ActionPanel clears stale operation state and can render the same choices again', () => {
  const fixture = panelFixture();
  try {
    const options: ActionChoiceOption[] = [{ id: 'call-1', label: 'ポン', operationType: 'pon', tiles: [], enabled: true }];
    fixture.panel.update(state({
      buttons: { ...state().buttons, discard: { visible: true, enabled: true, label: '打牌する' } },
      callGroup: { visible: true, status: '鳴き判断です。', options },
    }));
    assert.equal(fixture.parts.get('call-pon')!.hidden, false);
    fixture.panel.clear();
    assert.equal(fixture.parts.get('discard')!.hidden, true);
    assert.equal(fixture.parts.get('call-controls')!.hidden, true);
    assert.equal(fixture.parts.get('candidate-options')!.children.length, 0);
    fixture.panel.update(state({ callGroup: { visible: true, status: '', options } }));
    assert.equal(fixture.parts.get('call-pon')!.hidden, false);
  } finally { fixture.restore(); }
});


test('all candidate operations capture the ordinary area once and release its exact reserved height', () => {
  for (const operation of ['pon', 'chi', 'daiminkan', 'ankan', 'kakan'] as const) {
    const fixture = panelFixture();
    try {
      const isCall = ['pon', 'chi', 'daiminkan'].includes(operation);
      const label = { pon: 'ポン', chi: 'チー', daiminkan: '大明カン', ankan: '暗カン', kakan: '加カン' }[operation];
      const options: ActionChoiceOption[] = [1, 2].map(rank => ({
        id: `${operation}-${rank}`, operationType: operation, label, enabled: true,
        tiles: [{ id: `tile-${rank}`, tile: ordinaryTile(TILE_KINDS.find(kind => kind.category === 'suited' && kind.suit === 'man' && kind.rank === rank)!) }],
      }));
      const ordinary = state(isCall ? { callGroup: { visible: true, status: '', options } }
        : { kanGroup: { visible: false, status: '', options } });
      fixture.panel.update(ordinary);
      let measurements = 0;
      fixture.root.getBoundingClientRect = () => {
        measurements++;
        assert.equal(fixture.parts.get('normal-controls')!.hidden, false, `${operation}: capture before hiding normal area`);
        assert.equal(fixture.parts.get('call-controls')!.hidden, !isCall, `${operation}: capture before hiding type area`);
        return { top: 400, bottom: 508.25, height: 108.25 } as DOMRect;
      };
      const opened = isCall ? ordinary : { ...ordinary, kanGroup: { ...ordinary.kanGroup, visible: true } };
      if (isCall) {
        const part = operation === 'pon' ? 'call-pon' : operation === 'chi' ? 'call-chi' : 'call-kan';
        fixture.root.listeners.get('click')!({ target: fixture.parts.get(part)! } as unknown as Event);
      } else fixture.panel.update(opened);
      assert.equal(fixture.root.styleValues.get('--candidate-anchor-height'), '108.25px');
      assert.equal(fixture.root.classList.values.has('candidate-active'), true);
      fixture.panel.update(opened);
      assert.equal(measurements, 1, `${operation}: updates must preserve the original anchor`);
      fixture.root.listeners.get('click')!({ target: fixture.parts.get('candidate-back')! } as unknown as Event);
      assert.equal(fixture.root.classList.values.has('candidate-active'), false);
      assert.equal(fixture.root.styleValues.has('--candidate-anchor-height'), false);
      fixture.panel.update(opened);
      fixture.panel.clear();
      assert.equal(fixture.root.styleValues.has('--candidate-anchor-height'), false);
    } finally { fixture.restore(); }
  }
});

test('call selection and pending state use identifiers rather than translated labels', () => {
  const events: ActionPanelEvent[] = [];
  const fixture = panelFixture(event => events.push(event));
  try {
    const choice: ActionChoiceOption = { id: 'opaque', label: 'localized call', operationType: 'pon', tiles: [], enabled: true };
    const ready = state({ callGroup: { visible: true, status: '', options: [choice] } });
    fixture.panel.update(ready);
    assert.equal(fixture.parts.get('call-pon')!.hidden, false);
    fixture.root.listeners.get('click')!({ target: fixture.parts.get('call-pon')! } as unknown as Event);
    assert.deepEqual(events, [{ type: 'select-call', optionId: 'opaque' }]);
    fixture.panel.update({ ...ready, progressing: true, actionStatus: 'localized pending', callGroup: { ...ready.callGroup, options: [{ ...choice, enabled: false }] } });
    assert.equal(fixture.parts.get('call-pon')!.disabled, true);
    assert.equal(events.length, 1);
  } finally { fixture.restore(); }
});


test('call deduplication uses operation identifiers and keeps red tile variants', () => {
  const kind = TILE_KINDS.find(kind => kind.category === 'suited' && kind.suit === 'man' && kind.rank === 5)!;
  const ordinary = ordinaryTile(kind);
  const red = { ...ordinary, isRed: true };
  const option = (id: string, operationType: 'pon' | 'chi', label: string, tile: typeof ordinary): ActionChoiceOption => ({
    id, operationType, label, enabled: true, tiles: [{ id, tile }],
  });
  const all = [option('a', 'pon', 'same', ordinary), option('b', 'pon', 'different', ordinary),
    option('c', 'pon', 'same', red), option('d', 'chi', 'same', ordinary)];
  assert.deepEqual(actionChoicesForDisplay('call', all).map(choice => choice.id), ['a', 'c', 'd']);
});
