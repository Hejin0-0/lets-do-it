import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ko from '../src/sanctuary/i18n/ko.json' with { type: 'json' };
import en from '../src/sanctuary/i18n/en.json' with { type: 'json' };
import ja from '../src/sanctuary/i18n/ja.json' with { type: 'json' };
import { SUPPORTED_LANGS, LANG_KEY, translate, createI18n } from '../src/sanctuary/i18n.js';
import { PHOTO_FILTERS } from '../src/sanctuary/spectacle-sim.js';
import { composePolaroidDataUrl } from '../src/sanctuary/polaroid.js';

function flattenKeys(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) out.push(...flattenKeys(v, key));
    else out.push(key);
  }
  return out.sort();
}

test('ko, en and ja dictionaries have identical keys and non-empty strings', () => {
  assert.deepEqual(SUPPORTED_LANGS, ['ko', 'en', 'ja']);
  const koKeys = flattenKeys(ko);
  const enKeys = flattenKeys(en);
  const jaKeys = flattenKeys(ja);

  assert.deepEqual(enKeys, koKeys);
  assert.deepEqual(jaKeys, koKeys);

  for (const k of koKeys) {
    for (const lang of SUPPORTED_LANGS) {
      const val = translate(lang, k);
      assert.equal(typeof val, 'string');
      assert.ok(val.trim().length > 0, `empty translation for ${lang}:${k}`);
    }
  }
});

test('i18n interpolates variables, persists language choice, and notifies subscribers', () => {
  const map = new Map();
  const store = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };

  const i18n = createI18n('ko', store);
  const seen = [];
  const off = i18n.onChange((lang) => seen.push(lang));

  assert.equal(i18n.getLang(), 'ko');
  assert.ok(i18n.t('toast.atelierJoined', { name: 'Sunny' }).includes('Sunny'));

  assert.equal(i18n.setLang('ja'), true);
  assert.equal(i18n.getLang(), 'ja');
  assert.equal(store.getItem(LANG_KEY), 'ja');
  assert.deepEqual(seen, ['ja']);

  // Invalid language code is rejected cleanly
  assert.equal(i18n.setLang('xx'), false);
  assert.equal(i18n.getLang(), 'ja');

  // Unsubscribing stops callbacks; reloaded instance restores saved language
  off();
  i18n.setLang('en');
  assert.deepEqual(seen, ['ja']);

  const reloaded = createI18n('ko', store);
  assert.equal(reloaded.getLang(), 'en');
  assert.equal(reloaded.t('missing.key.xyz'), 'missing.key.xyz');
});

test('the English baths entrance leaves the preferred language for direct visits unchanged', () => {
  const saved = new Map([[LANG_KEY, 'ja']]);
  const store = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  };
  const visit = createI18n('ko', store, 'en');
  assert.equal(visit.getLang(), 'en');
  assert.equal(createI18n('ko', store).getLang(), 'ja');
  assert.equal(createI18n('ko', store, 'invalid').getLang(), 'ja');
  visit.setLang('ko');
  assert.equal(createI18n('ko', store).getLang(), 'ko');
});

test('visible UI strings, photo filter ids, and stamped postcard text avoid third-party brand names', () => {
  const forbidden = /ghibli|fuji|polaroid|post-it|instax|magneto|지브리|후지|폴라로이드|포스트잇|매그니토|ジブリ|富士|チェキ|マグニート/i;

  for (const f of PHOTO_FILTERS) {
    assert.doesNotMatch(f.id, forbidden, `filter id "${f.id}" must not use a third-party brand name`);
    for (const lang of SUPPORTED_LANGS) {
      const label = translate(lang, `filter.${f.id}`);
      assert.notEqual(label, `filter.${f.id}`, `missing translation for ${lang}:filter.${f.id}`);
      assert.doesNotMatch(label, forbidden, `${lang}:filter.${f.id} ("${label}") must not use a third-party brand name`);
    }
  }

  for (const key of flattenKeys(en)) {
    for (const lang of SUPPORTED_LANGS) {
      const val = translate(lang, key);
      assert.doesNotMatch(val, forbidden, `${lang}:${key} ("${val}") must not contain third-party brand names`);
    }
  }

  const stampedTexts = [];
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        fillRect: () => {},
        strokeRect: () => {},
        createRadialGradient: () => ({ addColorStop: () => {} }),
        drawImage: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        fillText: (text) => stampedTexts.push(String(text)),
      }),
      toDataURL: () => 'data:image/png;base64,TEST',
    }),
  };
  try {
    composePolaroidDataUrl(null);
    for (const f of PHOTO_FILTERS) {
      for (const lang of SUPPORTED_LANGS) {
        composePolaroidDataUrl(null, { filterLabel: translate(lang, `filter.${f.id}`) });
      }
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }

  assert.ok(stampedTexts.length > 0);
  for (const text of stampedTexts) {
    assert.doesNotMatch(text, forbidden, `saved postcard stamped text "${text}" must not contain third-party brand names`);
  }
});

test('the page speaks English until its reader chooses otherwise, and every tip in it has its words', () => {
  assert.equal(createI18n().getLang(), 'en');
  const page = readFileSync(new URL('../sanctuary.html', import.meta.url), 'utf8');
  assert.match(page, /<html lang="en">/);
  assert.doesNotMatch(page, /[가-힣]/, 'the page is written in English; the other languages come from i18n/');
  for (const [, key] of page.matchAll(/data-(?:tip|name)="([^"]+)"/g)) assert.notEqual(translate('en', key), key, `no words for ${key}`);
  for (const key of flattenKeys(en).filter((k) => k !== 'lang.ko')) assert.doesNotMatch(translate('en', key), /[가-힣]/, `${key} is Korean in the English dictionary`);
});
