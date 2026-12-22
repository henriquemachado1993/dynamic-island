const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { SOURCE, readSource, loadScripts } = require('./load-scripts.js');

const languageFiles = readdirSync(join(SOURCE, 'lang')).map(file => `lang/${file}`);
const scripts = readdirSync(SOURCE).filter(file => file.endsWith('.js'));
const load = (lang, languages = ['pt-BR']) => loadScripts(['i18n.js', ...languageFiles], { cfg: { lang }, navigator: { languages } }, ['LANGUAGES', 'tr', 'languageInUse', 'oneDecimal']);
const { LANGUAGES } = load('auto');
const forms = text => typeof text === 'string' ? [text] : Object.values(text);
const blanks = text => [...new Set(forms(text).flatMap(form => form.match(/\{\w+\}/g) ?? []))].sort();

test('every language has the same texts with the same blanks', () => {
  for (const [code, texts] of Object.entries(LANGUAGES)) {
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(LANGUAGES.en).sort(), code);
    for (const key of Object.keys(texts)) assert.deepEqual(blanks(texts[key]), blanks(LANGUAGES.en[key]), `${code} ${key}`);
  }
});

test('texts can go inside an HTML attribute', () => {
  for (const texts of Object.values(LANGUAGES)) for (const [key, text] of Object.entries(texts)) assert.ok(!forms(text).some(form => form.includes('"')), key);
});

test('every text the interface asks for exists', () => {
  for (const script of scripts) for (const [, key] of readSource(script).matchAll(/\btr\('([^']+)'[,)]/g)) assert.ok(key in LANGUAGES.en, `${script}: ${key}`);
});

test('every language file is in the page', () => {
  for (const file of languageFiles) assert.ok(readSource('index.html').includes(file), file);
});

test('the language follows Windows until the user picks one', () => {
  assert.equal(load('auto', ['pt-BR']).languageInUse(), 'pt');
  assert.equal(load('auto', ['fr-FR', 'pt-PT']).languageInUse(), 'pt');
  assert.equal(load('auto', ['fr-FR']).languageInUse(), 'en');
  assert.equal(load('en', ['pt-BR']).languageInUse(), 'en');
});

test('blanks, plurals and numbers follow the language', () => {
  const [portuguese, english] = [load('pt'), load('en')];
  assert.equal(portuguese.tr('shelf.files', { n: 1 }), '1 arquivo');
  assert.equal(english.tr('shelf.files', { n: 3 }), '3 files');
  assert.deepEqual([portuguese.oneDecimal(4), english.oneDecimal(4)], ['4,0', '4.0']);
});
