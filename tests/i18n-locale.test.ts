import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getPreferredLocale, LOCALE_STORAGE_KEY, resolveLocale, saveLocale, supportedBrowserLocale } from '../src/i18n/locale.ts';

describe('device language preference', () => {
  it('selects the first supported browser language, including regional tags', () => {
    assert.equal(supportedBrowserLocale('en-US'), 'en');
    assert.equal(supportedBrowserLocale('ja-JP'), 'ja');
    assert.equal(supportedBrowserLocale('en_GB'), null);
    assert.equal(resolveLocale(null, ['ja-JP']), 'ja');
    assert.equal(resolveLocale(null, ['en-GB']), 'en');
    assert.equal(resolveLocale(null, ['fr-FR', 'en-US', 'ja-JP']), 'en');
    assert.equal(resolveLocale(null, ['fr-FR', 'ja-JP', 'en-US']), 'ja');
    assert.equal(resolveLocale(null, ['fr-FR', 'zh-CN']), 'ja');
  });

  it('prioritizes a valid saved choice and ignores invalid saved values', () => {
    const storage = { getItem: (key: string) => {
      assert.equal(key, LOCALE_STORAGE_KEY);
      return 'ja';
    }, setItem() {} };
    assert.equal(getPreferredLocale({ storage, languages: ['en-US'] }), 'ja');
    assert.equal(resolveLocale('en', ['ja-JP']), 'en');
    assert.equal(resolveLocale('en-US', ['ja-JP']), 'ja');
    assert.equal(resolveLocale('{broken', ['en-US']), 'en');
  });

  it('continues when storage access fails and only writes explicit choices', () => {
    let writes = 0;
    const storage = {
      getItem(): string { throw new Error('blocked'); },
      setItem(key: string, value: string): void {
        assert.equal(key, LOCALE_STORAGE_KEY);
        assert.equal(value, 'en');
        writes += 1;
      },
    };
    assert.equal(getPreferredLocale({ storage, languages: ['en-GB'] }), 'en');
    assert.equal(writes, 0);
    saveLocale('en', storage);
    assert.equal(writes, 1);
    assert.doesNotThrow(() => saveLocale('ja', { ...storage, setItem() { throw new Error('blocked'); } }));
    assert.doesNotThrow(() => saveLocale('en', null));
    assert.throws(() => saveLocale('fr' as never, storage), /Unsupported locale/);
  });

  it('uses the single browser language when no preference list is supplied', () => {
    assert.equal(getPreferredLocale({ storage: null, language: 'en-US' }), 'en');
    assert.equal(getPreferredLocale({ storage: null, languages: ['ja-JP'], language: 'en-US' }), 'ja');
  });
});
