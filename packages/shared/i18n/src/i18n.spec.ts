import { describe, expect, it } from 'vitest';
import { LANGUAGES, createTranslator, isRtl, matchLanguage, matchLanguages } from './index.js';

describe('languages', () => {
  it('has unique codes and marks RTL scripts', () => {
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('he')).toBe(true);
    expect(isRtl('en')).toBe(false);
  });
  it('matches browser tags', () => {
    expect(matchLanguage('ru-RU')).toBe('ru');
    expect(matchLanguage('zh-Hant-TW')).toBe('zh-TW');
    expect(matchLanguage('pt')).toBe('pt-BR');
    expect(matchLanguage('xx')).toBe('en');
    expect(matchLanguages(['xx', 'de-AT', 'fr'])).toBe('de');
  });
});

describe('translator', () => {
  it('falls back to English and fills vars', () => {
    const t = createTranslator('uk', { 'Hi {name}': 'Привіт {name}' });
    expect(t.t('Hi {name}', { name: 'Ann' })).toBe('Привіт Ann');
    expect(t.t('Missing|button')).toBe('Missing');
  });
  it('uses CLDR plural categories', () => {
    const t = createTranslator('uk', {
      '{count} messages#one': '{count} повідомлення',
      '{count} messages#few': '{count} повідомлення',
      '{count} messages#many': '{count} повідомлень',
    });
    const forms = { one: '{count} message', other: '{count} messages' };
    expect(t.plural(5, forms)).toBe('5 повідомлень');
    expect(createTranslator('en').plural(1, forms)).toBe('1 message');
  });
});
