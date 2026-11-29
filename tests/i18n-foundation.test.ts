import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, createTranslator, formatNumber, t, validateLocaleResource } from '../src/i18n/index.ts';
import { jaMessages, jaYakuNames } from '../src/i18n/ja.ts';
import { DEFAULT_GAME_RULES, describeConfirmedRules } from '../src/model/rules.ts';
import { describeLocalizedRules } from '../src/ui/rule-settings.ts';
import { yakuDisplayName } from '../src/rendering/yaku-names.ts';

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
