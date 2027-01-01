// ar/games/ready/ (every game other Arabic teams localized, a page each) is exactly what tools/build-ready-pages.mjs writes from
// data/ready-arabic.json; its links leave the site only for the page of the team that made the localization.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, render, problems, pagePath } from '../tools/build-ready-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const data = JSON.parse(rd('data/ready-arabic.json'));

test('the committed pages, the card on ar/games/ and the sitemap block are what the script writes', () => {
  const { out, stale } = build(data);
  for (const [p, s] of Object.entries(out)) assert.equal(rd(p), s, `${p}: run node tools/build-ready-pages.mjs`);
  assert.deepEqual(stale, []);
});

test('each page: one h1, its own canonical and title, who made it, and only its makers as off-site links', () => {
  const titles = new Set();
  for (const g of data.games) {
    const html = rd(pagePath(g.id).slice(1) + 'index.html'), allowed = new Set(g.from.map(f => f.url));
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, g.id);
    assert.ok(html.includes(`<link rel="canonical" href="https://fastkiwi.app${pagePath(g.id)}">`), g.id);
    const title = html.match(/<title>([^<]+)/)[1]; assert.ok(!titles.has(title), `two pages titled ${title}`); titles.add(title);
    assert.ok(html.includes('لا نستضيف الملف') && html.includes('غير رسمي'), g.id);
    for (const m of html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)) {
      const to = m[1].replace(/&amp;/g, '&');
      if (/^https?:/.test(to)) assert.ok(allowed.has(to) && / data-maker rel="noopener"/.test(m[0]), `${g.id}: ${to}`);
      else if (to.startsWith('mailto:')) assert.equal(to, 'mailto:support@fastkiwi.app');
      else if (!to.startsWith('#')) assert.ok(fs.existsSync(path.join(ROOT, pagePath(g.id), to, 'index.html')), `${g.id}: ${to} is missing`);
    }
    assert.ok(!/<iframe|aggregateRating/.test(html), g.id);
    for (const m of html.matchAll(/<img ([^>]*)>/g)) {
      const at = m[1].match(/src="([^"]+)"/)[1];
      assert.ok(/ width="\d+" height="\d+" alt="/.test(m[1]) && fs.existsSync(path.join(ROOT, pagePath(g.id), at)), `${g.id}: picture ${at}`);
    }
    assert.ok(rd('sitemap.xml').includes(`<loc>https://fastkiwi.app${pagePath(g.id)}</loc>`), g.id);
  }
});

test('bad data is refused and names are escaped', () => {
  const s = [{ id: 't', name: 'فريق', home: 'https://team.example/', about: 'أ' }], g = { id: 'a', name: 'A <b> & "c"', from: [{ s: 't', url: 'https://team.example/a' }] };
  assert.deepEqual(problems({ sources: s, games: [g] }), []);
  for (const url of ['https://team.example.evil.com/a', 'https://other.example/a', 'javascript:alert(1)'])
    assert.equal(problems({ sources: s, games: [{ ...g, from: [{ s: 't', url }] }] }).length, 1, url);
  assert.ok(problems({ sources: s, games: [g, g] }).length);
  assert.ok(!render({ sources: s, games: [g] }, g).includes('A <b>'));
});
