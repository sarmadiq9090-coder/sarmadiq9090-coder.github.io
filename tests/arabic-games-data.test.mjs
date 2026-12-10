// Schema and consistency check for data/arabic-games.json, the catalog the Arrabha Library launcher reads.
// Run: node --test tests/arabic-games-data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './lib/json-schema.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const data = JSON.parse(rd('data/arabic-games.json'));
const schema = JSON.parse(rd('data/arabic-games.schema.json'));
const games = data.games;
const ARABIC = /[؀-ۿ]/;
const HOSTS = ['github.com', 'fastkiwi.app'];
const SHA = /^[0-9a-f]{64}$/;

// The SHA-256 constants tests/qa.mjs checks against each game's page and file.
const QA = rd('tests/qa.mjs');
const qaSha = name => { const m = new RegExp(`const ${name} = '([0-9a-f]{64})'`).exec(QA); assert.ok(m, `${name} found in tests/qa.mjs`); return m[1]; };
const QA_SHA = { 'click-the-button': qaSha('CTB_SHA'), 'prison-architect': qaSha('PA_SHA'), 'cat-mail-co': qaSha('CM_SHA'), 'one-million-coins': qaSha('OMC_SHA') };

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

test('ids are unique, names are in the right script, every game has a page on fastkiwi.app that exists', () => {
  const ids = new Set();
  for (const g of games) {
    assert.ok(!ids.has(g.id), `${g.id}: id is unique`); ids.add(g.id);
    assert.match(g.name_en, /\S/); assert.match(g.name_ar, /\S/);
    assert.match(g.note_ar, ARABIC, `${g.id}: note_ar is Arabic`);
    if (g.quality_ar) assert.match(g.quality_ar, ARABIC, `${g.id}: quality_ar is Arabic`);
    for (const f of ['note_ar', 'quality_ar']) if (g[f]) assert.equal(g[f], g[f].trim(), `${g.id}.${f}: no leading/trailing spaces`);
    allowedUrl(g.page, `${g.id}.page`);
    assert.equal(new URL(g.page).hostname, 'fastkiwi.app', `${g.id}: page is on fastkiwi.app`);
    const dir = path.join(ROOT, decodeURIComponent(new URL(g.page).pathname), 'index.html');
    assert.ok(fs.existsSync(dir), `${g.id}: ${g.page} exists in this repo`);
    for (const s of g.shots || []) { allowedUrl(s.before, `${g.id}.shots`); allowedUrl(s.after, `${g.id}.shots`); }
  }
});

test('copy entries carry zip_url, sha256, size, removal and detect; every entry has detect and a well-formed removal', () => {
  for (const g of games) {
    assert.ok(g.detect.length >= 1 && g.detect.length <= 2, `${g.id}: 1-2 detect paths`);
    for (const p of g.detect) safeRel(p, `${g.id}.detect`);
    for (const k of ['delete', 'dirs', 'restore']) for (const p of g.removal[k]) safeRel(p, `${g.id}.removal.${k}`);
    if (g.install === 'copy') {
      for (const f of ['zip_url', 'sha256', 'size']) assert.ok(g[f] !== undefined, `${g.id}: copy entry has ${f}`);
      assert.ok(g.removal.delete.length + g.removal.dirs.length > 0, `${g.id}: copy entry says what to remove`);
      assert.ok(Number.isInteger(g.size) && g.size > 0, `${g.id}: size is a positive integer of bytes`);
    }
    if (g.zip_url) allowedUrl(g.zip_url, `${g.id}.zip_url`);
    if (g.sha256) assert.match(g.sha256, SHA);
    if (g.dest) assert.equal(g.install, 'copy', `${g.id}: dest only on copy entries`);
  }
});

test('each sha256 equals the constant in tests/qa.mjs, and the zip kept in this repo matches its size and hash', async () => {
  const { createHash } = await import('node:crypto');
  for (const g of games) {
    assert.ok(QA_SHA[g.id], `${g.id}: tests/qa.mjs has a SHA constant for this game`);
    assert.equal(g.sha256, QA_SHA[g.id], `${g.id}: sha256 equals the one in tests/qa.mjs`);
    const u = g.zip_url && new URL(g.zip_url);
    const local = u && u.hostname === 'fastkiwi.app' ? path.join(ROOT, decodeURIComponent(u.pathname)) : null;
    if (local) { const b = fs.readFileSync(local); assert.equal(createHash('sha256').update(b).digest('hex'), g.sha256, `${g.id}: file hash`); assert.equal(b.length, g.size, `${g.id}: file size`); }
  }
});

test('version and build id match what each game page and qa.mjs state', () => {
  const want = { 'one-million-coins': ['1', '26508511'], 'cat-mail-co': ['1.01.03', '26537018'], 'prison-architect': ['1.02', '10630057'], 'click-the-button': ['1.2', '24996315'] };
  for (const g of games) {
    const html = rd(new URL(g.page).pathname.slice(1) + 'index.html');
    assert.ok(html.includes(g.build_id) && html.includes(g.version), `${g.id}: its page states version ${g.version} and build ${g.build_id}`);
    assert.deepEqual([g.version, g.build_id], want[g.id]);
    assert.ok(html.includes(g.sha256), `${g.id}: its page states the sha256`);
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
  const { render, groups, PAGE_PATHS } = await import('../tools/translators-page.mjs');
  for (const lang of ['en', 'ar']) assert.equal(rd(PAGE_PATHS[lang].slice(1) + 'index.html'), render(data, lang), `${PAGE_PATHS[lang]} is up to date: run node tools/translators-page.mjs`);
  /* grouping: named translators A→Z, the entries without one last, catalog order inside a group; names are escaped */
  const d = structuredClone(data);
  d.games[0].translator = 'Zed'; d.games[2].translator = 'Ali <b>'; d.games[3].translator = 'Zed';
  const G = groups(d);
  assert.deepEqual(G.map(x => [x.name, x.games.map(g => g.id)]), [['Ali <b>', [d.games[2].id]], ['Zed', [d.games[0].id, d.games[3].id]], ['', [d.games[1].id]]]);
  const html = render(d, 'ar');
  assert.ok(html.includes('Ali &lt;b&gt;') && !html.includes('Ali <b>'), 'translator names are escaped');
  assert.ok(html.includes('لم يُذكر اسم المعرّب') && render(d, 'en').includes('Translator not named'), 'the unnamed group heading in both languages');
});
