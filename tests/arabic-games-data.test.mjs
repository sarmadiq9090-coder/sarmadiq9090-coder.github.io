// Schema and consistency check for data/arabic-games.json, the catalog the Arrabha Library launcher reads.
// Run: node --test tests/arabic-games-data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './lib/json-schema.mjs';
import { catalogProblems, entryProblems, baseProblems, baseCatalog, pageFile, SITE_REPO, LIMITS, upcomingProblems, upcomingItemProblem, UPCOMING, oneclickProblems } from './lib/catalog-rules.mjs';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { canonical, message, keyId, rawKey, verifyObject, trustedKeys, signatureReport, parseKeysFile, loadPublisherKeys, DOMAIN, KEYS_FILE } from '../tools/catalog-signatures.mjs';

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
  const bump = withEntry(null, d => { const g = d.games.find(x => x.id === g0.id); delete g.patches; delete g.signatures;   // a hand-made bump: no stale patch or signature
    Object.assign(g, { version: g0.version + '.1', sha256: 'cd'.repeat(32), size: 999, zip_url: `https://github.com/${SITE_REPO}/releases/download/${g0.id}-ar-9/x.zip` }); });
  assert.deepEqual(catalogProblems(bump, { root: ROOT, base: plain(), schema }), []);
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

test('oneclick (Arrabha Library 1.3.2): the two entries are valid, their files are in this repo with their hash, and bad ones fail', async () => {
  const { createHash } = await import('node:crypto');
  const one = data.games.filter(g => g.oneclick);
  assert.deepEqual(one.map(g => [g.id, g.install, g.oneclick.kind]).sort(), [['click-the-button', 'page', 'build'], ['prison-architect', 'page', 'mod']]);
  for (const g of one) {
    assert.deepEqual(oneclickProblems(g, ROOT), [], g.id);
    const b = fs.readFileSync(path.join(ROOT, decodeURIComponent(new URL(g.oneclick.zip_url).pathname)));
    assert.equal(createHash('sha256').update(b).digest('hex'), g.oneclick.sha256, `${g.id}: file hash`);
    assert.equal(b.length, g.oneclick.size, `${g.id}: file size`);
  }
  const pa = () => structuredClone(one.find(g => g.oneclick.kind === 'mod')), ctb = () => structuredClone(one.find(g => g.oneclick.kind === 'build'));
  const bad = [
    ['copy entry', pa(), g => { g.install = 'copy'; }],
    ['unknown kind', pa(), g => { g.oneclick.kind = 'exe'; }],
    ['an exe', ctb(), g => { g.oneclick.zip_url = 'https://fastkiwi.app/game-localizations/click-the-button/Click-the-Button-Arabic-Installer.exe'; }],
    ['unknown mods folder', pa(), g => { g.oneclick.mods_dir = '%LOCALAPPDATA%/Microsoft/WindowsApps'; }],
    ['a file outside the folder', pa(), g => { g.oneclick.files = ['other/x.txt']; }],
    ['a path with ..', pa(), g => { g.oneclick.files = ['arrabha-arabic/../x']; }],
    ['target in a subfolder', ctb(), g => { g.oneclick.target = 'sub/x.pck'; }],
    ['same from and to', ctb(), g => { g.oneclick.to_sha256 = g.oneclick.from_sha256; }],
    ['bad size', ctb(), g => { g.oneclick.size += 1; }],
  ];
  for (const [why, e, f] of bad) { f(e); assert.ok(oneclickProblems(e, ROOT).length > 0, why); }
  const nobump = structuredClone(data); nobump.games.find(g => g.oneclick && g.oneclick.kind === 'mod').oneclick.sha256 = 'a'.repeat(64);
  assert.match(baseProblems(nobump, data).join(), /oneclick\.sha256 changed without a new version/);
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
      if (e.isDirectory()) { if (!/^(node_modules|tests|_site|\.git)$/.test(rel)) walk(f); continue; }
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
  const { render, groups, PAGE_PATHS } = await import('../tools/translators-page.mjs');   // regenerated first on Site QA's light path only (site-qa.yml)
  for (const lang of ['en', 'ar']) assert.equal(rd(PAGE_PATHS[lang].slice(1) + 'index.html'), render(data, lang), `${PAGE_PATHS[lang]} is up to date: run node tools/translators-page.mjs`);
  /* grouping: named translators A→Z, the entries without one last, catalog order inside a group; names are escaped */
  const d = structuredClone(data);
  d.games[0].translator = 'Zed'; d.games[2].translator = 'Ali <b>'; d.games[3].translator = 'Zed';
  const G = groups(d);
  assert.deepEqual(G.map(x => [x.name, x.games.map(g => g.id)]), [['Ali <b>', [d.games[2].id]], ['Zed', [d.games[0].id, d.games[3].id]], ['', d.games.filter(g => !g.translator).map(g => g.id)]]);   // every unnamed entry, however many the catalog has
  const nw = withEntry(NEW()), en = render(nw, 'en');
  assert.ok(en.includes('<span data-game="brand-new-game"><bdi>Brand New Game</bdi></span>') && !en.includes('game-localizations/brand-new-game/'), 'a game with no page yet is listed without a link');
  const html = render(d, 'ar');
  assert.ok(html.includes('Ali &lt;b&gt;') && !html.includes('Ali <b>'), 'translator names are escaped');
  assert.ok(html.includes('لم يُذكر اسم المعرّب') && render(d, 'en').includes('Translator not named'), 'the unnamed group heading in both languages');
});

/* translators.js: the page's list drawn again from the same-origin catalog when it differs, exactly like the generator */
const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The groups of a translators page's HTML: [{t, h, count, games: [{id, href, lang, name}]}]. */
function htmlGroups(html) {
  return [...html.matchAll(/<div class="group" data-translator="([^"]*)" style="--r:[^"]*"><span class="tape [a-z]+"><\/span><h3>(.*?)<\/h3><p class="hand">(.*?)<\/p><ul class="ticks">(.*?)<\/ul><\/div>/g)].map(m => ({
    t: unesc(m[1]), h: unesc(m[2].replace(/<\/?bdi>/g, '')), count: m[3],
    games: [...m[4].matchAll(/<li><(a|span)(?: href="([^"]*)")? data-game="([^"]*)"( lang="en")?><bdi>(.*?)<\/bdi><\/\1><\/li>/g)].map(x => ({ id: unesc(x[3]), href: x[2] ? unesc(x[2]) : null, lang: x[4] ? 'en' : null, name: unesc(x[5]) }))
  }));
}
function fakeEl(tag) {
  const e = { tag, attrs: {}, children: [], className: '', style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll(sel) {
      const want = { '[data-translator]': c => 'data-translator' in c.attrs, '[data-game]': c => 'data-game' in c.attrs, 'a[data-game]': c => c.tag === 'a' && 'data-game' in c.attrs }[sel];
      if (!want) throw new Error('selector ' + sel);
      const out = [], walk = n => n.children.forEach(c => { if (want(c)) out.push(c); walk(c); }); walk(this); return out;
    } };
  Object.defineProperty(e, 'textContent', { get() { return e._t !== undefined ? e._t : e.children.map(c => c.textContent).join(''); }, set(v) { e.children = []; e._t = v === '' ? undefined : String(v); } });
  return e;
}
/** A fake .groups box holding these groups, as the static page has them. */
function fakeBox(gs) {
  const box = fakeEl('div'); box.attrs['data-src'] = '../../data/arabic-games.json';
  for (const g of gs) {
    const card = box.appendChild(fakeEl('div')); card.attrs['data-translator'] = g.t;
    card.appendChild(fakeEl('h3')).textContent = g.h; card.appendChild(fakeEl('p')).textContent = g.count;
    const ul = card.appendChild(fakeEl('ul'));
    for (const x of g.games) {
      const it = ul.appendChild(fakeEl('li')).appendChild(fakeEl(x.href ? 'a' : 'span'));
      if (x.href) it.attrs.href = x.href; it.attrs['data-game'] = x.id; if (x.lang) it.attrs.lang = x.lang;
      it.appendChild(fakeEl('bdi')).textContent = x.name;
    }
  }
  return box;
}
const boxGroups = box => box.children.map(c => {
  const [h, p, ul] = c.children.filter(x => x.tag !== 'span');
  return { t: c.attrs['data-translator'], h: h.textContent, count: p.textContent, games: ul.children.map(li => { const it = li.children[0];
    return { id: it.attrs['data-game'], href: it.tag === 'a' ? it.attrs.href : null, lang: it.attrs.lang || null, name: it.textContent }; }) };
});
async function runTranslatorsJs(lang, box, answer) {
  const vm = await import('node:vm');
  const src = fs.readFileSync(path.join(ROOT, 'translators.js'), 'utf8'), calls = [];
  const fetch = (url, opts) => { calls.push([url, opts]); if (!answer) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({ ok: answer.status === 200, status: answer.status, json: () => Promise.resolve().then(() => JSON.parse(answer.body)) }); };
  const document = { documentElement: { lang }, createElement: fakeEl, querySelector: sel => sel === '.groups[data-src]' ? box : null };
  vm.runInNewContext(src, { document, fetch, JSON, Array, Object });
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  return calls;
}

test('translators.js: redraws the list from the same-origin catalog only when it differs, like the generator; known links kept; text only', async () => {
  const { render } = await import('../tools/translators-page.mjs');
  const js = fs.readFileSync(path.join(ROOT, 'translators.js'), 'utf8');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|https?:\/\//, 'text only, nothing off-site');
  for (const lang of ['en', 'ar']) {
    const page = htmlGroups(render(data, lang));
    assert.ok(page.length && page.flatMap(g => g.games).length === data.games.length, `${lang}: the parser reads every game of the page`);
    /* the same catalog: nothing is redrawn */
    let box = fakeBox(page); const before = box.children.slice();
    const calls = await runTranslatorsJs(lang, box, { status: 200, body: JSON.stringify(data) });
    assert.deepEqual(calls.map(c => c[0]), ['../../data/arabic-games.json'], 'one request: the data-src path (same origin)');
    assert.equal(calls[0][1].credentials, 'same-origin');
    assert.ok(box.children.length === before.length && box.children.every((c, i) => c === before[i]), `${lang}: an up-to-date page is left alone`);
    /* a newer catalog (a «انشر» merge): new translators, a new game, a hostile name; drawn exactly as the generator would write it */
    const d = withEntry({ ...NEW(), translator: 'Ali <b>"x"</b>', name_en: 'New <img src=x onerror=1>' }, x => { x.games[0].translator = 'Zed'; x.games[2].translator = 'Zed'; });
    box = fakeBox(page);
    await runTranslatorsJs(lang, box, { status: 200, body: JSON.stringify(d) });
    assert.deepEqual(boxGroups(box), htmlGroups(render(d, lang)), `${lang}: the redrawn list is the generator's list for the new catalog`);
    assert.ok(boxGroups(box).flatMap(g => g.games).some(g => g.id === 'brand-new-game' && g.href === null), `${lang}: a game the page did not list is shown without a link`);
    /* offline, 404, not JSON, wrong shape, an empty list: the static list stays */
    for (const [why, a] of [['offline', null], ['404', { status: 404, body: 'Not Found' }], ['not JSON', { status: 200, body: '<html>' }],
      ['wrong shape', { status: 200, body: '{"games":{}}' }], ['null', { status: 200, body: 'null' }], ['no games', { status: 200, body: '{"games":[]}' }]]) {
      box = fakeBox(page); const kept = box.children.slice();
      await runTranslatorsJs(lang, box, a);
      assert.ok(box.children.length === kept.length && box.children.every((c, i) => c === kept[i]), `${lang} ${why}: the static list stays`);
    }
  }
  for (const p of ['game-localizations/translators/index.html', 'ar/game-localizations/translators/index.html']) {
    const h = rd(p);
    assert.match(h, /<div class="groups" data-src="(\.\.\/)+data\/arabic-games\.json">/, `${p}: data-src is the same-origin catalog`);
    assert.match(h, /<script src="(\.\.\/)+translators\.js" defer><\/script>/, `${p}: loads translators.js`);
  }
});

/* ---------- what «انشر» adds for a new version (2026-12-11): changes_ar, patches (library patch format 1), publisher signatures ---------- */

/** A throwaway Ed25519 key pair (never a real key): sign(obj, domain) -> the object with its signatures field, as Arrabha's signing.sign_with. */
function throwawayKey(seed = crypto.randomBytes(32)) {
  const priv = crypto.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
  const raw = Buffer.from(crypto.createPublicKey(priv).export({ format: 'jwk' }).x, 'base64url');
  const sig = (obj, domain) => ({ key: keyId(raw), ed25519: crypto.sign(null, message(domain, obj), priv).toString('base64') });
  const sign = (obj, domain = DOMAIN.entry, extra = []) => { const o = { ...obj }; delete o.signatures; return { ...o, signatures: [sig(o, domain), ...extra] }; };
  return { raw, b64: raw.toString('base64'), id: keyId(raw), sign, sig };
}
/** The catalog as if nothing were signed yet (entries signed with the real key never verify with a throwaway one), plus ``e``. */
function plain(e) {
  const d = structuredClone(data);
  for (const g of d.games) delete g.signatures;
  if (d.library) delete d.library.signatures;
  delete d.keys;
  if (e) d.games.push(e);
  return d;
}
const SITE_ZIP = (tag, file) => `https://github.com/${SITE_REPO}/releases/download/${tag}/${file}`;
/** A new version of an existing game exactly as arrabha/publish.py writes it (build_entry + with_extras + maybe_sign). */
const hex = s => crypto.createHash('sha256').update(s).digest('hex');
function publishedUpdate(g0, key) {
  const n = String(Number(g0.version.split('.')[0]) + 1), asset = g0.zip_url.split('/').pop();
  const e = { id: g0.id, name_ar: g0.name_ar, name_en: g0.name_en, store: 'steam', appid: g0.appid, build_id: '99887766', version: n,
    install: 'copy', tested_builds: ['99887766'], zip_url: SITE_ZIP(`${g0.id}-ar-${n}`, asset), sha256: hex('zip' + g0.sha256), size: 1200000,
    page: g0.page, note_ar: g0.note_ar, quality_ar: g0.quality_ar || 'نسبة المراجعة 97%', toggle_hint: false, detect: g0.detect, removal: g0.removal,
    changes_ar: ['تحديث لنسخة اللعبة الجديدة: 42 سطر جديد/معدّل'],
    patches: [{ from_sha256: g0.sha256, sha256: hex('patch' + g0.sha256), size: 40000, url: SITE_ZIP(`${g0.id}-ar-${n}`, asset.replace(/\.zip$/, `-${g0.version}-to-${n}.patch.zip`)) }] };
  return key ? key.sign(e) : e;
}

test('a catalog-only pull request with a NEW VERSION of a listed game (as «انشر» writes it: changes_ar, patches, signed) passes with no hand edit', () => {
  const g0 = data.games.find(g => g.install === 'copy' && g.tested_builds), key = throwawayKey();
  for (const k of [null, key]) {
    const d = withEntry(null, x => { x.games[x.games.findIndex(g => g.id === g0.id)] = publishedUpdate(g0, k); });
    const got = catalogProblems(d, { root: ROOT, base: data, schema, keys: k ? [k.raw, ...(loadPublisherKeys(ROOT) || [])] : null });   // the real keys verify the other entries
    if (!k && 'signatures' in g0) assert.match(got.join(), /signed on the base branch and unsigned here/, 'an entry signed on main cannot be updated unsigned');
    else assert.deepEqual(got, [], k ? 'signed, keys known' : 'unsigned');
  }
  const signed = withEntry(null, x => { x.games[x.games.findIndex(g => g.id === g0.id)] = publishedUpdate(g0, key); });
  assert.deepEqual(catalogProblems(signed, { root: ROOT, base: data, schema, keys: null }), [], 'signed, no data/publisher-keys.json: shape only (skipped, not failed)');
});

test('schema + rules: changes_ar, patches and signatures, each valid and invalid', () => {
  const e0 = () => ({ ...NEW(), changes_ar: ['سطر'], patches: [{ from_sha256: '01'.repeat(32), sha256: '02'.repeat(32), size: 1000, url: SITE_ZIP('t', 'p.patch.zip') }],
    signatures: [{ key: '0123456789abcdef', ed25519: 'A'.repeat(86) + '==' }] });
  assert.deepEqual(catalogProblems(withEntry(e0()), { root: ROOT, base: data, schema, keys: null }), []);
  const cases = {
    'changes_ar as a string': e => { e.changes_ar = 'سطر'; },
    'changes_ar empty list': e => { e.changes_ar = []; },
    'changes_ar line over 300': e => { e.changes_ar = ['ج'.repeat(301)]; },
    'changes_ar 21 lines': e => { e.changes_ar = Array(21).fill('سطر'); },
    'patches empty': e => { e.patches = []; },
    'six patches': e => { e.patches = Array.from({ length: 6 }, (_, i) => ({ ...e.patches[0], from_sha256: String(i).repeat(64) })); },
    'patch without url': e => { delete e.patches[0].url; },
    'patch with an extra field': e => { e.patches[0].note = 'x'; },
    'patch size 0': e => { e.patches[0].size = 0; },
    'patch bigger than the zip': e => { e.patches[0].size = e.size + 1; },
    'patch on another host': e => { e.patches[0].url = 'https://evil.example/p.zip'; },
    'patch on another GitHub repo': e => { e.patches[0].url = 'https://github.com/someone/else/releases/download/t/p.zip'; },
    'patch sha256 uppercase': e => { e.patches[0].sha256 = 'AB'.repeat(32); },
    'patch from this very file': e => { e.patches[0].from_sha256 = e.sha256; },
    'two patches from one version': e => { e.patches.push({ ...e.patches[0], sha256: '03'.repeat(32) }); },
    'patches on a page entry': e => { e.install = 'page'; delete e.zip_url; },
    'signatures empty': e => { e.signatures = []; },
    'five signatures': e => { e.signatures = Array(5).fill(e.signatures[0]); },
    'signature key not 16 hex': e => { e.signatures[0].key = 'XYZ'; },
    'signature not base64 of 64 bytes': e => { e.signatures[0].ed25519 = 'A'.repeat(84) + '=='; },
    'signature with an extra field': e => { e.signatures[0].by = 'me'; },
    'signatures as an object': e => { e.signatures = e.signatures[0]; },
  };
  for (const [why, f] of Object.entries(cases)) {
    const e = e0(); f(e);
    assert.ok(catalogProblems(withEntry(e), { root: ROOT, base: data, schema, keys: null }).length > 0, `${why}: the catalog fails`);
  }
  const lib = structuredClone(data);
  lib.library.signatures = [{ key: '0123456789abcdef', ed25519: 'A'.repeat(86) + '==' }];
  lib.keys = [{ type: 'next-key', next: 'A'.repeat(43) + '=', next_id: '0123456789abcdef', date: '2026-12-11', signatures: lib.library.signatures }];
  assert.deepEqual(validate(schema, lib), [], 'library.signatures and a top-level keys statement are accepted');
  for (const f of [d => { d.keys[0].type = 'other'; }, d => { d.keys[0].next = 'short='; }, d => { d.keys[0].extra = 1; }, d => { d.keys = Array(5).fill(d.keys[0]); }, d => { delete d.keys[0].signatures; }, d => { d.library.signatures = []; }]) {
    const d = structuredClone(lib); f(d); assert.ok(validate(schema, d).length > 0, String(f));
  }
});

test('canonical form and the interop fixture (Arrabha signing.py, the library and this check give the same bytes and signature)', () => {
  const k = throwawayKey(Buffer.from([...Array(32).keys()]));             // the design's throwaway seed bytes(range(32)), never a real key
  assert.equal(k.b64, 'A6EHv/POEL4dcN0Y50vAmWfk1jCbpQ1fHdyGZBJVMbg=');
  const e = { id: 'demo', version: '1', sha256: 'ab'.repeat(32), size: 5, note_ar: 'تجربة', removal: { delete: ['a.txt'], dirs: [], restore: [] } };
  assert.deepEqual(k.sign(e).signatures, [{ key: '56475aa75463474c', ed25519: 'QMJ+U0DNtwOy4GOK+7Y4ctg/IJqExiBkOR/hQan9fdJWuVYVlvJmeS3S7gBnoKzwrn8oSIx6HpRkzxgoQ5HeCQ==' }]);
  assert.equal(verifyObject(k.sign(e), DOMAIN.entry, [k.raw]), 'ok');
  assert.equal(canonical({ b: [1, true, 'ج"\n'], a: { d: 'x', c: -3 } }).toString('utf8'), '{"a":{"c":-3,"d":"x"},"b":[1,true,"ج\\"\\n"]}');
  for (const bad of [{ a: 1.5 }, { a: null }, { a: 2 ** 53 }, { 'ج': 1 }, { a: '\ud800' }]) assert.throws(() => canonical(bad), JSON.stringify(bad));
  assert.equal(verifyObject({ ...k.sign(e), size: 5.5 }, DOMAIN.entry, [k.raw]), 'bad', 'an unsignable value is bad, never ok');
});

test('signature verification with a throwaway key: ok, tampered, wrong key, wrong domain, unsigned, rotation, library notice', () => {
  const k = throwawayKey(), other = throwawayKey(), e = NEW(), s = k.sign(e);
  assert.equal(verifyObject(s, DOMAIN.entry, [k.raw]), 'ok');
  assert.equal(verifyObject(e, DOMAIN.entry, [k.raw]), 'unsigned');
  assert.equal(verifyObject(s, DOMAIN.entry, []), 'bad', 'no trusted key: a present signature is never ok');
  assert.equal(verifyObject(s, DOMAIN.entry, [other.raw]), 'bad');
  assert.equal(verifyObject(s, DOMAIN.library, [k.raw]), 'bad', 'an entry signature is not a library-notice signature');
  for (const f of [x => { x.size += 1; }, x => { x.zip_url += 'x'; }, x => { x.note_ar += ' '; }, x => { x.removal.delete.push('b.txt'); }, x => { x.extra = 'new field'; },
    x => { x.changes_ar = ['سطر']; }, x => { delete x.quality_ar; }, x => { x.signatures[0].ed25519 = other.sign(e).signatures[0].ed25519; }, x => { x.signatures = []; }])
    { const t = structuredClone(s); f(t); assert.equal(verifyObject(t, DOMAIN.entry, [k.raw]), 'bad', String(f)); }
  assert.equal(verifyObject({ ...s, signatures: [other.sig(e, DOMAIN.entry), s.signatures[0]] }, DOMAIN.entry, [k.raw]), 'ok', 'one valid signature of up to four is enough');
  /* rotation: the old key signs "the next key is ...", entries signed by the new key verify */
  const stmt = k.sign({ type: 'next-key', next: other.b64, next_id: other.id, date: '2026-12-11' }, DOMAIN.nextKey);
  const d = { ...plain(other.sign(NEW())), keys: [stmt] };
  assert.equal(trustedKeys(d, [k.raw]).length, 2);
  assert.deepEqual(signatureReport(d, [k.raw]).problems, []);
  assert.equal(trustedKeys({ keys: [{ ...stmt, next_id: k.id }] }, [k.raw]).length, 1, 'next_id must be the new key\'s id');
  assert.equal(trustedKeys({ keys: [other.sign({ type: 'next-key', next: other.b64, next_id: other.id, date: '2026-12-11' }, DOMAIN.nextKey)] }, [k.raw]).length, 1, 'a key cannot vouch for itself');
  assert.deepEqual(signatureReport(plain(other.sign(NEW())), [k.raw]).problems, ['brand-new-game: its signature does not verify with data/publisher-keys.json (the library would refuse it; sign it again with Arrabha, never by hand)']);
  /* the library notice: its own domain */
  const libOk = plain(); libOk.library = k.sign(libOk.library, DOMAIN.library);
  assert.deepEqual(signatureReport(libOk, [k.raw]).problems, []);
  libOk.library.version = '9.9.9';
  assert.match(signatureReport(libOk, [k.raw]).problems.join(), /library: its signature does not verify/);
  /* unsigned copy entries are notes until the cut-off; no keys = skipped */
  const r = signatureReport(plain(), [k.raw]);
  assert.deepEqual(r.problems, []);
  assert.equal(r.notes.length, data.games.filter(g => g.install === 'copy').length);
  assert.equal(signatureReport(withEntry(k.sign(NEW())), null).skipped, true);
});

test('an entry signed on the base branch may not come back unsigned; publisher-keys.json is checked and read only when present', () => {
  const k = throwawayKey(), base = withEntry(k.sign(NEW()));
  assert.match(baseProblems(withEntry(NEW()), base).join(), /brand-new-game: signed on the base branch and unsigned here/);
  assert.deepEqual(baseProblems(withEntry({ ...k.sign({ ...NEW(), version: '2', sha256: 'cd'.repeat(32) }) }), base), []);
  assert.equal(fs.existsSync(path.join(ROOT, KEYS_FILE)) ? 'present' : loadPublisherKeys(ROOT), fs.existsSync(path.join(ROOT, KEYS_FILE)) ? 'present' : null);
  assert.deepEqual(parseKeysFile({ version: 1, keys: [{ key_id: k.id, pubkey: k.b64, added: '2026-12-11' }] }), [k.raw]);
  for (const bad of [{}, { version: 1, keys: [] }, { version: 1, keys: [{ key_id: '0'.repeat(16), pubkey: k.b64 }] }, { version: 1, keys: [{ key_id: k.id, pubkey: 'AAAA' }] },
    { version: 1, keys: [{ key_id: k.id, pubkey: k.b64, secret: 'x' }] }, { version: 2, keys: [{ key_id: k.id, pubkey: k.b64 }] }])
    assert.throws(() => parseKeysFile(bad), JSON.stringify(bad));
  assert.equal(rawKey(k.b64).length, 32);
});

test('tools/catalog-signatures.mjs (the CI check): skipped without a key file, exit 1 on a bad signature, 0 when ok', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-sig-')), k = throwawayKey();
  try {
    const cat = path.join(tmp, 'cat.json'), keys = path.join(tmp, 'keys.json');
    fs.writeFileSync(keys, JSON.stringify({ version: 1, keys: [{ key_id: k.id, pubkey: k.b64 }] }));
    const run = () => { try { return [0, execFileSync(process.execPath, ['tools/catalog-signatures.mjs', '--catalog', cat, '--keys', keys], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' })]; } catch (e) { return [e.status, e.stdout + e.stderr]; } };
    fs.writeFileSync(cat, JSON.stringify(plain(k.sign(NEW()))));
    let [code, out] = run();
    assert.equal(code, 0, out); assert.match(out, /brand-new-game\tok/); assert.match(out, /NOTE .*not signed yet/);
    fs.writeFileSync(cat, JSON.stringify(plain({ ...k.sign(NEW()), size: 1 })));
    [code, out] = run();
    assert.equal(code, 1, out); assert.match(out, /FAIL brand-new-game: its signature does not verify/);
    if (!fs.existsSync(path.join(ROOT, KEYS_FILE))) assert.match(execFileSync(process.execPath, ['tools/catalog-signatures.mjs'], { cwd: ROOT, encoding: 'utf8' }), /nothing to verify \(skipped\)/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* ---------- «قريباً» (top-level upcoming) and the line-suggestions switch (Arrabha Library 1.3.0, 2026-12-11) ---------- */

/** An announcement as Arrabha's translator app writes it: the fields of the library's catalog.py validate_upcoming. */
const SOON = (id = 'next-game', extra = {}) => ({ id, name_ar: 'اللعبة القادمة', name_en: 'The Next Game', store: 'steam', appid: '7654321', note_ar: 'نعرّب القوائم والحوار الآن.', expected: '2027-02', ...extra });
const withSoon = (items, f) => { const d = structuredClone(data); d.upcoming = items; if (f) f(d); return d; };

test('the shipped catalog: upcoming is a list (empty is fine and hides «قريباً») and line_suggestions is 1', () => {
  assert.ok(Array.isArray(data.upcoming), 'upcoming: a list');
  assert.deepEqual(upcomingProblems(data), []);
  assert.equal(data.line_suggestions, 1, 'the report page and the sync take suggestions of format 1');
  const old = structuredClone(data); delete old.upcoming; delete old.line_suggestions;
  assert.deepEqual(catalogProblems(old, { root: ROOT, base: data, schema }), [], 'both keys stay optional (a catalog without them is still valid)');
});

test('a catalog-only pull request that adds or removes «قريباً» items passes; ci-path takes the light path for it', async () => {
  const { choosePath } = await import('../tools/ci-path.mjs');
  assert.equal(choosePath(['data/arabic-games.json']), 'light', 'an upcoming-only change is checked by the catalog rules alone');
  const { changedEntries } = await import('../tools/check-catalog-zips.mjs');
  assert.deepEqual(changedEntries(withSoon([SOON()], d => { d.line_suggestions = 1; }), data), [], 'the light path\'s zip check has nothing to fetch for it');
  const minimal = { id: 'gog-game', name_ar: 'لعبة', name_en: 'A Game', store: 'gog' };
  for (const items of [[SOON()], [SOON(), minimal, SOON('epic-game', { store: 'epic', appid: '', epic_app: 'Fennec', gog_id: '', expected: '2027-03-15', note_ar: '' })], []])
    assert.deepEqual(catalogProblems(withSoon(items), { root: ROOT, base: data, schema }), [], JSON.stringify(items));
  assert.deepEqual(catalogProblems(withSoon(Array.from({ length: UPCOMING.max }, (_, i) => SOON('soon-' + i))), { root: ROOT, base: data, schema }), [], '200 items');
});

test('publishing a game that was «قريباً»: the same change must take it off upcoming', () => {
  const both = withSoon([SOON('brand-new-game')], d => { d.games.push(NEW()); d.games.sort((a, b) => (a.id < b.id ? -1 : 1)); });
  assert.match(catalogProblems(both, { root: ROOT, base: data, schema }).join(), /upcoming\[0\] brand-new-game: already published in games/);
  const moved = withSoon([], d => { d.games.push(NEW()); d.games.sort((a, b) => (a.id < b.id ? -1 : 1)); });
  assert.deepEqual(catalogProblems(moved, { root: ROOT, base: data, schema }), [], 'published and taken off: passes');
  assert.match(upcomingProblems(withSoon([SOON(games[0].id)])).join(), /already published/, 'an id of a listed game');
});

test('invalid «قريباً» items fail, each as the library would skip it (rules) and the schema', () => {
  const cases = {
    'not an object': () => 'next-game',
    'bad id': u => { u.id = 'Next_Game'; },
    'id too long': u => { u.id = 'a'.repeat(65); },
    'no name_ar': u => { delete u.name_ar; },
    'blank name_en': u => { u.name_en = '   '; },
    'name_en only of what Python strips': u => { u.name_en = '\u001c\u0085'; },
    'name over 200': u => { u.name_ar = 'ج'.repeat(201); },
    'unknown store': u => { u.store = 'itch'; },
    'steam without appid': u => { delete u.appid; },
    'appid not digits': u => { u.appid = '12a'; },
    'appid of 11 digits': u => { u.appid = '12345678901'; },
    'appid in Arabic-Indic digits': u => { u.appid = '١٢٣'; },
    'note over 1000': u => { u.note_ar = 'ج'.repeat(1001); },
    'note not text': u => { u.note_ar = 5; },
    'expected a day only': u => { u.expected = 'next spring'; },
    'expected with time': u => { u.expected = '2027-02-01T00:00'; },
    'bad epic_app': u => { u.epic_app = 'a b'; },
    'gog_id not digits': u => { u.store = 'gog'; u.appid = ''; u.gog_id = 'x1'; },
  };
  for (const [why, f] of Object.entries(cases)) {
    let u = SOON(); const r = f(u); if (r !== undefined) u = r;
    assert.ok(upcomingItemProblem(u), `${why}: the rules reject it`);
    assert.ok(catalogProblems(withSoon([u]), { root: ROOT, base: data, schema }).length > 0, `${why}: the catalog fails`);
  }
  assert.match(upcomingProblems(withSoon([SOON(), SOON()])).join(), /id is used twice/);
  assert.match(upcomingProblems(withSoon(Array.from({ length: UPCOMING.max + 1 }, (_, i) => SOON('soon-' + i)))).join(), /at most 200/);
  assert.match(upcomingProblems(withSoon({ id: 'x' })).join(), /must be a list/);
  assert.ok(validate(schema, withSoon([SOON('next-game', { zip_url: 'https://github.com/x/y/releases/download/t/a.zip' })])).length > 0, 'an announcement never carries a download (extra keys refused)');
  for (const v of [0, 2, true, '1']) assert.ok(catalogProblems({ ...structuredClone(data), line_suggestions: v }, { root: ROOT, base: data, schema }).length > 0, `line_suggestions ${JSON.stringify(v)} fails`);
});
