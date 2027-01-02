// FastKiwi site QA (home, releases, Lemon, Scan Kiwi, DeskBuddy, privacy policy, support, official downloads, 404, redirects, feeds, data/) in a real browser.
// Run from the repo root: npm test   (or: node tests/qa.mjs [--no-shots])
// Screenshots and qa-report.json go to tests/output/ (or $QA_OUT). The site is served from this checkout on a free port.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIX, mockApi } from './fixtures.mjs';
import { startServer } from './server.mjs';
import { loadPlaywright } from './lib/playwright.mjs';
import { buildFeed } from '../tools/releases.mjs';
import { validate } from './lib/json-schema.mjs';
const { chromium } = loadPlaywright();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.resolve(process.env.QA_OUT || path.join(HERE, 'output')) + path.sep;
fs.mkdirSync(OUT, { recursive: true });
const { server, base: BASE } = await startServer(ROOT, +process.env.QA_PORT || 0);
const SHOTS = !process.argv.includes('--no-shots');
const PAGES = [['home-en', '/'], ['home-ar', '/ar/'], ['releases-en', '/releases/'], ['releases-ar', '/ar/releases/'], ['lemon-en', '/lemon/'], ['lemon-ar', '/ar/lemon/'], ['privacy-en', '/privacy/'], ['privacy-ar', '/ar/privacy/'], ['404', '/no-such-page/']];
PAGES.push(['support-en', '/support/'], ['support-ar', '/ar/support/']); // the Windows apps link to these exact paths
PAGES.push(['downloads-en', '/downloads/'], ['downloads-ar', '/ar/downloads/']); // TRADEMARKS.md in the app repos links here
PAGES.push(['game-localizations-en', '/game-localizations/'], ['game-localizations-ar', '/ar/game-localizations/']);
PAGES.push(['ctb-en', '/game-localizations/click-the-button/'], ['ctb-ar', '/ar/game-localizations/click-the-button/']); // Click the Button in Arabic (2026-12-03)
PAGES.push(['pa-en', '/game-localizations/prison-architect/'], ['pa-ar', '/ar/game-localizations/prison-architect/']); // Prison Architect in Arabic, a mod zip (2026-12-08)
PAGES.push(['cm-en', '/game-localizations/cat-mail-co/'], ['cm-ar', '/ar/game-localizations/cat-mail-co/']); // Cat Mail Co. in Arabic, a zip on the site repo's release (2026-12-08)
PAGES.push(['omc-en', '/game-localizations/one-million-coins/'], ['omc-ar', '/ar/game-localizations/one-million-coins/']); // One Million Coins in Arabic, a zip on the site repo's release (2026-12-10)
PAGES.push(['translators-en', '/game-localizations/translators/'], ['translators-ar', '/ar/game-localizations/translators/']); // the localizations grouped by translator, written by tools/translators-page.mjs from data/arabic-games.json (2026-12-10)
PAGES.push(['launcher-en', '/arrabha-library/'], ['launcher-ar', '/arrabha-library/ar/']); // Arrabha Library launcher landing page (page names must not contain "ar" in the en one: section 1 reads it as Arabic), direct download of the v1.3.0 installer with its SHA-256 (LIB_SHA), antivirus note (2026-12-09)
PAGES.push(['translator-en', '/arrabha/'], ['translator-ar', '/ar/arrabha/']); // the Arrabha game translator download page, written by tools/build-arrabha-pages.mjs from data/arrabha.json (2026-12-13; names without "ar" in the en one, see above)
/* every game other teams localized (tools/build-ready-pages.mjs; all pages are checked by tests/ready-pages.test.mjs): the index and three pages here */
const READY = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ready-arabic.json'), 'utf8')), READY_URLS = new Set([...READY.sources.map(s => s.home), ...READY.games.flatMap(g => g.from.map(f => f.url))]);
const READY_LONGEST = [...READY.games].sort((a, b) => b.name.length - a.name.length)[0], READY_MOST = [...READY.games].sort((a, b) => b.from.length - a.from.length)[0];
PAGES.push(['ready-ar', '/ar/games/ready/'], ...[...new Set([READY.games[0], READY_LONGEST, READY_MOST])].map((g, i) => [`ready${i}-ar`, `/ar/games/ready/${g.id}/`]));
PAGES.push(['game-requests-en', '/games/requests/'], ['game-requests-ar', '/ar/games/requests/']); // the requests form and list (section 15)
PAGES.push(['game-rate-en', '/games/rate/'], ['game-rate-ar', '/ar/games/rate/']); // the rating page Arrabha Library opens (?id=&v=), noindex (section 15b)
PAGES.push(['game-report-line-en', '/games/report-line/'], ['game-report-line-ar', '/ar/games/report-line/']); // «report a wrong line», opened by Arrabha Library (?id=&v=&l=&r=), noindex (section 15c)
PAGES.push(['scan-kiwi-en', '/scan-kiwi/'], ['scan-kiwi-ar', '/ar/scan-kiwi/']); // the Android app, open source (D-076); section 13
PAGES.push(['remember-me-android-en', '/remember-me-android/'], ['remember-me-android-ar', '/ar/remember-me-android/']); // Remember Me for Android, open source (D-079); section 13b
/* the scrapbook redesign (owner-approved 2026-11): home + three section pages + one detail page per app, each in en and ar (section 2) */
const SECTIONS = ['windows', 'phone', 'games'];
const DETAIL_IDS = ['instafind', 'remember-me', 'lemon', 'instawords', 'scan-kiwi', 'remember-me-android', 'desk-buddy'];
const WIN_REPO = { instafind: 'arabic-file-search', 'remember-me': 'Remember-Me', lemon: 'local-ai-chat', instawords: 'tafket' };
/* the text pages and the full app pages, restyled in the same look (2026-11-27): they get the same chrome checks (section 2) */
const RESTYLED = ['privacy', 'support', 'releases', 'downloads', 'store', 'lemon', 'scan-kiwi', 'remember-me-android', 'arrabha'];
const NEW_PAGES = [...RESTYLED.map(p => [`/${p}/`, `/ar/${p}/`]), ['/', '/ar/'],...SECTIONS.map(s => [`/${s}/`, `/ar/${s}/`]), ...DETAIL_IDS.map(id => [`/apps/${id}/`, `/ar/apps/${id}/`]), ['/game-localizations/', '/ar/game-localizations/'], ['/game-localizations/click-the-button/', '/ar/game-localizations/click-the-button/'], ['/game-localizations/prison-architect/', '/ar/game-localizations/prison-architect/'], ['/game-localizations/cat-mail-co/', '/ar/game-localizations/cat-mail-co/'], ['/game-localizations/one-million-coins/', '/ar/game-localizations/one-million-coins/'], ['/game-localizations/translators/', '/ar/game-localizations/translators/'], ['/games/requests/', '/ar/games/requests/'], ['/games/rate/', '/ar/games/rate/'], ['/games/report-line/', '/ar/games/report-line/'], ['/arrabha-library/', '/arrabha-library/ar/']];
/* the game landing pages written by tools/build-game-pages.mjs from data/arabic-games.json (games/<id>/, ar/games/<id>/; tests/game-pages.test.mjs checks their content) */
/* how many upcoming items the shipped catalog has: the «قريباً» section is hidden at 0, else lists exactly those */
const UPCOMING = (JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8')).upcoming || []).length;
const GAME_PAGES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8')).games.map(g => g.id).filter(id => !['requests', 'rate', 'report-line'].includes(id) && fs.existsSync(path.join(ROOT, 'games', id, 'index.html')));
GAME_PAGES.forEach((id, i) => { PAGES.push([`gp${i}-en`, `/games/${id}/`], [`gp${i}-ar`, `/ar/games/${id}/`]); NEW_PAGES.push([`/games/${id}/`, `/ar/games/${id}/`]); });
/* utility pages opened by an app with parameters: noindex and left out of sitemap.xml (checked in section 15b) */
const NOINDEX = new Set(['/games/rate/', '/ar/games/rate/', '/games/report-line/', '/ar/games/report-line/']);
for (const s of SECTIONS) PAGES.push([`${s}-en`, `/${s}/`], [`${s}-ar`, `/ar/${s}/`]);
for (const id of DETAIL_IDS) PAGES.push([`app-${id}-en`, `/apps/${id}/`], [`app-${id}-ar`, `/ar/apps/${id}/`]);
/* the static download links (used until the API answers); InstaWords' version is kept in step by tools/sync-releases.mjs */
const GH = 'https://github.com/sarmadiq9090-coder/';
const ARR = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arrabha.json'), 'utf8')); // versions of Arrabha and Arrabha Remote: the one place (tools/build-arrabha-pages.mjs)
const IW_V = fs.readFileSync(path.join(ROOT, 'site.js'), 'utf8').match(/\/InstaWords\/releases\/download\/v([\d.]+)\/InstaWords_\1_x64-setup\.exe/)[1];
const STATIC_DL = { 'arabic-file-search': GH + 'arabic-file-search/releases/latest/download/InstaFind-Setup-x64.exe', 'Remember-Me': GH + 'Remember-Me/releases/download/v1.8.0/Remember-Me-Setup-1.8.0-x64.exe' /* direct installer, bumped with each release (owner 2026-11-18) */,
  'local-ai-chat': GH + 'local-ai-chat/releases/latest/download/Lemon-Setup-x64.exe', 'tafket': `${GH}InstaWords/releases/download/v${IW_V}/InstaWords_${IW_V}_x64-setup.exe` };
const FEED = { en: fs.existsSync(path.join(ROOT, 'releases.xml')), ar: fs.existsSync(path.join(ROOT, 'ar', 'releases.xml')) };
const WIDTHS = [1920, 1536, 1366, 1280, 1229, 1180, 1024, 820, 768, 414, 390, 360];
PAGES.push(['store-en', '/store/'], ['store-ar', '/ar/store/']); // draft Microsoft Store page (see section 9b)
const PROJECT_SITES = ['/arabic-file-search/', '/Remember-Me/']; // other repos' GitHub Pages, served on fastkiwi.app
let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log('  FAIL', msg); console.log(`::error::${String(msg).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`); } };
const DIRECT = /^\/sarmadiq9090-coder\/[^/]+\/releases\/(latest\/)?download\//;

// github.com: release assets answer like GitHub does (an attachment, so the browser downloads and stays on the page); anything else is blocked
const blockGithubNav = ctx => ctx.route(/https:\/\/github\.com\/.*/, r => /\/releases\/(latest\/)?download\//.test(r.request().url())
  ? r.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="setup.exe"' }, body: 'MZ' })
  : r.abort());
/* GitHub stays out of the tests: the API is cut off, and the game data published on the site repository's game-data branch
   (raw.githubusercontent.com, read by games/requests/) is answered with the frozen copy in data/ (sections that test it route it themselves) */
const LIVE_DATA = 'https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/data/';
const offline = async ctx => {
  await ctx.route('https://api.github.com/**', r => r.abort());
  await ctx.route(LIVE_DATA + '*.json', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    path: path.join(ROOT, 'data', path.basename(new URL(r.request().url()).pathname)) }));
};
async function scrollThrough(page) { // like a person: wheel down the page, then back to the top
  const hgt = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < hgt; y += 450) { await page.mouse.wheel(0, 450); await page.waitForTimeout(70); }
  await page.waitForTimeout(800);
  /* sideways screenshot strips (app detail pages): swipe each one to its end, as a person browsing the screenshots would */
  if (await page.evaluate(async () => { const s = [...document.querySelectorAll('.strip')]; for (const e of s) { e.scrollIntoView(); for (let i = 0; i < 12; i++) { e.scrollBy(document.documentElement.dir === 'rtl' ? -400 : 400, 0); await new Promise(r => setTimeout(r, 80)); } } return s.length; })) await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
}

/* ---------- link policy ---------- */
// The English InstaWords pages (instawords/en/) come from the tafket repo through the sync workflow, so a checkout made
// before that sync has none yet: links to them are then accepted (and reported) instead of failing the QA.
const IW_EN = fs.existsSync(path.join(ROOT, 'instawords', 'en', 'index.html'));
if (!IW_EN) console.log('  NOTE instawords/en/ is not synced from tafket yet: links to it are accepted without a target');
const pendingIwEn = p => !IW_EN && p.startsWith('/instawords/en/');
function exists(p) {
  let f = path.join(ROOT, decodeURIComponent(p));
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); return fs.existsSync(f); } catch { return false; }
}
const sha256 = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, decodeURIComponent(p)))).digest('hex');
const CTB_SHA = '5e75985e7166f1fb7ac0e4df4989e77a24520070efc92c8bae45358228c1163a'; // game-localizations/click-the-button/ installer
const PA_SHA = '26de85d206fbf1961ae1d095fd15970d5963557b400d791f99da59d6be009407'; // game-localizations/prison-architect/ mod zip
const CM_SHA = 'b58c0052ff72761656ba1e8c31ef90c87579f9b9e9f3e24006c2922c6a71c59c'; // Cat Mail Co. zip (site repo release cat-mail-co-ar-1, 34808958 bytes)
const OMC_SHA = '06c61a3246072e519b0b2245b132bb6b3e082563c00f1f96a6254f86d129f47f'; // One Million Coins zip (site repo release one-million-coins-ar-1, 1117144 bytes)
const LIB_SHA = '898f0a1f335412e66982de113b87e784f6a97b49d7d7bc6bfb2366100901cc96'; // Arrabha Library installer (ArrabhaLibrary-Setup-1.4.0.exe, release v1.4.0 of arrabha-library)
const LIB_EXE = 'https://github.com/sarmadiq9090-coder/arrabha-library/releases/download/v1.4.0/ArrabhaLibrary-Setup-1.4.0.exe'; // the installer with that SHA-256: the games and Windows pages link it
/* arrabha://game/<id> opens the Arrabha Library app on that game's details (it never installs anything by itself): the one non-web link scheme
   allowed, only in exactly that form, only for an id in data/arabic-games.json and only on that game's own page (en or ar) */
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8')).games;
const CATALOG_IDS = new Set(CATALOG.map(g => g.id));
const ARRABHA_LINK = /^arrabha:\/\/game\/([a-z0-9][a-z0-9-]{0,63})$/;
const CM_ZIP = 'https://github.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/releases/download/cat-mail-co-ar-1/Cat-Mail-Co-Arabic.zip';
async function checkLinks(page, name, scope = 'body') {
  const links = await page.$$eval(scope + ' a[href]', as => as.map(a => ({ href: a.href, raw: a.getAttribute('href'), text: a.textContent.replace(/\s+/g, ' ').trim(), gh: a.hasAttribute('data-github'), store: a.hasAttribute('data-store') && !!a.querySelector('img[alt*="Microsoft Store"]'), dl: a.getAttribute('data-dl'),
    feed: !!a.closest('[data-feed]'), chip: a.classList.contains('store-chip') && a.hasAttribute('data-listing'), shown: !a.closest('[hidden]') })));
  const ids = new Set(await page.$$eval('[id]', es => es.map(e => e.id)));
  const github = [];
  for (const l of links) {
    const u = new URL(l.href);
    if (u.origin === BASE) {
      if (l.feed) { ok(exists(u.pathname) === l.shown && /\/releases\.xml$/.test(u.pathname), `${name}: feed link ${u.pathname} shown only when the feed exists`); continue; }
      if (l.raw.startsWith('#')) { ok(l.raw !== '#' && (ids.has(l.raw.slice(1)) || /^#download-(instafind|remember-me|lemon|instawords)$/.test(l.raw)), `${name}: anchor ${l.raw} has no target`); continue; }
      ok(exists(u.pathname) || PROJECT_SITES.some(p => u.pathname.startsWith(p)) || pendingIwEn(u.pathname), `${name}: internal link ${u.pathname} does not exist`);
      if (u.hash && u.pathname.endsWith('/releases/')) ok(['#instafind', '#remember-me', '#lemon', '#instawords'].includes(u.hash), `${name}: releases deep link ${u.hash}`);
    } else if (u.hostname === 'github.com') {
      github.push(l);
      if (name.startsWith('ready') && READY_URLS.has(l.raw)) continue;
      const download = DIRECT.test(u.pathname);
      const rmFallback = l.dl === 'Remember-Me' && /\/releases\/latest$/.test(u.pathname); // intercepted by site.js -> on-site dialog
      ok(download || rmFallback || (l.gh && /GitHub/.test(l.text)), `${name}: github link not an explicit GitHub button: ${l.text} -> ${l.href}`);
    } else if (u.hostname === 'apps.microsoft.com') { // Microsoft Store links: the one allowed exception to staying on the site, always the labelled badge
      ok(l.store && /^\/detail\/9[A-Z0-9]{11}$/.test(u.pathname) && /^\?referrer=appbadge&cid=[a-z-]+&mode=full$/.test(u.search), `${name}: Microsoft Store link is a badge link with a campaign ID: ${l.href}`);
    } else if (['scan-kiwi.en.uptodown.com', 'remember-me-reminders.en.uptodown.com', 'apkpure.com', 'f-droid.org', 'apt.izzysoft.de'].includes(u.hostname)) { // app-store listings: labelled chips, shown only while live (tools/sync-listings.mjs)
      const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'listings.json'), 'utf8')).listings.find(x => x.url === l.href);
      ok(l.chip && L && L.live === l.shown && l.text.includes(L.store), `${name}: store listing link is a labelled chip matching data/listings.json: ${l.href}`);
    } else if (u.hostname === 'www.virustotal.com') { // the library installer's scan report, on the launcher pages only
      ok(name.startsWith('launcher') && u.pathname === '/gui/file/' + LIB_SHA, `${name}: VirusTotal link is the library installer's report: ${l.href}`);
    } else if (u.protocol === 'arrabha:') {
      const m = ARRABHA_LINK.exec(l.raw), here = new URL(page.url()).pathname;
      ok(m && l.href === l.raw && CATALOG_IDS.has(m[1]) && (here === `/game-localizations/${m[1]}/` || here === `/ar/game-localizations/${m[1]}/`), `${name}: arrabha: link is arrabha://game/<a catalog id> on that game's own page: ${l.raw}`);
    } else if (u.protocol === 'mailto:') {
      ok(u.pathname === 'support@fastkiwi.app' && !u.search, `${name}: mailto only to support@fastkiwi.app: ${l.href}`);
    } else if (name.startsWith('ready')) { // the page of the team that made a localization: the other exception, ar/games/ready/ only
      ok(READY_URLS.has(l.raw), `${name}: a link to a localization's own maker: ${l.href}`);
    } else ok(false, `${name}: off-site link ${l.href}`);
  }
  return github;
}

const browser = await chromium.launch();
const report = { pages: {}, github: {} };

/* ---------- 1. every page x width, scrolled like a person: layout, errors, images, links ---------- */
for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'no-preference' });
  await offline(ctx);
  for (const [name, url] of PAGES) {
    const page = await ctx.newPage(), errs = [], bad = [];
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && !(name === '404' && /404/.test(m.text()))) errs.push(m.text()); });
    page.on('pageerror', e => errs.push(e.message));
    page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400 && !r.url().includes('/no-such-page/')) bad.push(r.status() + ' ' + r.url()); });
    page.on('requestfailed', r => { if (!r.url().includes('api.github.com')) bad.push('failed ' + r.url()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    await scrollThrough(page);
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      wide: [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.stage, .rp-switch ul, .md-table, .table-wrap, pre, .sr-only, .skip, .strip, .rd-own .rd-grid'); }).slice(0, 3).map(e => e.tagName + '.' + e.className), /* .strip (screenshots) and the shelf of our own games scroll sideways on purpose */
      hiddenReveal: document.querySelectorAll('.reveal:not(.in)').length,
      badImgs: [...document.images].filter(i => (!i.complete || !i.naturalWidth) && !i.closest('[hidden]')).map(i => i.src),
      lang: document.documentElement.lang, dir: document.documentElement.dir,
      dl: [...document.querySelectorAll('a[data-dl]')].map(a => [a.dataset.dl, a.getAttribute('href')]),
      h1: document.querySelectorAll('h1').length, alts: [...document.images].filter(i => !i.hasAttribute('alt')).length,
      navOverflow: (() => { const n = document.querySelector('header.nav'); return n ? n.scrollWidth > n.clientWidth + 1 : false; })()
    }));
    ok(m.sw <= m.cw, `${name}@${w}: horizontal scroll ${m.sw} > ${m.cw}`);
    ok(!m.wide.length, `${name}@${w}: elements outside the viewport ${m.wide}`);
    ok(!m.navOverflow, `${name}@${w}: header overflows`);
    ok(m.hiddenReveal === 0, `${name}@${w}: ${m.hiddenReveal} sections never revealed after scrolling`);
    ok(!m.badImgs.length, `${name}@${w}: images not loaded ${m.badImgs}`);
    ok(!errs.length, `${name}@${w}: console errors ${errs}`);
    ok(!bad.length, `${name}@${w}: bad requests ${bad}`);
    ok(m.h1 === 1, `${name}@${w}: h1 count ${m.h1}`);
    ok(m.alts === 0, `${name}@${w}: images without alt`);
    ok(/ar/.test(name) ? m.lang === 'ar' && m.dir === 'rtl' : m.lang === 'en', `${name}: lang/dir ${m.lang}/${m.dir}`);
    /* the download buttons moved from the home (now hero + three section stickers only) to the Windows page and the app detail pages */
    if (name.startsWith('home')) ok(m.dl.length === 0, `${name}: no download buttons on the redesigned home (${m.dl.length})`);
    if (name.startsWith('windows')) ok(await page.$$eval(`.appcard a[href="${LIB_EXE}"][download]`, as => as.length) === 1, `${name}: one Arrabha Library card with its installer download`);
    if (name.startsWith('windows')) ok(m.dl.length === 4 && Object.keys(STATIC_DL).every(r => m.dl.filter(([x]) => x === r).length === 1), `${name}: ${m.dl.length} download buttons, one per Windows app`);
    const appId = (name.match(/^app-(.+)-(en|ar)$/) || [])[1];
    if (appId) ok(WIN_REPO[appId] ? m.dl.length === 1 && m.dl[0][0] === WIN_REPO[appId] : m.dl.length === 0, `${name}: download button of its own app only ${JSON.stringify(m.dl)}`);
    if (name.startsWith('windows') || appId) ok(m.dl.every(([r, h]) => h === STATIC_DL[r]), `${name}: static download links ${JSON.stringify(m.dl.filter(([r, h]) => h !== STATIC_DL[r]))}`);
    if (name.startsWith('lemon')) ok(m.dl.length === 2 && m.dl.every(([r, h]) => r === 'local-ai-chat' && h === STATIC_DL[r]), `${name}: Lemon download buttons ${JSON.stringify(m.dl)}`);
    if (w === 1366) report.github[name] = (await checkLinks(page, name)).map(l => `${l.text} -> ${l.href}`);
    if (SHOTS) {
      await page.screenshot({ path: `${OUT}after-${name}-${w}.png`, fullPage: true, animations: 'disabled' });
    }
    report.pages[`${name}@${w}`] = { scrollWidth: m.sw, errors: errs.length };
    await page.close();
  }
  await ctx.close();
}

/* ---------- 2. the scrapbook pages (owner-approved redesign, 2026-11): home, the three section pages, the app detail pages, the game page, and (since 2026-11-27) the restyled text pages, full app pages and 404 ----------
   Replaces the old home's hero-stage, comparison-table and hero-capture checks (that home no longer exists by design).
   Checked on every new page: canonical, hreflang, language switch to its counterpart, header with only the logo and the language
   switch, footer links, JSON-LD names without ™, self-hosted fonts and no third-party request, axe-core WCAG 2.2 AA. */
{
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  const SITE = 'https://fastkiwi.app';
  const STORE_LIVE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.filter(a => a.store?.live).map(a => a.id);
  /* home: the hero (title, lead, polaroid "made with love in Iraq") and the three section stickers, nothing else */
  for (const [lang, url] of [['en', '/'], ['ar', '/ar/']]) for (const w of [1366, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const H = await page.evaluate(() => ({
      stickers: [...document.querySelectorAll('main .peel a.sticker')].map(a => [new URL(a.href).pathname, a.querySelector('small').textContent]),
      sections: document.querySelectorAll('main section').length, links: document.querySelectorAll('main a').length,
      lead: !!document.querySelector('.hero .lead'), cap: document.querySelector('.polaroid figcaption')?.textContent,
      art: document.querySelector('.polaroid svg[role=img]')?.getAttribute('aria-label') || '',
      overlap: (() => { const a = document.querySelector('.hero > div').getBoundingClientRect(), b = document.querySelector('.polaroid').getBoundingClientRect(); return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); })()
    }));
    const pre = lang === 'ar' ? '/ar' : '', tag = `home ${lang}@${w}`;
    ok(JSON.stringify(H.stickers.map(s => s[0])) === JSON.stringify(SECTIONS.map(s => `${pre}/${s}/`)), `${tag}: three stickers to the Windows, phone and games pages ${JSON.stringify(H.stickers)}`);
    ok(H.stickers.length === 3 && /^6 /.test(H.stickers[0][1]), `${tag}: the Windows sticker counts 6 apps with a Western digit (${H.stickers[0]?.[1]})`);
    ok(H.sections === 1 && H.links === 3 && H.lead, `${tag}: only the hero and the stickers (${H.sections} sections, ${H.links} links in main)`);
    ok(H.cap === (lang === 'ar' ? 'صُنع بحب في العراق' : 'Made with love in Iraq') && H.art.length > 20, `${tag}: polaroid with its caption and a described drawing (${H.cap})`);
    ok(!H.overlap, `${tag}: the polaroid does not overlap the text`);
    await ctx.close();
  }
  /* every new page */
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  await offline(ctx);
  const page = await ctx.newPage(); let offsite = [];
  /* the requests pages also read their list from the game-data branch (section 15 checks that request): only that exact URL is allowed */
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/') && !(r.url() === LIVE_DATA + 'game-requests.json' && /\/games\/requests\/$/.test(new URL(page.url()).pathname))) offsite.push(r.url()); });
  for (const [en, ar] of NEW_PAGES) for (const [lang, url, other] of [['en', en, ar], ['ar', ar, en]]) {
    offsite = [];
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const P = await page.evaluate(() => ({
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      header: [...document.querySelectorAll('header.nav a')].map(a => [a.className, new URL(a.href).pathname]),
      footer: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname),
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).join(''),
      appHeads: /\/(game-localizations|games)\//.test(location.pathname) ? [] /* a game's name is not a FastKiwi app: no ™ */ : [...document.querySelectorAll('.appcard h2, .mcard h2, .dt-head h1')].filter(h => !h.querySelector('img')).map(h => h.textContent),
      store: [...document.querySelectorAll('a[data-store]')].map(a => a.closest('[id], .appcard, main')?.querySelector('h1, h2')?.textContent || ''),
      opts: [...document.querySelectorAll('.dl-opts')].map(g => [...g.querySelectorAll('a.store-badge, a[data-dl]')].map(a => a.hasAttribute('data-store') ? 'store' : 'direct').join(',')),
      vers: [...document.querySelectorAll('.ver b')].map(b => b.textContent),
      fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)
    }));
    const tag = `page ${url}`, pre = lang === 'ar' ? '/ar' : '';
    ok(P.canonical === SITE + url, `${tag}: canonical ${P.canonical}`);
    ok(JSON.stringify(P.hreflang) === JSON.stringify([`ar ${SITE}${ar}`, `en ${SITE}${en}`, `x-default ${SITE}${en}`]), `${tag}: hreflang ${P.hreflang}`);
    ok(P.header.length === 2 && P.header[0][0] === 'brand' && P.header[0][1] === pre + '/' && P.header[1][0] === 'lang' && P.header[1][1] === other, `${tag}: header has only the logo (home) and the language switch to ${other} ${JSON.stringify(P.header)}`);
    ok(['/privacy/', '/support/', '/releases/', '/downloads/'].every(x => P.footer.includes(pre + x)), `${tag}: footer links privacy, support, what's new and downloads (${P.footer})`);
    ok(!/™/.test(P.ld), `${tag}: JSON-LD names without ™`);
    ok(P.appHeads.every(h => h.includes('™')), `${tag}: ™ after the app names in their headings ${JSON.stringify(P.appHeads)}`);
    ok(P.vers.every(v => /^[0-9.]+$/.test(v)), `${tag}: version stamps use Western digits ${P.vers}`);
    /* the Store badge only for apps data/apps.json marks live, first, then the direct installer (store-first, D-052) */
    const wantStore = /\/windows\/$/.test(url) ? Object.keys(WIN_REPO).filter(id => STORE_LIVE.includes(id)).length : (/\/apps\/([a-z-]+)\/$/.exec(url) && STORE_LIVE.includes(/\/apps\/([a-z-]+)\/$/.exec(url)[1]) ? 1 : 0);
    /* the Store page and the official downloads page list each app's Store status themselves (sections 9b and 11b check them) */
    if (/\/(store|downloads)\/$/.test(url)) ok(P.store.length >= 1, `${tag}: Store badges (checked in sections 9b and 11b)`);
    else ok(P.store.length === wantStore && P.opts.length === wantStore && P.opts.every(o => o === 'store,direct'), `${tag}: Store badge only for live Store apps, before the installer ${JSON.stringify([P.store, P.opts])}`);
    ok(['Lalezar', 'Mada'].every(f => P.fonts.includes(f)), `${tag}: self-hosted fonts loaded (${P.fonts})`);
    ok(offsite.length === 0, `${tag}: no third-party requests (${offsite})`);
    ok(!/fonts\.(googleapis|gstatic)\.com|<iframe|https?:\/\/[^"'\s]*\.js\b/.test(fs.readFileSync(path.join(ROOT, url, 'index.html'), 'utf8')), `${tag}: no Google Fonts, iframes or external scripts in the source`);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    ok(!v.length, `${tag}: axe-core WCAG 2.2 AA, zero violations ${JSON.stringify(v)}`);
  }
  /* the 404 page (bilingual, noindex, absolute paths since it is served at any address): the same header, footer, fonts and axe */
  {
    offsite = [];
    await page.goto(BASE + '/no-such-page/deep/', { waitUntil: 'networkidle' });
    const N = await page.evaluate(() => ({ header: [...document.querySelectorAll('header.nav a')].map(a => [a.className, new URL(a.href).pathname]),
      footer: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname), fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family),
      robots: document.querySelector('meta[name=robots]')?.content, home: [...document.querySelectorAll('main a')].map(a => new URL(a.href).pathname) }));
    ok(JSON.stringify(N.header) === JSON.stringify([['brand', '/'], ['lang', '/ar/']]) && ['/privacy/', '/support/', '/releases/', '/downloads/'].every(x => N.footer.includes(x)), `404: scrapbook header and footer, absolute links ${JSON.stringify(N)}`);
    ok(N.robots === 'noindex' && JSON.stringify(N.home) === '["/","/ar/"]' && ['Lalezar', 'Mada'].every(f => N.fonts.includes(f)) && !offsite.length, `404: noindex, links to both homes, self-hosted fonts ${JSON.stringify(N)}`);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    ok(!r.violations.length, `404: axe-core WCAG 2.2 AA ${JSON.stringify(r.violations.map(x => x.id))}`);
  }
  /* the 404 page under /ar/ (404.js): Arabic and right-to-left, links to the Arabic pages, the language link back to English; axe */
  {
    await page.goto(BASE + '/ar/no-such-page/deep/', { waitUntil: 'networkidle' });
    const A = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, title: document.title, h1: document.querySelector('h1').textContent,
      header: [...document.querySelectorAll('header.nav a')].map(a => [a.className, new URL(a.href).pathname, a.lang]), footer: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname),
      home: [...document.querySelectorAll('main a')].map(a => new URL(a.href).pathname) }));
    ok(A.lang === 'ar' && A.dir === 'rtl' && /[\u0600-\u06FF]/.test(A.h1) && /[\u0600-\u06FF]/.test(A.title) && JSON.stringify(A.header) === JSON.stringify([['brand', '/ar/', ''], ['lang', '/', 'en']]) && JSON.stringify(A.home) === '["/ar/","/"]' && ['/ar/privacy/', '/ar/support/', '/ar/releases/', '/ar/downloads/'].every(x => A.footer.includes(x)), `404 under /ar/: Arabic, right-to-left, Arabic links ${JSON.stringify(A)}`);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    ok(!r.violations.length, `404 under /ar/: axe-core WCAG 2.2 AA ${JSON.stringify(r.violations.map(x => x.id))}`);
  }
  /* phone pages and Android detail pages: the direct APKs, and a store's name only once one of its listings is live in data/listings.json */
  const STORE_LISTINGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'listings.json'), 'utf8')).listings;
  const NOT_LIVE = ['Uptodown', 'APKPure'].filter(s => !STORE_LISTINGS.some(l => l.store === s && l.live));
  const UNAPPROVED = new RegExp([...NOT_LIVE, 'F-Droid قريباً', 'coming soon on F-Droid'].join('|'), 'i');
  const APK = { 'scan-kiwi': GH + 'scan-kiwi/releases/download/v2.0.3/ScanKiwi-2.0.3.apk', 'remember-me-android': GH + 'remember-me-android/releases/download/v1.0.7/RememberMe-1.0.7.apk', 'arrabha-remote': GH + `arrabha-releases/releases/download/remote-v${ARR.phone.version}/arrabha-remote-${ARR.phone.version}.apk` };
  for (const url of ['/phone/', '/ar/phone/', '/apps/scan-kiwi/', '/ar/apps/scan-kiwi/', '/apps/remember-me-android/', '/ar/apps/remember-me-android/']) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const A = await page.evaluate(() => ({ apk: [...document.querySelectorAll('a[href$=".apk"]')].map(a => a.href), text: document.body.innerText }));
    const want = url.includes('phone') ? Object.values(APK) : [APK[url.match(/apps\/([^/]+)\//)[1]]];
    ok(JSON.stringify(A.apk) === JSON.stringify(want), `${url}: direct APK links ${JSON.stringify(A.apk)}`);
    ok(!UNAPPROVED.test(A.text), `${url}: no unapproved store buttons or "coming to F-Droid" line`);
  }
  /* lightbox: a screenshot opens enlarged in a modal; Esc closes it and focus goes back to the screenshot */
  for (const url of ['/ar/apps/remember-me/', '/apps/scan-kiwi/', '/ar/game-localizations/']) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const shot = page.locator('button.shot').first();
    await shot.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    const o = await page.evaluate(() => { const d = document.getElementById('lightbox'), i = d.querySelector('img'); return { open: d.open, modal: d.matches(':modal'), img: i.complete && i.naturalWidth > 0, alt: i.alt, focus: document.activeElement.className }; });
    ok(o.open && o.modal && o.img && o.alt && o.focus === 'lb-close', `lightbox ${url}: opens with the image, its caption as alt, focus on close ${JSON.stringify(o)}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => !document.getElementById('lightbox').open && document.activeElement.classList.contains('shot')), `lightbox ${url}: Esc closes it and focus returns`);
  }
  /* games: the before/after example slider works with the keyboard; the game page keeps its real facts */
  for (const url of ['/games/']) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    await page.focus('#cmp-range'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    const g = await page.evaluate(() => ({ pos: document.getElementById('compare').style.getPropertyValue('--pos'), ex: document.querySelector('.cmp-ex').textContent, next: !!document.querySelector('.gamelist .gnext') }));
    ok(g.pos === '24%' && /^(مثال|Example)$/.test(g.ex) && g.next, `${url}: slider moves with arrow keys, labelled as an example; "next game" card ${JSON.stringify(g)}`);
    /* Arrabha Library: the download invitation sits right under the example, with the installer download and its page (owner 2026-12-10) */
    const C = await page.evaluate(() => { const c = document.getElementById('library'), prev = c?.previousElementSibling, as = [...(c?.querySelectorAll('a') || [])];
      return c && { afterExample: !!prev?.classList.contains('compare-wrap'), dl: as.filter(a => a.hasAttribute('download')).map(a => a.href), page: as.map(a => new URL(a.href).pathname).filter(x => x.startsWith('/arrabha-library/')), ticks: c.querySelectorAll('.ticks li').length }; });
    ok(C && C.afterExample && C.dl.length === 1 && C.dl[0] === LIB_EXE && C.page.length === 1 && C.page[0] === (url.startsWith('/ar/') ? '/arrabha-library/ar/' : '/arrabha-library/') && C.ticks === 3, `${url}: Arrabha Library download invitation under the example ${JSON.stringify(C)}`);
    /* the localized games: one game per row (owner 2026-12-08), each with its official Steam image (460x215, kept in the repo), its facts and one button to its page */
    for (const w of [1366, 390]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.goto(BASE + url, { waitUntil: 'networkidle' });
      await scrollThrough(page); // lazy card images below the fold load only once scrolled near
      await page.waitForFunction(() => [...document.querySelectorAll('.gamelist .gcard img.gshot')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 5000 }).catch(() => {});
      const L = await page.evaluate(() => [...document.querySelectorAll('.gamelist .gcard')].map(c => { const i = c.querySelector('img.gshot'), r = c.getBoundingClientRect(), ir = i.getBoundingClientRect(), b = c.querySelector('.gbody').getBoundingClientRect();
        return { name: c.querySelector('h2').textContent, img: new URL(i.src).pathname, nat: [i.naturalWidth, i.naturalHeight], alt: i.alt, links: [...c.querySelectorAll('a')].map(a => new URL(a.href).pathname), facts: c.querySelectorAll('.gfacts li').length,
          top: r.top, bottom: r.bottom, left: r.left, right: r.right, imgAbove: ir.bottom <= b.top + 1, imgBeside: ir.bottom > b.top + 1 }; }));
      const pre = url.startsWith('/ar/') ? '/ar' : '';
      const want = [['Sardoinky', '/game-localizations/sardoinky-header.jpg', '/game-localizations/'], ['Click the Button', '/game-localizations/click-the-button/header.jpg', '/games/click-the-button/'], ['Prison Architect', '/game-localizations/prison-architect/header.jpg', '/games/prison-architect/'], ['Cat Mail Co.', '/game-localizations/cat-mail-co/header.jpg', '/games/cat-mail-co/'], ['One Million Coins', '/game-localizations/one-million-coins/card.jpg', '/games/one-million-coins/'], ['Unharvest', '/game-localizations/unharvest/card.svg', '/games/unharvest/'], ['Lost Bitcoin', '/game-localizations/lost-bitcoin/card.svg', '/games/lost-bitcoin/']];
      ok(JSON.stringify(L.map(c => [c.name, c.img, c.links[0]])) === JSON.stringify(want.map(([n, i, p]) => [n, i, pre + p])) && L.every(c => c.links.length === 1 && c.nat[0] === 460 && c.nat[1] === 215 && c.alt.includes(c.name) && c.facts === 2), `${url}@${w}: seven games, their images (the official one; One Million Coins: a screenshot of its Arabic menu; Unharvest and Lost Bitcoin: a self-hosted SVG cover until official art is in the repo), one details button each ${JSON.stringify(L.map(c => [c.name, c.img, c.links, c.nat, c.facts]))}`);
      ok(L.every((c, i) => i === 0 || c.top >= L[i - 1].bottom), `${url}@${w}: one game per row, each under the one before`);
      ok(L.every(c => w < 900 ? c.imgAbove : c.imgBeside), `${url}@${w}: the image ${w < 900 ? 'above' : 'beside'} the text`);
      ok(want.every(([, i]) => exists(i) && fs.statSync(path.join(ROOT, i)).size < 80000), `${url}: the card images are in the repo and under 80 KB`);
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    /* «قريباً» / Coming soon: hidden while data/arabic-games.json has no upcoming item (the shipped catalog) */
    ok(await page.evaluate((n) => { const s = document.getElementById('soon'); return !!s && s.previousElementSibling?.classList.contains('gamelist') && s.hidden === (n === 0) && document.querySelectorAll('#soon-list li').length === n; }, UPCOMING), `${url}: «قريباً» hidden while the list is empty (shown with the catalog's ${UPCOMING} upcoming), placed after the games`);
  }
  /* ar/games/ is the store page (owner, 2027-01-02): our own games first, then every other one; the old cards, example and steps are gone */
  for (const w of [1366, 390]) {
    await page.setViewportSize({ width: w, height: 900 }); await page.goto(BASE + '/ar/games/', { waitUntil: 'networkidle' });
    const look = () => page.evaluate(() => { const on = s => [...document.querySelectorAll(s)].filter(x => x.offsetParent); return { own: on('#rd-own > li').length, list: on('#rd-list > li').length, more: on('#rd-more').length, text: document.getElementById('rd-n').textContent, wide: document.documentElement.scrollWidth - innerWidth }; });
    const A = await page.evaluate(() => ({ own: [...document.querySelectorAll('#rd-own a')].map(a => new URL(a.href).pathname), old: document.querySelectorAll('.gamelist, .gcard, .compare-wrap, .howto, .facts').length,
      order: [...document.querySelectorAll('main > section')].map(x => x.id || x.className), dl: [...document.querySelectorAll('#library a[download]')].map(a => a.href), lib: !!document.querySelector('#library a[href$="arrabha-library/ar/"]') }));
    ok(CATALOG.every(g => A.own.includes(`/ar/games/${g.id}/`)) && A.own.includes('/ar/game-localizations/') && A.old === 0, `/ar/games/@${w}: our games as covers, nothing of the old page ${JSON.stringify(A)}`);
    ok(JSON.stringify(A.order) === '["all-games","ready","soon","library","request"]' && A.dl.length === 1 && A.dl[0] === LIB_EXE && A.lib, `/ar/games/@${w}: the order of the page and the library's download ${JSON.stringify(A)}`);
    ok(await page.evaluate((n) => { const s = document.getElementById('soon'); return s.hidden === (n === 0) && document.querySelectorAll('#soon-list li').length === n; }, UPCOMING), `/ar/games/@${w}: «قريباً» hidden while the list is empty`);
    const L0 = await look(); ok(L0.own === A.own.length && L0.list === 24 && L0.more === 1 && L0.wide <= 0, `/ar/games/@${w}: 24 games, then «اعرض المزيد» ${JSON.stringify(L0)}`);
    await page.fill('#rd-q', 'cat mail'); await page.waitForTimeout(700);
    const L1 = await look(); ok(L1.own === 1 && L1.list === 0 && /1$/.test(L1.text), `/ar/games/@${w}: the search finds our own game once ${JSON.stringify(L1)}`);
    await page.fill('#rd-q', 'witcher'); await page.waitForTimeout(400);
    const L2 = await look(); ok(L2.own === 0 && L2.list > 1 && L2.more === 0 && L2.wide <= 0, `/ar/games/@${w}: the search reaches games not on the page yet ${JSON.stringify(L2)}`);
    await page.fill('#rd-q', ''); await page.waitForTimeout(200); await page.click('#rd-more'); await page.waitForTimeout(400);
    const L3 = await look(); ok(L3.own === A.own.length && L3.list === 84 && L3.wide <= 0, `/ar/games/@${w}: «اعرض المزيد» adds sixty ${JSON.stringify(L3)}`);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const [url, want] of [['/game-localizations/', ['1.0.7', '26836748', 'Windows 11 25H2', '1703', '1346', 'Verify integrity of game files', 'Browse local files', 'sardoinky.exe', 'unofficial']], ['/ar/game-localizations/', ['1.0.7', '26836748', 'Windows 11 25H2', '1703', '1346', 'التحقق من سلامة ملفات اللعبة', 'استعراض الملفات المحلية', 'sardoinky.exe', 'غير رسمي', 'نزّل ملف التعريب']]]) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const G = await page.evaluate(() => ({ exe: [...document.querySelectorAll('a[href$=".exe"]')].map(a => new URL(a.href).pathname), text: document.body.innerText }));
    ok(G.exe.length === 1 && G.exe[0] === '/game-localizations/Sardoinky-Arabic-Installer.exe' && exists(G.exe[0]), `${url}: the installer link ${G.exe}`);
    ok(G.text.includes('4efb322804799e3a7d621cb9c3a5b28c411a68d38da31ec81a58eb4b0082234e'), `${url}: the installer's SHA-256`);
    for (const x of want) ok(G.text.includes(x), `${url}: says "${x}"`);
    ok(!/الرقعة/.test(G.text), `${url}: never calls the file "الرقعة"`);
  }
  /* Click the Button: one installer link per page, its SHA-256, the Steam build it fits, install/remove steps */
  const CTB_EXE = '/game-localizations/click-the-button/Click-the-Button-Arabic-Installer.exe';
  for (const [url, want] of [['/game-localizations/click-the-button/', ['24996315', 'Verify integrity of game files', 'Browse local files', 'Click the Button.exe', 'unofficial', '548', 'Version 1.2', 'SIL Open Font License', 'not code-signed']], ['/ar/game-localizations/click-the-button/', ['24996315', 'التحقق من سلامة ملفات اللعبة', 'استعراض الملفات المحلية', 'Click the Button.exe', 'غير رسمي', '548', 'الإصدار 1.2', 'SIL Open Font License', 'غير موقّع', 'نزّل ملف التعريب']]]) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const G = await page.evaluate(() => ({ exe: [...document.querySelectorAll('a[href$=".exe"]')].map(a => new URL(a.href).pathname), text: document.body.innerText }));
    ok(G.exe.length === 1 && G.exe[0] === CTB_EXE && exists(CTB_EXE), `${url}: the installer link ${G.exe}`);
    ok(G.text.includes(CTB_SHA) && sha256(CTB_EXE) === CTB_SHA, `${url}: the installer's SHA-256 matches the file`);
    for (const x of want) ok(G.text.includes(x), `${url}: says "${x}"`);
  }
  /* Prison Architect: one mod zip per page (no program), its SHA-256, the Steam build, the mods folder, enable/remove steps and the launcher workaround */
  const PA_ZIP = '/game-localizations/prison-architect/Prison-Architect-Arabic-Mod.zip';
  for (const [url, want] of [['/game-localizations/prison-architect/', ['10630057', 'Version 1.02', '7440', '%LOCALAPPDATA%\\Introversion\\Prison Architect', 'Arrabha Arabic', 'Extras → Mods', 'Apply', 'Safe Mode', 'spawn Prison Architect64.exe ENOENT', 'Launch Options', '%command%', 'Browse local files', 'unofficial', 'SIL Open Font License', '287 KB']],
    ['/ar/game-localizations/prison-architect/', ['10630057', 'الإصدار 1.02', '7440', '%LOCALAPPDATA%\\Introversion\\Prison Architect', 'Arrabha Arabic', 'Extras', 'Apply', 'Safe Mode', 'spawn Prison Architect64.exe ENOENT', 'خيارات التشغيل', '%command%', 'استعراض الملفات المحلية', 'غير رسمي', 'SIL Open Font License', 'نزّل ملف التعريب', 'إلغاء تنشيط جميع الإضافات']]]) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const G = await page.evaluate(() => ({ zip: [...document.querySelectorAll('a[href$=".zip"]')].map(a => [new URL(a.href).pathname, a.hasAttribute('download')]), exe: document.querySelectorAll('a[href$=".exe"]').length, text: document.body.innerText }));
    ok(G.zip.length === 1 && G.zip[0][0] === PA_ZIP && G.zip[0][1] && exists(PA_ZIP) && G.exe === 0, `${url}: one mod zip download, no program ${JSON.stringify(G.zip)}`);
    ok(G.text.includes(PA_SHA) && sha256(PA_ZIP) === PA_SHA, `${url}: the zip's SHA-256 matches the file`);
    for (const x of want) ok(G.text.includes(x), `${url}: says "${x}"`);
  }
  /* Cat Mail Co.: one zip on the site repo's GitHub release (34.8 MB, too big for the Pages files), its SHA-256, the Steam build, copy-into-the-folder steps, removal, single-player only */
  for (const [url, want] of [['/game-localizations/cat-mail-co/', ['26537018', 'Version 1.01.03', '1010', 'Browse local files', 'BepInEx', 'dotnet', 'winhttp.dll', 'Alt', 'single-player', 'unofficial', 'SIL Open Font License', 'LGPL-2.1', '33.2 MB']],
    ['/ar/game-localizations/cat-mail-co/', ['26537018', 'الإصدار 1.01.03', '1010', 'استعراض الملفات المحلية', 'BepInEx', 'dotnet', 'winhttp.dll', 'Alt', 'لاعب واحد', 'غير رسمي', 'SIL Open Font License', 'LGPL-2.1', 'نزّل ملف التعريب']]]) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const G = await page.evaluate(() => ({ zip: [...document.querySelectorAll('a[href$=".zip"]')].map(a => a.href), exe: document.querySelectorAll('a[href$=".exe"]').length, text: document.body.innerText }));
    ok(G.zip.length === 1 && G.zip[0] === CM_ZIP && G.exe === 0, `${url}: one zip download on the site's release, no program ${JSON.stringify(G.zip)}`);
    ok(G.text.includes(CM_SHA), `${url}: the zip's SHA-256`);
    for (const x of want) ok(G.text.includes(x), `${url}: says "${x}"`);
  }
  /* "Open in Arrabha Library": on each catalog game's page (en and ar), one arrabha://game/<id> button right after the download button,
     with a visible keyboard focus, and under it the line that links to the Arrabha Library page in the page's language */
  for (const g of CATALOG.filter(x => exists(`/game-localizations/${x.id}/`))) for (const lang of ['en', 'ar']) for (const w of [1366, 390]) { // a game published from the app may have no page yet
    const url = `${lang === 'ar' ? '/ar' : ''}/game-localizations/${g.id}/`, tag = `open-in-app ${url}@${w}`;
    await page.setViewportSize({ width: w, height: 900 }); await page.goto(BASE + url, { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab'); await page.focus('a[href^="arrabha:"]');
    const O = await page.evaluate(() => { const as = [...document.querySelectorAll('a[href^="arrabha:"]')], a = as[0], box = a?.closest('.app-open'), next = box?.querySelector('.app-get'), cs = a && getComputedStyle(a);
      const r = a?.getBoundingClientRect(), nr = next?.getBoundingClientRect();
      return { n: as.length, href: a?.getAttribute('href'), text: a?.textContent, cls: a?.className, afterDl: !!box?.previousElementSibling?.matches('a.get.dark'), inActions: !!box?.parentElement?.matches('.dt-actions'),
        focus: a?.matches(':focus-visible') && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, next: next && new URL(next.href).pathname, nextText: next?.textContent, under: r && nr && nr.top >= r.bottom, shown: !!(r && r.width && nr && nr.width) }; });
    const T = lang === 'ar' ? ['افتحه في مكتبة عرّبها', 'لا يفتح شيئاً؟ حمّل مكتبة عرّبها أولاً', '/arrabha-library/ar/'] : ['Open in Arrabha Library', 'Nothing opens? Get Arrabha Library first', '/arrabha-library/'];
    ok(O.n === 1 && O.href === `arrabha://game/${g.id}` && O.text === T[0] && O.cls === 'get' && O.afterDl && O.inActions && O.shown, `${tag}: one "${T[0]}" button to arrabha://game/${g.id} after the download button ${JSON.stringify(O)}`);
    ok(O.focus, `${tag}: the button shows a keyboard focus outline`);
    ok(O.next === T[2] && O.nextText === T[1] && O.under, `${tag}: under it, "${T[1]}" links to ${T[2]} ${JSON.stringify([O.next, O.nextText, O.under])}`);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  /* translators: every catalog game once, under its translator (named A→Z, then "not named"), linking to its page in the page's language */
  {
    const { groups, gamePath } = await import('../tools/translators-page.mjs');
    const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8'));
    for (const lang of ['en', 'ar']) {
      const url = `${lang === 'ar' ? '/ar' : ''}/game-localizations/translators/`;
      await page.goto(BASE + url, { waitUntil: 'networkidle' });
      const D = await page.evaluate(() => [...document.querySelectorAll('[data-translator]')].map(c => ({ t: c.dataset.translator, h: c.querySelector('h3').textContent, games: [...c.querySelectorAll('[data-game]')].map(a => [a.dataset.game, a.href ? new URL(a.href).pathname : null]) })));
      const want = groups(catalog).map(gr => ({ t: gr.name, games: gr.games.map(x => [x.id, exists(gamePath(x, lang)) ? gamePath(x, lang) : null]) })); // no page yet: listed without a link
      ok(JSON.stringify(D.map(d => ({ t: d.t, games: d.games }))) === JSON.stringify(want), `translators ${lang}: the groups and games match data/arabic-games.json ${JSON.stringify(D)}`);
      ok(D.every(d => d.t ? d.h === d.t : d.h === (lang === 'ar' ? 'لم يُذكر اسم المعرّب' : 'Translator not named')), `translators ${lang}: group headings ${JSON.stringify(D.map(d => d.h))}`);
      ok(D.flatMap(d => d.games).every(([, p]) => p === null || exists(p)), `translators ${lang}: every game link exists`);
    }
    /* translators.js: a catalog newer than the page (a «انشر» merge; the page is rewritten only by the next full pull request) is drawn
       from the same-origin copy, a new game without a link, hostile names as text */
    const NEWID = 'zz-qa-new-game', cat2 = structuredClone(catalog);
    cat2.games.push({ ...cat2.games[0], id: NEWID, name_en: 'QA <img src=x onerror="window.__pwned=1">', name_ar: 'لعبة <b>جديدة</b>', translator: 'QA <script>window.__pwned=1</script>' });
    await page.route('**/data/arabic-games.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cat2) }));
    for (const lang of ['en', 'ar']) {
      const url = `${lang === 'ar' ? '/ar' : ''}/game-localizations/translators/`;
      await page.goto(BASE + url, { waitUntil: 'networkidle' });
      const D = await page.evaluate(() => ({ groups: [...document.querySelectorAll('[data-translator]')].map(c => ({ t: c.dataset.translator, games: [...c.querySelectorAll('[data-game]')].map(a => [a.dataset.game, a.href ? new URL(a.href).pathname : null]) })),
        injected: document.querySelectorAll('main img, main script, main b, main [onerror]').length, pwned: window.__pwned }));
      const want = groups(cat2).map(gr => ({ t: gr.name, games: gr.games.map(x => [x.id, x.id !== NEWID && exists(gamePath(x, lang)) ? gamePath(x, lang) : null]) }));
      ok(JSON.stringify(D.groups) === JSON.stringify(want), `translators ${lang}: a newer catalog is drawn from the same-origin copy ${JSON.stringify(D.groups)}`);
      ok(D.injected === 0 && D.pwned === undefined, `translators ${lang}: catalog names render as text only (${D.injected}, ${D.pwned})`);
    }
    await page.unroute('**/data/arabic-games.json');
    for (const url of ['/game-localizations/', '/ar/game-localizations/']) {
      await page.goto(BASE + url, { waitUntil: 'networkidle' });
      ok(await page.evaluate(u => [...document.querySelectorAll('main a')].some(a => new URL(a.href).pathname === u), url + 'translators/'), `${url}: links to the translators page in its language`);
    }
  }
  await ctx.close();
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const [en, ar] of NEW_PAGES) for (const u of [en, ar]) {
    if (NOINDEX.has(u)) { ok(!sm.includes(`<loc>${SITE}${u}</loc>`), `sitemap: ${u} is noindex and not listed`); continue; }
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${SITE}${u}</loc>`)) || '';
    ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(entry) && entry.includes(`hreflang="en" href="${SITE}${en}"`) && entry.includes(`hreflang="ar" href="${SITE}${ar}"`), `sitemap: ${u} with lastmod and hreflang`);
  }
}

/* ---------- 4. live data (mocked from real release-note formats): the Windows page's download buttons and the quick dialog ----------
   The redesigned home has no download buttons, news bar or stats any more (owner design); the buttons and the #download-<app>
   dialog now live on /windows/ and the app detail pages, which load site.js. */
for (const lang of ['en', 'ar']) {
  const url = lang === 'en' ? '/windows/' : '/ar/windows/';
  for (const w of [1366, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await mockApi(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ dl: [...document.querySelectorAll('a[data-dl]')].map(a => [a.dataset.dl, a.href, a.querySelector('[data-dl-ver]')?.textContent]) }));
    if (w === 1366) {
      ok(s.dl.length === 4 && s.dl.every(([, h, v]) => /\/releases\/download\/v[\d.]+\//.test(h) && /^v/.test(v)), `mock ${lang}: all 4 download buttons resolved to direct assets`);
      ok(s.dl.some(([r, h]) => r === 'Remember-Me' && h.endsWith('/v1.6.1/Remember-Me-Setup-1.6.1.exe')), `mock ${lang}: Remember Me direct installer (stable, not the beta)`);
    }
    // quick dialog by hash; Esc closes; focus returns; hash cleared
    await page.focus('a.lang'); await page.evaluate(() => { location.hash = '#download-instafind'; });
    await page.waitForSelector('dialog.dl[open] .dl-notes');
    const d = await page.evaluate(() => {
      const dl = document.querySelector('dialog.dl');
      return { modal: dl.matches(':modal'), main: dl.querySelector('.dl-main')?.href, sha: dl.querySelector('.dl-hash code')?.textContent,
        files: [...dl.querySelectorAll('.dl-files a')].map(a => a.href), all: dl.querySelector('.dl-foot a:not([data-github])')?.href,
        links: [...dl.querySelectorAll('a[href]')].map(a => ({ h: a.href, gh: a.hasAttribute('data-github'), t: a.textContent })) };
    });
    ok(d.modal && /\/releases\/download\/v0\.9\.0\/bahth\.exe$/.test(d.main || '') && /^[0-9a-f]{64}$/.test(d.sha || ''), `dialog ${lang}@${w}: opens by hash with direct download + SHA-256`);
    ok(d.files.length === 2 && d.files.every(h => /\/releases\/download\//.test(h)), `dialog ${lang}@${w}: other assets as direct links`);
    ok(new URL(d.all).pathname === (lang === 'en' ? '/releases/' : '/ar/releases/'), `dialog ${lang}@${w}: links to the releases page`);
    ok(d.links.every(l => l.h.startsWith(BASE) || /\/releases\/download\//.test(l.h) || (l.gh && /GitHub/.test(l.t))), `dialog ${lang}@${w}: only on-site, direct downloads or explicit GitHub links`);
    if (SHOTS) await page.screenshot({ path: `${OUT}after-dialog-${lang}-${w}-mockdata.png` });
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    const after = await page.evaluate(() => ({ open: document.querySelector('dialog.dl').open, focus: document.activeElement.className, hash: location.hash }));
    ok(!after.open && after.focus === 'lang' && after.hash === '', `dialog ${lang}@${w}: Esc closes, focus returns, hash cleared (${JSON.stringify(after)})`);
    const dlEvt = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await page.locator('a[data-dl="Remember-Me"]').first().click();
    const got = await dlEvt;
    ok(got && /Remember-Me-Setup-1\.6\.1\.exe$/.test(got.url()) && page.url().startsWith(BASE), `download ${lang}@${w}: Remember Me button downloads the file and stays on site`);
    ok(!errs.length, `mock ${lang}@${w}: page errors ${errs}`);
    await ctx.close();
  }
  { // API unreachable: Remember Me's button is already a direct installer link (owner 2026-11-18), so no dialog and no GitHub page
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const hrefs = await page.$$eval('a[data-dl="Remember-Me"]', as => as.map(a => a.getAttribute('href')));
    ok(hrefs.length >= 1 && hrefs.every(h => h === STATIC_DL['Remember-Me'] && /\/releases\/download\//.test(h)), `offline ${lang}: Remember Me buttons are direct installer links ${JSON.stringify(hrefs)}`);
    await ctx.close();
  }
}

/* ---------- 5. releases pages ---------- */
const expectInst = { instafind: /\/v0\.9\.0\/bahth\.exe$/, 'remember-me': /\/v1\.6\.1\/Remember-Me-Setup-1\.6\.1\.exe$/, lemon: /\/v2\.2\.0\/local-ai-chat\.exe$/, instawords: /\/v2\.0\.1\/InstaWords_2\.0\.1_x64-setup\.exe$/ };
for (const lang of ['en', 'ar']) {
  const url = lang === 'en' ? '/releases/' : '/ar/releases/';
  for (const w of [1366, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await mockApi(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + url + '#lemon', { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
    const deep = await page.evaluate(() => { const t = document.getElementById('lemon').getBoundingClientRect().top, sw = document.querySelector('.rp-switch').getBoundingClientRect(); return { t, below: t >= sw.bottom - 2 && t < 260 }; });
    ok(deep.below, `releases ${lang}@${w}: #lemon deep link lands below the sticky switcher (${deep.t})`);
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-release]')].map(sec => ({
      id: sec.id, busy: sec.querySelector('[data-release-body]').hasAttribute('aria-busy'), skel: !!sec.querySelector('.skel'),
      ver: sec.querySelector('.dl-facts dd')?.textContent, sha: sec.querySelector('.dl-hash code')?.textContent, copy: !!sec.querySelector('.dl-copy'),
      main: sec.querySelector('.dl-main')?.href, files: [...sec.querySelectorAll('.rp-side .dl-files a')].map(a => a.href),
      older: sec.querySelectorAll('.rp-list > li').length, notesLinks: sec.querySelectorAll('.md a').length,
      danger: sec.querySelectorAll('script, iframe, img:not(.squircle), [onerror], [onclick], [href^="javascript"]').length,
      table: !!sec.querySelector('.md-table table td'), rtl: !!sec.querySelector('.md [dir="rtl"]'), gh: [...sec.querySelectorAll('a[data-github]')].map(a => a.textContent)
    })));
    for (const x of r) {
      ok(!x.busy && !x.skel, `releases ${lang}@${w} ${x.id}: skeleton replaced`);
      ok(expectInst[x.id].test(x.main || ''), `releases ${lang}@${w} ${x.id}: primary installer ${x.main}`);
      ok(/^[0-9a-f]{64}$/.test(x.sha || '') && x.copy, `releases ${lang}@${w} ${x.id}: SHA-256 + copy`);
      ok(x.files.every(h => /\/releases\/download\//.test(h) && !/\.(yml|blockmap|txt|sha256)$/.test(h)), `releases ${lang}@${w} ${x.id}: other assets are real files ${x.files}`);
      ok(x.notesLinks === 0 && x.danger === 0, `releases ${lang}@${w} ${x.id}: notes are text only`);
      ok(x.older === FIX[{ instafind: 'arabic-file-search', 'remember-me': 'Remember-Me', lemon: 'local-ai-chat', instawords: 'tafket' }[x.id]].length - 1, `releases ${lang}@${w} ${x.id}: previous releases listed (${x.older})`);
    }
    const side = await page.evaluate(() => {
      const before = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const box = document.querySelector('#instafind .rp-notes'); // an item whose direction differs from its list (live InstaFind/Remember Me notes)
      const md = window.FKmarkdown('- Get-FileHash .\\Remember-Me-Setup-1.6.1-x64.exe -Algorithm SHA256\n- البرامج بأسمائها العربية كما تكتبها، وحرف غلط واحد مقبول\n- English again');
      box.appendChild(md); const after = document.documentElement.scrollWidth - document.documentElement.clientWidth; md.remove();
      return [before, after];
    });
    ok(side[0] <= 0 && side[1] <= 0, `releases ${lang}@${w}: release notes never scroll the page sideways (${side})`);
    const iw = r.find(x => x.id === 'instawords');
    ok(iw.table && iw.rtl, `releases ${lang}: InstaWords notes keep the table and the RTL block`);
    ok(r.find(x => x.id === 'remember-me').ver === 'v1.6.1', `releases ${lang}: the pre-release is not shown as latest`);
    ok(await page.evaluate(() => window.__xss) === undefined, `releases ${lang}@${w}: no script ran from release notes`);
    // expand an older InstaFind release: its notes render on demand
    await page.locator('#instafind .rp-older > summary').click();
    await page.locator('#instafind .rp-list details > summary').first().click();
    await page.waitForSelector('#instafind .rp-list details[open] .md', { timeout: 2000 }).catch(() => {});
    ok(await page.evaluate(() => !!document.querySelector('#instafind .rp-list details[open] .md li')), `releases ${lang}@${w}: older release notes render when expanded`);
    // the chip of the section in view is marked
    await page.locator('#remember-me').scrollIntoViewIfNeeded(); await page.evaluate(() => document.getElementById('remember-me').scrollIntoView()); await page.waitForTimeout(400);
    ok(await page.evaluate(() => document.querySelector('.rp-switch a[aria-current]')?.getAttribute('href')) === '#remember-me', `releases ${lang}@${w}: switcher marks the app in view`);
    report.github[`releases-${lang}-live@${w}`] = (await checkLinks(page, `releases-${lang}-live@${w}`)).map(l => `${l.text} -> ${l.href}`);
    if (SHOTS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${OUT}after-releases-${lang}-${w}-mockdata.png`, fullPage: true, animations: 'disabled' }); }
    ok(!errs.length, `releases ${lang}@${w}: page errors ${errs}`);
    await ctx.close();
  }
  { // API unreachable: clear message, static direct links, one explicit GitHub button per app
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-release]')].map(sec => ({ id: sec.id, msg: !!sec.querySelector('.dl-msg'), main: sec.querySelector('.dl-main')?.href || null,
      gh: [...sec.querySelectorAll('a[data-github]')].map(a => [a.textContent, a.href]) })));
    const fb = { instafind: /\/arabic-file-search\/releases\/latest\/download\/InstaFind-Setup-x64\.exe$/, lemon: /\/local-ai-chat\/releases\/latest\/download\/Lemon-Setup-x64\.exe$/, instawords: new RegExp(`/InstaWords/releases/download/v${IW_V.replace(/\./g, '\\.')}/InstaWords_${IW_V.replace(/\./g, '\\.')}_x64-setup\\.exe$`) };
    for (const x of r) {
      ok(x.msg && x.gh.length === 1 && /GitHub/.test(x.gh[0][0]), `releases offline ${lang} ${x.id}: message + one explicit GitHub button`);
      ok(x.id === 'remember-me' ? x.main === null : fb[x.id].test(x.main || ''), `releases offline ${lang} ${x.id}: static direct link ${x.main}`);
    }
    if (SHOTS) await page.screenshot({ path: `${OUT}after-releases-${lang}-offline.png`, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
}

/* ---------- 6. Lemon pages (mocked API): live download, release notes link, labelled GitHub buttons, screenshots ---------- */
for (const lang of ['en', 'ar']) {
  const url = lang === 'en' ? '/lemon/' : '/ar/lemon/', relPage = lang === 'en' ? '/releases/' : '/ar/releases/';
  for (const w of [1366, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await mockApi(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage(), errs = [], apiRepos = new Set();
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('request', r => { const m = r.url().match(/^https:\/\/api\.github\.com\/repos\/[^/]+\/([^/?]+)/); if (m) apiRepos.add(m[1]); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
    await scrollThrough(page);
    const L = await page.evaluate(() => ({
      dl: [...document.querySelectorAll('a[data-dl]')].map(a => [a.dataset.dl, a.href, a.querySelector('[data-dl-ver]')?.textContent]),
      rel: document.querySelector('.rel[data-repo="local-ai-chat"]')?.textContent || '',
      relLinks: [...document.querySelectorAll('a[href*="releases/#lemon"]')].map(a => new URL(a.href).pathname + new URL(a.href).hash),
      gh: [...document.querySelectorAll('a[href*="github.com"]')].map(a => [a.textContent.trim(), a.href, a.hasAttribute('data-github'), a.hasAttribute('data-dl')]),
      hero: (() => { const i = document.querySelector('.ap-hero .ap-screen img'); return { src: i.currentSrc, ok: i.complete && i.naturalWidth > 0, fp: i.getAttribute('fetchpriority') }; })(),
      imgs: [...document.querySelectorAll('main img')].filter(i => !i.complete || !i.naturalWidth).length,
      faq: document.querySelectorAll('.faq details').length,
      langLink: document.querySelector('a.lang').getAttribute('href'), canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      req: document.getElementById('requirements')?.textContent || '', title: document.title
    }));
    const tag = `lemon ${lang}@${w}`;
    ok(L.dl.length === 2 && L.dl.every(([r, h, v]) => r === 'local-ai-chat' && /\/local-ai-chat\/releases\/download\/v2\.2\.0\/local-ai-chat\.exe$/.test(h) && v === 'v2.2.0'), `${tag}: download buttons resolve to the latest installer ${JSON.stringify(L.dl)}`);
    ok(/^v2\.2\.0 · /.test(L.rel), `${tag}: release line "${L.rel}"`);
    ok(L.relLinks.length >= 3 && L.relLinks.every(x => x === relPage + '#lemon'), `${tag}: release notes links go to ${relPage}#lemon (${L.relLinks})`);
    ok(L.gh.some(([t, h, gh]) => gh && /GitHub/.test(t) && h === GH + 'local-ai-chat'), `${tag}: explicit "Source on GitHub" button`);
    ok(L.gh.every(([t, h, gh, dl]) => (gh && /GitHub/.test(t)) || (dl && /\/releases\/download\//.test(h))), `${tag}: GitHub links are labelled buttons or direct downloads ${JSON.stringify(L.gh)}`);
    ok(L.hero.ok && L.hero.fp === 'high' && new RegExp(`/img/lemon-${lang}${w < 720 ? '-640' : ''}\\.webp$`).test(L.hero.src), `${tag}: real ${lang} screenshot in the hero (${L.hero.src})`);
    ok(L.imgs === 0, `${tag}: ${L.imgs} images not loaded`);
    ok(L.faq >= 6, `${tag}: FAQ (${L.faq})`);
    ok(L.langLink === (lang === 'en' ? '../ar/lemon/' : '../../lemon/') && L.canonical === 'https://fastkiwi.app' + url, `${tag}: language switch + canonical`);
    ok(JSON.stringify(L.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/lemon/', 'en https://fastkiwi.app/lemon/', 'x-default https://fastkiwi.app/lemon/']), `${tag}: hreflang ${L.hreflang}`);
    ok(L.ld.name === 'Lemon' && L.ld.url === 'https://fastkiwi.app' + url && /WebView2/.test(L.ld.softwareRequirements) && !/Ollama/.test(L.ld.softwareRequirements) && L.ld.softwareVersion === '3.3.0', `${tag}: JSON-LD`);
    ok(/Ollama/.test(L.req) && /WebView2/.test(L.req) && /(64-bit|64 بت)/.test(L.req), `${tag}: requirements name WebView2, 64-bit Windows and Ollama as optional`);
    ok(apiRepos.size === 1 && apiRepos.has('local-ai-chat'), `${tag}: only Lemon's releases asked from the API (${[...apiRepos]})`);
    const dlEvt = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await page.locator('a[data-dl]').first().click();
    const got = await dlEvt;
    ok(got && /\/v2\.2\.0\/local-ai-chat\.exe$/.test(got.url()) && page.url().startsWith(BASE), `${tag}: Download gets the file and stays on the site`);
    report.github[`lemon-${lang}-live@${w}`] = (await checkLinks(page, `lemon-${lang}-live@${w}`)).map(l => `${l.text} -> ${l.href}`);
    ok(!errs.length, `${tag}: errors ${errs}`);
    if (SHOTS) await page.screenshot({ path: `${OUT}after-lemon-${lang}-${w}-mockdata.png`, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
}

/* ---------- 7. the old /local-ai-chat/ address: on-site redirect by the visitor's language, never to GitHub ---------- */
for (const f of ['local-ai-chat', 'instafind', 'remember-me', 'tafqit', 'en']) {
  const html = fs.readFileSync(path.join(ROOT, f, 'index.html'), 'utf8');
  ok(!/github\.com/.test(html) && /<link rel="canonical" href="https:\/\/fastkiwi\.app\//.test(html), `stub /${f}/: absolute on-site canonical, no GitHub link`);
}
for (const [locale, want] of [['en-US', '/lemon/'], ['ar-IQ', '/ar/lemon/'], ['ar', '/ar/lemon/'], ['fr-FR', '/lemon/']]) {
  const ctx = await browser.newContext({ locale });
  await offline(ctx);
  const page = await ctx.newPage();
  await page.goto(BASE + '/local-ai-chat/#faq').catch(() => {});
  await page.waitForURL(u => u.pathname === want, { timeout: 5000 }).catch(() => {});
  const u = new URL(page.url());
  ok(u.origin === BASE && u.pathname === want && u.hash === '#faq', `redirect ${locale}: /local-ai-chat/#faq -> ${u.pathname}${u.hash}`);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(BASE + '/local-ai-chat/').catch(() => {});
  await page.waitForURL(u => u.pathname === '/lemon/', { timeout: 5000 }).catch(() => {});
  ok(new URL(page.url()).pathname === '/lemon/', `redirect without JavaScript: ${page.url()}`);
  await ctx.close();
}

/* ---------- 8. (the old home hero's InstaFind capture checks went with that hero; the images stay, other repos link them) ---------- */
for (const lang of ['en', 'ar']) for (const f of [`img/instafind-${lang}.webp`, `img/instafind-${lang}-640.webp`, `img/instafind-${lang}.png`, `img/instafind-demo-${lang}.mp4`])
  ok(fs.existsSync(path.join(ROOT, f)), `${f} exists (the PNG stays as the demo video's poster)`);

/* ---------- 9. release feeds: links shown only with a feed; the generator's output parses as Atom ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  await offline(ctx);
  const page = await ctx.newPage();
  for (const [lang, pages, feed] of [['en', ['/', '/releases/', '/lemon/', '/privacy/', '/downloads/'], '/releases.xml'], ['ar', ['/ar/', '/ar/releases/', '/ar/lemon/', '/ar/privacy/', '/ar/downloads/'], '/ar/releases.xml']]) {
    for (const u of pages) {
      await page.goto(BASE + u, { waitUntil: 'networkidle' });
      const f = await page.evaluate(() => ({ head: [...document.querySelectorAll('link[rel=alternate][type="application/atom+xml"]')].map(l => l.getAttribute('href')),
        links: [...document.querySelectorAll('[data-feed]')].map(e => ({ shown: !!e.getClientRects().length, href: (e.matches('a') ? e : e.querySelector('a')).pathname })) }));
      ok(f.links.length >= 1 && f.links.every(l => l.href === feed), `feed ${u}: links point to ${feed} (${JSON.stringify(f.links)})`);
      if (FEED[lang]) ok(JSON.stringify(f.head) === JSON.stringify([feed]) && f.links.every(l => l.shown), `feed ${u}: <link rel=alternate> + visible links`);
      else ok(f.head.length === 0 && f.links.every(l => !l.shown), `feed ${u}: no feed yet, so its links stay hidden`);
    }
    if (FEED[lang]) {
      const r = await page.request.get(BASE + feed);
      const p = await page.evaluate(x => { const d = new DOMParser().parseFromString(x, 'application/xml'), e = [...d.getElementsByTagName('entry')];
        return { err: !!d.getElementsByTagName('parsererror').length, ns: d.documentElement.namespaceURI, n: e.length,
          links: e.map(x => x.querySelector('link').getAttribute('href')), sums: e.map(x => x.querySelector('summary').textContent) }; }, await r.text());
      ok(r.status() === 200 && !p.err && p.ns === 'http://www.w3.org/2005/Atom' && p.n >= 1 && p.n <= 10, `feed ${feed}: valid Atom with ${p.n} entries`);
      ok(p.links.every(h => new RegExp(`^https://fastkiwi\\.app${feed.replace('releases.xml', 'releases/')}#(instafind|remember-me|lemon|instawords)$`).test(h)), `feed ${feed}: entries link to the on-site releases page`);
      ok(p.sums.every(s => s && !/<|https?:/.test(s)), `feed ${feed}: summaries are plain text`);
    }
    const xml = buildFeed(FIX, lang);
    const p = await page.evaluate(x => { const d = new DOMParser().parseFromString(x, 'application/xml'); return { err: !!d.getElementsByTagName('parsererror').length, ns: d.documentElement.namespaceURI, n: d.getElementsByTagName('entry').length,
      lang: d.documentElement.getAttribute('xml:lang'), sums: [...d.getElementsByTagName('summary')].map(s => s.textContent) }; }, xml);
    ok(!p.err && p.ns === 'http://www.w3.org/2005/Atom' && p.n === 10 && p.lang === lang && p.sums.every(s => s && !/<|https?:|\*\*/.test(s)), `feed generator (${lang}, fixtures): well-formed Atom, 10 plain-text entries`);
  }
  await ctx.close();
}

/* ---------- 9a. Store first (D-052): Remember Me is in the Store, so its Store badge comes before its direct installer on the Windows
   page and its detail page (the home no longer has downloads; every new page is also checked in section 2). The Windows apps' detail
   pages link their release notes on the releases page (moved from the old home). ---------- */
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  /* the rule: an app shows the Store badge (first, then the direct installer) if and only if data/apps.json marks its Store listing live */
  const LIVE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.filter(a => a.store?.live).map(a => a.id);
  const WIN_IDS = Object.keys(WIN_REPO);
  for (const [lang, url] of [['en', '/windows/'], ['ar', '/ar/windows/'], ...WIN_IDS.flatMap(id => [['en', `/apps/${id}/`], ['ar', `/ar/apps/${id}/`]])]) {
    await page.goto(BASE + url, { waitUntil: 'load' });
    const id = /\/apps\/([a-z-]+)\/$/.exec(url)?.[1];
    const want = id ? (LIVE.includes(id) ? 1 : 0) : WIN_IDS.filter(i => LIVE.includes(i)).length;
    const R = await page.evaluate(() => [...document.querySelectorAll('.dl-opts')].map(g => [...g.querySelectorAll('a.store-badge, a[data-dl]')].map(a => a.hasAttribute('data-store') ? 'store' : 'direct').join(',')));
    ok(R.length === want && R.every(r => r === 'store,direct'), `${url}: the Store badge comes first, then the direct installer, for each live Store app (${R})`);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[data-store]')].map(a => a.getAttribute('href')));
    const ids = id ? (LIVE.includes(id) ? [id] : []) : WIN_IDS.filter(i => LIVE.includes(i));
    const sid = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.map(a => [a.id, a.store?.id]));
    ok(JSON.stringify(hrefs.map(h => /detail\/([A-Z0-9]+)\?/.exec(h)?.[1]).sort()) === JSON.stringify(ids.map(i => sid[i]).sort()) && hrefs.every(h => /\?referrer=appbadge&cid=fastkiwi-site&mode=full$/.test(h)), `${url}: a Store badge iff the app's Store listing is live (${hrefs.length} of ${want})`);
  }
  for (const lang of ['en', 'ar']) for (const slug of ['instafind', 'remember-me', 'lemon', 'instawords']) {
    const url = (lang === 'ar' ? '/ar' : '') + `/apps/${slug}/`;
    await page.goto(BASE + url, { waitUntil: 'load' });
    const rl = await page.evaluate(() => [...document.querySelectorAll('a[href*="releases/#"]')].map(a => new URL(a.href).pathname + new URL(a.href).hash));
    ok(rl.length === 1 && rl[0] === (lang === 'ar' ? '/ar' : '') + '/releases/#' + slug, `${url}: release-notes link to releases/#${slug} (${rl})`);
  }
  await ctx.close();
}

/* ---------- 9b. Microsoft Store page (DRAFT): store/ and ar/store/ ----------
   STORE_DRAFT: until the first Store approval these pages are noindex, left out of sitemap.xml and not linked from any other page.
   This is a deliberate, documented exception to "every page is in the sitemap". On launch: remove the noindex meta, add both
   pages to sitemap.xml, link them, and set STORE_DRAFT = false so the checks below flip.
   ACCEPTED: the Store apps Microsoft has accepted. Only these show the badge, the Store link and the share helper; the others
   show a plain "Coming to Microsoft Store" line. The page's switch is data-accepted="yes|no" on each card (documented at the top
   of both page sources): when an app is accepted, flip it in store/ and ar/store/ and add the app's id here.
   Also checked: Lemon's direct download (the site's data-dl convention), InstaConvert "coming soon" without links, one winget line
   per app with a copy button (submissions pending), and no external scripts or third-party requests. */
{
  const STORE_DRAFT = false;
  const ACCEPTED = ['remember-me', 'instawords', 'instafind']; // = the apps data/apps.json marks store.live
  const IDS = { 'remember-me': '9NGB1F7T7JGN', instawords: '9P62P4WQSQNK', instafind: '9MTK4KMFQ657' };
  const ORDER = ['remember-me', 'instawords', 'instafind', 'lemon', 'desk-buddy', 'instaconvert'];
  /* winget package IDs; every submission is still a pending PR in microsoft/winget-pkgs (RememberMe #461102, InstaFind #468100,
     Lemon #469478, InstaWords #469481). InstaConvert has no manifest, so no winget line. */
  const WINGET = { 'remember-me': 'Sarmad.RememberMe', instawords: 'Sarmad.InstaWords', instafind: 'Sarmad.InstaFind', lemon: 'Sarmad.Lemon' };
  const LEMON_DL = STATIC_DL['local-ai-chat']; // the asset local-ai-chat's release.yml publishes: local-ai-chat.exe
  /* official artwork from https://get.microsoft.com/images/en-us%20dark.svg and .../ar%20dark.svg, kept byte-for-byte (never altered) */
  const BADGES = { en: ['img/store/get-it-from-microsoft-en-us-dark.svg', '0e0cd666d0b351bc2680658faf8485a5d2d78d2ab14086d37fca7f0e8c12fa69'],
    ar: ['img/store/get-it-from-microsoft-ar-dark.svg', '0d15bd9f64ee490c8d451a27f3ab18d6727252062dfe2c5270c83b49fbb8780c'] };
  const TXT = { en: { soon: 'Coming to Microsoft Store.', soonDl: 'Direct download: coming soon.', wg: 'Submitted to winget, not accepted yet.', copied: 'Copied' },
    ar: { soon: 'قريباً في Microsoft Store.', soonDl: 'التنزيل المباشر: قريباً.', wg: 'أُرسل إلى winget ولم يُقبل بعد.', copied: 'تم النسخ' } };
  const { createHash } = await import('node:crypto');
  for (const [lang, [file, sha]] of Object.entries(BADGES)) {
    const buf = fs.readFileSync(path.join(ROOT, file));
    ok(createHash('sha256').update(buf).digest('hex') === sha && /^<svg width="161" height="44" viewBox="0 0 161 44"/.test(buf.toString()) && !/<script|https?:\/\/(?!www\.w3\.org)/.test(buf.toString()), `store: ${lang} badge is Microsoft's unaltered self-hosted SVG (${file})`);
  }
  /* the sources: the one script is the site's own site.js, no inline or external scripts, no tracker or analytics code */
  for (const f of ['store/index.html', 'ar/store/index.html']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8'), scripts = [...src.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
    ok(scripts.length === 1 && /^<script src="(\.\.\/)+site\.js" defer>$/.test(scripts[0]), `${f}: only the site's own site.js (${scripts})`);
    ok(!/googletagmanager|google-analytics|gtag\(|clarity\.ms|facebook\.net|fbq\(|plausible|matomo|hotjar|<iframe|https?:\/\/[^"'\s]*\.js\b/i.test(src), `${f}: no trackers, iframes or external scripts`);
    ok(/ACCEPT SWITCH/.test(src.split('<title>')[0]) && /data-accepted="no"/.test(src.split('<title>')[0]), `${f}: the accept switch is documented at the top of the source`);
  }
  for (const w of [1366, 390]) for (const [lang, url, other] of [['ar', '/ar/store/', '/store/'], ['en', '/store/', '/ar/store/']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
    await offline(ctx);
    const page = await ctx.newPage(), offsite = [];
    page.on('request', r => { if (!r.url().startsWith(BASE)) offsite.push(r.url()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await page.evaluate(() => {
      const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      return {
        robots: [...document.querySelectorAll('meta[name=robots]')].map(m => m.content),
        draftNote: [...document.head.childNodes].some(n => n.nodeType === 8 && /remove this noindex/.test(n.textContent)),
        canonical: document.querySelector('link[rel=canonical]').href,
        lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
        scripts: [...document.scripts].map(s => s.src),
        storeLinks: [...document.querySelectorAll('a[href^="https://apps.microsoft.com/"]')].filter(shown).map(a => a.closest('.st-app')?.id),
        focusable: [...document.querySelectorAll('.st-app[data-accepted="no"] a, .st-app[data-accepted="no"] button, .st-app[data-accepted="no"] summary')].filter(e => { e.focus(); return document.activeElement === e && e.closest('.st-in-store'); }).length,
        cards: [...document.querySelectorAll('.st-app')].map(c => { const b = c.querySelector('a.ms-badge'), i = b?.querySelector('img'), r = i?.getBoundingClientRect(), br = b?.getBoundingClientRect();
          return { id: c.id, sid: c.dataset.storeId, acc: c.dataset.accepted, href: b?.href, store: b?.hasAttribute('data-store'), img: i && new URL(i.src).pathname, alt: i?.alt, w: r?.width, h: r?.height, nat: i && i.naturalWidth / i.naturalHeight,
            pad: r && Math.min(r.top - br.top, br.bottom - r.bottom), badgeShown: shown(i), shareShown: shown(c.querySelector('.st-share')),
            soon: shown(c.querySelector('.st-soon')) ? c.querySelector('.st-soon').textContent.trim() : null, stid: c.querySelector('.st-id code')?.textContent,
            share: [...c.querySelectorAll('.st-share li')].map(li => li.querySelector('.st-url').textContent),
            copies: [...c.querySelectorAll('.st-share button[data-copy]')].map(x => x.dataset.copy),
            dl: [...c.querySelectorAll('a[data-dl]')].map(a => [a.dataset.dl, a.getAttribute('href'), !!a.querySelector('[data-dl-ver]'), shown(a)]),
            soonDl: c.querySelector('.st-soon-dl')?.textContent.trim(),
            winget: [...c.querySelectorAll('.st-winget')].map(x => ({ cmd: x.querySelector('code')?.textContent, copy: x.querySelector('button[data-copy]')?.dataset.copy, btn: shown(x.querySelector('button[data-copy]')), state: x.querySelector('.st-state')?.textContent })),
            links: [...c.querySelectorAll('a')].filter(shown).map(a => a.href) }; })
      };
    });
    const tag = `store ${lang}@${w}`, T = TXT[lang];
    ok(STORE_DRAFT ? JSON.stringify(S.robots) === '["noindex"]' && S.draftNote : S.robots.length === 0, `${tag}: draft is noindex with a "remove on launch" comment (${S.robots})`);
    ok(S.canonical === 'https://fastkiwi.app' + url && S.lang.length === 1 && S.lang.every(x => x === other), `${tag}: canonical and language switch`);
    ok(JSON.stringify(S.cards.map(c => c.id)) === JSON.stringify(ORDER), `${tag}: a card per app (${S.cards.map(c => c.id)})`);
    ok(JSON.stringify(S.cards.filter(c => c.sid).map(c => [c.id, c.sid])) === JSON.stringify(Object.entries(IDS)), `${tag}: the Store apps carry their Store IDs ${JSON.stringify(S.cards.map(c => c.sid))}`);
    ok(JSON.stringify([...new Set(S.storeLinks)]) === JSON.stringify(ACCEPTED), `${tag}: Store links shown only for accepted apps (${[...new Set(S.storeLinks)]})`);
    ok(S.focusable === 0, `${tag}: nothing of a not-yet-accepted app's Store block can take focus`);
    for (const c of S.cards) {
      if (c.sid) {
        const acc = ACCEPTED.includes(c.id), base = `https://apps.microsoft.com/detail/${IDS[c.id]}?referrer=appbadge&cid=`, tail = '&mode=full';
        ok(c.acc === (acc ? 'yes' : 'no'), `${tag} ${c.id}: data-accepted="${c.acc}" matches ACCEPTED`);
        ok(c.stid === IDS[c.id], `${tag} ${c.id}: Store ID ${c.stid} shown`);
        /* the markup is the same for every Store app, so flipping the switch is all it takes */
        ok(c.store && c.href === base + 'fastkiwi-site' + tail && c.img === '/' + BADGES[lang][0] && /Microsoft Store/.test(c.alt), `${tag} ${c.id}: badge markup links to ${base}fastkiwi-site${tail} with the self-hosted ${lang} badge (${c.href})`);
        const want = ['whatsapp', 'telegram', 'groups'].map(x => base + x + tail);
        ok(JSON.stringify(c.share) === JSON.stringify(want) && JSON.stringify(c.copies) === JSON.stringify(want), `${tag} ${c.id}: share links for WhatsApp, Telegram and groups with copy buttons`);
        if (acc) {
          ok(c.badgeShown && c.shareShown && c.soon === null, `${tag} ${c.id}: accepted: badge and share helper shown, no coming-soon line`);
          ok(c.h >= 32 && Math.abs(c.w / c.h - c.nat) < 0.02 && c.pad >= c.h / 4 - 0.5, `${tag} ${c.id}: badge ≥ 32 px tall, aspect ratio kept, quarter-height clear space (${c.w?.toFixed(1)}×${c.h?.toFixed(1)}, pad ${c.pad?.toFixed(1)})`);
        } else ok(!c.badgeShown && !c.shareShown && c.soon === T.soon && c.links.length === 0, `${tag} ${c.id}: not accepted yet: only "${T.soon}" (${c.soon}), no badge, Store link or share helper`);
      } else ok(c.acc === undefined && !c.href && c.share.length === 0, `${tag} ${c.id}: no Store ID, no Store block`);
      if (c.id === 'lemon') ok(c.dl.length === 1 && c.dl[0][0] === 'local-ai-chat' && c.dl[0][1] === LEMON_DL && DIRECT.test(new URL(LEMON_DL).pathname) && c.dl[0][2] && c.dl[0][3], `${tag} lemon: direct download ${LEMON_DL} with the site's data-dl convention ${JSON.stringify(c.dl)}`);
      else ok(c.dl.length === 0, `${tag} ${c.id}: no direct-download button`);
      if (c.id === 'instaconvert') ok(c.links.length === 0 && c.soonDl === T.soonDl && c.winget.length === 0, `${tag} instaconvert: "${T.soonDl}", no link and no winget line`);
      const wg = WINGET[c.id];
      if (wg) ok(c.winget.length === 1 && c.winget[0].cmd === `winget install --id ${wg} -e` && c.winget[0].copy === c.winget[0].cmd && c.winget[0].btn && c.winget[0].state.startsWith(T.wg), `${tag} ${c.id}: winget line "winget install --id ${wg} -e" with a copy button, marked as pending ${JSON.stringify(c.winget)}`);
    }
    /* open the share helper of an accepted app and copy a link; copy a winget command */
    const first = ACCEPTED[0];
    await page.click(`#${first} .st-share summary`);
    const btn = page.locator(`#${first} .st-share button[data-copy]`).nth(1);
    ok(await btn.isVisible(), `${tag}: copy button shown once the helper is open`);
    await btn.click(); await page.waitForTimeout(150);
    ok(await page.evaluate(() => navigator.clipboard.readText()) === `https://apps.microsoft.com/detail/${IDS[first]}?referrer=appbadge&cid=telegram&mode=full` && await btn.textContent() === T.copied, `${tag}: copy puts the Telegram link on the clipboard and says so`);
    const wbtn = page.locator('#instafind .st-winget button[data-copy]');
    await wbtn.click(); await page.waitForTimeout(150);
    ok(await page.evaluate(() => navigator.clipboard.readText()) === 'winget install --id Sarmad.InstaFind -e' && await wbtn.textContent() === T.copied, `${tag}: copy puts the winget command on the clipboard`);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(m.sw <= m.cw, `${tag}: no horizontal scroll with a share helper open`);
    ok(S.scripts.length === 1 && S.scripts[0] === BASE + '/site.js', `${tag}: no external scripts (${S.scripts})`);
    /* the only request off the site is site.js asking GitHub's API for Lemon's latest version (the site's download-button convention) */
    ok(offsite.every(u => /^https:\/\/api\.github\.com\/repos\/sarmadiq9090-coder\/local-ai-chat(\/releases(\?per_page=\d+)?)?$/.test(u)), `${tag}: no third-party requests, badges are self-hosted (${offsite})`);
    await checkLinks(page, tag);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
    if (SHOTS) await page.screenshot({ path: `${OUT}after-store-${lang}-${w}-share.png`, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
  /* with the API answering (mocked): Lemon's button resolves to the latest installer and downloads without leaving the page */
  for (const [lang, url] of [['ar', '/ar/store/'], ['en', '/store/']]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await mockApi(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
    const a = page.locator('#lemon a[data-dl]');
    const [href, ver] = [await a.getAttribute('href'), await a.locator('[data-dl-ver]').textContent()];
    ok(/\/local-ai-chat\/releases\/download\/v2\.2\.0\/local-ai-chat\.exe$/.test(href) && ver === 'v2.2.0', `store ${lang}: Lemon's button resolves to the latest installer (${href} ${ver})`);
    const dlEvt = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await a.click();
    const got = await dlEvt;
    ok(got && /\/v2\.2\.0\/local-ai-chat\.exe$/.test(got.url()) && page.url().startsWith(BASE), `store ${lang}: Lemon's download gets the file and stays on the page`);
    await checkLinks(page, `store ${lang} live`);
    await ctx.close();
  }
  /* draft: not in the sitemap and not linked from anywhere else on the site */
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  ok(STORE_DRAFT === !/fastkiwi\.app\/(ar\/)?store\//.test(sm), `store: ${STORE_DRAFT ? 'draft left out of' : 'listed in'} sitemap.xml`);
  const linking = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name), rel = path.relative(ROOT, f);
      if (e.isDirectory()) { if (!/^(node_modules|tests|\.git|tools|\.sync)$/.test(rel) && rel !== path.join('store') && rel !== path.join('ar', 'store')) walk(f); }
      else if (/\.(html|xml|txt|js)$/.test(e.name) && /href="[^"]*\bstore\/"|fastkiwi\.app\/(ar\/)?store\//.test(fs.readFileSync(f, 'utf8'))) linking.push(rel);
    }
  })(ROOT);
  if (STORE_DRAFT) ok(linking.length === 0, `store: draft not linked from other pages (${linking})`);
}

/* ---------- 10. privacy policy: one section per app + the site, summary table, effective date, contact, SEO, footer links everywhere ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  await offline(ctx);
  const page = await ctx.newPage();
  const APPS = ['instafind', 'remember-me', 'lemon', 'instawords', 'desk-buddy', 'arrabha-library', 'arrabha', 'site'];
  const ISSUES = ['arabic-file-search', 'Remember-Me', 'local-ai-chat', 'InstaWords', 'desk-buddy', 'arrabha-library'].map(r => GH + r + '/issues/new');
  let offsite = [];
  page.on('request', r => { if (!r.url().startsWith(BASE)) offsite.push(r.url()); });
  for (const [lang, url, other] of [['en', '/privacy/', '/ar/privacy/'], ['ar', '/ar/privacy/', '/privacy/']]) {
    offsite = [];
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const P = await page.evaluate(() => ({
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
      date: document.querySelector('time[datetime]')?.getAttribute('datetime'),
      sections: [...document.querySelectorAll('section.pv-app[id]')].map(s => s.id),
      sectionText: Object.fromEntries([...document.querySelectorAll('section.pv-app[id]')].map(s => [s.id, s.textContent])),
      rows: [...document.querySelectorAll('#summary + .table-wrap tbody tr')].map(r => ({ to: r.querySelector('th a')?.getAttribute('href'), cells: r.querySelectorAll('td').length })),
      contact: [...document.querySelectorAll('#contact ~ .pv-contact a')].map(a => [a.href, a.hasAttribute('data-github'), /GitHub/.test(a.textContent)]),
      support: !!document.querySelector('a[href="../support/"]'),
      store: (() => { const h = document.getElementById('store'), b = h?.nextElementSibling; return h && b?.matches('.pv-store') ? { title: h.textContent, text: b.textContent, apps: [...b.querySelectorAll('li strong')].map(s => s.textContent),
        afterSummary: !!(document.getElementById('summary').compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING), beforeApps: !!(h.compareDocumentPosition(document.getElementById('apps')) & Node.DOCUMENT_POSITION_FOLLOWING) } : null; })(),
      scripts: document.scripts.length
    }));
    const tag = `privacy ${lang}`;
    ok(P.canonical === 'https://fastkiwi.app' + url, `${tag}: canonical ${P.canonical}`);
    ok(JSON.stringify(P.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/privacy/', 'en https://fastkiwi.app/privacy/', 'x-default https://fastkiwi.app/privacy/']), `${tag}: hreflang ${P.hreflang}`);
    ok(P.lang.length === 1 && P.lang.every(x => x === other), `${tag}: language switches go to ${other} (${P.lang})`);
    ok(P.date === '2027-01-02', `${tag}: effective date ${P.date}`);
    ok(/Google Form|نموذج Google/.test(P.sectionText.site) && /data\/line-suggestions\.json/.test(P.sectionText.site) && (lang === 'en' ? /suggested correction/.test(P.sectionText.site) : /تصحيح السطر المقترح/.test(P.sectionText.site)), `${tag}: the site section covers the game forms and the public suggested corrections`);
    ok(JSON.stringify(P.sections) === JSON.stringify(APPS), `${tag}: one section per app and the site (${P.sections})`);
    ok(P.rows.length === 8 && P.rows.every((r, i) => r.to === '#' + APPS[i] && r.cells === 2), `${tag}: summary table, a row per app linking to its section ${JSON.stringify(P.rows)}`);
    ok(/open\.er-api\.com/.test(P.sectionText.instafind) && /BahthSari/.test(P.sectionText.instafind), `${tag}: InstaFind names the exchange-rate host and its data folder`);
    ok(/Google Drive/.test(P.sectionText['remember-me']) && /Remember Me/.test(P.sectionText['remember-me']), `${tag}: Remember Me covers Google Drive backups`);
    /* Lemon's crash.txt (merged in local-ai-chat main, not released yet) goes back on the page, and into this check, in the week Lemon ships it. */
    ok(/127\.0\.0\.1/.test(P.sectionText.lemon) && !/crash\.txt/.test(P.sectionText.lemon), `${tag}: Lemon covers local Ollama (crash.txt not until the release that has it)`);
    ok(/crash\.log/.test(P.sectionText.instawords) && /FastKiwi\\InstaWords/.test(P.sectionText.instawords), `${tag}: InstaWords covers its data folder and crash.log`);
    ok(/GitHub Pages/.test(P.sectionText.site), `${tag}: the site section names its host`);
    ok(/%APPDATA%\\DeskBuddy/.test(P.sectionText['desk-buddy']) && (lang === 'en' ? /no network connections at all/ : /لا يتصل بالشبكة أبداً/).test(P.sectionText['desk-buddy']), `${tag}: DeskBuddy names its settings folder and makes no network connections`);
    ok(P.contact.length === 6 && P.contact.every(([h, gh, t], i) => h === ISSUES[i] && gh && t), `${tag}: contact = each app's labelled GitHub issues link ${JSON.stringify(P.contact)}`);
    ok(P.support, `${tag}: links to the on-site Support section`);
    /* Microsoft Store copies: one block, Store updates (no own update check), package folder removed on uninstall, Microsoft's own data collection */
    const S = P.store;
    ok(S && /Microsoft Store/.test(S.title) && (lang === 'en' ? /copies/.test(S.title) : /النسخ المنزّلة/.test(S.title)) && S.afterSummary && S.beforeApps, `${tag}: "Microsoft Store copies" section between the summary and the apps (${S && S.title})`);
    ok(S && S.apps.length === 3 && ['InstaWords', lang === 'en' ? 'Remember Me' : 'ذكرني', 'InstaFind'].every((a, i) => S.apps[i].startsWith(a)), `${tag}: Store section covers InstaWords, Remember Me and InstaFind (${S && S.apps})`);
    ok(S && S.text.includes('%LOCALAPPDATA%\\Packages\\<package family>\\') && S.text.includes('%APPDATA%') && S.text.includes('FastKiwi.InstaWords_sm1xjmj6v76yc') && S.text.includes('FastKiwi.RememberMeReminders_sm1xjmj6v76yc'), `${tag}: Store section names the package data folders`);
    ok(S && (lang === 'en' ? /does not run the app’s own update check/.test(S.text) && /uninstall/.test(S.text) && /Microsoft Store itself may collect data/.test(S.text) && /in preparation/.test(S.text)
      : /لا تشغّل فحص التحديثات/.test(S.text) && /عند إزالة البرنامج/.test(S.text) && /قد يجمع Microsoft Store نفسه بيانات/.test(S.text) && /قيد التحضير/.test(S.text)), `${tag}: Store section: Store updates, removed on uninstall, InstaFind not yet released, Microsoft's own data collection`);
    ok(P.scripts === 0 && offsite.length === 0, `${tag}: no scripts and no third-party requests (${offsite})`);
    await checkLinks(page, tag);
  }
  /* every full page links to the privacy page of its language from the footer */
  for (const [u, want] of [['/', '/privacy/'], ['/ar/', '/ar/privacy/'], ['/releases/', '/privacy/'], ['/ar/releases/', '/ar/privacy/'], ['/lemon/', '/privacy/'], ['/ar/lemon/', '/ar/privacy/'], ['/instawords/', '/ar/privacy/']]) {
    await page.goto(BASE + u, { waitUntil: 'domcontentloaded' });
    const f = await page.evaluate(() => [...document.querySelectorAll('footer a')].map(a => new URL(a.href)).filter(x => /\/privacy\/$/.test(x.pathname)).map(x => [x.hostname, x.pathname]));
    ok(f.length >= 1 && f.every(([h, p]) => p === want && (h === 'fastkiwi.app' || h === new URL(BASE).hostname)), `footer ${u}: privacy link to ${want} (${JSON.stringify(f)})`);
  }
  await ctx.close();
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const u of ['https://fastkiwi.app/privacy/', 'https://fastkiwi.app/ar/privacy/']) {
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${u}</loc>`)) || '';
    ok(/<lastmod>2027-01-02<\/lastmod>/.test(entry) && entry.includes('hreflang="en" href="https://fastkiwi.app/privacy/"') && entry.includes('hreflang="ar" href="https://fastkiwi.app/ar/privacy/"'), `sitemap: ${u} with lastmod and hreflang`);
  }
}

/* ---------- 11. support pages: reach us without GitHub (one config spot in site.js), what to include, per-app GitHub issue links, privacy link ---------- */
{
  const SITE_JS = fs.readFileSync(path.join(ROOT, 'site.js'), 'utf8');
  const cfg = SITE_JS.match(/var SUPPORT_CONTACT = \{ email: '([^']*)', telegram: '([^']*)' \};/);
  ok(cfg && (SITE_JS.match(/SUPPORT_CONTACT = /g) || []).length === 1, 'support: site.js has exactly one SUPPORT_CONTACT = { email, telegram } config');
  const ISSUES = { InstaFind: 'arabic-file-search', 'Remember Me': 'Remember-Me', 'ذكرني': 'Remember-Me', Lemon: 'local-ai-chat', InstaWords: 'InstaWords', DeskBuddy: 'desk-buddy', 'رفيق المكتب': 'desk-buddy' };
  const read = page => page.evaluate(() => {
    const vis = e => !!e && !e.closest('[hidden]') && !!e.getClientRects().length;
    return {
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
      ids: ['contact', 'include', 'github', 'privacy'].filter(id => document.getElementById(id)),
      soon: vis(document.querySelector('[data-support-soon]')),
      contact: [...document.querySelectorAll('[data-support-contact] a[data-contact]')].filter(vis).map(a => [a.dataset.contact, a.getAttribute('href'), a.textContent.trim()]),
      steps: [...document.querySelectorAll('#include ~ .card .steps li')].map(li => li.textContent),
      never: document.querySelector('.sp-never')?.textContent || '',
      issues: [...document.querySelectorAll('#github ~ .sp-apps .card')].map(c => ({ app: c.querySelector('h3').textContent.replace('™', ''), href: c.querySelector('a[data-github]')?.href, text: c.querySelector('a[data-github]')?.textContent })),
      privacy: [...document.querySelectorAll('#privacy ~ p a')].map(a => a.getAttribute('href')),
      footer: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname)
    };
  });
  for (const js of [true, false]) for (const w of [1366, 390]) for (const [lang, url, other] of [['en', '/support/', '/ar/support/'], ['ar', '/ar/support/', '/support/']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce', javaScriptEnabled: js });
    await offline(ctx);
    const page = await ctx.newPage(); let offsite = [];
    page.on('request', r => { if (!r.url().startsWith(BASE)) offsite.push(r.url()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await read(page), tag = `support ${lang}@${w}${js ? '' : ' (no JS)'}`;
    ok(S.canonical === 'https://fastkiwi.app' + url, `${tag}: canonical ${S.canonical}`);
    ok(JSON.stringify(S.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/support/', 'en https://fastkiwi.app/support/', 'x-default https://fastkiwi.app/support/']), `${tag}: hreflang ${S.hreflang}`);
    ok(S.lang.length === 1 && S.lang.every(x => x === other), `${tag}: language switches go to ${other} (${S.lang})`);
    ok(S.ids.length === 4, `${tag}: contact, what-to-include, GitHub and privacy sections (${S.ids})`);
    /* support@fastkiwi.app is live: the email card is in the HTML (shown with or without JavaScript), and it matches site.js */
    ok(!S.soon && S.contact.length === 1 && S.contact[0][0] === 'email' && S.contact[0][1] === 'mailto:support@fastkiwi.app' && S.contact[0][1] === 'mailto:' + (cfg && cfg[1]), `${tag}: the support email (mailto:support@fastkiwi.app, same as SUPPORT_CONTACT) shows, no "coming soon" note ${JSON.stringify(S.contact)}`);
    ok(S.steps.length === 4 && [/InstaWords/, lang === 'en' ? /version/ : /إصدار البرنامج/, /winver/, lang === 'en' ? /step by step/ : /خطوة بخطوة/].every((re, i) => re.test(S.steps[i])), `${tag}: what to include: app, version, Windows version, steps`);
    ok(lang === 'en' ? /Amounts/.test(S.never) && /personal/.test(S.never) : /المبالغ/.test(S.never) && /شخصية/.test(S.never), `${tag}: "never include" names amounts and personal data`);
    ok(S.issues.length === 5 && S.issues.every(x => x.href === `${GH}${ISSUES[x.app]}/issues/new` && (lang === 'en' ? x.text === 'Open a GitHub issue (needs a GitHub account)' : /GitHub/.test(x.text) && /يحتاج حساباً على GitHub/.test(x.text))), `${tag}: a labelled "needs a GitHub account" issue link per app ${JSON.stringify(S.issues)}`);
    ok(S.privacy.includes('../privacy/'), `${tag}: links to the privacy policy (${S.privacy})`);
    ok(S.footer.includes(url) && S.footer.includes(url.replace('support', 'privacy')), `${tag}: footer links Support and Privacy`);
    ok(offsite.length === 0, `${tag}: no third-party requests (${offsite})`);
    if (js) await checkLinks(page, tag);
    if (SHOTS && js) await page.screenshot({ path: `${OUT}after-support-${lang}-${w}.png`, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
  /* the same pages once a Telegram link is filled in too (site.js served with the config set) */
  for (const [lang, url] of [['en', '/support/'], ['ar', '/ar/support/']]) for (const w of [1366, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    await ctx.route(/\/site\.js$/, r => r.fulfill({ contentType: 'text/javascript', body: SITE_JS.replace(/var SUPPORT_CONTACT = \{[^}]*\};/, "var SUPPORT_CONTACT = { email: 'help@example.org', telegram: 'https://t.me/example_support' };") }));
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await read(page), tag = `support ${lang}@${w} (configured)`;
    ok(!S.soon && JSON.stringify(S.contact.map(c => c.slice(0, 2))) === JSON.stringify([['email', 'mailto:support@fastkiwi.app'], ['telegram', 'https://t.me/example_support']]) && /Telegram/.test(S.contact[1][2]), `${tag}: the page's email card stays (no duplicate) and a labelled Telegram card is added once configured ${JSON.stringify(S.contact)}`);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(m.sw <= m.cw && !errs.length, `${tag}: no horizontal scroll, no errors ${errs}`);
    if (SHOTS) await page.locator('#contact + [data-support-contact]').screenshot({ path: `${OUT}after-support-${lang}-${w}-configured.png` });
    await ctx.close();
  }
  /* reached from the home Support section, the home footer and the other pages' footers */
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await offline(ctx);
  const page = await ctx.newPage();
  for (const [u, want] of [['/', '/support/'], ['/ar/', '/ar/support/'], ['/releases/', '/support/'], ['/ar/releases/', '/ar/support/'], ['/lemon/', '/support/'], ['/ar/lemon/', '/ar/support/'], ['/privacy/', '/support/'], ['/ar/privacy/', '/ar/support/']]) {
    await page.goto(BASE + u, { waitUntil: 'domcontentloaded' });
    const f = await page.evaluate(() => ({ foot: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname).filter(p => /\/support\/$/.test(p)),
      section: [...document.querySelectorAll('#support a')].map(a => new URL(a.href).pathname).filter(p => /\/support\/$/.test(p)), home: !!document.getElementById('support') }));
    ok(f.foot.length === 1 && f.foot[0] === want, `footer ${u}: Support link to ${want} (${f.foot})`);
    if (f.home) ok(f.section.length >= 2 && f.section.every(p => p === want), `home ${u}: #support section links to ${want} (${f.section})`);
  }
  await ctx.close();
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const u of ['https://fastkiwi.app/support/', 'https://fastkiwi.app/ar/support/']) {
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${u}</loc>`)) || '';
    ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(entry) && entry.includes('hreflang="en" href="https://fastkiwi.app/support/"') && entry.includes('hreflang="ar" href="https://fastkiwi.app/ar/support/"'), `sitemap: ${u} with lastmod and hreflang`);
  }
}

/* ---------- 11b. official downloads: per app its fastkiwi.app page, labelled GitHub releases link, checksum, Store / winget / Scoop status; verify, warning, trademarks ---------- */
{
  const SRC = { // what each app really has (checked against its repo and release assets): checksum file, Store ID, winget ID, Scoop
    instawords: { repo: 'InstaWords', site: { en: '/instawords/', ar: '/instawords/' }, sha: 'SHA256SUMS.txt', store: '9P62P4WQSQNK', winget: 'Sarmad.InstaWords', scoop: false },
    instafind: { repo: 'arabic-file-search', site: { en: '/arabic-file-search/en/', ar: '/arabic-file-search/' }, sha: 'SHA256SUMS.txt', store: '9MTK4KMFQ657', winget: 'Sarmad.InstaFind', scoop: true },
    'remember-me': { repo: 'Remember-Me', site: { en: '/Remember-Me/', ar: '/Remember-Me/ar/' }, sha: 'SHA256SUMS.txt', store: '9NGB1F7T7JGN', winget: 'Sarmad.RememberMe', scoop: false },
    lemon: { repo: 'local-ai-chat', site: { en: '/lemon/', ar: '/ar/lemon/' }, sha: 'local-ai-chat.exe.sha256', store: null, winget: 'Sarmad.Lemon', scoop: false },
    /* DeskBuddy: one portable .exe, no Store or winget, not in the releases/ feed (sync-owned), so the second site link is its own #verify */
    'desk-buddy': { repo: 'desk-buddy', site: { en: '/apps/desk-buddy/', ar: '/ar/apps/desk-buddy/' }, notes: { en: '/apps/desk-buddy/#verify', ar: '/ar/apps/desk-buddy/#verify' }, sha: 'DeskBuddy.exe.sha256', store: null, winget: null, scoop: false },
    /* Android: no Store, winget or Scoop; not in the releases/ feed yet (a later site PR), so the second site link is its own #verify */
    'scan-kiwi': { repo: 'scan-kiwi', site: { en: '/scan-kiwi/', ar: '/ar/scan-kiwi/' }, notes: { en: '/scan-kiwi/#verify', ar: '/ar/scan-kiwi/#verify' }, sha: 'SHA256SUMS.txt', store: null, winget: null, scoop: false, android: { min: /Android 7\.0|أندرويد 7\.0/, updates: /^(?=.*GitHub)(?=.*(weekly|once a week|مرة في الأسبوع))/ } },
    /* Remember Me for Android (D-079): a separate app from Remember Me for Windows; updates itself from GitHub (D-081) */
    'remember-me-android': { repo: 'remember-me-android', site: { en: '/remember-me-android/', ar: '/ar/remember-me-android/' }, notes: { en: '/remember-me-android/#verify', ar: '/ar/remember-me-android/#verify' }, sha: 'SHA256SUMS.txt', store: null, winget: null, scoop: false, android: { min: /Android 8\.0|أندرويد 8\.0/, updates: /in the app|من داخل التطبيق/ } }
  };
  const STORE_LIVE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.filter(a => a.store?.live).map(a => a.id);
  const TM_EN = 'InstaWords™, InstaFind™, Remember Me™, Lemon™, Scan Kiwi™, InstaConvert™ and FastKiwi™ are trademarks of FastKiwi (Sarmad). The licences grant no trademark rights.';
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  await offline(ctx);
  const page = await ctx.newPage();
  let offsite = [];
  page.on('request', r => { if (!r.url().startsWith(BASE)) offsite.push(r.url()); });
  for (const [lang, url, other] of [['en', '/downloads/', '/ar/downloads/'], ['ar', '/ar/downloads/', '/downloads/']]) {
    offsite = [];
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const D = await page.evaluate(() => ({
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
      apps: [...document.querySelectorAll('.od-app[id]')].map(s => ({ id: s.id, title: s.querySelector('h3').textContent,
        rows: Object.fromEntries([...s.querySelectorAll('.od-src > div[data-src]')].map(d => [d.dataset.src, { text: d.querySelector('dd').textContent, links: [...d.querySelectorAll('a')].map(a => ({ href: a.href, gh: a.hasAttribute('data-github'), store: a.hasAttribute('data-store'), text: a.textContent })) }])),
        order: [...s.querySelectorAll('.od-src > div[data-src]')].map(d => d.dataset.src),
        links: s.querySelectorAll('a').length })),
      verify: document.querySelector('#verify + .card')?.textContent || '',
      warn: document.querySelector('#warning + .od-warn')?.textContent || '',
      tm: [...document.querySelectorAll('#trademarks ~ p')].map(p => p.textContent),
      tmLink: [...document.querySelectorAll('#trademarks ~ p a[data-github]')].map(a => [a.href, a.textContent]),
      footer: [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname),
      scripts: document.scripts.length
    }));
    const tag = `downloads ${lang}`;
    ok(D.canonical === 'https://fastkiwi.app' + url, `${tag}: canonical ${D.canonical}`);
    ok(JSON.stringify(D.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/downloads/', 'en https://fastkiwi.app/downloads/', 'x-default https://fastkiwi.app/downloads/']), `${tag}: hreflang ${D.hreflang}`);
    ok(D.lang.length === 1 && D.lang.every(x => x === other), `${tag}: language switches go to ${other} (${D.lang})`);
    ok(JSON.stringify(D.apps.map(a => a.id)) === JSON.stringify(['instawords', 'instafind', 'remember-me', 'lemon', 'desk-buddy', 'scan-kiwi', 'remember-me-android', 'arrabha-library', 'arrabha', 'arrabha-remote', 'instaconvert']), `${tag}: a card per app, InstaConvert last (${D.apps.map(a => a.id)})`);
    for (const a of D.apps) {
      ok(/™/.test(a.title), `${tag} ${a.id}: ™ in the heading (${a.title})`);
      if (['arrabha-library', 'arrabha', 'arrabha-remote'].includes(a.id)) {  /* data/arrabha.json + the catalog's library entry, written by tools/build-arrabha-pages.mjs (tests/arrabha-pages.test.mjs checks the values) */
        const R2 = a.rows, site2 = R2.site?.links || [], gh2 = R2.github?.links || [];
        ok(site2.length === 2 && site2.every(l => new URL(l.href).origin === BASE), `${tag} ${a.id}: two links to its pages on this site ${JSON.stringify(site2.map(l => l.href))}`);
        ok(gh2.length === 1 && gh2[0].gh && /^https:\/\/github\.com\/sarmadiq9090-coder\/arrabha-(library|releases)\/releases$/.test(gh2[0].href) && /GitHub/.test(gh2[0].text), `${tag} ${a.id}: labelled GitHub releases link ${JSON.stringify(gh2)}`);
        ok(!!R2.sha256 && !R2.store && !R2.winget && !R2.scoop && !!(R2.windows || R2.android), `${tag} ${a.id}: SHA-256 row, no Store/winget/Scoop row, its platform row (${a.order})`);
        continue;
      }
      const want = SRC[a.id];
      if (!want) { ok(a.links === 0 && Object.keys(a.rows).length === 0 && (lang === 'en' ? /coming soon/i : /قريباً/).test(a.title), `${tag} instaconvert: "coming soon", no links`); continue; }
      const R = a.rows, site = R.site?.links || [];
      const live = STORE_LIVE.includes(a.id);  /* owner's store-first rule: a live Store listing is the first source */
      ok(live ? a.order[0] === 'store' : a.order[0] === 'site', `${tag} ${a.id}: ${live ? 'Microsoft Store first (live in the Store)' : 'this site first'} (${a.order})`);
      ok(site.length === 2 && new URL(site[0].href).origin === BASE && new URL(site[0].href).pathname === want.site[lang] && new URL(site[1].href).pathname + new URL(site[1].href).hash === (want.notes ? want.notes[lang] : (lang === 'en' ? '/releases/#' : '/ar/releases/#') + a.id), `${tag} ${a.id}: its fastkiwi.app page and release notes ${JSON.stringify(site.map(l => l.href))}`);
      ok(R.github?.links.length === 1 && R.github.links[0].href === `${GH}${want.repo}/releases` && R.github.links[0].gh && /GitHub/.test(R.github.links[0].text), `${tag} ${a.id}: labelled GitHub releases link ${JSON.stringify(R.github)}`);
      if (want.sha) ok(R.sha256?.links.length === 1 && R.sha256.links[0].href === `${GH}${want.repo}/releases/latest/download/${want.sha}` && R.sha256.links[0].text === want.sha, `${tag} ${a.id}: direct link to the release's ${want.sha}`);
      else ok(R.sha256 && !R.sha256.links.some(l => /\/releases\/(latest\/)?download\//.test(l.href)) && R.sha256.links.some(l => new URL(l.href).hash === '#' + a.id), `${tag} ${a.id}: no checksum file, points to the SHA-256 shown on the site`);
      if (want.store && live) ok(R.store && R.store.links.length === 1 && R.store.links[0].href === `https://apps.microsoft.com/detail/${want.store}?referrer=appbadge&cid=fastkiwi-site&mode=full` && R.store.links[0].store && R.store.text.includes(want.store), `${tag} ${a.id}: live in Microsoft Store, the official badge links to its Store page`);
      else if (want.store) ok(R.store && R.store.links.length === 0 && R.store.text.includes(want.store) && (lang === 'en' ? /Coming to Microsoft Store/ : /قريباً في Microsoft Store/).test(R.store.text), `${tag} ${a.id}: "coming to Microsoft Store" with its Store ID, no link or badge yet`);
      else ok(!R.store, `${tag} ${a.id}: no Store row`);
      if (want.winget) ok(R.winget && R.winget.text.includes(`winget install ${want.winget}`) && (lang === 'en' ? /not accepted yet/ : /لم يُقبل بعد/).test(R.winget.text), `${tag} ${a.id}: winget ID ${want.winget}, marked as submitted, not accepted yet`);
      else ok(!R.winget, `${tag} ${a.id}: no winget row`);
      if (want.android) ok(R.android && want.android.min.test(R.android.text) && /Google Play/.test(R.android.text) && want.android.updates.test(R.android.text) && R.android.links.length === 0, `${tag} ${a.id}: Android row: minimum version, not on Google Play, how updates come (${R.android?.text})`);
      ok(!!R.scoop === want.scoop && (!want.scoop || (R.scoop.text.includes('scoop bucket add instafind https://github.com/sarmadiq9090-coder/arabic-file-search') && R.scoop.text.includes('scoop install instafind/instafind'))), `${tag} ${a.id}: Scoop only where a bucket exists`);
    }
    ok(D.verify.includes('Get-FileHash .\\file.exe -Algorithm SHA256') && (lang === 'en' ? /Compare/.test(D.verify) : /قارن/.test(D.verify)), `${tag}: how to verify with Get-FileHash`);
    ok(lang === 'en' ? ['official sources', 'Microsoft Store', 'Uptodown', 'anywhere else', 'cracked', 'pro', 'not ours', 'may be harmful', 'free', 'never ask for payment or personal data'].every(x => D.warn.includes(x))
      : ['المصادر الرسمية', 'Uptodown', 'أي مكان آخر', 'المكرَكة', 'pro', 'ليست منا', 'ضارة', 'مجانية', 'لا نطلب أبداً أي مبلغ أو بيانات شخصية'].every(x => D.warn.includes(x)), `${tag}: warning about other copies, cracked/pro versions, free, no payment or personal data`);
    ok(lang === 'en' ? D.tm[0] === TM_EN : /علامات تجارية لـ FastKiwi \(Sarmad\)/.test(D.tm[0]) && ['InstaWords™', 'InstaFind™', 'Remember Me™', 'Lemon™', 'Scan Kiwi™', 'InstaConvert™', 'FastKiwi™'].every(x => D.tm[0].includes(x)) && /لا تمنح أي حق في العلامات التجارية/.test(D.tm[0]), `${tag}: trademark note (${D.tm[0]})`);
    ok(D.tmLink.length === 1 && D.tmLink[0][0] === GH + 'InstaWords/blob/HEAD/TRADEMARKS.md' && /GitHub/.test(D.tmLink[0][1]), `${tag}: labelled link to InstaWords' TRADEMARKS.md ${JSON.stringify(D.tmLink)}`);
    ok(D.footer.includes(url) && D.footer.includes(url.replace('downloads', 'support')) && D.footer.includes(url.replace('downloads', 'privacy')), `${tag}: footer links Official downloads, Support and Privacy`);
    ok(D.scripts === 0 && offsite.length === 0, `${tag}: no scripts and no third-party requests (${offsite})`);
    await checkLinks(page, tag);
    for (const w of [1366, 390]) if (SHOTS) { await page.setViewportSize({ width: w, height: 900 }); await page.screenshot({ path: `${OUT}after-downloads-${lang}-${w}.png`, fullPage: true, animations: 'disabled' }); }
    await page.setViewportSize({ width: 1366, height: 900 });
  }
  /* every full page links to the official downloads page of its language from the footer */
  for (const [u, want] of [['/', '/downloads/'], ['/ar/', '/ar/downloads/'], ['/releases/', '/downloads/'], ['/ar/releases/', '/ar/downloads/'], ['/lemon/', '/downloads/'], ['/ar/lemon/', '/ar/downloads/'], ['/privacy/', '/downloads/'], ['/ar/privacy/', '/ar/downloads/'], ['/support/', '/downloads/'], ['/ar/support/', '/ar/downloads/'], ['/scan-kiwi/', '/downloads/'], ['/ar/scan-kiwi/', '/ar/downloads/'], ['/remember-me-android/', '/downloads/'], ['/ar/remember-me-android/', '/ar/downloads/']]) {
    await page.goto(BASE + u, { waitUntil: 'domcontentloaded' });
    const f = await page.evaluate(() => [...document.querySelectorAll('footer a')].map(a => new URL(a.href).pathname).filter(p => /\/downloads\/$/.test(p)));
    ok(f.length === 1 && f[0] === want, `footer ${u}: Official downloads link to ${want} (${f})`);
  }
  /* ™ after the app names in headings only: never in JSON-LD names */
  /* the redesigned home has no app headings; the Windows, phone and app detail pages are checked in section 2 (™ in every app heading) */
  for (const [f, sel] of [['windows/index.html', /<h2>(InstaFind|Remember Me|Lemon|InstaWords)™</g], ['ar/windows/index.html', /<h2><bdi>(InstaFind|Lemon|InstaWords)™<\/bdi><|<bdi lang="en">Remember Me™<\/bdi>/g], ['releases/index.html', /-title">(InstaFind|Remember Me|Lemon|InstaWords)™ </g], ['ar/releases/index.html', /-title"><bdi>(InstaFind|Lemon|InstaWords)™<\/bdi> |<span class="sub"><bdi>Remember Me™<\/bdi><\/span>/g]]) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok((html.match(sel) || []).length === 4, `${f}: ™ after the app names in their headings`);
    ok(![...html.matchAll(/"(?:name|alternateName)":\s*"([^"]*)"/g)].some(m => m[1].includes('™')), `${f}: JSON-LD names without ™`);
  }
  await ctx.close();
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const u of ['https://fastkiwi.app/downloads/', 'https://fastkiwi.app/ar/downloads/']) {
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${u}</loc>`)) || '';
    ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(entry) && entry.includes('hreflang="en" href="https://fastkiwi.app/downloads/"') && entry.includes('hreflang="ar" href="https://fastkiwi.app/ar/downloads/"') && entry.includes('hreflang="x-default" href="https://fastkiwi.app/downloads/"'), `sitemap: ${u} with lastmod and hreflang`);
  }
}

/* ---------- 12. InstaWords: both homes link to instawords/ (one page with a language choice) until InstaWords publishes
   English pages (instawords/en/); then restore the en/ links, the sitemap alternates and these checks. ---------- */
{
  const html = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  /* the redesign moved the InstaWords links from the homes to the Windows pages and InstaWords' detail pages */
  const iwLinks = f => [...html(f).matchAll(/<a\b[^>]*href="((?:\.\.\/)*instawords\/[^"#]*)"/g)].map(m => new URL(m[1], 'https://fastkiwi.app/' + f).pathname);
  for (const f of ['windows/index.html', 'ar/windows/index.html', 'apps/instawords/index.html', 'ar/apps/instawords/index.html']) {
    const l = iwLinks(f);
    ok(l.length >= 1 && l.every(p => p === '/instawords/'), `${f}: InstaWords links open /instawords/ (${l})`);
    ok(/data-dl="tafket"/.test(html(f)), `${f}: InstaWords Windows download button`);
  }
  for (const f of ['apps/instawords/index.html', 'ar/apps/instawords/index.html']) ok(html(f).includes('"url": "https://fastkiwi.app/' + (f.startsWith('ar') ? 'ar/' : '') + 'apps/instawords/"'), `${f}: JSON-LD URL`);
  const sm = html('sitemap.xml'), B = 'https://fastkiwi.app/instawords/';
  for (const page of ['', 'bulk.html', 'excel.html']) ok(sm.includes(`<loc>${B}${page}</loc>`), `sitemap: ${B}${page}`);
  ok(!sm.includes(`${B}en/`), 'sitemap: no instawords/en/ URL while those pages do not exist');
  if (IW_EN) for (const f of ['index.html', 'bulk.html', 'excel.html']) {
    const p = path.join(ROOT, 'instawords', 'en', f);
    if (fs.existsSync(p)) ok(/<html lang="en" dir="ltr">/.test(fs.readFileSync(p, 'utf8')), `instawords/en/${f}: English page synced from tafket`);
  }
}

/* ---------- 13. Scan Kiwi (Android, open source; D-076 site plan and standards, D-077 update wording) ----------
   Both pages: canonical, hreflang, language switch, the one direct APK link (text names file type and size), D-077's required
   update wording verbatim, the honest claims only, JSON-LD, targets >= 24 px (WCAG 2.5.8), focus never hidden under the sticky
   header (2.4.11), no horizontal scroll at 320 px, and axe-core with wcag2a/wcag2aa/wcag21aa/wcag22aa: zero violations on both
   pages and on the Scan Kiwi cards of the home and downloads pages.
   SCAN_KIWI_PLACEHOLDERS: true until the signed 1.2.0 build exists. Then replace {{APK_SIZE_MB}}, {{APK_SHA256}} and
   {{SIGNING_CERT_SHA256}} in the four HTML files, swap img/scan-kiwi-placeholder.svg for the synthetic 1.2.0 screenshots, and set
   it to false: the checks then fail on any placeholder left. ---------- */
{
  const SCAN_KIWI_PLACEHOLDERS = false; /* filled from the signed v1.2.0 build (kiwi-scan 9089fc2) */
  const SK_APK = 'https://github.com/sarmadiq9090-coder/scan-kiwi/releases/download/v2.0.3/ScanKiwi-2.0.3.apk'; /* 2.0.2: owner asked for a direct download; updated with each release */
  const UPDATE_TEXT = { /* D-080 wording: the internet is used only to check for and download updates from GitHub (replaces D-077's "no internet") */
    en: 'Scan Kiwi connects to the internet only to check for and download updates from GitHub (weekly, can be turned off). You can check by hand in Settings ▸ Updates ▸ Check for updates, or the app checks automatically at most once every 7 days when you open it. Downloads use Wi-Fi only by default. An update is installed only if it matches the SHA256SUMS file published with the release and is signed with the same certificate as the installed app, and Android asks you to confirm the install. When the app or your browser contacts GitHub, GitHub sees your IP address, as with any website. You can also update by hand from the releases page.',
    ar: 'لا يتصل ماسح كيوي بالإنترنت إلا للتحقق من التحديثات وتنزيلها من GitHub (مرة في الأسبوع، ويمكنك إيقاف ذلك). يمكنك التحقق يدوياً من الإعدادات ◂ «التحديثات» ◂ «ابحث عن تحديث»، أو يتحقق التطبيق تلقائياً مرة كل 7 أيام على الأكثر عند فتحه. ويكون التنزيل عبر Wi-Fi فقط افتراضياً. ولا يُثبَّت التحديث إلا إذا طابق ملف SHA256SUMS المنشور مع الإصدار وكان موقّعاً بشهادة التطبيق المثبّت نفسها، ويطلب أندرويد تأكيدك للتثبيت. وحين يتصل التطبيق أو المتصفح بـ GitHub يرى GitHub عنوان IP الخاص بك كأي موقع. ويمكنك التحديث يدوياً من صفحة الإصدارات.' };
  const CLAIMS = { /* the claims allowed by D-076 and D-080, each one must be on the page */
    en: ['Android 7.0', 'only to check for and download updates from GitHub', 'can be turned off', 'Apache-2.0', 'not on Google Play', 'Four permissions', 'install packages', 'character error of 9.0 %'],
    ar: ['أندرويد 7.0', 'إلا للتحقق من التحديثات وتنزيلها من GitHub', 'ويمكنك إيقاف ذلك', 'Apache-2.0', 'ليس على Google Play', 'أربعة أذونات', 'تثبيت الحزم', 'خطأ الحروف 9.0٪'] };
  const OLD_CLAIMS = /no internet permission|never connects to the internet|Obtainium|إذن الإنترنت|بلا إنترنت|لا يتصل به أبداً/i; /* the 1.2.0 claims must be gone from both pages */
  const BANNED = /\b(secure|safest|best|Google[- ]verified|Play Protect|virus[- ]free|auto-updates)\b|الأفضل|آمن تماماً|خالٍ من الفيروسات/i;
  const PH = /\{\{([A-Z0-9_]+)\}\}/g, PH_OK = ['APK_SIZE_MB', 'APK_SHA256', 'SIGNING_CERT_SHA256'];
  for (const f of ['scan-kiwi/index.html', 'ar/scan-kiwi/index.html', 'index.html', 'ar/index.html']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8'), names = [...src.matchAll(PH)].map(m => m[1]);
    const shot = /scan-kiwi-placeholder\.svg/.test(src);
    if (SCAN_KIWI_PLACEHOLDERS) { ok(names.every(n => PH_OK.includes(n)), `${f}: only the documented release placeholders (${names})`); if (names.length || shot) console.log(`  NOTE ${f}: release placeholders left (${[...new Set(names)]}${shot ? ', screenshot' : ''}) until the signed 1.2.0 build`); }
    else ok(!names.length && !shot, `${f}: no release placeholder or placeholder screenshot left (${names})`);
  }
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
  const axe = async (page, include) => { let b = new AxeBuilder({ page }).withTags(TAGS); if (include) b = b.include(include); const r = await b.analyze(); return r.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`); };
  for (const [lang, url, other] of [['en', '/scan-kiwi/', '/ar/scan-kiwi/'], ['ar', '/ar/scan-kiwi/', '/scan-kiwi/']]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage(), tag = `scan-kiwi ${lang}`;
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await page.evaluate(() => ({
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
      apk: [...document.querySelectorAll('a.btn-primary[data-github][href$="/ScanKiwi-2.0.3.apk"]')].map(a => [a.href, a.textContent.replace(/\s+/g, ' ').trim()]),
      dl: document.querySelectorAll('a[data-dl]').length,
      updates: document.querySelector('#updates .card p')?.textContent.replace(/\s+/g, ' ').trim(),
      text: document.body.innerText.replace(/\s+/g, ' '),
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      verify: !!document.getElementById('verify')
    }));
    ok(S.canonical === 'https://fastkiwi.app' + url, `${tag}: canonical ${S.canonical}`);
    ok(JSON.stringify(S.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/scan-kiwi/', 'en https://fastkiwi.app/scan-kiwi/', 'x-default https://fastkiwi.app/scan-kiwi/']), `${tag}: hreflang ${S.hreflang}`);
    ok(S.lang.length === 1 && S.lang.every(x => x === other), `${tag}: language switches go to ${other} (${S.lang})`);
    ok(S.apk.length === 2 && S.apk.every(([h, t]) => h === SK_APK && /GitHub/.test(t) && (lang === 'en' ? /MB\)$/ : /ميغابايت\)$/).test(t)), `${tag}: two direct APK links whose text names the file, its type and size ${JSON.stringify(S.apk)}`);
    ok(S.dl === 0, `${tag}: no data-dl buttons (site.js resolves those through the releases API, which has no Scan Kiwi entry yet)`);
    ok(S.updates === UPDATE_TEXT[lang], `${tag}: D-077 update wording verbatim (${S.updates})`);
    for (const c of CLAIMS[lang]) ok(S.text.includes(c), `${tag}: says "${c}"`);
    ok(!BANNED.test(S.text), `${tag}: no unallowed claim (${S.text.match(BANNED)})`);
    ok(!OLD_CLAIMS.test(S.text), `${tag}: the 1.2.0 "no internet" claim is gone (${S.text.match(OLD_CLAIMS)})`);
    ok(/Android 7\.0/.test(S.ld.operatingSystem) && S.ld.downloadUrl === SK_APK && S.ld.softwareVersion === '2.0.3' && !/™/.test(S.ld.name + S.ld.alternateName) && S.verify, `${tag}: JSON-LD (Android, latest release, 2.0.3) and the #verify block`);
    /* 2.5.8 target size: buttons, nav, summaries and link rows (inline links inside sentences are exempt) */
    const small = await page.evaluate(() => [...document.querySelectorAll('.btn, .nav a, summary, .sublinks a, footer a, .skip')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 30), Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 24 || h < 24));
    ok(!small.length, `${tag}: targets at least 24×24 px ${JSON.stringify(small)}`);
    /* 2.4.11 focus not obscured: tab through the page, every focused element below the sticky header (or inside it) */
    const hidden = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab'); await page.waitForTimeout(30);
      const f = await page.evaluate(() => { const e = document.activeElement, h = document.querySelector('header.nav'); if (!e || e === document.body) return null; const r = e.getBoundingClientRect(), hb = h.getBoundingClientRect().bottom; return { t: e.textContent.trim().slice(0, 30), ok: h.contains(e) || r.top >= hb - 1 || e.classList.contains('skip'), vis: r.bottom > 0 && r.top < innerHeight }; });
      if (f && (!f.ok || !f.vis)) hidden.push(f.t);
    }
    ok(!hidden.length, `${tag}: keyboard focus always in view, never under the header ${JSON.stringify(hidden)}`);
    const v = await axe(page);
    ok(!v.length, `${tag}: axe-core WCAG 2.2 AA, zero violations ${JSON.stringify(v)}`);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.waitForTimeout(200);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(sw <= 0, `${tag}@320: no horizontal scroll (${sw} px)`);
    if (SHOTS) await page.screenshot({ path: `${OUT}after-scan-kiwi-${lang}-320.png`, fullPage: true, animations: 'disabled' });
    /* the download button is a plain link to the latest release page on GitHub (no APK hash or file name is hard-coded) */
    ok(await page.locator('#download a.btn-primary[data-github][href$="/ScanKiwi-2.0.3.apk"]').getAttribute('href') === SK_APK, `${tag}: download button points to ${SK_APK}`);
    await ctx.close();
  }
  /* the Scan Kiwi cards on the phone pages (moved from the old home's #phone section) and the downloads pages: axe-core on the card, the direct APK link */
  for (const [url, sel, apks] of [['/phone/', '#scan-kiwi', 1], ['/ar/phone/', '#scan-kiwi', 1], ['/downloads/', '#scan-kiwi', 0], ['/ar/downloads/', '#scan-kiwi', 0]]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const C = await page.evaluate(sel => ({ apk: [...document.querySelectorAll(sel + ' a[href$="/ScanKiwi-2.0.3.apk"]:is(.get, .btn-primary)')].map(a => a.getAttribute('href')), card: !!document.querySelector(sel) }), sel);
    ok(C.card && C.apk.length === apks && C.apk.every(h => h === SK_APK), `${url}: Scan Kiwi card (${sel}), ${apks} direct APK link ${JSON.stringify(C)}`);
    const v = await axe(page, sel);
    ok(!v.length, `${url}: axe-core WCAG 2.2 AA on ${sel} ${JSON.stringify(v)}`);
    await ctx.close();
  }
  /* data, sitemap and llms.txt */
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.find(a => a.id === 'scan-kiwi');
  ok(app && app.store === null && app.winget === null && /Android/.test(app.tagline.en) && /أندرويد/.test(app.tagline.ar), `apps.json: scan-kiwi with store and winget null and a tagline that says Android`);
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const u of ['https://fastkiwi.app/scan-kiwi/', 'https://fastkiwi.app/ar/scan-kiwi/']) {
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${u}</loc>`)) || '';
    ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(entry) && entry.includes('hreflang="en" href="https://fastkiwi.app/scan-kiwi/"') && entry.includes('hreflang="ar" href="https://fastkiwi.app/ar/scan-kiwi/"') && entry.includes('hreflang="x-default" href="https://fastkiwi.app/scan-kiwi/"'), `sitemap: ${u} with lastmod and hreflang`);
  }
  ok(/\[Scan Kiwi\]\(https:\/\/fastkiwi\.app\/scan-kiwi\/\)/.test(fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8')), 'llms.txt: Scan Kiwi entry');
}

/* ---------- 13b. Remember Me for Android (open source; brain D-079, updates from GitHub D-081) ----------
   Separate from Remember Me for Windows (proprietary, /Remember-Me/). The download is the labelled GitHub button to
   the latest release (the APK name changes each version); the honest claims below are required, the old
   "no internet permission" claim is not allowed (the app checks GitHub for updates since 1.0.5). */
{
  const RMA_LATEST = 'https://github.com/sarmadiq9090-coder/remember-me-android/releases/download/v1.0.7/RememberMe-1.0.7.apk'; /* direct APK (owner, 2026-11-18) */
  const CLAIMS = {
    en: ['Android 8.0 or later', 'not on Google Play', 'only to check for and download updates from GitHub', 'Apache-2.0', 'Remember Me for Windows is a separate app', 'allow installs'],
    ar: ['أندرويد 8.0', 'ليس على Google Play', 'فقط للتحقق من التحديثات وتنزيلها من', 'Apache-2.0', 'ذكرني لويندوز تطبيق منفصل', 'السماح بالتثبيت']
  };
  const BANNED = /no internet permission|never connects to the internet|لا يملك إذن الإنترنت|Android 7\.0|أندرويد 7\.0|Google Play[^.]*(available|متوفر)/i;
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  for (const [lang, url, other] of [['en', '/remember-me-android/', '/ar/remember-me-android/'], ['ar', '/ar/remember-me-android/', '/remember-me-android/']]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx); await blockGithubNav(ctx);
    const page = await ctx.newPage(), tag = `remember-me-android ${lang}`;
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await page.evaluate(() => ({
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l => l.hreflang + ' ' + l.href).sort(),
      lang: [...document.querySelectorAll('a.lang')].map(a => new URL(a.href).pathname),
      dlButtons: [...document.querySelectorAll('.cta a.btn-primary')].map(a => [a.href, a.hasAttribute('data-github'), a.textContent.replace(/\s+/g, ' ').trim()]),
      apk: document.querySelectorAll('a[data-apk], a[data-dl]').length,
      windows: [...document.querySelectorAll('a[href*="Remember-Me/"]')].map(a => new URL(a.href).pathname),
      text: document.body.innerText.replace(/\s+/g, ' '),
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      verify: document.getElementById('verify')?.textContent || ''
    }));
    ok(S.canonical === 'https://fastkiwi.app' + url, `${tag}: canonical ${S.canonical}`);
    ok(JSON.stringify(S.hreflang) === JSON.stringify(['ar https://fastkiwi.app/ar/remember-me-android/', 'en https://fastkiwi.app/remember-me-android/', 'x-default https://fastkiwi.app/remember-me-android/']), `${tag}: hreflang ${S.hreflang}`);
    ok(S.lang.length === 1 && S.lang.every(x => x === other), `${tag}: language switches go to ${other} (${S.lang})`);
    ok(S.dlButtons.length === 2 && S.dlButtons.every(([h, gh, t]) => h === RMA_LATEST && gh && /GitHub/.test(t) && /APK/.test(t)), `${tag}: two download buttons, labelled GitHub buttons to the latest release ${JSON.stringify(S.dlButtons)}`);
    ok(S.apk === 0, `${tag}: no data-apk or data-dl links (the APK name changes with each release)`);
    ok(S.windows.length >= 2 && S.windows.every(p => p === (lang === 'en' ? '/Remember-Me/' : '/Remember-Me/ar/')), `${tag}: links to the Windows app's own page (${S.windows})`);
    for (const c of CLAIMS[lang]) ok(S.text.includes(c), `${tag}: says "${c}"`);
    ok(!BANNED.test(S.text), `${tag}: no unallowed claim (${S.text.match(BANNED)})`);
    ok(/Android 8\.0/.test(S.ld.operatingSystem) && S.ld.downloadUrl === RMA_LATEST && /apache\.org\/licenses\/LICENSE-2\.0/.test(S.ld.license) && !/™/.test(S.ld.name + S.ld.alternateName), `${tag}: JSON-LD (Android 8.0, latest release, Apache-2.0)`);
    ok(S.verify.includes('8d3b91dcacced148d11a51fb1333a509581ed2ce04ff362f2882c7cda6ae6e26') && S.verify.includes('SHA256SUMS.txt'), `${tag}: #verify with the signing certificate and SHA256SUMS.txt`);
    const small = await page.evaluate(() => [...document.querySelectorAll('.btn, .nav a, summary, .sublinks a, footer a, .skip')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 30), Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 24 || h < 24));
    ok(!small.length, `${tag}: targets at least 24×24 px ${JSON.stringify(small)}`);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    ok(!v.length, `${tag}: axe-core WCAG 2.2 AA, zero violations ${JSON.stringify(v)}`);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.waitForTimeout(200);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(sw <= 0, `${tag}@320: no horizontal scroll (${sw} px)`);
    if (SHOTS) await page.screenshot({ path: `${OUT}after-remember-me-android-${lang}-320.png`, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.find(a => a.id === 'remember-me-android');
  ok(app && app.status === 'released' && app.store === null && app.winget === null && /Android/.test(app.tagline.en) && /أندرويد/.test(app.tagline.ar), 'apps.json: remember-me-android released, store and winget null, a tagline that says Android');
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const u of ['https://fastkiwi.app/remember-me-android/', 'https://fastkiwi.app/ar/remember-me-android/']) {
    const entry = sm.split('<url>').find(e => e.includes(`<loc>${u}</loc>`)) || '';
    ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(entry) && entry.includes('hreflang="en" href="https://fastkiwi.app/remember-me-android/"') && entry.includes('hreflang="ar" href="https://fastkiwi.app/ar/remember-me-android/"'), `sitemap: ${u} with lastmod and hreflang`);
  }
  ok(/\[Remember Me for Android\]\(https:\/\/fastkiwi\.app\/remember-me-android\/\)/.test(fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8')), 'llms.txt: Remember Me for Android entry');
}

/* ---------- 13c. DeskBuddy (Windows desktop pets, proprietary and free; one portable .exe, no Store or winget) ----------
   Its detail pages: one direct download of the latest DeskBuddy.exe (no data-dl: site.js has no DeskBuddy entry), the
   checksum file, the offline claim, JSON-LD; and its apps.json, sitemap and llms.txt entries. */
{
  const DB_EXE = GH + 'desk-buddy/releases/latest/download/DeskBuddy.exe';
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  await offline(ctx);
  const page = await ctx.newPage();
  for (const [lang, url] of [['en', '/apps/desk-buddy/'], ['ar', '/ar/apps/desk-buddy/']]) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const D = await page.evaluate(() => ({ exe: [...document.querySelectorAll('a[href$="/DeskBuddy.exe"]')].map(a => a.href), sha: [...document.querySelectorAll('a[href$="/DeskBuddy.exe.sha256"]')].length,
      dl: document.querySelectorAll('a[data-dl]').length, text: document.body.innerText.replace(/\s+/g, ' '), verify: !!document.getElementById('verify'),
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent) }));
    const tag = `desk-buddy ${lang}`;
    ok(D.exe.length === 1 && D.exe[0] === DB_EXE && D.dl === 0, `${tag}: one direct download of the latest DeskBuddy.exe, no data-dl ${JSON.stringify(D.exe)}`);
    ok(D.sha === 1 && D.verify, `${tag}: #verify with the DeskBuddy.exe.sha256 link`);
    ok((lang === 'en' ? /no network connections at all/ : /لا يتصل بالشبكة أبداً/).test(D.text) && /SmartScreen/.test(D.text) && /68/.test(D.text) && !/open source|مفتوح المصدر/i.test(D.text), `${tag}: offline claim, SmartScreen note, file size, no open-source wording`);
    ok(D.ld.name === 'DeskBuddy' && D.ld.downloadUrl === DB_EXE && D.ld.softwareVersion === '1.0.0' && D.ld.url === 'https://fastkiwi.app' + url, `${tag}: JSON-LD`);
  }
  await ctx.close();
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'apps.json'), 'utf8')).apps.find(a => a.id === 'desk-buddy');
  ok(app && app.status === 'released' && app.store === null && app.winget === null && app.icon === 'img/desk-buddy.png', 'apps.json: desk-buddy released, store and winget null');
  ok(/\[DeskBuddy\]\(https:\/\/fastkiwi\.app\/apps\/desk-buddy\/\)/.test(fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8')), 'llms.txt: DeskBuddy entry');
}

/* ---------- 14. shared Arabic number dictionary (data/): valid against its schema, served as JSON, not in the sitemap ---------- */
{
  const rd = f => fs.readFileSync(path.join(ROOT, 'data', f), 'utf8');
  const dict = JSON.parse(rd('arabic-numbers.json')), schema = JSON.parse(rd('arabic-numbers.schema.json'));
  const errs = validate(schema, dict);
  ok(!errs.length, `data/arabic-numbers.json: valid against data/arabic-numbers.schema.json ${errs.slice(0, 5)}`);
  /* the validator itself catches what matters (so a green check means something) */
  const broken = [d => { delete d.words.scales.thousand.dual; }, d => { d.digitDisplay.default = 'arabic-indic'; }, d => { d.words.tens['20'] = ''; },
    d => { d.extra = 1; }, d => { d.digits.toLatin.persian['۹'] = '٩'; }, d => { d.version = '1.0'; }, d => { d.words.hundreds.forms['مئة'].words = {}; }];
  broken.forEach((f, i) => { const d = structuredClone(dict); f(d); ok(validate(schema, d).length > 0, `json-schema validator: broken copy ${i} rejected`); });
  ok(dict.digitDisplay.default === 'latin' && JSON.stringify(dict.digitDisplay.options) === '["latin","arabic-indic"]', 'dictionary: digit rule 123 by default, ١٢٣ as an option');
  const w = dict.words;
  ok(w.hundreds.forms['مائة'].words['200'] === 'مائتان' && w.hundreds.forms['مئة'].words['100'] === 'مئة' && w.scales.thousand.dual === 'ألفان' && w.teens.m['11'] === 'أحد عشر' && dict.conjunction.word === 'و', 'dictionary: finance words (مائتان، مئة، ألفان، أحد عشر، و)');
  ok(['G14', 'G16', 'G18'].every(id => dict.examples.some(e => e.id === id)), 'dictionary: examples include مائتان ريال, ألفان ريال, أحد عشر ألف ريال');
  ok(/^[0-9a-f]{40}$/.test(dict.source.commit) && dict.source.generator === 'scripts/export-dictionary.mjs', 'dictionary: generated from an InstaWords commit');
  for (const [f, type] of [['arabic-numbers.json', 'application/json'], ['arabic-numbers.schema.json', 'application/json'], ['README.md', null]]) {
    const r = await fetch(`${BASE}/data/${f}`), body = await r.text();
    ok(r.status === 200 && body === rd(f) && (!type || r.headers.get('content-type') === type), `served: /data/${f} (${r.status} ${r.headers.get('content-type')})`);
  }
  /* GitHub Pages serves data/ as-is: .nojekyll is there and nothing hides the folder */
  ok(fs.existsSync(path.join(ROOT, '.nojekyll')) && !fs.existsSync(path.join(ROOT, '_config.yml')), 'served: .nojekyll and no Jekyll config, so data/ is published');
  ok(!/^Disallow:\s*\/data\b/m.test(fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8')), 'robots.txt does not block /data/');
  ok(!fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').includes('/data/'), 'sitemap: data/ is not listed');
}

/* ---------- 15. game requests (games/requests/, ar/games/requests/): our own form posts once to the FastKiwi Google Form (mocked here, Google is never
   contacted), the list renders data/game-requests.json as text only (mocked with a hostile fixture): the copy published on the site repository's
   game-data branch (raw.githubusercontent.com, mocked; no cookies, no referrer) first, the same-origin copy when that fails; nothing else
   third-party loads with the page ---------- */
{
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  const LIVE = 'https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/data/game-requests.json';
  const liveJson = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
  const FIXTURE = { updated: '2026-11-27', requests: [
    { name: 'Hades II <script>window.__pwned=1</script>', count: 3, latest: '2026-11-27', notes: ['<img src=x onerror="window.__pwned=1"> Steam', 'https://evil.example/ not a link'] },
    { name: 'لعبة عربية', count: 1, latest: '2026-11-20', notes: [] }] };
  const sdata = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'game-requests.json'), 'utf8'));
  ok(Array.isArray(sdata.requests) && 'updated' in sdata, 'game requests: data/game-requests.json has {updated, requests[]}');
  for (const [lang, url] of [['en', '/games/requests/'], ['ar', '/ar/games/requests/']]) for (const w of [1366, 390]) {
    const tag = `requests ${lang}@${w}`, T = lang === 'en'
      ? { thanks: /Got your request\. A game shows in the list once at least two people ask for it/, need: /Please write the game’s name/, nameOnly: /only the game’s name/, three: '3 people asked for it', empty: /No requests yet/, priv: /Don’t write your e-mail or any personal information/ }
      : { thanks: /وصل طلبك\. تظهر اللعبة في القائمة حين يطلبها شخصان على الأقل/, need: /اكتب اسم اللعبة/, nameOnly: /اكتب اسم اللعبة فقط/, three: 'طلبه 3 أشخاص', empty: /لا توجد طلبات بعد/, priv: /لا تكتب بريدك أو أي معلومات شخصية/ };
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    let data = FIXTURE; const gReq = [], off = [], liveReq = [];
    await ctx.route('**/data/game-requests.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ updated: null, requests: [] }) }));
    await ctx.route(LIVE, r => { liveReq.push(r.request()); r.fulfill(liveJson(JSON.stringify(data))); }); // registered last: wins over the glob above
    await ctx.route(FORM, r => { gReq.push(r.request()); r.fulfill({ status: 200, contentType: 'text/html', body: '' }); }); // never reaches Google
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/') && r.url() !== LIVE) off.push(r.url()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    ok(off.length === 0 && gReq.length === 0, `${tag}: nothing third-party is requested while the page loads, except the published list (${off})`);
    const lh = liveReq.length ? await liveReq[0].allHeaders() : null;
    ok(liveReq.length === 1 && liveReq[0].method() === 'GET' && !lh.referer && !lh.cookie, `${tag}: the list is read once from the game-data branch, without a referrer or cookies (${liveReq.length})`);
    const L = await page.evaluate(() => ({
      items: [...document.querySelectorAll('#rq-list > li')].map(li => ({ name: li.querySelector('h3').textContent, meta: li.querySelector('.rq-meta').textContent, notes: [...li.querySelectorAll('.rq-notes li')].map(n => n.textContent), tape: !!li.querySelector('.tape') })),
      injected: document.querySelectorAll('#rq-list script, #rq-list img, #rq-list a, #rq-list [onerror]').length, pwned: window.__pwned,
      links: [...document.querySelectorAll('a[href]')].map(a => new URL(a.href).origin), maxName: document.getElementById('rq-name').maxLength, maxNote: document.getElementById('rq-note').maxLength,
      req: document.getElementById('rq-name').required, hp: !!document.querySelector('.rq-hp input[name=website][tabindex="-1"]'), emptyShown: !document.getElementById('rq-empty').hidden,
      scroll: document.documentElement.scrollWidth <= innerWidth }));
    ok(L.items.length === 2 && L.items[0].name === FIXTURE.requests[0].name && L.items[0].notes[0].includes('<img src=x onerror=') && L.items[0].notes[1].startsWith('https://evil.example/') && L.items.every(i => i.tape), `${tag}: the list shows each request as plain text on a taped card, most asked first ${JSON.stringify(L.items.map(i => i.name))}`);
    ok(L.items[0].meta.startsWith(T.three) && /2026/.test(L.items[0].meta), `${tag}: count and latest date (${L.items[0].meta})`);
    ok(L.injected === 0 && L.pwned === undefined, `${tag}: a request with HTML or a link in it renders as text only (no script, image, link or handler)`);
    ok(L.links.every(o => o === BASE) && !L.emptyShown && L.scroll, `${tag}: the page links nowhere off-site, no empty note, no sideways scroll`);
    ok(L.maxName === 80 && L.maxNote === 300 && L.req && L.hp, `${tag}: name required, 80 / 300 character limits, hidden honeypot field`);
    /* empty name is blocked, no request */
    await page.click('#rq-form button[type=submit]');
    const v = await page.evaluate(() => ({ msg: document.getElementById('rq-msg').textContent, bad: document.getElementById('rq-name').getAttribute('aria-invalid'), focus: document.activeElement.id }));
    ok(gReq.length === 0 && T.need.test(v.msg) && v.bad === 'true' && v.focus === 'rq-name', `${tag}: an empty name is refused, with a message and focus on the field (${v.msg})`);
    await page.fill('#rq-name', '   '); await page.click('#rq-form button[type=submit]');
    ok(gReq.length === 0, `${tag}: a blank name is refused`);
    /* honeypot: looks sent, sends nothing */
    await page.evaluate(() => { document.querySelector('input[name=website]').value = 'http://spam.example'; });
    await page.fill('#rq-name', 'Bot Game'); await page.click('#rq-form button[type=submit]');
    ok(gReq.length === 0 && T.thanks.test(await page.textContent('#rq-msg')), `${tag}: a filled honeypot sends nothing`);
    await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: 'networkidle' });
    ok(await page.evaluate(() => !document.querySelector('#rq-form button').disabled), `${tag}: a honeypot hit does not lock a real visitor out after reload`);
    /* a real submit: exactly one POST to the Google Form, urlencoded, then thanks + 60 s lock */
    await page.evaluate(() => { const n = document.getElementById('rq-name'); n.value = 'x'.repeat(200); document.getElementById('rq-note').value = 'n'.repeat(500); });
    await page.click('#rq-form button[type=submit]'); await page.waitForTimeout(300);
    const q = gReq[0], body = q ? new URLSearchParams(q.postData() || '') : null;
    ok(gReq.length === 1 && q.method() === 'POST' && /^application\/x-www-form-urlencoded/.test(q.headers()['content-type'] || ''), `${tag}: exactly one urlencoded POST to the Google Form endpoint (${gReq.length})`);
    ok(body && body.get('entry.1768988093').length === 80 && body.get('entry.731059280').length === 300 && [...body.keys()].length === 2, `${tag}: only the two form fields, trimmed to 80 and 300 characters`);
    ok(await page.evaluate(() => { const h = document.getElementById('rq-note-priv'); return !!h && document.getElementById('rq-note').getAttribute('aria-describedby').split(' ').includes('rq-note-priv') ? h.textContent : ''; }).then(t => T.priv.test(t)), `${tag}: the note says not to write an e-mail or personal details, and the field points to it`);
    const a = await page.evaluate(() => ({ msg: document.getElementById('rq-msg').textContent, dis: document.querySelector('#rq-form button').disabled, val: document.getElementById('rq-name').value, nav: location.pathname }));
    ok(T.thanks.test(a.msg) && a.dis && a.val === '' && a.nav === url, `${tag}: thank-you note, button locked, form cleared, no page navigation (${a.msg})`);
    await page.evaluate(() => { document.getElementById('rq-name').value = 'Second'; document.getElementById('rq-form').requestSubmit(); }); await page.waitForTimeout(200);
    ok(gReq.length === 1, `${tag}: a second send within 60 seconds is blocked`);
    if (w === 1366) {
      await page.reload({ waitUntil: 'networkidle' });
      ok(await page.evaluate(() => document.querySelector('#rq-form button').disabled) && off.every(u => u === FORM), `${tag}: the 60 second lock survives a reload (the only third-party request so far is the one form POST)`);
      await page.evaluate(() => localStorage.setItem('fk-rq-last', String(Date.now() - 61000))); await page.reload({ waitUntil: 'networkidle' });
      ok(await page.evaluate(() => !document.querySelector('#rq-form button').disabled), `${tag}: the lock is gone after 60 seconds`);
    }
    /* privacy: contact details in the note never leave the page; a name with one is refused */
    await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
    await page.fill('#rq-name', 'me@mail.com'); await page.click('#rq-form button[type=submit]');
    ok(gReq.length === 1 && T.nameOnly.test(await page.textContent('#rq-msg')), `${tag}: a name with an e-mail is refused, nothing sent`);
    await page.fill('#rq-name', 'Hollow Knight');
    await page.fill('#rq-note', 'Steam. mail me at ali.k@example.com or +964 770 123 4567, @ali_gamer, https://t.me/x www.site.com site.io (0770) 123-4567 — build 2 please');
    await page.click('#rq-form button[type=submit]'); await page.waitForTimeout(300);
    const pb = gReq[1] ? new URLSearchParams(gReq[1].postData() || '') : null, pn = pb ? pb.get('entry.731059280') : '';
    ok(gReq.length === 2 && pb.get('entry.1768988093') === 'Hollow Knight' && pn.startsWith('Steam. mail me at') && pn.endsWith('build 2 please') && !/@|https?:|www\.|\.(com|io)\b|(?:\d[\s().\/-]*){7}/.test(pn), `${tag}: the note is sent without e-mail, phone numbers, @handles or links (${pn})`);
    ok(errs.length === 0, `${tag}: no script errors (${errs})`);
    if (SHOTS) { await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' }); await page.screenshot({ path: `${OUT}requests-${lang}-${w}.png`, fullPage: true, animations: 'disabled' }); }
    /* empty list */
    data = { updated: null, requests: [] }; await page.reload({ waitUntil: 'networkidle' });
    ok(await page.evaluate(() => document.querySelectorAll('#rq-list > li').length === 0 && !document.getElementById('rq-empty').hidden), `${tag}: empty state when there are no requests`);
    ok(T.empty.test(await page.textContent('#rq-empty')), `${tag}: empty state text`);
    await ctx.close();
  }
  /* the published copy fails (network, HTTP error, a web page, not a requests list): the same-origin copy is shown; both fail: a short message */
  { const SITE = { updated: '2026-11-01', requests: [{ name: 'From the site copy', count: 2, latest: '2026-11-01', notes: [] }] };
    const ctx = await browser.newContext(); await offline(ctx);
    let live = null, site = JSON.stringify(SITE);
    await ctx.route('**/data/game-requests.json', r => site === null ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: site }));
    await ctx.route(LIVE, r => live === null ? r.abort() : r.fulfill(live));
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    const names = () => page.evaluate(() => [...document.querySelectorAll('#rq-list > li h3')].map(h => h.textContent));
    for (const [why, answer] of [['no connection', null], ['HTTP 404', { status: 404, headers: { 'access-control-allow-origin': '*' }, body: '404: Not Found' }],
      ['a web page', liveJson('<!doctype html><title>x</title>')], ['not a requests list', liveJson('{"requests":"x"}')]]) { // (a missing CORS header cannot be mocked: Playwright's fulfilled answers skip that check)
      live = answer; await page.goto(BASE + '/games/requests/', { waitUntil: 'networkidle' });
      const n = await names();
      ok(n.length === 1 && n[0] === 'From the site copy', `requests: published list fails (${why}): the same-origin copy is shown (${JSON.stringify(n)})`);
    }
    live = liveJson(JSON.stringify(FIXTURE)); await page.goto(BASE + '/games/requests/', { waitUntil: 'networkidle' });
    ok((await names()).length === 2, 'requests: the published list wins over the same-origin copy when it answers');
    live = null; site = null; await page.goto(BASE + '/games/requests/', { waitUntil: 'networkidle' });
    ok(await page.evaluate(() => document.querySelectorAll('#rq-list > li').length === 0 && !document.getElementById('rq-empty').hidden && /Could not load the list/.test(document.getElementById('rq-empty').textContent)), 'requests: both copies fail: "Could not load the list right now."');
    ok(errs.length === 0, `requests fallback: no script errors (${errs})`);
    await ctx.close(); }
  /* the games pages open the requests page, never a mailto */
  for (const [url, to] of [['/games/', '/games/requests/'], ['/ar/games/', '/ar/games/requests/']]) {
    const ctx = await browser.newContext(); await offline(ctx); const page = await ctx.newPage();
    await page.goto(BASE + url, { waitUntil: 'load' });
    const h = await page.evaluate(() => ({ next: new URL(document.querySelector('.gnext, .request a.get').href).pathname, req: new URL(document.querySelector('.request a.get').href).pathname, mail: document.querySelectorAll('a[href^="mailto:"]').length }));
    ok(h.next === to && h.req === to && h.mail === 0, `${url}: "next game" card and suggest button open ${to}, no mailto (${JSON.stringify(h)})`);
    await ctx.close();
  }
  /* the shipped data file loads without a mock (the published copy unreachable here) and the page stays quiet */
  { const ctx = await browser.newContext(); await offline(ctx); await ctx.route(LIVE, r => r.abort()); const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/games/requests/', { waitUntil: 'networkidle' });
    ok(errs.filter(e => !/ERR_FAILED/.test(e)).length === 0, `requests: the real data file loads without errors (${errs})`);
    await ctx.close(); }
}

/* ---------- 15b. the rating page (games/rate/, ar/games/rate/), opened by Arrabha Library with ?id=<catalog id>&v=<version>: one POST to the same
   Google Form (mocked), game-name field `@rate|id|version|stars|reason`, no note, no free text; a bad or unknown link shows no form ---------- */
{
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  const G = CATALOG[0], V = '1.0.2';
  for (const [lang, url] of [['en', '/games/rate/'], ['ar', '/ar/games/rate/']]) for (const w of [1366, 390]) {
    const tag = `rate ${lang}@${w}`, T = lang === 'en'
      ? { thanks: /Thank you! Your rating arrived/, need: /choose the stars and a reason/, anon: /anonymous and approximate/ }
      : { thanks: /شكراً! وصل تقييمك/, need: /اختر عدد النجوم والسبب/, anon: /التقييمات مجهولة وتقريبية/ };
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const gReq = [], off = [];
    await ctx.route(FORM, r => { gReq.push(r.request()); r.fulfill({ status: 200, contentType: 'text/html', body: '' }); });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/')) off.push(r.url()); });
    const state = () => page.evaluate(() => ({ form: !document.getElementById('rt-form').hidden, bad: !document.getElementById('rt-bad').hidden,
      name: document.getElementById('rt-name').textContent, ver: document.getElementById('rt-ver').textContent, robots: document.querySelector('meta[name=robots]')?.content,
      lang: document.querySelector('header.nav a.lang').getAttribute('href'), priv: document.querySelector('.rt-form .rq-privacy').textContent,
      text: document.querySelectorAll('#rt-form textarea, #rt-form input[type=text]:not([name=website])').length,
      stars: [...document.querySelectorAll('input[name=stars]')].map(i => i.value).join(''), reasons: [...document.querySelectorAll('input[name=reason]')].map(i => i.value).join(','),
      reasonText: [...document.querySelectorAll('.rt-reasons label')].map(l => l.textContent.trim()), scroll: document.documentElement.scrollWidth <= innerWidth }));
    for (const bad of ['', '?id=' + G.id, '?v=1', '?id=no-such-game&v=1', '?id=%3Cscript%3E&v=1', `?id=${G.id}&v=${'9'.repeat(40)}`, `?id=${G.id}&v=1|5|great`]) {
      await page.goto(BASE + url + bad, { waitUntil: 'networkidle' });
      const S = await state();
      ok(S.bad && !S.form && S.robots === 'noindex', `${tag}: "${bad}" shows the open-it-from-the-app note and no form (noindex page)`);
    }
    await page.goto(BASE + url + `?id=${G.id}&v=${V}`, { waitUntil: 'networkidle' });
    const S = await state();
    ok(S.form && !S.bad && S.name === (lang === 'ar' ? G.name_ar : G.name_en) && S.ver === V, `${tag}: the game and version from the catalog are shown (${S.name} ${S.ver})`);
    ok(S.lang.endsWith(`?id=${G.id}&v=${V}`), `${tag}: the language switch keeps the game and version (${S.lang})`);
    ok(S.text === 0 && S.stars === '12345' && S.reasons === 'great,errors,font,clipped,english,update', `${tag}: five stars, the six fixed reasons, no text box`);
    if (lang === 'ar') ok(JSON.stringify(S.reasonText) === JSON.stringify(['ممتازة', 'أخطاء في الترجمة', 'الخط غير واضح', 'نص مقطوع أو خارج مكانه', 'كلمات بقيت بالإنجليزية', 'لا تعمل بعد تحديث اللعبة']), `${tag}: the reasons in the owner's words ${JSON.stringify(S.reasonText)}`);
    ok(T.anon.test(S.priv) && S.scroll, `${tag}: says ratings are anonymous and approximate; no sideways scroll`);
    ok(off.length === 0 && gReq.length === 0, `${tag}: nothing third-party while the page loads (${off})`);
    if (w === 1366) {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
      ok(!v.length, `${tag}: axe-core WCAG 2.2 AA on the form, zero violations ${JSON.stringify(v)}`);
    }
    await page.click('#rt-form button[type=submit]');
    ok(gReq.length === 0 && T.need.test(await page.textContent('#rt-msg')), `${tag}: nothing is sent before stars and a reason are chosen`);
    await page.check('input[name=stars][value="4"]');
    await page.click('#rt-form button[type=submit]');
    ok(gReq.length === 0, `${tag}: stars without a reason are not sent`);
    await page.evaluate(() => { document.querySelector('input[name=website]').value = 'x'; });
    await page.check('input[name=reason][value=font]'); await page.click('#rt-form button[type=submit]');
    ok(gReq.length === 0 && T.thanks.test(await page.textContent('#rt-msg')), `${tag}: a filled honeypot sends nothing`);
    await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
    await page.check('input[name=stars][value="4"]'); await page.check('input[name=reason][value=font]');
    await page.click('#rt-form button[type=submit]'); await page.waitForTimeout(300);
    const q = gReq[0], body = q ? new URLSearchParams(q.postData() || '') : null;
    ok(gReq.length === 1 && q.method() === 'POST' && body.get('entry.1768988093') === `@rate|${G.id}|${V}|4|font` && [...body.keys()].length === 1, `${tag}: exactly one POST with only the machine value @rate|id|version|stars|reason (${body && [...body.entries()]})`);
    ok(T.thanks.test(await page.textContent('#rt-msg')) && await page.evaluate(() => document.querySelector('#rt-form button').disabled), `${tag}: thank-you note and the button locked`);
    await page.evaluate(() => { document.querySelector('input[name=stars][value="5"]').checked = true; document.querySelector('input[name=reason][value=great]').checked = true; document.getElementById('rt-form').requestSubmit(); }); await page.waitForTimeout(200);
    ok(gReq.length === 1, `${tag}: a second send within 60 seconds is blocked`);
    ok(errs.length === 0, `${tag}: no script errors (${errs})`);
    if (SHOTS) { await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' }); await page.screenshot({ path: `${OUT}rate-${lang}-${w}.png`, fullPage: true, animations: 'disabled' }); }
    await ctx.close();
  }
  ok(!fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').includes('/games/rate/'), 'sitemap: the rating page is not listed');
  const rdata = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ratings.json'), 'utf8'));
  ok(rdata && typeof rdata.games === 'object' && Array.isArray(rdata.reasons) && 'updated' in rdata && rdata.min_count === 3 && Object.keys(rdata.games).every(id => CATALOG_IDS.has(id)), 'ratings: data/ratings.json has {updated, min_count: 3, reasons[], games{}} with catalog ids only');
}

/* ---------- 15c. «report a wrong line» (games/report-line/, ar/games/report-line/), opened by Arrabha Library with ?id=&v=&l=<line id>&r=<reason>:
   the reason preselected, one POST to the same Google Form (mocked), game-name field `@line|id|version|line id|reason`, no note, never the
   line's text; a bad or unknown link shows no form ---------- */
{
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  const G = CATALOG[0], V = '1.0.2', L = '0123456789ab';
  for (const [lang, url] of [['en', '/games/report-line/'], ['ar', '/ar/games/report-line/']]) for (const w of [1366, 390]) {
    const tag = `report-line ${lang}@${w}`, T = lang === 'en'
      ? { thanks: /Thank you! Your report arrived/, need: /choose what is wrong/, anon: /The line’s text stays on your PC and is never sent/ }
      : { thanks: /شكراً! وصل بلاغك/, need: /اختر سبب المشكلة/, anon: /نص السطر يبقى على جهازك ولا يُرسل/ };
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const gReq = [], off = [];
    await ctx.route(FORM, r => { gReq.push(r.request()); r.fulfill({ status: 200, contentType: 'text/html', body: '' }); });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/')) off.push(r.url()); });
    const state = () => page.evaluate(() => ({ form: !document.getElementById('rl-form').hidden, bad: !document.getElementById('rl-bad').hidden,
      name: document.getElementById('rl-name').textContent, ver: document.getElementById('rl-ver').textContent, line: document.getElementById('rl-line').textContent,
      robots: document.querySelector('meta[name=robots]')?.content, lang: document.querySelector('header.nav a.lang').getAttribute('href'),
      priv: document.querySelector('.rl-form .rq-privacy').textContent, checked: document.querySelector('input[name=reason]:checked')?.value || '',
      text: document.querySelectorAll('#rl-form textarea, #rl-form input[type=text]:not([name=website])').length,
      reasons: [...document.querySelectorAll('input[name=reason]')].map(i => i.value).join(','),
      reasonText: [...document.querySelectorAll('.rt-reasons label')].map(l => l.textContent.trim()), scroll: document.documentElement.scrollWidth <= innerWidth }));
    const ok0 = `?id=${G.id}&v=${V}&l=${L}`;
    for (const bad of ['', '?id=' + G.id, `?id=${G.id}&v=${V}`, `${ok0}`, `${ok0}&r=great`, `${ok0.replace(L, L.toUpperCase())}&r=wrong`, `${ok0}0&r=wrong`,
      `?id=${G.id}&v=${V}&l=..%2F..%2Fetc&r=wrong`, `?id=no-such-game&v=1&l=${L}&r=wrong`, `?id=%3Cscript%3E&v=1&l=${L}&r=wrong`, `?id=${G.id}&v=1|x&l=${L}&r=wrong`]) {
      await page.goto(BASE + url + bad, { waitUntil: 'networkidle' });
      const S = await state();
      ok(S.bad && !S.form && S.robots === 'noindex', `${tag}: "${bad}" shows the open-it-from-the-app note and no form (noindex page)`);
    }
    await page.goto(BASE + url + ok0 + '&r=english', { waitUntil: 'networkidle' });
    const S = await state();
    ok(S.form && !S.bad && S.name === (lang === 'ar' ? G.name_ar : G.name_en) && S.ver === V && S.line === L, `${tag}: the game, version and line number are shown (${S.name} ${S.ver} ${S.line})`);
    ok(S.checked === 'english', `${tag}: the reason chosen in the library is preselected (${S.checked})`);
    ok(S.lang.endsWith(`${ok0}&r=english`), `${tag}: the language switch keeps the game, version, line and reason (${S.lang})`);
    ok(S.text === 0 && S.reasons === 'wrong,english,clipped,broken,names,spelling', `${tag}: the six fixed reasons, no text box`);
    if (lang === 'ar') ok(JSON.stringify(S.reasonText) === JSON.stringify(['ترجمة خاطئة', 'كلمة بقيت بالإنجليزية', 'نص مقطوع أو خارج مكانه', 'حروف مقلوبة أو متقطعة', 'اسم أو مصطلح غير موحّد', 'خطأ إملائي']), `${tag}: the reasons in the owner's words ${JSON.stringify(S.reasonText)}`);
    ok(T.anon.test(S.priv) && S.scroll, `${tag}: says the line's text is never sent; no sideways scroll`);
    ok(off.length === 0 && gReq.length === 0, `${tag}: nothing third-party while the page loads (${off})`);
    if (w === 1366) {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
      ok(!v.length, `${tag}: axe-core WCAG 2.2 AA on the form, zero violations ${JSON.stringify(v)}`);
    }
    await page.evaluate(() => { document.querySelectorAll('input[name=reason]').forEach(i => { i.checked = false; }); });
    await page.click('#rl-form button[type=submit]');
    ok(gReq.length === 0 && T.need.test(await page.textContent('#rl-msg')), `${tag}: nothing is sent without a reason`);
    await page.evaluate(() => { document.querySelector('input[name=website]').value = 'x'; });
    await page.check('input[name=reason][value=names]'); await page.click('#rl-form button[type=submit]');
    ok(gReq.length === 0 && T.thanks.test(await page.textContent('#rl-msg')), `${tag}: a filled honeypot sends nothing`);
    await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
    await page.check('input[name=reason][value=names]');
    await page.click('#rl-form button[type=submit]'); await page.waitForTimeout(300);
    const q = gReq[0], body = q ? new URLSearchParams(q.postData() || '') : null;
    ok(gReq.length === 1 && q.method() === 'POST' && body.get('entry.1768988093') === `@line|${G.id}|${V}|${L}|names` && [...body.keys()].length === 1, `${tag}: exactly one POST with only the machine value @line|id|version|line|reason (${body && [...body.entries()]})`);
    ok(T.thanks.test(await page.textContent('#rl-msg')) && await page.evaluate(() => document.querySelector('#rl-form button').disabled), `${tag}: thank-you note and the button locked`);
    await page.evaluate(() => { document.querySelector('input[name=reason][value=wrong]').checked = true; document.getElementById('rl-form').requestSubmit(); }); await page.waitForTimeout(200);
    ok(gReq.length === 1, `${tag}: a second send within 60 seconds is blocked`);
    ok(errs.length === 0, `${tag}: no script errors (${errs})`);
    if (SHOTS) { await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' }); await page.screenshot({ path: `${OUT}report-line-${lang}-${w}.png`, fullPage: true, animations: 'disabled' }); }
    await ctx.close();
  }
  /* a suggested correction (Arrabha Library 1.3.0) rides in the FRAGMENT: shown as text, editable, said to be public, removable;
     posted as the note cell @sg|1|<line>|<base>|<why>|<text> beside the byte-identical @line cell */
  const SGB = 'a1b2c3d4', enc = encodeURIComponent;
  const hostile = 'أرسل \u202eالرسالة\u0000 إلى <b>{0}</b> بعد \u0663 أيام <img src=x onerror="window.__pwned=1">';
  const cleaned = 'أرسل الرسالة إلى <b>{0}</b> بعد 3 أيام <img src=x onerror="window.__pwned=1">';
  for (const [lang, url] of [['en', '/games/report-line/'], ['ar', '/ar/games/report-line/']]) for (const w of [1366, 390]) {
    const tag = `report-line suggestion ${lang}@${w}`, T = lang === 'en'
      ? { pub: /Your suggested text will be public/, thanks: /report and your suggestion arrived/, contact: /No links, e-mail/, bad: /could not be read/ }
      : { pub: /نص اقتراحك يُنشر للعموم/, thanks: /وصل بلاغك واقتراحك/, contact: /لا تكتب روابط/, bad: /تعذّرت قراءته/ };
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    const gReq = [], off = [];
    await ctx.route(FORM, r => { gReq.push(r.request()); r.fulfill({ status: 200, contentType: 'text/html', body: '' }); });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/')) off.push(r.url()); });
    const q0 = `?id=${G.id}&v=${V}&l=${L}&r=wrong`, frag = `#sv=1&b=${SGB}&w=grammar&s=${enc(hostile)}`;
    await page.goto(BASE + url + q0 + frag, { waitUntil: 'networkidle' });
    const S = await page.evaluate(() => ({ ta: document.getElementById('rl-sg-text')?.value, why: document.getElementById('rl-sg-why')?.value, on: document.getElementById('rl-sg-on')?.checked,
      pub: document.getElementById('rl-sg-public')?.textContent || '', priv: !document.getElementById('rl-priv').hidden, privSg: !document.getElementById('rl-priv-sg').hidden,
      sent: document.querySelector('.rl-sends [data-v=text]')?.textContent, base: document.querySelector('.rl-sends [data-v=base]')?.textContent, note: document.querySelector('.rl-sends [data-v=note]')?.textContent,
      imgs: document.querySelectorAll('main img').length, b: document.querySelectorAll('.rl-form b').length, pwned: !!window.__pwned, lang: document.querySelector('header.nav a.lang').getAttribute('href'),
      boxes: document.querySelectorAll('#rl-form textarea').length, scroll: document.documentElement.scrollWidth <= innerWidth }));
    ok(S.ta === cleaned && S.why === 'grammar' && S.on, `${tag}: the text from the fragment, cleaned (controls and bidi overrides removed, digits folded), the reason picked (${JSON.stringify([S.ta, S.why])})`);
    ok(S.sent === cleaned && S.base === SGB && S.note === `@sg|1|${L}|${SGB}|grammar|${cleaned}`, `${tag}: "exactly what is sent" shows the text and the note cell (${S.note})`);
    ok(T.pub.test(S.pub) && !S.priv && S.privSg, `${tag}: says the suggestion becomes public; the privacy note names it`);
    ok(S.imgs === 0 && S.b === 0 && !S.pwned && S.boxes === 1, `${tag}: markup in the suggestion stays text (no element, no script)`);
    ok(S.lang.endsWith(q0 + frag), `${tag}: the language switch keeps the suggestion in the fragment`);
    ok(S.scroll && off.length === 0 && gReq.length === 0, `${tag}: no sideways scroll, nothing sent or loaded off-site before Send (${off})`);
    if (w === 1366) {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
      ok(!v.length, `${tag}: axe-core WCAG 2.2 AA with the suggestion shown, zero violations ${JSON.stringify(v)}`);
    }
    if (SHOTS) await page.screenshot({ path: `${OUT}report-line-suggestion-${lang}-${w}.png`, fullPage: true, animations: 'disabled' });
    /* a contact detail typed in is refused before anything is sent */
    await page.fill('#rl-sg-text', 'زوروا www.spam.com الآن'); await page.click('#rl-form button[type=submit]'); await page.waitForTimeout(200);
    ok(gReq.length === 0 && T.contact.test(await page.textContent('#rl-sg-err')), `${tag}: a link in the suggestion is refused, nothing sent`);
    /* edited text + another why: exactly one POST, the legacy cell byte-identical, the note cell with the edited text */
    await page.fill('#rl-sg-text', '  أرسل الرسالة إلى <b>{0}</b>|الآن  '); await page.selectOption('#rl-sg-why', 'meaning');
    await page.click('#rl-form button[type=submit]'); await page.waitForTimeout(300);
    let body = gReq[0] ? new URLSearchParams(gReq[0].postData() || '') : null;
    ok(gReq.length === 1 && body.get('entry.1768988093') === `@line|${G.id}|${V}|${L}|wrong` && body.get('entry.731059280') === `@sg|1|${L}|${SGB}|meaning|أرسل الرسالة إلى <b>{0}</b>|الآن` && [...body.keys()].length === 2,
      `${tag}: one POST, the @line cell unchanged and the @sg note cell (${body && [...body.entries()]})`);
    ok(T.thanks.test(await page.textContent('#rl-msg')), `${tag}: thank-you note names the suggestion`);
    /* removed by the player: the plain report only */
    await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
    await page.uncheck('#rl-sg-on');
    ok(await page.evaluate(() => document.getElementById('rl-sg-body').hidden && !document.getElementById('rl-priv').hidden && document.querySelector('.rl-sends [data-v=note]').hidden), `${tag}: unticked, the text box and the note go away`);
    await page.click('#rl-form button[type=submit]'); await page.waitForTimeout(300);
    body = gReq[1] ? new URLSearchParams(gReq[1].postData() || '') : null;
    ok(gReq.length === 2 && [...body.keys()].length === 1 && body.get('entry.1768988093') === `@line|${G.id}|${V}|${L}|wrong`, `${tag}: removed, only the report is sent`);
    /* a fragment that is not format 1: ignored, said so, the plain report form */
    for (const badFrag of [`#sv=2&b=${SGB}&s=x`, `#sv=1&b=XYZ&s=${enc('نص')}`, `#sv=1&b=${SGB}&w=spam&s=${enc('نص')}`, `#sv=1&b=${SGB}&s=${enc('نص')}&evil=1`]) {
      await page.goto('about:blank'); await page.goto(BASE + url + q0 + badFrag, { waitUntil: 'networkidle' });
      const B = await page.evaluate(() => ({ note: !document.getElementById('rl-sg-bad').hidden && document.getElementById('rl-sg-bad').textContent, boxes: document.querySelectorAll('#rl-form textarea').length, form: !document.getElementById('rl-form').hidden }));
      ok(B.form && B.boxes === 0 && T.bad.test(B.note || ''), `${tag}: "${badFrag.slice(0, 40)}" is ignored with a note, plain report form`);
    }
    ok(errs.length === 0, `${tag}: no script errors or dialogs (${errs})`);
    await ctx.close();
  }
  { const sd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'line-suggestions.json'), 'utf8')), ss = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'line-suggestions.schema.json'), 'utf8'));
    ok(validate(ss, sd).length === 0 && Object.keys(sd.games).every(id => CATALOG_IDS.has(id)), 'line suggestions: data/line-suggestions.json matches its schema, catalog ids only'); }
  ok(!fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').includes('/games/report-line/'), 'sitemap: the report-line page is not listed');
  const ldata = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'line-reports.json'), 'utf8'));
  ok(ldata && typeof ldata.games === 'object' && Array.isArray(ldata.reasons) && 'updated' in ldata && ldata.max_lines === 200 && Object.keys(ldata.games).every(id => CATALOG_IDS.has(id)), 'line reports: data/line-reports.json has {updated, reasons[], max_lines: 200, games{}} with catalog ids only');
}

/* ---------- 15d. «قريباً» / Coming soon on games/ and ar/games/ (game-upcoming.js): the catalog's top-level upcoming list, checked like the
   library does (bad, repeated or already published items skipped), text only, nothing loaded off-site; hidden when empty (section 2) ---------- */
{
  const { default: axeDefault, AxeBuilder: axeNamed } = await import('@axe-core/playwright');
  const AxeBuilder = axeNamed || axeDefault;
  const full = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8'));
  full.upcoming = [
    { id: 'next-game', name_ar: 'اللعبة القادمة', name_en: 'The Next Game', store: 'steam', appid: '7654321', note_ar: 'نعرّب القوائم والحوار الآن.', expected: '2027-02' },
    { id: 'gog-game', name_ar: '<img src=x onerror="window.__pwned=1">لعبة', name_en: '<b>GOG</b> Game', store: 'gog', expected: '2027-03-15' },
    { id: 'next-game', name_ar: 'مكرر', name_en: 'Duplicate', store: 'other' },
    { id: CATALOG[0].id, name_ar: 'منشورة', name_en: 'Already out', store: 'steam', appid: '1' },
    { id: 'Bad Id', name_ar: 'سيئ', name_en: 'Bad', store: 'steam', appid: '1' },
    { id: 'no-appid', name_ar: 'بلا رقم', name_en: 'No appid', store: 'steam' },
  ];
  for (const [lang, url] of [['en', '/games/'], ['ar', '/ar/games/'], ['en', '/arrabha-library/'], ['ar', '/arrabha-library/ar/']]) for (const w of [1366, 390]) {
    const tag = `coming soon ${url}@${w}`;
    if (w === 1366) {   /* the shipped catalog (no upcoming item): the section stays hidden */
      const c0 = await browser.newContext(); await offline(c0); const p0 = await c0.newPage();
      await p0.goto(BASE + url, { waitUntil: 'networkidle' });
      ok(await p0.evaluate((n) => { const s = document.getElementById('soon'); return !!s && s.hidden === (n === 0) && document.querySelectorAll('#soon-list li').length === n; }, UPCOMING), `${tag}: hidden when the shipped catalog has no upcoming item, else listing exactly those (${UPCOMING})`);
      await c0.close();
    }
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await offline(ctx);
    await ctx.route(BASE + '/data/arabic-games.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(full) }));
    const page = await ctx.newPage(), errs = [], off = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog'); d.dismiss(); });
    page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('https://api.github.com/')) off.push(r.url()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const S = await page.evaluate(() => ({ shown: !document.getElementById('soon').hidden, h: document.getElementById('soon-h').textContent,
      items: [...document.querySelectorAll('#soon-list > li')].map(li => ({ id: li.dataset.game, name: li.querySelector('h3').textContent, alt: li.querySelector('.alt').textContent, meta: li.querySelector('.soon-meta').textContent, note: li.querySelector('.soon-note')?.textContent || '', badge: li.querySelector('.st').textContent })),
      imgs: document.querySelectorAll('#soon img, #soon b').length, pwned: !!window.__pwned, scroll: document.documentElement.scrollWidth <= innerWidth }));
    ok(S.shown && S.h === (lang === 'en' ? 'Coming soon' : 'قريباً'), `${tag}: the section shows with items (${S.h})`);
    ok(JSON.stringify(S.items.map(i => i.id)) === '["next-game","gog-game"]', `${tag}: only valid, unique, unpublished items ${JSON.stringify(S.items.map(i => i.id))}`);
    const first = S.items[0] || {};
    ok(first.name === (lang === 'en' ? 'The Next Game' : 'اللعبة القادمة') && first.alt === (lang === 'en' ? 'اللعبة القادمة' : 'The Next Game') && /Steam/.test(first.meta) && /2027/.test(first.meta) && first.note === 'نعرّب القوائم والحوار الآن.' && first.badge === (lang === 'en' ? 'Coming soon' : 'قريباً'),
      `${tag}: name, other name, store, expected month and note ${JSON.stringify(first)}`);
    ok(S.imgs === 0 && !S.pwned && (S.items[1] || {}).name?.includes('<'), `${tag}: names are text, never HTML`);
    ok(S.scroll && off.length === 0 && errs.length === 0, `${tag}: no sideways scroll, nothing off-site, no errors (${off} ${errs})`);
    if (w === 1366) {
      const r = await new AxeBuilder({ page }).include('#soon').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const v = r.violations.map(x => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
      ok(!v.length, `${tag}: axe-core WCAG 2.2 AA on the section, zero violations ${JSON.stringify(v)}`);
    }
    if (SHOTS) { await page.locator('#soon').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}coming-soon-${url.replace(/\//g, '_')}-${w}.png`, fullPage: true, animations: 'disabled' }); }
    await ctx.close();
  }
}

await browser.close();
server.close();
fs.writeFileSync(OUT + 'qa-report.json', JSON.stringify(report, null, 2));
console.log('GitHub links per page:'); for (const [k, v] of Object.entries(report.github)) console.log(' ', k, v.length);
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
