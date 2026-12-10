// Schema and consistency check for data/arabic-games.json, the catalog the Arrabha Library launcher reads.
// Run: node --test tests/arabic-games-data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './lib/json-schema.mjs';
import { catalogProblems, entryProblems, baseProblems, baseCatalog, pageFile, SITE_REPO, LIMITS } from './lib/catalog-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const data = JSON.parse(rd('data/arabic-games.json'));
const schema = JSON.parse(rd('data/arabic-games.schema.json'));
const games = data.games;
const ARABIC = /[؀-ۿ]/;
const HOSTS = ['github.com', 'fastkiwi.app'];
const SHA = /^[0-9a-f]{64}$/;

function allowedUrl(u, where) {
  const url = new URL(u);
  assert.equal(url.protocol, 'https:', `${where}: https`);
  assert.ok(HOSTS.includes(url.hostname), `${where}: host ${url.hostname} is one of ${HOSTS}`);
  assert.equal(url.username + url.password + url.port, '', `${where}: no credentials or port`);
}
function safeRel(p, where) {
  assert.ok(!/^([a-zA-Z]:|[\\/])/.test(p) && !/\\/.test(p) && !p.split('/').includes('..') && !p.endsWith('/') && p !== '.', `${where}: relative path with / separators, no .. (${p})`);
}

test('the catalog is valid against data/arabic-games.schema.json, and the validator rejects broken copies', () => {
  assert.deepEqual(validate(schema, data), []);
  const broken = [d => { d.version = 2; }, d => { delete d.games[0].removal; }, d => { d.games[0].sha256 = 'XYZ'; }, d => { d.games[0].install = 'zip'; }, d => { d.games[0].extra = 1; }, d => { d.games = []; }];
  broken.forEach((f, i) => { const d = structuredClone(data); f(d); assert.ok(validate(schema, d).length > 0, `broken copy ${i} rejected`); });
});

test('top level: report URL, date, optional library block', () => {
  allowedUrl(data.report_url, 'report_url');
  assert.match(data.updated, /^\d{4}-\d\d-\d\d$/);
  assert.ok(!Number.isNaN(Date.parse(data.updated)), 'updated is a real date');
  if (data.library) { allowedUrl(data.library.url, 'library.url'); assert.match(data.library.sha256, SHA); }
  const lib = data.library || {};
  if ('download' in lib || 'size' in lib) { // the launcher downloads its own update only with all three (arrabha_library/catalog.py library_notice)
    assert.match(lib.download, new RegExp(`/releases/download/v${lib.version.replace(/\./g, '\\.')}/ArrabhaLibrary-Setup-${lib.version.replace(/\./g, '\\.')}\\.exe$`), 'library.download is the installer of library.version');
    assert.ok(Number.isInteger(lib.size) && lib.size > 0 && lib.size <= 300 * 2 ** 20, 'library.size is the installer size in bytes (at most 300 MiB)');
    assert.ok((lib.changes_ar || []).every(c => typeof c === 'string' && c.trim() && c.length <= 300), 'library.changes_ar: short lines');
  }
});

/* Every entry, whatever game it is: tests/lib/catalog-rules.mjs (the app's own limits; a page is optional; an existing entry's file
   changes only with a new version, compared with origin/main or $CATALOG_BASE_REF when git has it). A pull request that only adds or
   updates an entry (Arrabha's «انشر») passes these when the entry is valid, with no test to edit. */
const BASE = baseCatalog(ROOT);
test('every entry passes the catalog rules (ids, names, version, build, zip on this site\'s releases, sha256, size, removal, page)', () => {
  assert.deepEqual(catalogProblems(data, { root: ROOT, base: BASE, schema }), []);
  if (!BASE) console.log('  NOTE no base catalog (origin/main) here: the version-bump rule was not compared');
});

/* What «انشر» writes (arrabha/publish.py build_entry): the smallest new entry, for a game with no page yet. */
const NEW = () => ({ id: 'brand-new-game', name_ar: 'لعبة جديدة', name_en: 'Brand New Game', store: 'steam', appid: '1234567', build_id: '7654321', version: '1',
  install: 'copy', tested_builds: ['7654321'], zip_url: `https://github.com/${SITE_REPO}/releases/download/brand-new-game-ar-1/Brand-New-Game-Arabic.zip`,
  sha256: 'ab'.repeat(32), size: 123456, page: 'https://fastkiwi.app/game-localizations/brand-new-game/', note_ar: 'تعريب غير رسمي.', quality_ar: 'نسبة المراجعة 97%',
  toggle_hint: false, detect: ['Brand New Game.exe', 'Brand New Game_Data/'], removal: { delete: ['Brand New Game_Data/StreamingAssets/ar.txt'], dirs: [], restore: ['Brand New Game_Data/sharedassets0.assets'] } });
const withEntry = (e, f) => { const d = structuredClone(data); if (f) f(d); if (e) d.games.push(e); d.games.sort((a, b) => (a.id < b.id ? -1 : 1)); return d; };

test('a data-only pull request that adds one valid entry (no page yet) passes', () => {
  assert.deepEqual(catalogProblems(withEntry(NEW()), { root: ROOT, base: data, schema }), []);
  assert.equal(fs.existsSync(pageFile(ROOT, NEW().page)), false, 'its page is not in this repo: allowed');
});

test('a new version of an existing entry (new file and a version bump) passes; a new file without a bump fails', () => {
  const g0 = data.games.find(g => g.install === 'copy');
  const bump = withEntry(null, d => Object.assign(d.games.find(g => g.id === g0.id), { version: g0.version + '.1', sha256: 'cd'.repeat(32), size: 999,
    zip_url: `https://github.com/${SITE_REPO}/releases/download/${g0.id}-ar-9/x.zip` }));
  assert.deepEqual(catalogProblems(bump, { root: ROOT, base: data, schema }), []);
  const sneaky = withEntry(null, d => { d.games.find(g => g.id === g0.id).sha256 = 'ef'.repeat(32); });
  assert.match(baseProblems(sneaky, data).join(), new RegExp(`${g0.id}: sha256 changed without a new version`));
});

test('invalid new entries fail, each for its own reason', () => {
  const cases = {
    'zip on another host': e => { e.zip_url = 'https://evil.example/x.zip'; },
    'zip on another GitHub repo': e => { e.zip_url = 'https://github.com/someone/else/releases/download/t/x.zip'; },
    'zip over http': e => { e.zip_url = e.zip_url.replace('https:', 'http:'); },
    'sha256 not 64 hex': e => { e.sha256 = 'XYZ'; },
    'size 0': e => { e.size = 0; },
    'quality_ar over 80': e => { e.quality_ar = 'ج'.repeat(LIMITS.quality_ar + 1); },
    'note_ar not Arabic': e => { e.note_ar = 'English only'; },
    'version with a pipe': e => { e.version = '1|5'; },
    'version too long': e => { e.version = '1'.repeat(17); },
    'build_id not digits': e => { e.build_id = 'abc'; },
    'bad id': e => { e.id = 'Bad_Id'; },
    'removal with ..': e => { e.removal.delete.push('../../Windows/x.dll'); },
    'absolute detect': e => { e.detect = ['C:/Games/x.exe']; },
    'three detect paths': e => { e.detect = ['a.exe', 'b/', 'c/']; },
    'nothing to remove': e => { e.removal = { delete: [], dirs: [], restore: [] }; },
    'page off the site': e => { e.page = 'https://evil.example/game/'; },
    'translator with contact': e => { e.translator = 'Ali @ali'; },
    'no build for a copy entry': e => { delete e.build_id; e.tested_builds = undefined; delete e.tested_builds; },
    'not steam': e => { e.store = 'epic'; },
  };
  for (const [why, f] of Object.entries(cases)) {
    const e = NEW(); f(e);
    assert.ok(entryProblems(e, ROOT).length > 0, `${why}: rejected by the entry rules (not only the schema)`);
    assert.ok(catalogProblems(withEntry(e), { root: ROOT, base: data, schema }).length > 0, `${why}: the catalog fails`);
  }
  assert.match(catalogProblems(withEntry(NEW(), d => d.games.push(NEW())), { root: ROOT }).join(), /brand-new-game: id is used twice/);
});

test('a game page in this repo that shows the current file must show its version and build', () => {
  for (const g of data.games) {
    const f = pageFile(ROOT, g.page);
    if (!f || !fs.existsSync(f)) continue;
    const html = fs.readFileSync(f, 'utf8');
    if (html.includes(g.sha256)) assert.ok(html.includes(g.version) && html.includes(g.build_id), `${g.id}: ${g.page} states version ${g.version} and build ${g.build_id}`);
  }
  const g = structuredClone(data.games.find(x => { const f = pageFile(ROOT, x.page); return f && fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(x.sha256); }));
  assert.ok(g, 'at least one page states its file');
  g.build_id = '999999999';
  assert.match(entryProblems(g, ROOT).join(), /shows this file's sha256 but not version/);
});

test('a zip kept in this repo matches its size and hash', async () => {
  const { createHash } = await import('node:crypto');
  for (const g of data.games) {
    const u = g.zip_url && new URL(g.zip_url);
    const local = u && u.hostname === 'fastkiwi.app' ? path.join(ROOT, decodeURIComponent(u.pathname)) : null;
    if (local) { const b = fs.readFileSync(local); assert.equal(createHash('sha256').update(b).digest('hex'), g.sha256, `${g.id}: file hash`); assert.equal(b.length, g.size, `${g.id}: file size`); }
  }
});

test('no private data in the catalog', () => {
  const text = rd('data/arabic-games.json');
  assert.doesNotMatch(text, /[A-Za-z]:[\\/]Users|\/Users\/|@[a-z0-9-]+\.[a-z]{2,}|steamcommunity\.com|7656119\d{10}/i);
});

test('translator, when given, is a plain trimmed name (no contact details or links)', () => {
  for (const g of games) if (g.translator !== undefined) {
    assert.equal(g.translator, g.translator.trim(), `${g.id}.translator: no leading/trailing spaces`);
    assert.doesNotMatch(g.translator, /@|https?:|www\.|[<>"]/i, `${g.id}.translator: a name only`);
  }
});

// Every arrabha: link in the site's HTML: exactly arrabha://game/<id>, the id in this catalog, and only on that game's own page.
test('arrabha:// links: only arrabha://game/<catalog id>, only on that game\'s page, one per catalog game page (en and ar)', () => {
  const IDS = new Set(games.map(g => g.id)), seen = new Map();
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name), rel = path.relative(ROOT, f).split(path.sep).join('/');
      if (e.isDirectory()) { if (!/^(node_modules|tests|\.git)$/.test(rel)) walk(f); continue; }
      if (!/\.(html|js|xml|txt|json)$/.test(e.name)) continue;
      const text = fs.readFileSync(f, 'utf8');
      for (const m of text.matchAll(/arrabha:/gi)) {
        const ctx = text.slice(Math.max(0, m.index - 6), m.index + 90);
        const link = /^href="arrabha:\/\/game\/([a-z0-9][a-z0-9-]{0,63})"/.exec(ctx);
        assert.ok(link, `${rel}: arrabha: only as href="arrabha://game/<id>" (${ctx})`);
        assert.ok(IDS.has(link[1]), `${rel}: arrabha://game/${link[1]} is an id in data/arabic-games.json`);
        assert.ok(rel === `game-localizations/${link[1]}/index.html` || rel === `ar/game-localizations/${link[1]}/index.html`, `${rel}: arrabha://game/${link[1]} only on that game's own page`);
        seen.set(rel, (seen.get(rel) || 0) + 1);
      }
    }
  })(ROOT);
  for (const id of IDS) for (const rel of [`game-localizations/${id}/index.html`, `ar/game-localizations/${id}/index.html`])
    if (fs.existsSync(path.join(ROOT, rel))) assert.equal(seen.get(rel), 1, `${rel}: one "open in Arrabha Library" link`);
});

test('the translators pages are what tools/translators-page.mjs writes from this catalog', async () => {
  const { render, groups, PAGE_PATHS } = await import('../tools/translators-page.mjs');   // CI regenerates them first (site-qa.yml)
  for (const lang of ['en', 'ar']) assert.equal(rd(PAGE_PATHS[lang].slice(1) + 'index.html'), render(data, lang), `${PAGE_PATHS[lang]} is up to date: run node tools/translators-page.mjs`);
  /* grouping: named translators A→Z, the entries without one last, catalog order inside a group; names are escaped */
  const d = structuredClone(data);
  d.games[0].translator = 'Zed'; d.games[2].translator = 'Ali <b>'; d.games[3].translator = 'Zed';
  const G = groups(d);
  assert.deepEqual(G.map(x => [x.name, x.games.map(g => g.id)]), [['Ali <b>', [d.games[2].id]], ['Zed', [d.games[0].id, d.games[3].id]], ['', [d.games[1].id]]]);
  const nw = withEntry(NEW()), en = render(nw, 'en');
  assert.ok(en.includes('<span data-game="brand-new-game"><bdi>Brand New Game</bdi></span>') && !en.includes('game-localizations/brand-new-game/'), 'a game with no page yet is listed without a link');
  const html = render(d, 'ar');
  assert.ok(html.includes('Ali &lt;b&gt;') && !html.includes('Ali <b>'), 'translator names are escaped');
  assert.ok(html.includes('لم يُذكر اسم المعرّب') && render(d, 'en').includes('Translator not named'), 'the unnamed group heading in both languages');
});
