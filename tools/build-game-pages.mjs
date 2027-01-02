// Writes one landing page per localized game, in Arabic and English, from data/arabic-games.json:
//   ar/games/<id>/ and games/<id>/   for every entry in `games` (what is translated, the version it fits, install with
//                                      Arrabha Library in 3 steps, the translator's note and quality line verbatim, a short FAQ)
//   the same paths, lighter           for every item in `upcoming` («قريباً»: nothing to download yet)
// plus the list of these pages on games/ and ar/games/ and their entries in sitemap.xml (both between marker comments).
// The long hand-written pages (game-localizations/<id>/, manual install, file check) stay as they are; each new page links there.
// Run after editing the catalog: node tools/build-game-pages.mjs
// tests/game-pages.test.mjs (full path of Site QA only, so a catalog-only «انشر» pull request stays green) fails while a page,
// the lists or the sitemap block differ from what this script writes. Output uses LF line endings.
import { HEAD_META } from './lib/headmeta.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upcomingItemProblem } from '../tests/lib/catalog-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://fastkiwi.app';
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Pages under games/ that are not game pages: an entry with one of these ids gets no page. */
export const RESERVED = new Set(['requests', 'rate', 'report-line']);
export const MARK = { start: '<!-- tools/build-game-pages.mjs: written from data/arabic-games.json -->', end: '<!-- /tools/build-game-pages.mjs -->' };
const GENERATED = '<meta name="generator" content="tools/build-game-pages.mjs">';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const str = v => (typeof v === 'string' ? v.trim() : '');
const LATIN = /^[\x20-\x7E]+$/;
export const pagePath = (id, lang) => (lang === 'ar' ? `/ar/games/${id}/` : `/games/${id}/`);
const STORES = { steam: ['Steam', 'Steam'], gog: ['GOG', 'GOG'], epic: ['Epic Games', 'Epic Games'], other: ['another store', 'متجر آخر'] };
const store = (s, lang) => (STORES[s] || STORES.other)[lang === 'ar' ? 1 : 0];

/** The catalog entries that get a page: [{kind: 'game'|'upcoming', g}], published games first, catalog order. */
export function entries(catalog) {
  const games = (Array.isArray(catalog?.games) ? catalog.games : []).filter(g => g && ID_RE.test(g.id) && !RESERVED.has(g.id) && str(g.name_en) && str(g.name_ar));
  const have = new Set(games.map(g => g.id)), seen = new Set();
  const soon = (Array.isArray(catalog?.upcoming) ? catalog.upcoming.slice(0, 200) : [])
    .filter(u => !upcomingItemProblem(u) && !have.has(u.id) && !RESERVED.has(u.id) && !seen.has(u.id) && seen.add(u.id));
  return [...games.map(g => ({ kind: 'game', g })), ...soon.map(g => ({ kind: 'upcoming', g }))];
}

/** The hand-written page of a game (game-localizations/<id>/), if this repo has it. */
export const handPath = (id, lang) => (lang === 'ar' ? `/ar/game-localizations/${id}/` : `/game-localizations/${id}/`);
const hasHand = (id, lang) => fs.existsSync(path.join(ROOT, handPath(id, lang).slice(1), 'index.html'));

/** The screenshots the hand-written page already shows (same files, sizes and alt text), or none. */
export function shots(id, lang) {
  if (!hasHand(id, lang)) return [];
  const html = fs.readFileSync(path.join(ROOT, handPath(id, lang).slice(1), 'index.html'), 'utf8');
  const re = new RegExp(`<img src="(?:\\.\\./)+game-localizations/${id}/([a-z0-9-]+\\.(?:jpg|png|webp))" width="(\\d+)" height="(\\d+)" loading="lazy" alt="([^"]+)">`, 'g');
  return [...html.matchAll(re)].filter(m => !/^header\./.test(m[1])).map(m => ({ file: m[1], w: +m[2], h: +m[3], alt: m[4] }));
}
const ogImage = (id, list) => list.length ? `${SITE}/game-localizations/${id}/${list[0].file}`
  : (fs.existsSync(path.join(ROOT, 'game-localizations', id, 'header.jpg')) ? `${SITE}/game-localizations/${id}/header.jpg` : `${SITE}/img/social-ar.png`);

const T = {
  ar: {
    dir: 'rtl', locale: 'ar_AR', home: 'فاست كيوي', skip: 'تخطَّ إلى المحتوى', langLink: ['English', 'en'], hub: 'تعريب الألعاب', back: '→ تعريب الألعاب',
    foot: ['© 2026 فاست كيوي — برامج مجانية خفيفة بالعربية', 'الخصوصية', 'الدعم', 'ما الجديد', 'التنزيلات الرسمية'],
    title: g => `تعريب لعبة ${g.name_en} — تنزيل مجاني | FastKiwi`,
    titleSoon: g => `تعريب لعبة ${g.name_en} — قريباً | FastKiwi`,
    desc: g => `تعريب مجتمعي غير رسمي ومجاني للعبة ${g.name_en} (${g.name_ar}) على ${store(g.store, 'ar')} لويندوز${str(g.version) ? `، للإصدار ${g.version}` : ''}. تثبّته مكتبة عرّبها بنقرة، أو تثبّته بيدك.`,
    descSoon: g => `تعريب مجتمعي غير رسمي للعبة ${g.name_en} (${g.name_ar}) نعمل عليه الآن، ولا شيء للتنزيل بعد. مكتبة عرّبها تخبرك حين يصدر.`,
    h1: n => `تعريب لعبة ${n}`, other: g => g.name_ar,
    lead: g => `تعريب مجتمعي غير رسمي ومجاني للعبة ${g.name_en} على ${store(g.store, 'ar')}، ليس من صانعي اللعبة ولا بموافقتهم. تثبّته مكتبة عرّبها بنقرة، ولمن يفضّل التثبيت بيده صفحة فيها الخطوات وبصمة الملف.`,
    leadSoon: g => `تعريب مجتمعي غير رسمي للعبة ${g.name_en} على ${store(g.store, 'ar')} نعمل عليه الآن، ولا شيء للتنزيل بعد.`,
    chips: g => [str(g.version) && `للإصدار ${g.version}${str(g.build_id) ? `، بنية Steam رقم ${g.build_id}` : ''}`, 'ويندوز', 'مجاني', 'غير رسمي'],
    chipsSoon: ['قريباً', 'غير رسمي'],
    lib: 'ثبّته بمكتبة عرّبها', hand: 'التثبيت اليدوي وبصمة الملف ←', soonLib: 'نزّل مكتبة عرّبها', chipsLabel: 'باختصار',
    shotsH: 'لقطات من اللعبة بالعربي', zoom: '(تكبير)', lightbox: 'صورة مكبّرة', close: 'إغلاق',
    fitH: 'الإصدار الذي يناسبه',
    fit: g => `صُنع للإصدار ${g.version}${str(g.build_id) ? ` (بنية Steam رقم ${g.build_id})` : ''} من نسخة ${store(g.store, 'ar')} على ويندوز.`,
    tested: b => `جُرّب على بنية Steam رقم ${b.join(' و')}.`,
    fitNote: 'إن حدّث المتجر اللعبة فقد تظهر بعض الجمل بالإنجليزية حتى تصدر نسخة جديدة من التعريب، ومكتبة عرّبها تخبرك حين تصدر.',
    stepsH: 'التثبيت بمكتبة عرّبها في 3 خطوات',
    steps: g => [['نزّل مكتبة عرّبها', 'برنامج ويندوز مجاني، من <a href="../../../arrabha-library/ar/">صفحة مكتبة عرّبها</a>.'],
      ['اختر اللعبة', `افتح المكتبة فتجد ألعابك في Steam وحدها (أو المجلد الذي تحدّده). اختر «${esc(g.name_ar)}» واضغط التثبيت: تحفظ المكتبة نسخة احتياطية من كل ملف تستبدله قبل أي تغيير.`],
      ['العب', str(g.enable_ar) ? esc(g.enable_ar) : 'شغّل اللعبة من Steam كالمعتاد.']],
    noteH: 'ملاحظة المعرّب', quality: 'الجودة:', changes: 'ما الجديد في هذه النسخة:',
    soonH: 'متى يجهز؟', expected: 'الموعد المتوقع:', soonText: 'في مكتبة عرّبها اضغط «أخبرني حين تجهز» فتخبرك المكتبة حين يصدر التعريب.',
    faqH: 'أسئلة شائعة',
    faq: g => [
      ['هل التعريب مجاني؟', 'نعم. التعريب مجاني، ومكتبة عرّبها مجانية أيضاً، بلا إعلانات ولا حساب.'],
      ['هل يؤثر على حفظي؟', 'قبل أي تغيير تحفظ مكتبة عرّبها نسخة احتياطية من كل ملف ستستبدله، وتكتب سجلاً بكل ما تفعله؛ وإن انقطع التثبيت أرجعت اللعبة إلى ما كانت عليه عند التشغيل التالي. وإن أردت الاطمئنان على تقدّمك فانسخ مجلد الحفظ قبل التثبيت، كما تفعل قبل أي تعديل على أي لعبة.'],
      ['كيف أزيله؟', `في مكتبة عرّبها اختر «${esc(g.name_ar)}»، ومن «المزيد» اختر الإزالة: تُرجع المكتبة ملفات اللعبة الأصلية، ولا تحذف ملفاً تغيّر بعد التثبيت بل تخبرك باسمه. و«عطّل التعريب» يُرجع اللعبة إلى أصلها مؤقتاً ويحفظ ملفات التعريب جانباً، و«فعّل» يعيدها دون تنزيل.${hasHand(g.id, 'ar') ? ' وإن ثبّتّه بيدك فخطوات الإزالة في صفحة التثبيت اليدوي.' : ''}`],
      ['هل هو تعريب رسمي؟', 'لا. تعريب مجتمعي غير رسمي، ليس من صانعي اللعبة ولا بموافقتهم.']]
  },
  en: {
    dir: 'ltr', locale: 'en_US', home: 'FastKiwi', skip: 'Skip to content', langLink: ['العربية', 'ar'], hub: 'Game localization', back: '← Game localization',
    foot: ['© 2026 FastKiwi — free, light apps that speak Arabic', 'Privacy', 'Support', 'What’s new', 'Official downloads'],
    title: g => `${g.name_en}: free Arabic localization | FastKiwi`,
    titleSoon: g => `${g.name_en} in Arabic: coming soon | FastKiwi`,
    desc: g => `A free, unofficial community Arabic localization of ${g.name_en} for the ${store(g.store, 'en')} version on Windows${str(g.version) ? ` (version ${g.version})` : ''}. One click with Arrabha Library.`,
    descSoon: g => `An unofficial community Arabic localization of ${g.name_en} is being made now; nothing to download yet. Arrabha Library tells you when it is out.`,
    h1: n => `${n} in Arabic`, other: g => g.name_ar,
    lead: g => `A free, unofficial community Arabic localization of ${g.name_en} for the ${store(g.store, 'en')} version, not made or endorsed by the game’s developers. Arrabha Library installs it in one click; if you prefer to install it yourself, a separate page has the steps and the file’s checksum.`,
    leadSoon: g => `An unofficial community Arabic localization of ${g.name_en} on ${store(g.store, 'en')} is being made now. There is nothing to download yet.`,
    chips: g => [str(g.version) && `Version ${g.version}${str(g.build_id) ? `, Steam build ${g.build_id}` : ''}`, 'Windows', 'Free', 'Unofficial'],
    chipsSoon: ['Coming soon', 'Unofficial'],
    lib: 'Install with Arrabha Library', hand: 'Manual install and checksum →', soonLib: 'Get Arrabha Library', chipsLabel: 'In short',
    shotsH: 'Screenshots of the game in Arabic', zoom: '(enlarge)', lightbox: 'Enlarged picture', close: 'Close',
    fitH: 'The version it fits',
    fit: g => `Made for version ${g.version}${str(g.build_id) ? ` (Steam build ${g.build_id})` : ''} of the ${store(g.store, 'en')} version on Windows.`,
    tested: b => `Tested on Steam build ${b.join(' and ')}.`,
    fitNote: 'If the store updates the game, some lines may show in English until a new version of the localization is out; Arrabha Library tells you when it is.',
    stepsH: 'Install with Arrabha Library in 3 steps',
    steps: g => [['Get Arrabha Library', 'A free Windows app, from the <a href="../../arrabha-library/">Arrabha Library page</a>.'],
      ['Pick the game', `Open the library: it finds your Steam games by itself (or the folder you choose). Pick ${esc(g.name_en)} and install: the library backs up every file it replaces before any change.`],
      ['Play', str(g.enable_ar) ? `Start the game, then (the translator’s words, in Arabic): <span lang="ar" dir="rtl">${esc(g.enable_ar)}</span>` : 'Start the game from Steam as usual.']],
    noteH: 'Translator’s note (in Arabic)', quality: 'Quality:', changes: 'What’s new in this version:',
    soonH: 'When is it ready?', expected: 'Expected:', soonText: 'In Arrabha Library press «أخبرني حين تجهز» (tell me when it is ready) and the library tells you when the localization is out.',
    faqH: 'Questions',
    faq: g => [
      ['Is the localization free?', 'Yes. The localization is free, and so is Arrabha Library, with no ads and no account.'],
      ['Does it affect my saves?', 'Before any change Arrabha Library backs up every file it will replace and writes a log of everything it does; if an install is interrupted, it puts the game back as it was at the next start. To be sure about your progress, copy your save folder before installing, as you would before any change to any game.'],
      ['How do I remove it?', `In Arrabha Library pick ${esc(g.name_en)} and choose remove under «المزيد» (More): the library puts the game’s original files back, and never deletes a file that changed after the install (it tells you its name). «عطّل التعريب» (turn off) restores the original game for now and keeps the localization aside; «فعّل» (turn on) brings it back without a download.${hasHand(g.id, 'en') ? ' If you installed it by hand, the removal steps are on the manual install page.' : ''}`],
      ['Is it an official localization?', 'No. It is an unofficial community localization, not made or endorsed by the game’s developers.']]
  }
};
const TAPES = ['lime', 'pink', 'blue'], TILT = ['-1deg', '0.8deg', '-0.6deg'], CHIP_BG = ['var(--lime)', 'var(--sun)', 'var(--blue)', 'var(--pink)'];
const plain = h => h.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** JSON in the repo's JSON-LD style (", " and ": ", like Python's json.dumps): tools/releases.mjs edits the home's by pattern. */
const dump = v => Array.isArray(v) ? `[${v.map(dump).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${dump(x)}`).join(', ')}}` : JSON.stringify(v);
const ldScript = o => `<script type="application/ld+json">\n${dump(o)}\n</script>\n`;

/** The whole HTML of one game page. */
export function render(entry, lang) {
  const { kind, g } = entry, t = T[lang], soon = kind === 'upcoming', ar = lang === 'ar', up = ar ? '../../../' : '../../', pre = ar ? 'ar/' : '';
  const self = pagePath(g.id, lang), other = pagePath(g.id, ar ? 'en' : 'ar');
  const title = soon ? t.titleSoon(g) : t.title(g), desc = soon ? t.descSoon(g) : t.desc(g);
  const name = `<bdi lang="en">${esc(g.name_en)}</bdi>`, otherName = ar ? (LATIN.test(g.name_ar) ? '' : esc(g.name_ar)) : `<bdi lang="ar">${esc(g.name_ar)}</bdi>`;
  const list = soon ? [] : shots(g.id, lang), hand = !soon && hasHand(g.id, lang);
  const chips = (soon ? t.chipsSoon : t.chips(g)).filter(Boolean).map((c, i) => `<li class="fact cut" style="background:${CHIP_BG[i % 4]}">${esc(c)}</li>`).join('');
  const faq = soon ? [] : t.faq(g);
  const ld = [];
  if (!soon) {
    const zip = str(g.zip_url) || (g.oneclick?.kind === 'mod' ? str(g.oneclick.zip_url) : '');
    ld.push({ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: ar ? `تعريب لعبة ${g.name_en}` : `${g.name_en} Arabic localization`,
      operatingSystem: 'Windows', applicationCategory: 'GameApplication', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      inLanguage: 'ar', ...(str(g.version) ? { softwareVersion: g.version } : {}), ...(zip ? { downloadUrl: zip } : {}), url: SITE + self,
      publisher: { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'FastKiwi', url: `${SITE}/` } });
  }
  ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[ar ? '/ar/' : '/', t.home], [ar ? '/ar/games/' : '/games/', t.hub], [self, plain(t.h1(g.name_en))]]
    .map(([p, n], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + p })) });
  if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang, mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) });

  const sections = [];
  if (list.length) sections.push(`    <section class="dt">
      <h2>${t.shotsH}</h2>
      <ul class="strip">${list.map((s, i) => { const src = `${up}game-localizations/${g.id}/${s.file}`; return `<li><button class="shot" type="button" style="--r:${['-1.4deg', '1.4deg', '-0.8deg'][i % 3]}" data-src="${src}" data-cap="${s.alt}"><span class="tape ${TAPES[i % 3]}"></span><img src="${src}" width="${s.w}" height="${s.h}" loading="lazy" alt="${s.alt}"><span class="cap" aria-hidden="true">${s.alt}</span><span class="sr-only">${t.zoom}</span></button></li>`; }).join('')}</ul>
    </section>`);
  if (soon) {
    const when = str(g.expected) ? `<p><b>${t.expected}</b> <bdi>${esc(g.expected)}</bdi></p>` : '';
    sections.push(`    <section class="dt">
      <h2>${t.soonH}</h2>
      ${when}<p>${t.soonText}</p>${str(g.note_ar) ? `
      <p lang="ar" dir="rtl">${esc(g.note_ar)}</p>` : ''}
    </section>`);
  } else {
    const fit = [str(g.version) ? t.fit(g) : '', Array.isArray(g.tested_builds) && g.tested_builds.length ? t.tested(g.tested_builds.map(String)) : '', t.fitNote].filter(Boolean);
    sections.push(`    <section class="dt">
      <h2>${t.fitH}</h2>
      ${fit.map(p => `<p>${esc(p)}</p>`).join('\n      ')}
    </section>`);
    sections.push(`    <section class="howto" id="install">
      <h2>${t.stepsH}</h2>
      <ol>
${t.steps(g).map(([b, s]) => `        <li><b>${b}</b><span>${s}</span></li>`).join('\n')}
      </ol>
    </section>`);
    const changes = Array.isArray(g.changes_ar) ? g.changes_ar.map(str).filter(Boolean) : str(g.changes_ar) ? [str(g.changes_ar)] : [];
    const note = [str(g.note_ar) && `<p lang="ar" dir="rtl">${esc(g.note_ar)}</p>`, str(g.quality_ar) && `<p><b>${t.quality}</b> <span lang="ar" dir="rtl">${esc(g.quality_ar)}</span></p>`,
      changes.length && `<p><b>${t.changes}</b> <span lang="ar" dir="rtl">${changes.map(esc).join(' ')}</span></p>`].filter(Boolean);
    if (note.length) sections.push(`    <section class="dt" id="note">
      <h2>${t.noteH}</h2>
      ${note.join('\n      ')}
    </section>`);
    sections.push(`    <section class="dt" id="faq">
      <h2>${t.faqH}</h2>
      <div class="groups">${faq.map(([q, a], i) => `<div class="group" style="--r:${TILT[i % 3]}"><span class="tape ${TAPES[i % 3]}"></span><h3>${q}</h3><p>${a}</p></div>`).join('')}</div>
    </section>`);
  }
  const actions = soon ? `<a class="get dark" href="${up}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}">${t.soonLib}</a>`
    : `<a class="get dark" href="${up}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}">${t.lib}</a>${hand ? `<a class="more" href="${up}${handPath(g.id, lang).slice(1)}">${t.hand}</a>` : ''}`;

  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
${HEAD_META}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${GENERATED}
<link rel="canonical" href="${SITE}${self}">
<link rel="alternate" hreflang="ar" href="${SITE}${pagePath(g.id, 'ar')}">
<link rel="alternate" hreflang="en" href="${SITE}${pagePath(g.id, 'en')}">
<link rel="alternate" hreflang="x-default" href="${SITE}${pagePath(g.id, 'en')}">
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
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${self}">
<meta property="og:image" content="${ogImage(g.id, list)}">
<meta name="twitter:card" content="summary_large_image">
${ld.map(ldScript).join('')}</head>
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
    <div class="dt-head"><span class="big-ico cut" style="background:var(--coral)"><svg aria-hidden="true" focusable="false"><use href="#pad"/></svg></span><div><h1>${t.h1(name)}</h1>${otherName ? `<p class="hand">${otherName}</p>` : ''}</div></div>
    <p class="lead">${esc(soon ? t.leadSoon(g) : t.lead(g))}</p>
    <div class="dt-actions">${actions}<ul class="chips" aria-label="${t.chipsLabel}">${chips}</ul></div>
${sections.join('\n')}
  </main>
    <footer>
      <span>${t.foot[0]}</span>
      <a href="${up}${pre}privacy/">${t.foot[1]}</a><a href="${up}${pre}support/">${t.foot[2]}</a><a href="${up}${pre}releases/">${t.foot[3]}</a><a href="${up}${pre}downloads/">${t.foot[4]}</a>
    </footer>
  </div>
</div>
${list.length ? `<dialog class="lightbox" id="lightbox" aria-label="${t.lightbox}"><button class="lb-close" type="button" aria-label="${t.close}">✕</button><figure><figcaption></figcaption></figure></dialog>\n` : ''}<script src="${up}fk.js" defer></script>
</body>
</html>
`;
}

/** ar/games/: FastKiwi's own games as covers, the first shelf of the store page (owner, 2027-01-02). Sardoinky is older than the
    catalog and keeps its own page. A game without a cover in img/games/ gets a drawn one. */
function shelf(catalog) {
  const all = [...entries(catalog).map(({ kind, g }) => ({ id: g.id, name: g.name_en, href: `${g.id}/`, small: kind === 'upcoming' ? 'قريباً' : LATIN.test(g.name_ar) ? 'جاهز للتنزيل' : esc(g.name_ar) })),
    { id: 'sardoinky', name: 'Sardoinky', href: '../game-localizations/', small: 'جاهز للتنزيل' }];
  const pic = (g, i) => fs.existsSync(path.join(ROOT, 'img', 'games', `${g.id}.webp`)) ? `<img src="../../img/games/${g.id}.webp" width="264" height="396" alt="" decoding="async">`
    : `<span class="rd-nopic" style="background:${CHIP_BG[i % 4]}" aria-hidden="true"><svg focusable="false"><use href="#pad"/></svg></span>`;
  return `    ${MARK.start}
    <section class="rd-own" id="all-games" aria-labelledby="all-games-h">
      <span class="tape lime"></span>
      <h2 id="all-games-h">عرّبتها فاست كيوي</h2>
      <ul class="rd-grid" id="rd-own">${all.map((g, i) => `<li><a href="${g.href}">${pic(g, i)}<bdi lang="en">${esc(g.name)}</bdi></a><small>${g.small}</small></li>`).join('\n')}</ul>
    </section>
    ${MARK.end}`;
}

/** The block listing every game page on games/ (lang en) or ar/games/ (lang ar). */
export function hubBlock(catalog, lang) {
  const ar = lang === 'ar';
  if (ar) return shelf(catalog);
  const items = entries(catalog).map(({ kind, g }) => {
    const soon = kind === 'upcoming' ? ' <small>(coming soon)</small>' : '';
    return `<li><a href="${g.id}/"><bdi lang="en">${esc(g.name_en)}</bdi> in Arabic</a>${soon}</li>`;
  });
  if (!items.length) return `    ${MARK.start}\n    ${MARK.end}`;
  return `    ${MARK.start}
    <section class="dt" id="all-games" aria-labelledby="all-games-h">
      <h2 id="all-games-h">A page for each localization</h2>
      <ul class="ticks">${items.join('')}</ul>
    </section>
    ${MARK.end}`;
}

/** The sitemap.xml block of the game pages (lastmod: the catalog's own `updated` date). */
export function sitemapBlock(catalog) {
  const d = /^\d{4}-\d\d-\d\d$/.test(str(catalog?.updated)) ? catalog.updated : null;
  const urls = entries(catalog).flatMap(({ g }) => ['en', 'ar'].map(lang => {
    const alt = ['en', 'ar'].map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${pagePath(g.id, l)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${pagePath(g.id, 'en')}"/>`;
    return `  <url><loc>${SITE}${pagePath(g.id, lang)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}${alt}</url>`;
  }));
  return [`  ${MARK.start}`, ...urls, `  ${MARK.end}`].join('\n');
}

/** Replace the marked block in a file's text (or insert it before `before` the first time). */
export function putBlock(text, block, before) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n', b = block.replace(/\r?\n/g, nl);
  const i = text.indexOf(MARK.start.trim()), j = text.indexOf(MARK.end.trim());
  if (i >= 0 && j > i) { const ls = text.lastIndexOf('\n', i) + 1; return text.slice(0, ls) + b + text.slice(j + MARK.end.trim().length); }
  const k = text.indexOf(before);
  if (k < 0) throw new Error(`marker "${before}" not found`);
  const ls = text.lastIndexOf('\n', k) + 1;
  return text.slice(0, ls) + b + nl + text.slice(ls);
}

/** Every file this script writes: { relative path: content }, and the generated pages to delete. */
export function build(catalog) {
  const out = {}, keep = new Set();
  for (const e of entries(catalog)) for (const lang of ['ar', 'en']) {
    const p = pagePath(e.g.id, lang).slice(1) + 'index.html'; keep.add(p); out[p] = render(e, lang);
  }
  for (const [p, lang] of [['games/index.html', 'en'], ['ar/games/index.html', 'ar']])
    out[p] = putBlock(fs.readFileSync(path.join(ROOT, p), 'utf8'), hubBlock(catalog, lang), '<section class="howto">');
  out['sitemap.xml'] = putBlock(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'), sitemapBlock(catalog), '</urlset>');
  const stale = [];
  for (const dir of ['games', 'ar/games']) for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = `${dir}/${d.name}/index.html`;
    if (d.isDirectory() && !keep.has(p) && fs.existsSync(path.join(ROOT, p)) && fs.readFileSync(path.join(ROOT, p), 'utf8').includes(GENERATED)) stale.push(p);
  }
  return { out, stale };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'arabic-games.json'), 'utf8'));
  const { out, stale } = build(catalog);
  for (const [p, s] of Object.entries(out)) {
    const f = path.join(ROOT, p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== s) { fs.writeFileSync(f, s); console.log('wrote', p); }
  }
  for (const p of stale) { fs.rmSync(path.join(ROOT, path.dirname(p)), { recursive: true }); console.log('removed', p); }
}
