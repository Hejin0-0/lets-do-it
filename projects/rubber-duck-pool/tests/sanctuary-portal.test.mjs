import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import en from '../src/sanctuary/i18n/en.json' with { type: 'json' };
import ko from '../src/sanctuary/i18n/ko.json' with { type: 'json' };
import ja from '../src/sanctuary/i18n/ja.json' with { type: 'json' };
import { buildPortalHref, parsePortalQuery } from '../src/sanctuary/portal-link.js';

const sanctuaryHtml = readFileSync(new URL('../sanctuary.html', import.meta.url), 'utf8');

test('portal links build relative URLs with validated hour and mute handoff', () => {
  assert.equal(buildPortalHref('sanctuary.html'), './sanctuary.html');
  assert.equal(
    buildPortalHref('sanctuary.html', { hour: 18.25, muted: false }),
    './sanctuary.html?hour=18.25'
  );
  assert.equal(
    buildPortalHref('index.html', { hour: 25.5, muted: true }),
    './index.html?hour=1.50&muted=1'
  );
});

test('portal query parser extracts hour and muted state and ignores invalid values', () => {
  assert.deepEqual(parsePortalQuery('?hour=18.25&muted=1'), { hour: 18.25, muted: true });
  assert.deepEqual(parsePortalQuery('?hour=6&muted=0'), { hour: 6, muted: false });
  assert.deepEqual(parsePortalQuery('?hour=abc&muted=maybe'), { hour: null, muted: null });
  assert.deepEqual(parsePortalQuery(''), { hour: null, muted: null });
});

test('sanctuary ledger portal links stay paired and name The Pool in step with en/ko/ja i18n', () => {
  const classicMatch = sanctuaryHtml.match(/<a[^>]*id="btn-portal-classic"[^>]*>([^<]+)<\/a>/);
  const afterhoursMatch = sanctuaryHtml.match(/<a[^>]*id="btn-portal-afterhours"[^>]*>([^<]+)<\/a>/);
  assert.ok(classicMatch, 'expected #btn-portal-classic link in sanctuary.html');
  assert.ok(afterhoursMatch, 'expected #btn-portal-afterhours link in sanctuary.html');
  assert.equal(classicMatch[1].trim(), 'The Pool');
  assert.equal(afterhoursMatch[1].trim(), 'After Hours');

  assert.equal(en.places?.pool, 'The Pool');
  assert.equal(en.places?.sanctuary, 'The Sanctuary');
  assert.equal(en.places?.afterhours, 'After Hours');
  assert.equal(en.places?.label, 'Places');
  for (const dict of [ko, ja]) {
    assert.ok(dict.places?.pool?.trim(), 'missing places.pool translation');
    assert.ok(dict.places?.sanctuary?.trim(), 'missing places.sanctuary translation');
    assert.ok(dict.places?.afterhours?.trim(), 'missing places.afterhours translation');
    assert.ok(dict.places?.label?.trim(), 'missing places.label translation');
  }
});

test('sanctuary.html exposes an accessible Places nav with all three destinations and aria-current', () => {
  const navMatch = sanctuaryHtml.match(/<nav[^>]*aria-label="Places"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(navMatch, 'expected <nav aria-label="Places"> in sanctuary.html');
  const links = [...navMatch[1].matchAll(/<a([^>]*)>([^<]+)<\/a>/g)].map((m) => ({ attrs: m[1], text: m[2].trim() }));
  assert.deepEqual(
    links.map((l) => l.text),
    ['The Pool', 'The Sanctuary', 'After Hours'],
  );
  const sanctuaryLink = links.find((l) => l.text === 'The Sanctuary');
  assert.match(sanctuaryLink.attrs, /aria-current="page"/);
  const poolLink = links.find((l) => l.text === 'The Pool');
  assert.match(poolLink.attrs, /href="\.\/index\.html"/);
  const afterhoursLink = links.find((l) => l.text === 'After Hours');
  assert.match(afterhoursLink.attrs, /href="\.\/afterhours\.html"/);
});
