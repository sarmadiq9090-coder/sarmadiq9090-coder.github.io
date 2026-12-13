// Writes the translators pages (game-localizations/translators/ and ar/game-localizations/translators/) from data/arabic-games.json:
// every published localization, grouped by the catalog's optional `translator` field (entries without it go in a last group).
// Run after editing the catalog: node tools/translators-page.mjs
// tests/arabic-games-data.test.mjs fails while a page differs from what this script would write. main is protected (pull request +
// required check), so no workflow can commit these pages after a merge: the pull request that changes the catalog carries them.
// The one exception is a catalog-only pull request (Arrabha's «انشر» / «أعلن أنها قادمة», Site QA's light path): site-qa.yml runs
// this script before that path's tests, so it is green without a hand step, and the pages on main lag behind the catalog until the
// next pull request, whose full path fails until whoever opens it runs this script. Meanwhile translators.js on the page draws the
// list from the same-origin catalog when it differs. A game whose page is not in this repo yet is listed without a link.
import { HEAD_META } from './lib/headmeta.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://fastkiwi.app';
export const PAGE_PATHS = { en: '/game-localizations/translators/', ar: '/ar/game-localizations/translators/' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LATIN = /^[\x20-\x7E]+$/;

/** The groups in page order: named translators A→Z, then the entries without a translator. */
export function groups(catalog) {
  const by = new Map();
  for (const g of catalog.games) {
    const k = (g.translator || '').trim();
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(g);
  }
  const named = [...by.keys()].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'));
  return [...named, ...(by.has('') ? [''] : [])].map(name => ({ name, games: by.get(name) }));
}

/** The on-site path of a game's page in the given language (the catalog's `page` may be either language). */
export function gamePath(g, lang) {
  const p = new URL(g.page).pathname.replace(/^\/ar\//, '/');
  return lang === 'ar' ? '/ar' + p : p;
}

const T = {
  en: {
    dir: 'ltr', up: '../../', locale: 'en_US', title: 'Translators of the Arabic game localizations | FastKiwi',
    desc: 'Who translated each game: every Arabic localization published on FastKiwi and in Arrabha Library, grouped by translator.',
    back: '← Game localization', h1: 'Translators', hand: 'who put each game into Arabic',
    lead: 'Every localization in Arrabha Library’s list, grouped by who made it. Pick a game for its page, download and install steps.',
    h2: 'Localizations by translator', unnamed: 'Translator not named',
    count: n => n === 1 ? '1 game' : `${n} games`,
    note: 'This list comes from <code>data/arabic-games.json</code>, the same public list Arrabha Library reads.',
    lib: 'About Arrabha Library →', langLink: ['العربية', 'ar'],
    foot: ['© 2026 FastKiwi — free, light apps that speak Arabic', 'Privacy', 'Support', 'What’s new', 'Official downloads'],
    home: 'FastKiwi', skip: 'Skip to content', libPath: 'arrabha-library/'
  },
  ar: {
    dir: 'rtl', up: '../../../', locale: 'ar_AR', title: 'المعرّبون | FastKiwi',
    desc: 'من عرّب كل لعبة: تعريبات الألعاب المنشورة على فاست كيوي وفي مكتبة عرّبها، مجمّعة حسب المعرّب.',
    back: '→ تعريب الألعاب', h1: 'المعرّبون', hand: 'من عرّب كل لعبة',
    lead: 'كل تعريب في قائمة مكتبة عرّبها، مجمّعاً حسب من عرّبه. اضغط اسم اللعبة لتصل إلى صفحتها وملف تعريبها وخطوات التثبيت.',
    h2: 'التعريبات حسب المعرّب', unnamed: 'لم يُذكر اسم المعرّب',
    count: n => n === 1 ? 'لعبة واحدة' : n === 2 ? 'لعبتان' : n <= 10 ? `${n} ألعاب` : `${n} لعبة`,
    note: 'هذه القائمة مأخوذة من <code>data/arabic-games.json</code>، وهي القائمة العلنية نفسها التي تقرؤها مكتبة عرّبها.',
    lib: 'عن مكتبة عرّبها ←', langLink: ['English', 'en'],
    foot: ['© 2026 فاست كيوي — برامج مجانية خفيفة بالعربية', 'الخصوصية', 'الدعم', 'ما الجديد', 'التنزيلات الرسمية'],
    home: 'فاست كيوي', skip: 'تخطَّ إلى المحتوى', libPath: 'arrabha-library/ar/'
  }
};
const TAPES = ['lime', 'pink', 'blue'], TILT = ['-1deg', '0.8deg', '-0.6deg'];

/** True when the game's page (in that language) is in this repo. */
export const hasPage = (g, lang) => { try { return fs.existsSync(path.join(ROOT, gamePath(g, lang).slice(1), 'index.html')); } catch { return false; } };

/** The whole HTML of the translators page in one language. */
export function render(catalog, lang, linked = hasPage) {
  const t = T[lang], up = t.up, pre = lang === 'ar' ? 'ar/' : '';
  const self = PAGE_PATHS[lang], other = PAGE_PATHS[lang === 'ar' ? 'en' : 'ar'];
  const cards = groups(catalog).map((gr, i) => {
    const name = gr.name ? `<bdi>${esc(gr.name)}</bdi>` : t.unnamed;
    const items = gr.games.map(g => {
      const n = lang === 'ar' ? g.name_ar : g.name_en, lt = lang === 'ar' && LATIN.test(n) ? ' lang="en"' : '';
      return linked(g, lang) ? `<li><a href="${up}${gamePath(g, lang).slice(1)}" data-game="${esc(g.id)}"${lt}><bdi>${esc(n)}</bdi></a></li>`
        : `<li><span data-game="${esc(g.id)}"${lt}><bdi>${esc(n)}</bdi></span></li>`;
    }).join('');
    return `<div class="group" data-translator="${esc(gr.name)}" style="--r:${TILT[i % 3]}"><span class="tape ${TAPES[i % 3]}"></span><h3>${name}</h3><p class="hand">${t.count(gr.games.length)}</p><ul class="ticks">${items}</ul></div>`;
  }).join('');
  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
${HEAD_META}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.desc}">
<link rel="canonical" href="${SITE}${self}">
<link rel="alternate" hreflang="ar" href="${SITE}${PAGE_PATHS.ar}">
<link rel="alternate" hreflang="en" href="${SITE}${PAGE_PATHS.en}">
<link rel="alternate" hreflang="x-default" href="${SITE}${PAGE_PATHS.en}">
<meta name="theme-color" content="#123B2A">
<meta name="color-scheme" content="light">
<link rel="icon" href="${up}img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="${up}img/apple-touch-icon.png">
<link rel="manifest" href="${up}site.webmanifest">
<link rel="preload" href="${up}fonts/lalezar-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${up}fonts/mada-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}fk.css">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FastKiwi">
<meta property="og:locale" content="${t.locale}">
<meta property="og:title" content="${t.title}">
<meta property="og:description" content="${t.desc}">
<meta property="og:url" content="${SITE}${self}">
<meta property="og:image" content="${SITE}/game-localizations/sardoinky-arabic.jpg">
<meta name="twitter:card" content="summary_large_image">
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <symbol id="kiwi" viewBox="-106 -106 239 212"><path fill="#123B2A" d="M127 0L78.74 -61.64A100 100 0 1 0 78.74 61.64Z"/><path fill="#B9F34A" d="M115.57 0L71.65 -56.1A91 91 0 1 0 71.65 56.1Z"/><path fill="#F7FAF2" d="M-27 0A27 17 0 1 0 27 0A27 17 0 1 0 -27 0Z"/><path fill="#123B2A" d="M56.57 56.57L32.17 52.68L28.28 28.28L52.68 32.17ZM-56.57 56.57L-52.68 32.17L-28.28 28.28L-32.17 52.68ZM-56.57 -56.57L-32.17 -52.68L-28.28 -28.28L-52.68 -32.17ZM56.57 -56.57L52.68 -32.17L28.28 -28.28L32.17 -52.68Z"/></symbol>
  <symbol id="pad" viewBox="0 0 48 48"><rect x="3" y="12" width="42" height="26" rx="13" fill="#fff" stroke="currentColor" stroke-width="3"/><path d="M14 20v10M9 25h10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="22" r="2.6" fill="currentColor"/><circle cx="37" cy="28" r="2.6" fill="currentColor"/></symbol>
</svg>
<div class="page">
  <div class="wrap">
    <header class="nav">
      <a class="brand" href="${up}${pre}"><svg aria-hidden="true" focusable="false"><use href="#kiwi"/></svg>${t.home}</a>
      <a class="lang" href="${up}${other.slice(1)}" hreflang="${t.langLink[1]}" lang="${t.langLink[1]}">${t.langLink[0]}</a>
    </header>

  <main id="main">
    <a class="back" href="${up}${pre}games/">${t.back}</a>
    <div class="dt-head"><span class="big-ico cut" style="background:var(--coral)"><svg aria-hidden="true" focusable="false"><use href="#pad"/></svg></span><div><h1>${t.h1}</h1><p class="hand">${t.hand}</p></div></div>
    <p class="lead">${t.lead}</p>
    <section class="dt" id="translators">
      <h2>${t.h2}</h2>
      <div class="groups" data-src="${up}data/arabic-games.json">${cards}</div>
    </section>
    <section class="dt">
      <p>${t.note}</p>
      <a class="more" href="${up}${t.libPath}">${t.lib}</a>
    </section>
  </main>
    <footer>
      <span>${t.foot[0]}</span>
      <a href="${up}${pre}privacy/">${t.foot[1]}</a><a href="${up}${pre}support/">${t.foot[2]}</a><a href="${up}${pre}releases/">${t.foot[3]}</a><a href="${up}${pre}downloads/">${t.foot[4]}</a>
    </footer>
  </div>
</div>
<script src="${up}fk.js" defer></script>
<script src="${up}translators.js" defer></script>
</body>
</html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8'));
  for (const lang of ['en', 'ar']) {
    const f = path.join(ROOT, PAGE_PATHS[lang], 'index.html');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, render(catalog, lang));
    console.log('wrote', path.relative(ROOT, f));
  }
}
