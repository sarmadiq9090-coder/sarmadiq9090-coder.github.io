// The Arabic localizations made by other teams, gathered in one place (owner 2027-01-01): an index (ar/games/ready/) and a page for
// each game (ar/games/ready/<id>/), from data/ready-arabic.json. We host none of these files: a page names who made the localization
// and links to that team's own page. Arabic only. Run after editing the data: node tools/build-ready-pages.mjs
// tests/ready-pages.test.mjs fails while a page or the sitemap block differs from what this script writes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEAD_META } from './lib/headmeta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://fastkiwi.app', BASE = '/ar/games/ready/';
const GENERATED = '<meta name="generator" content="tools/build-ready-pages.mjs">';
export const MARK = { start: '<!-- tools/build-ready-pages.mjs: written from data/ready-arabic.json -->', end: '<!-- /tools/build-ready-pages.mjs -->' };
const ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ld = o => `<script type="application/ld+json">\n${JSON.stringify(o).replace(/</g, '\\u003c')}\n</script>\n`;
const TAPES = ['lime', 'pink', 'blue'], CHIP = ['var(--lime)', 'var(--sun)', 'var(--blue)', 'var(--pink)'];
/** What the directory says of the offer's price; no word of it means free; paid ones are not listed. */
const PRICE = { mixed: 'فيه نسخة مجانية' };
const GENRE = { Action: 'أكشن', Adventure: 'مغامرات', RPG: 'تقمّص أدوار', Strategy: 'استراتيجية', Simulation: 'محاكاة', Casual: 'خفيفة', Indie: 'مستقلة', Racing: 'سباق', Sports: 'رياضة', 'Massively Multiplayer': 'جماعية ضخمة', 'Early Access': 'وصول مبكر', 'Free To Play': 'مجانية' };
const genres = g => (g.genres || []).map(x => GENRE[x]).filter(Boolean);
export const pagePath = id => `${BASE}${id}/`;
/** Our own published localizations stand in the same list: {id, name, appid?, pic, own: true}, from the data file's "own". */
const ownOf = (d, g) => (d.own || []).find(o => o.appid && o.appid === g.appid);
const allGames = d => [...(d.own || []).filter(o => !d.games.some(g => ownOf(d, g) === o)).map(o => ({ ...o, own: true, from: [] })), ...d.games];
const byName = (a, b) => a.name.localeCompare(b.name, 'en');

/** What is wrong with the data, as a list of sentences ([] = fine). */
export function problems(d) {
  const out = [], ids = new Set(), src = new Map((d.sources || []).map(s => [s.id, s]));
  for (const s of src.values()) if (!/^https:\/\/[a-z0-9.-]+\//.test(s.home) || !s.name) out.push(`source ${s.id}`);
  for (const g of d.own || []) if (!ID_RE.test(g.id) || !g.name) out.push(`own ${g.id}`);
  for (const g of d.games || []) {
    if (!ID_RE.test(g.id) || ids.has(g.id)) out.push(`id ${g.id}`);
    ids.add(g.id);
    if (!g.name || g.name.length > 150) out.push(`${g.id}: name`);
    if (g.appid && !/^\d{1,10}$/.test(g.appid)) out.push(`${g.id}: appid`);
    if (![null, undefined, 'none', 'text', 'audio'].includes(g.official)) out.push(`${g.id}: official`);
    for (const k of ['pub', 'dev']) if (g[k] && g[k].length > 80) out.push(`${g.id}: ${k}`);
    if (!g.from?.length) out.push(`${g.id}: no source`);
    for (const f of g.from || []) if (!src.has(f.s) || !`${f.url}/`.startsWith(src.get(f.s).home.replace(/\/?$/, '/'))) out.push(`${g.id}: ${f.url} is not on its source's site`);
  }
  return out;
}

const OFFICIAL = {
  audio: n => ['نعم، نصاً وصوتاً', `يذكر متجر Steam العربية بين لغات ${n} الرسمية، نصاً وصوتاً. جرّب اللغة الرسمية أولاً: من خصائص اللعبة في Steam، ثم اللغة.`],
  text: n => ['نعم، نصاً', `يذكر متجر Steam العربية بين لغات ${n} الرسمية (القوائم أو الترجمة المكتوبة، بلا صوت عربي). جرّبها أولاً: من خصائص اللعبة في Steam، ثم اللغة.`],
  none: n => ['لا', `لا يذكر متجر Steam العربية بين لغات ${n} الرسمية، فالتعريب المجتمعي هو طريقك للعبها بالعربية.`]
};

function shell({ title, desc, self, up, lds, body, script = '', image }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
${HEAD_META}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${GENERATED}
<link rel="canonical" href="${SITE}${self}">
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
<meta property="og:locale" content="ar_AR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${self}">
<meta property="og:image" content="${SITE}${image || '/img/social-ar.png'}">
<meta name="twitter:card" content="summary_large_image">
${lds.map(ld).join('')}</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  __KIWI__
  __PAD__
</svg>
<div class="page">
  <div class="wrap">
    <header class="nav">
      <a class="brand" href="${up}ar/"><svg aria-hidden="true" focusable="false"><use href="#kiwi"/></svg>فاست كيوي</a>
      <a class="lang" href="${up}games/" hreflang="en" lang="en">English</a>
    </header>

  <main id="main">
${body}
  </main>
    <footer>
      <span>© 2026 فاست كيوي — برامج مجانية خفيفة بالعربية</span>
      <a href="${up}ar/privacy/">الخصوصية</a><a href="${up}ar/support/">الدعم</a><a href="${up}ar/releases/">ما الجديد</a><a href="${up}ar/downloads/">التنزيلات الرسمية</a>
    </footer>
  </div>
</div>
<script src="${up}fk.js" defer></script>${script}
</body>
</html>
`.replace(/__(KIWI|PAD)__/g, (_, k) => SYMBOL[k.toLowerCase()]);
}
/** The two drawings of the page head, as the games page has them. */
const SYMBOL = (() => { const t = fs.readFileSync(path.join(ROOT, 'ar', 'games', 'index.html'), 'utf8'); return Object.fromEntries(['kiwi', 'pad'].map(k => [k, t.match(new RegExp(`<symbol id="${k}"[\\s\\S]*?</symbol>`))[0]])); })();
const head = (h1, hand) => `<div class="dt-head"><span class="big-ico cut" style="background:var(--coral)"><svg aria-hidden="true" focusable="false"><use href="#pad"/></svg></span><div><h1>${h1}</h1>${hand ? `<p class="hand">${hand}</p>` : ''}</div></div>`;
const crumbs = list => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([p, n], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + p })) });
const TRAIL = [['/ar/', 'فاست كيوي'], ['/ar/games/', 'تعريب الألعاب'], [BASE, 'كل الألعاب المعرّبة']];

/** Six other games to go on to: the most genres in common, then the nearest in the alphabet. */
function near(d, g) {
  const at = d.games.indexOf(g), mine = new Set((g.genres || []).filter(x => x !== 'Indie'));
  return d.games.map((o, i) => [o, (o.genres || []).filter(x => mine.has(x)).length, Math.abs(i - at)]).filter(x => x[0] !== g)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 6).map(x => x[0]);
}

/** A game without a picture gets a drawn one with its name. */
const noPic = g => `<span class="rd-nopic" style="background:${CHIP[g.name.length % 4]}" aria-hidden="true"><svg focusable="false"><use href="#pad"/></svg></span>`;
const howMany = n => n === 2 ? 'تعريبين' : n <= 10 ? `${n} تعريبات` : `${n} تعريباً`;
const tile = (g, base, small = '') => `<li><a href="${base}${g.own ? '../' : ''}${g.id}/">${g.pic ? `<img src="${g.own ? `${base}../../../img/games/${g.id}.webp` : `${base}${g.id}/cover.webp`}" width="264" height="396" alt="" loading="lazy" decoding="async">` : noPic(g)}<bdi lang="en">${esc(g.name)}</bdi></a>${small}</li>`;

export function render(d, g) {
  const src = new Map(d.sources.map(s => [s.id, s])), up = '../../../../', n = `<bdi lang="en">${esc(g.name)}</bdi>`, teams = g.from.map(f => src.get(f.s).name);
  const who = teams.length === 1 ? teams[0] : `${teams.slice(0, -1).join('، ')} و${teams.at(-1)}`, off = OFFICIAL[g.official], kinds = genres(g);
  const free = !g.from.some(f => f.price);
  const title = `تعريب لعبة ${g.name}: أين تجده${free ? ' مجاناً' : ''} | FastKiwi`;
  const desc = `تعريب لعبة ${g.name} عند ${who}. رابط صفحة التعريب الأصلية${off ? `، وهل تدعم اللعبة العربية رسمياً` : ''}، وخطوات التثبيت الآمن.`;
  const facts = [g.plat?.length && ['المنصة', g.plat.map(x => `<bdi>${esc(x)}</bdi>`).join('، ')], g.pub && ['الناشر', `<bdi lang="en">${esc(g.pub)}</bdi>`], g.dev && ['المطوّر', `<bdi lang="en">${esc(g.dev)}</bdi>`], g.year && ['سنة الإصدار', g.year], kinds.length && ['النوع', kinds.join('، ')]].filter(Boolean);
  const own = ownOf(d, g), total = g.from.length + !!own;
  const offer = (f, i) => { const s = src.get(f.s); return `<li><span class="rd-no">${i + 1 + !!own}</span><div><h3>${esc(s.name)}</h3><p>${esc(s.about)}${f.by ? ` المعرّب: ${esc(f.by)}.` : ''}</p></div><b class="rd-free">${PRICE[f.price] || 'مجاني'}</b><a class="get dark" href="${esc(f.url)}" data-maker rel="noopener">صفحة التحميل<span class="sr-only"> عند ${esc(s.name)} (موقع آخر)</span></a></li>`; };
  const body = `    <a class="back" href="../">→ كل الألعاب المعرّبة</a>
    <div class="rd-top">
      <div class="rd-wide">${g.pic ? `<img src="wide.webp" width="560" height="320" alt="صورة لعبة ${esc(g.name)}" fetchpriority="high">` : noPic(g)}</div>
      <div>
        <h1>تعريب لعبة ${n}</h1>
        <p class="lead">${total === 1 ? `تعريب ${free ? 'مجاني ' : ''}عند ${esc(who)}.` : total === 2 ? `تعريبان ${free ? 'مجانيان ' : ''}عند ${own ? 'فاست كيوي و' : ''}${esc(who)}.` : `${howMany(total)} ${free ? 'مجانية ' : ''}عند ${own ? 'فاست كيوي، ' : ''}${esc(who)}.`}</p>
        <dl class="rd-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}${off ? `<div><dt>العربية الرسمية</dt><dd>${off(n)[0]}</dd></div>` : ''}</dl>
        <p><a class="get dark" href="#sources">${total === 1 ? 'حمّل التعريب' : `اختر من ${howMany(total)}`}</a></p>
      </div>
    </div>
    <section class="dt" id="sources">
      <h2>${total === 1 ? 'التعريب المتوفر' : 'التعريبات المتوفرة'}</h2>
      <ol class="rd-offers">${own ? `<li><span class="rd-no">1</span><div><h3>عرّبها من فاست كيوي</h3><p>تعريبنا نحن، ويُثبَّت بضغطة من مكتبة عرّبها.</p></div><b class="rd-free">مجاني</b><a class="get dark" href="../../${own.id}/">صفحة التعريب</a></li>\n` : ''}${g.from.map(offer).join('\n')}</ol>
      <p>نحن لا نستضيف الملف: الزر يأخذك إلى صفحة تحميله في موقع المصدر، والشكر لمن عرّبها.</p>
    </section>${off ? `
    <section class="dt" id="official">
      <h2>هل تدعم العربية رسمياً؟</h2>
      <p><b>${off(n)[0]}.</b> ${off(n)[1]}</p>
    </section>` : ''}
    <section class="howto" id="install">
      <h2>قبل أن تثبّته</h2>
      <ol>
        <li><b>طابق الإصدار</b><span>اقرأ في صفحة التعريب أي إصدار من اللعبة يناسبه، فتحديث اللعبة قد يعطّله.</span></li>
        <li><b>احفظ نسخة</b><span>انسخ الملفات التي ستُستبدل إلى مجلد آخر. وفي Steam يعيد «التحقق من سلامة ملفات اللعبة» الملفات الأصلية متى شئت.</span></li>
        <li><b>افحص الملف</b><span>افحص ما نزّلته ببرنامج الحماية قبل فتحه، ولا تستعمل تعريباً يغيّر ملفات لعبة جماعية على الإنترنت فقد يُحظر حسابك.</span></li>
      </ol>
    </section>
    <section class="dt" id="more">
      <h2>ألعاب معرّبة أخرى</h2>
      <ul class="rd-grid">${near(d, g).map(o => tile(o, '../')).join('')}</ul>
      <p>لعبتك ليست في القائمة؟ <a href="../../requests/">اطلب تعريبها</a>، أو عرّبها بنفسك ببرنامج <a href="${up}ar/arrabha/">عرّبها</a> المجاني.</p>
    </section>
    <p class="rd-note">التعريب غير رسمي، وليس من صانعي اللعبة. اسم اللعبة وصورتها ملك لأصحابها. هل أنت صاحب التعريب وتريد تعديل هذه الصفحة أو حذفها؟ راسلنا: <a href="mailto:support@fastkiwi.app">support@fastkiwi.app</a></p>`;
  const game = { '@context': 'https://schema.org', '@type': 'VideoGame', name: g.name, url: SITE + pagePath(g.id), ...(g.pic && { image: `${SITE}${pagePath(g.id)}wide.webp` }), ...(g.plat?.length && { gamePlatform: g.plat }), ...(g.pub && { publisher: { '@type': 'Organization', name: g.pub } }), ...(g.dev && { author: { '@type': 'Organization', name: g.dev } }), ...(g.year && { datePublished: g.year }), ...(g.genres?.length && { genre: g.genres }) };
  const lds = [crumbs([...TRAIL, [pagePath(g.id), `تعريب لعبة ${g.name}`]]), game];
  return shell({ title, desc, self: pagePath(g.id), up, lds, body, image: g.pic && `${pagePath(g.id)}wide.webp` });
}

/** Every game's tile, ours first, then the ones with most localizations. */
function tiles(d, base = '') {
  const src = new Map(d.sources.map(s => [s.id, s]));
  return allGames(d).sort((a, b) => !!b.own - !!a.own || b.from.length - a.from.length || !!b.pic - !!a.pic || byName(a, b)).map(g => tile(g, base, `<small>${g.own ? 'عرّبها فاست كيوي' : g.from.length + !!ownOf(d, g) === 1 ? esc(src.get(g.from[0].s).name) : (n => n === 2 ? 'مصدران' : n > 10 ? `${n} مصدراً` : `${n} مصادر`)(g.from.length + !!ownOf(d, g))}</small>`));
}
export function renderIndex(d) {
  const src = new Map(d.sources.map(s => [s.id, s])), up = '../../../', count = allGames(d).length;
  const body = `    <a class="back" href="../">→ تعريب الألعاب</a>
    <div class="rd-head"><div><h1>كل الألعاب المعرّبة</h1><p class="hand-line">${count} لعبة في مكان واحد</p></div>
      <div class="rd-find"><label for="rd-q">ابحث عن لعبتك بالإنجليزية</label><input type="text" id="rd-q" dir="ltr" autocomplete="off" spellcheck="false" placeholder="Game name"><p id="rd-n" role="status"></p></div></div>
    <section class="dt" id="list">
      <h2>تعريباتنا أولاً، ثم الأكثر تعريباً</h2>
      <ul class="rd-grid" id="rd-list">${tiles(d).join('\n')}</ul>
      <p><button type="button" class="get" id="rd-more" hidden>اعرض المزيد</button></p>
      <p>لم تجدها؟ <a href="../requests/">اطلب تعريبها</a>، أو عرّبها بنفسك ببرنامج <a href="${up}ar/arrabha/">عرّبها</a> المجاني.</p>
    </section>
    <p class="rd-note">هذه التعريبات من صنع فرق عربية، وكل زر يأخذك إلى موقع صاحبه. الشكر لهم: ${d.sources.map(s => `<a href="${esc(s.home)}" data-maker rel="noopener">${esc(s.name)}</a>`).join('، ')}.</p>`;
  return shell({ title: `كل الألعاب المعرّبة: ${count} لعبة ومصدر تعريبها | FastKiwi`, desc: `قائمة ${count} لعبة معرّبة من فرق التعريب العربية، مع صفحة لكل لعبة ورابط التعريب عند صاحبه.`,
    self: BASE, up, lds: [crumbs(TRAIL)], body, script: `\n<script src="${up}ready-games.js" defer></script>` });
}

export function sitemapBlock(d) {
  return [`  ${MARK.start}`, ...[{ p: BASE }, ...d.games.map(g => ({ p: pagePath(g.id), pic: g.pic }))].map(({ p, pic }) => `  <url><loc>${SITE}${p}</loc><lastmod>${d.updated}</lastmod>${pic ? `<image:image><image:loc>${SITE}${p}wide.webp</image:loc></image:image>` : ''}</url>`), `  ${MARK.end}`].join('\n');
}
function put(text, block, before, mark = MARK) {
  const i = text.indexOf(mark.start), j = text.indexOf(mark.end), at = k => text.lastIndexOf('\n', k) + 1;
  if (i >= 0 && j > i) return text.slice(0, at(i)) + block + text.slice(j + mark.end.length);
  const k = text.indexOf(before); if (k < 0) throw new Error(`"${before}" not found`);
  return text.slice(0, at(k)) + block + '\n' + text.slice(at(k));
}
/** ar/games/ is the store itself (owner, 2027-01-02): the head with the search box, FastKiwi's own games (tools/build-game-pages.mjs),
    then the first of every other game; ready-games.js brings the rest from ar/games/ready/ when somebody searches or asks for more. */
const HUB_FIRST = 24, HEAD = { start: '<!-- tools/build-ready-pages.mjs: the head -->', end: '<!-- /the head -->' };
export const hubHead = d => `    ${HEAD.start}
    <div class="rd-head"><div><h1>كل الألعاب المعرّبة</h1><p class="hand-line">${allGames(d).length} لعبة في مكان واحد</p></div>
      <div class="rd-find"><label for="rd-q">ابحث عن لعبتك بالإنجليزية</label><input type="text" id="rd-q" dir="ltr" autocomplete="off" spellcheck="false" placeholder="Game name"><p id="rd-n" role="status"></p></div></div>
    ${HEAD.end}`;
export const hubBlock = d => `    ${MARK.start}
    <section class="dt" id="ready" aria-labelledby="ready-h">
      <h2 id="ready-h">من فرق التعريب العربية</h2>
      <ul class="rd-grid" id="rd-list" data-all="ready/">${tiles({ ...d, own: [] }, 'ready/').slice(0, HUB_FIRST).join('\n')}</ul>
      <p class="rd-all"><a class="get" id="rd-more" href="ready/">اعرض المزيد</a></p>
    </section>
    ${MARK.end}`;

export function build(d) {
  const bad = problems(d); if (bad.length) throw new Error(bad.slice(0, 10).join('\n'));
  const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n'), out = { 'ar/games/ready/index.html': renderIndex(d) };
  for (const g of d.games) out[pagePath(g.id).slice(1) + 'index.html'] = render(d, g);
  out['ar/games/index.html'] = put(put(rd('ar/games/index.html'), hubBlock(d), '<section class="lib-cta"'), hubHead(d), '<!-- tools/build-game-pages.mjs', HEAD);
  out['sitemap.xml'] = put(rd('sitemap.xml').replace(/(xmlns:xhtml="[^"]+")>/, '$1 xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'), sitemapBlock(d), '</urlset>');
  const dir = path.join(ROOT, 'ar', 'games', 'ready'), keep = new Set(d.games.map(g => g.id));
  const stale = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(x => x.isDirectory() && !keep.has(x.name)).map(x => `ar/games/ready/${x.name}`) : [];
  return { out, stale };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { out, stale } = build(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ready-arabic.json'), 'utf8')));
  let n = 0;
  for (const [p, s] of Object.entries(out)) {
    const f = path.join(ROOT, p); fs.mkdirSync(path.dirname(f), { recursive: true });
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== s) { fs.writeFileSync(f, s); n++; }
  }
  for (const p of stale) fs.rmSync(path.join(ROOT, p), { recursive: true });
  console.log(`${n} files written, ${stale.length} pages removed`);
}
