import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, createTranslator, formatNumber, getLocale, onLocaleChange, setLocale, t, validateCompleteLocaleResource, validateLocaleResource } from '../src/i18n/index.ts';
import { jaMessages, jaYakuNames } from '../src/i18n/ja.ts';
import { enMessages, enYakuNames } from '../src/i18n/en.ts';
import { DEFAULT_GAME_RULES, describeConfirmedRules } from '../src/model/rules.ts';
import { describeLocalizedRules } from '../src/ui/rule-settings.ts';
import { yakuDisplayName } from '../src/rendering/yaku-names.ts';
import { declarationLabel } from '../src/rendering/declaration-bubbles.ts';

describe('Japanese translation foundation', () => {
  it('validates the complete Japanese resources and literal yaku identifiers', () => {
    assert.doesNotThrow(() => validateLocaleResource({ intlLocale: 'ja-JP', messages: jaMessages, yaku: jaYakuNames }));
  });
  it('preserves Japanese score formatting and yaku labels', () => {
    assert.equal(t('result.score.points', { points: formatNumber(12345) }), '12,345点');
    assert.equal(formatNumber(-1200), '-1,200');
    assert.equal(yakuDisplayName('rinshan'), '嶺上開花');
    assert.equal(yakuDisplayName('double-riichi'), 'ダブル立直');
  });
  it('supports alternate word order and missing translations fall back to Japanese', () => {
    const translated = createTranslator('test', { 'result.score.points': 'points: {points}' });
    assert.equal(translated('result.score.points', { points: 12 }), 'points: 12');
    assert.equal(translated('online.connection.connected'), '接続中');
    assert.equal(createTranslator('unsupported')('online.connection.connected'), '接続中');
  });
  it('uses one registered locale for message, yaku and number, and falls back for unknown locales', () => {
    const registry = { test: { intlLocale: 'de-DE', messages: { 'result.score.points': 'Punkte {points}' }, yaku: { rinshan: 'After a kan' } } } as const;
    const testLocale = createI18n('test', registry);
    assert.equal(testLocale.t('result.score.points', { points: 1234 }), 'Punkte 1234');
    assert.equal(testLocale.yaku('rinshan'), 'After a kan');
    assert.equal(testLocale.yaku('ippatsu'), '一発');
    assert.equal(testLocale.number(1234), '1.234');
    const date = new Date('2026-11-29T12:34:00Z');
    const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
    assert.equal(createI18n().date(date, options), '2026/11/29 12:34');
    assert.equal(testLocale.date(date, options), '29.11.2026, 12:34');
    const fallback = createI18n('unknown', registry);
    assert.equal(fallback.yaku('rinshan'), '嶺上開花');
    assert.equal(fallback.number(1234), '1,234');
  });
  it('rejects invalid keys, missing parameters and invalid templates', () => {
    assert.throws(() => (t as (key: string) => string)('not-a-key'), /Unknown translation key/);
    assert.throws(() => (t as (key: string, params: object) => string)('result.score.points', {}), /Missing translation parameter/);
    assert.throws(() => createTranslator('test', { 'result.score.points': '{points} {other}' }), /Invalid translation parameters/);
    assert.throws(() => createTranslator('test', { 'result.score.points': '{points} {' }), /Unexpanded/);
    assert.throws(() => createI18n('test', { test: { intlLocale: 'ja-JP', messages: { unknown: 'bad' } } } as never), /Unknown translation key/);
    assert.throws(() => createI18n('test', { test: { intlLocale: 'ja-JP', yaku: { unknown: 'bad' } } } as never), /Invalid yaku translation/);
  });
});

describe('complete English product locale', () => {
  it('has exactly the Japanese message keys and Yaku IDs, with matching placeholders', () => {
    assert.deepEqual(Object.keys(enMessages).sort(), Object.keys(jaMessages).sort());
    assert.deepEqual(Object.keys(enYakuNames).sort(), Object.keys(jaYakuNames).sort());
    for (const key of Object.keys(jaMessages) as (keyof typeof jaMessages)[]) {
      const parameters = (value: string) => [...value.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/gu)].map(match => match[1]).sort();
      assert.deepEqual(parameters(enMessages[key]), parameters(jaMessages[key]), key);
    }
    assert.doesNotThrow(() => validateCompleteLocaleResource({ intlLocale: 'en-US', messages: enMessages, yaku: enYakuNames }));
  });
  it('rejects missing product entries while keeping runtime fallback for partial test locales', () => {
    assert.throws(() => validateCompleteLocaleResource({ intlLocale: 'en-US', messages: { 'result.score.points': '{points} points' }, yaku: enYakuNames }), /Missing translation key/);
    assert.throws(() => validateCompleteLocaleResource({ intlLocale: 'en-US', messages: enMessages, yaku: { riichi: 'Riichi' } }), /Missing yaku translation/);
    assert.throws(() => validateLocaleResource({ intlLocale: 'en-US', messages: { 'result.score.points': '{score} points' } }), /Invalid translation parameters/);
    assert.equal(createI18n('test', { test: { intlLocale: 'en-US', messages: {} } }).t('result.none'), 'なし');
  });
  it('formats Yaku, numbers and dates according to the selected locale', () => {
    const en = createI18n('en');
    const ja = createI18n('ja');
    assert.equal(en.t('result.score.points', { points: en.number(12345) }), '12,345 points');
    assert.equal(en.yaku('rinshan'), 'Rinshan Kaihou');
    assert.equal(en.yaku('sankantsu'), 'Three Kans');
    assert.equal(en.yaku('suukantsu'), 'Four Kans');
    assert.equal(ja.yaku('rinshan'), '嶺上開花');
    const date = new Date('2026-11-29T12:34:00Z');
    const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
    assert.equal(ja.date(date, options), '2026/11/29 12:34');
    assert.equal(en.date(date, options), '11/29/2026, 12:34');
  });
  it('updates stable translator functions immediately on explicit language changes', () => {
    const original = getLocale();
    let changes = 0;
    const unsubscribe = onLocaleChange(() => { changes += 1; });
    try {
      setLocale('en');
      assert.equal(getLocale(), 'en');
      assert.equal(t('action.riichi'), 'Riichi');
      assert.equal(declarationLabel('riichi'), 'Riichi');
      assert.equal(t('result.score.points', { points: formatNumber(1234) }), '1,234 points');
      setLocale('ja');
      assert.equal(t('result.score.points', { points: formatNumber(1234) }), '1,234点');
      assert.ok(changes >= 1);
      assert.throws(() => setLocale('fr' as never), /Unsupported locale/);
    } finally {
      unsubscribe();
      setLocale(original);
    }
  });
});

describe('fu labels retain fixed Japanese output', () => {
  it('renders each simple internal fu identifier', async () => {
    const { fuEntryLabel } = await import('../src/rendering/fu-label.ts');
    const examples = [
      ['base', '基本符'], ['menzen-ron', '門前ロン'], ['tsumo', 'ツモ'],
      ['pinfu-tsumo', '平和ツモ（20符固定）'], ['seven-pairs', '七対子（25符固定）'],
      ['open-ron-minimum', '副露ロン最低符'],
    ] as const;
    for (const [type, expected] of examples) assert.equal(fuEntryLabel({ type, fu: 2 }), expected);
    assert.equal(fuEntryLabel({ type: 'wait', wait: 'tanki', fu: 2 }), '単騎待ち');
  });
});


describe('localized confirmed rules', () => {
  it('keeps every Japanese label and conditional description equal to the independent model output', () => {
    const variants = [
      DEFAULT_GAME_RULES,
      { ...DEFAULT_GAME_RULES, matchFormat: 'tonnan' as const, cpuDifficulty: 'advanced' as const, redDora: false, kuitan: false, renhou: 'mangan' as const },
      { ...DEFAULT_GAME_RULES, ippatsu: false, uraDora: false, kanDora: false, dealerTenpaiRenchan: false,
        kyuushuKyuuhai: false, fourWinds: false, fourRiichi: false, fourKans: false, agariYame: false,
        tenpaiYame: false, doubleYakuman: false, pao: false, multipleRon: false, tripleRonAbortiveDraw: false },
    ];
    for (const rules of variants) {
      const expected = describeConfirmedRules(rules).map(({ label, value }) => ({ label, value }));
      const actual = describeLocalizedRules(rules).map(({ label, value }) => ({ label, value }));
      assert.deepEqual(actual, expected);
    }
  });
});
