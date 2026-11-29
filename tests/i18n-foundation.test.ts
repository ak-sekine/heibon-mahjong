import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator, formatNumber, t } from '../src/i18n/index.ts';
import { yakuDisplayName } from '../src/rendering/yaku-names.ts';

describe('Japanese translation foundation', () => {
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
  it('rejects invalid keys, missing parameters and invalid templates', () => {
    assert.throws(() => (t as (key: string) => string)('not-a-key'), /Unknown translation key/);
    assert.throws(() => (t as (key: string, params: object) => string)('result.score.points', {}), /Missing translation parameter/);
    const invalid = createTranslator('test', { 'result.score.points': '{points} {other}' });
    assert.throws(() => invalid('result.score.points', { points: 1 }), /Invalid translation parameters/);
    const malformed = createTranslator('test', { 'result.score.points': '{points} {' });
    assert.throws(() => malformed('result.score.points', { points: 1 }), /Unexpanded/);
  });
});
