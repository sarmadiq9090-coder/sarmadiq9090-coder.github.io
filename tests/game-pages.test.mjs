// The game landing pages (games/<id>/, ar/games/<id>/), their list on games/ and ar/games/, and their sitemap block are exactly
// what tools/build-game-pages.mjs writes from data/arabic-games.json. Runs with `npm run test:tools` (Site QA's full path only):
// a catalog-only pull request (the light path) does not carry the pages; the next full-path change must (run the script).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, render, entries, hubBlock, sitemapBlock, pagePath, RESERVED } from '../tools/build-game-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const catalog = JSON.parse(rd('data/arabic-games.json'));
const lds = html => [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map(m => JSON.parse(m[1]));

test('the committed game pages, lists and sitemap block are what tools/build-game-pages.mjs writes', () => {
  const { out, stale } = build(catalog);
  for (const [p, s] of Object.entries(out)) assert.equal(rd(p), s.replace(/\r\n/g, '\n'), `${p} is up to date: run node tools/build-game-pages.mjs`);
  assert.deepEqual(stale, [], 'no generated page left for an id that is no longer in the catalog');
});

test('one page per published game in each language, with its facts, the catalog note verbatim and no off-site or arrabha: link', () => {
  const games = catalog.games.filter(g => !RESERVED.has(g.id));
  assert.equal(entries(catalog).filter(e => e.kind === 'game').length, games.length);
  for (const g of games) for (const lang of ['ar', 'en']) {
    const p = pagePath(g.id, lang), html = rd(p.slice(1) + 'index.html'), tag = `${p}`;
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`), `${tag}: lang and dir`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${tag}: one h1`);
    assert.ok(html.includes(`<link rel="canonical" href="https://fastkiwi.app${p}">`), `${tag}: canonical`);
    for (const l of ['ar', 'en']) assert.ok(html.includes(`hreflang="${l}" href="https://fastkiwi.app${pagePath(g.id, l)}"`), `${tag}: hreflang ${l}`);
    assert.ok(html.includes(`hreflang="x-default" href="https://fastkiwi.app${pagePath(g.id, 'en')}"`), `${tag}: hreflang x-default`);
    assert.ok(html.includes(`og:locale" content="${lang === 'ar' ? 'ar_AR' : 'en_US'}"`), `${tag}: og:locale`);
    if (lang === 'ar') assert.match(html, new RegExp(`<title>تعريب لعبة ${g.name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;')} — تنزيل مجاني \\| FastKiwi</title>`), `${tag}: title`);
    assert.ok(html.includes('غير رسمي') || html.includes('unofficial'), `${tag}: says it is unofficial`);
    assert.ok(!/(رسمي|official)[^<]{0,20}(من|by) (صانع|the developer|the publisher)/i.test(html.replace(/غير رسمي|unofficial/g, '')), `${tag}: never claims endorsement`);
    if (g.note_ar) assert.ok(html.includes(g.note_ar.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')), `${tag}: the catalog's note_ar verbatim`);
    if (g.quality_ar) assert.ok(html.includes(g.quality_ar), `${tag}: the catalog's quality_ar verbatim`);
    if (g.version) assert.ok(html.includes(g.version), `${tag}: the version it fits`);
    assert.ok(!/href="arrabha:/.test(html), `${tag}: no arrabha: link (only on the hand-written page)`);
    for (const m of html.matchAll(/<a [^>]*href="([^"]+)"/g)) assert.ok(!/^[a-z]+:/i.test(m[1]), `${tag}: off-site link ${m[1]}`);
    for (const m of html.matchAll(/<img [^>]*>/g)) assert.match(m[0], /width="\d+" height="\d+" loading="lazy" alt="[^"]+"/, `${tag}: image with size, lazy and alt`);
    if (lang === 'ar') for (const m of html.matchAll(/<img [^>]*alt="([^"]+)"/g)) assert.match(m[1], /[\u0600-\u06FF]/, `${tag}: Arabic alt text`);
    /* structured data: what the page shows, nothing else (no ratings) */
    const ld = lds(html), types = ld.map(o => o['@type']);
    assert.deepEqual(types, ['SoftwareApplication', 'BreadcrumbList', 'FAQPage'], `${tag}: JSON-LD ${types}`);
    assert.equal(ld[0].offers.price, '0');
    assert.ok(!/aggregateRating|"review"/.test(html), `${tag}: no rating or review markup`);
    const shown = [...html.split('id="faq"')[1].matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => m[1]);
    assert.deepEqual(ld[2].mainEntity.map(q => q.name), shown, `${tag}: FAQPage = the questions on the page`);
    assert.equal(ld[1].itemListElement.at(-1).item, `https://fastkiwi.app${p}`);
  }
});

test('«قريباً» items get a lighter page; bad, reserved and repeated ids get none; names are escaped', () => {
  const cat = { updated: '2026-12-12', games: [catalog.games[0], { ...catalog.games[0], id: 'requests' }],
    upcoming: [{ id: 'soon-game', name_ar: 'لعبة <قادمة>', name_en: 'Soon & "Game"', store: 'steam', appid: '1', expected: '2027-01', note_ar: 'نعمل <عليها>' },
      { id: catalog.games[0].id, name_ar: 'مكرر', name_en: 'Dup', store: 'steam', appid: '2' }, { id: 'Bad Id', name_ar: 'س', name_en: 'x', store: 'steam', appid: '3' }, { id: 'rate', name_ar: 'س', name_en: 'x', store: 'steam', appid: '4' }] };
  const e = entries(cat);
  assert.deepEqual(e.map(x => [x.kind, x.g.id]), [['game', catalog.games[0].id], ['upcoming', 'soon-game']]);
  for (const lang of ['ar', 'en']) {
    const html = render(e[1], lang);
    assert.ok(!html.includes('<قادمة>') && !html.includes('Soon & "Game"') && !html.includes('<عليها>'), `${lang}: names and note escaped`);
    assert.ok(html.includes(lang === 'ar' ? 'قريباً' : 'Coming soon'), `${lang}: marked coming soon`);
    assert.ok(html.includes('2027-01'), `${lang}: the expected date`);
    assert.deepEqual(lds(html).map(o => o['@type']), ['BreadcrumbList'], `${lang}: no SoftwareApplication or FAQ for a game with nothing to download`);
    assert.ok(!/<a [^>]*\sdownload[\s>]|\.(zip|exe)"/.test(html) && !/تنزيل مجاني|free download/i.test(html), `${lang}: nothing to download`);
  }
  assert.match(hubBlock(cat, 'ar'), /href="soon-game\/"[^]*قريباً/);
  const sm = sitemapBlock(cat);
  for (const id of [catalog.games[0].id, 'soon-game']) for (const lang of ['ar', 'en']) assert.ok(sm.includes(`<loc>https://fastkiwi.app${pagePath(id, lang)}</loc><lastmod>2026-12-12</lastmod>`), `sitemap: ${id} ${lang}`);
  assert.ok(!/requests|\/rate\/|Bad Id/.test(sm), 'reserved and bad ids are not listed');
});

test('games/ and ar/games/ link every game page; sitemap.xml lists each with its hreflang pair', () => {
  const sm = rd('sitemap.xml');
  for (const { g } of entries(catalog)) {
    for (const [hub, lang] of [['games/index.html', 'en'], ['ar/games/index.html', 'ar']]) {
      assert.ok(rd(hub).includes(`<a href="${g.id}/">`), `${hub}: links ${g.id}/`);
      const loc = `<loc>https://fastkiwi.app${pagePath(g.id, lang)}</loc>`, entry = sm.split(loc)[1]?.split('</url>')[0] || '';
      assert.ok(entry.includes(`hreflang="ar" href="https://fastkiwi.app${pagePath(g.id, 'ar')}"`) && entry.includes(`hreflang="en" href="https://fastkiwi.app${pagePath(g.id, 'en')}"`), `sitemap: ${pagePath(g.id, lang)}`);
    }
  }
});

test('every published game has a card on both hubs, not only a list entry (the cards are hand-written)', () => {
  for (const g of catalog.games.filter(g => !RESERVED.has(g.id))) for (const hub of ['games/index.html', 'ar/games/index.html']) {
    const cards = rd(hub).split(hub.startsWith('ar/') ? /<li>(?=<a )/ : '<article class="gcard"').slice(1); // ar/games/ shows covers (2027-01-02)
    assert.ok(cards.some(c => c.includes(`href="${g.id}/"`) && c.includes(g.name_en)), `${hub}: a gcard for ${g.id} linking ${g.id}/`);
  }
});

test('no published game page says «قريباً» / coming soon (a stale upcoming page must not survive publishing)', () => {
  for (const g of catalog.games.filter(g => !RESERVED.has(g.id))) for (const lang of ['ar', 'en']) {
    const html = rd(pagePath(g.id, lang).slice(1) + 'index.html');
    assert.ok(!html.includes('قريباً') && !/coming soon/i.test(html), `${pagePath(g.id, lang)}: published, not «قريباً»`);
    assert.ok(!html.includes('ولا شيء للتنزيل بعد') && !html.includes('nothing to download yet'), `${pagePath(g.id, lang)}: has a download`);
  }
});
