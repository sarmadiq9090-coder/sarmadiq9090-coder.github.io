// Writes the Arrabha pages from data/arrabha.json, the ONE place with the version numbers:
//   arrabha/index.html and ar/arrabha/index.html   the download page of the Arrabha program (Windows) and its Android remote app
//   blocks between marker comments on windows/, phone/, downloads/ and releases/ (and their ar/ copies): the Arrabha cards
//   and rows, with the same version and links.
// The Arrabha Library entries in those blocks read data/arabic-games.json (`library`), so its version is not repeated either.
// To release: change `desktop.version` (or `phone.version`) and the sha256 in data/arrabha.json, then run:
//     node tools/build-arrabha-pages.mjs
// tests/arrabha-pages.test.mjs fails while a page or a block differs from what this script writes. Output uses LF line endings.
import { HEAD_META } from './lib/headmeta.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = 'sarmadiq9090-coder';
const REL = `https://github.com/${OWNER}/arrabha-releases/releases/download`;
export const PENDING = 'SHA256_PENDING';
const START = name => `<!-- tools/build-arrabha-pages.mjs: ${name} -->`;
const END = '<!-- /tools/build-arrabha-pages.mjs -->';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function load() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/arrabha.json'), 'utf8'));
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/arabic-games.json'), 'utf8'));
  const v = data.desktop.version, pv = data.phone.version;
  return {
    d: { ...data.desktop, exe: `Arrabha-Setup-${v}.exe`, url: `${REL}/v${v}/Arrabha-Setup-${v}.exe`, shaUrl: `${REL}/v${v}/Arrabha-Setup-${v}.exe.sha256` },
    p: { ...data.phone, apk: `arrabha-remote-${pv}.apk`, url: `${REL}/remote-v${pv}/arrabha-remote-${pv}.apk` },
    lib: cat.library
  };
}

/* ---------- text ---------- */
const T = {
  en: {
    dir: 'ltr', locale: 'en_US', home: 'FastKiwi', skip: 'Skip to content', back: '← Windows apps', pre: '../', hub: 'windows/', self: 'arrabha/', other: ['ar/arrabha/', 'العربية', 'ar'],
    foot: ['© 2026 FastKiwi — free, light apps that speak Arabic', 'Privacy', 'Support', 'What’s new', 'Official downloads'],
    title: 'Arrabha translates PC games into Arabic | FastKiwi',
    desc: 'Arrabha is a free Windows program that translates PC games into Arabic on your own PC, with AI models that run locally. Download it here, with its Android remote-control app.',
    crumbs: ['FastKiwi', 'Windows apps', 'Arrabha'],
    social: 'social-en.png'
  },
  ar: {
    dir: 'rtl', locale: 'ar_AR', home: 'فاست كيوي', skip: 'تخطَّ إلى المحتوى', back: '→ تطبيقات ويندوز', pre: '../../', hub: 'ar/windows/', self: 'ar/arrabha/', other: ['arrabha/', 'English', 'en'],
    foot: ['© 2026 فاست كيوي — برامج مجانية خفيفة بالعربية', 'الخصوصية', 'الدعم', 'ما الجديد', 'التنزيلات الرسمية'],
    title: 'عرّبها: تعريب ألعاب الكمبيوتر إلى العربية | FastKiwi',
    desc: 'عرّبها برنامج ويندوز مجاني يعرّب ألعاب الكمبيوتر إلى العربية على جهازك أنت، بنماذج ذكاء اصطناعي تعمل محلياً. نزّله من هنا مع تطبيق الأندرويد للتحكم به من الهاتف.',
    crumbs: ['فاست كيوي', 'تطبيقات ويندوز', 'عرّبها'],
    social: 'social-ar.png'
  }
};

/* the shared icon sprite is the one on windows/ (so a new icon needs no change here) */
function sprite() {
  const html = fs.readFileSync(path.join(ROOT, 'windows/index.html'), 'utf8');
  const m = html.match(/<svg width="0" height="0"[\s\S]*?<\/svg>/);
  if (!m) throw new Error('windows/index.html: no icon sprite');
  return m[0];
}

function body(lang, { d, p }) {
  const ar = lang === 'ar', pre = T[lang].pre;
  const L = (en, a) => (ar ? a : en);
  const size = d => (ar ? d.size_ar : d.size_en);
  const sha = (s, label) => `<code class="sha"${s === PENDING ? ' lang="en"' : ''}>${esc(s)}</code>`;
  const bdi = s => `<bdi>${s}</bdi>`;
  const out = [];
  out.push(`<a class="back" href="${pre}${T[lang].hub}">${T[lang].back}</a>`);
  out.push(`<div class="page-head"><span class="sticker cut" style="background:var(--aqua)"><svg aria-hidden="true" focusable="false"><use href="#i-words"/></svg></span><div><h1>${L('Arrabha', 'عرّبها')}</h1><p class="hand-line">${L('→ Translate PC games into Arabic, on your own PC', '← عرّب ألعاب الكمبيوتر إلى العربية، على جهازك أنت')}</p></div></div>`);
  out.push(`<p class="lead">${L(
    'Arrabha is a free Windows program that translates PC games into Arabic. You pick a game, and Arrabha finds its text, translates it with AI models that run on your own PC, and puts the Arabic back into the game, keeping a backup so you can undo it.',
    'عرّبها برنامج ويندوز مجاني يعرّب ألعاب الكمبيوتر إلى العربية. تختار اللعبة، فيجد البرنامج نصوصها ويترجمها بنماذج ذكاء اصطناعي تعمل على جهازك أنت، ثم يعيد النص العربي إلى اللعبة مع نسخة احتياطية تستطيع الرجوع إليها.')}</p>`);

  /* download */
  out.push(`<section class="dt" id="download">
      <h2>${L('Download', 'التنزيل')}</h2>
      <div class="dt-actions"><a class="get dark" href="${d.url}" download>${L(`Download for Windows (${size(d)})`, `نزّل لـ Windows (${size(d)})`)}</a><a class="more" href="#install">${L('How to install →', 'طريقة التثبيت ←')}</a><ul class="chips" aria-label="${L('Requirements', 'المتطلبات')}"><li class="fact cut" style="background:var(--lime)">${L('Version', 'الإصدار')} ${esc(d.version)}</li><li class="fact cut" style="background:var(--sun)">${L('Windows 10 and 11, 64-bit', 'ويندوز 10 و11، 64 بت')}</li><li class="fact cut" style="background:var(--blue)">${L('Free', 'مجاني')}</li></ul></div>
      <p>${L('The installer’s SHA-256:', 'بصمة SHA-256 للمثبّت:')}</p>
      ${sha(d.sha256)}
      <p>${L(`The same fingerprint is in <a href="${d.shaUrl}">${d.exe}.sha256</a>, next to the installer on GitHub. Compare it with the file you downloaded before you run it.`, `البصمة نفسها في الملف <a href="${d.shaUrl}"><bdi>${d.exe}.sha256</bdi></a> بجانب المثبّت على GitHub. قارنها ببصمة الملف الذي نزّلته قبل أن تشغّله.`)}</p>
    </section>`);

  /* what it does */
  out.push(`<section class="dt">
      <h2>${L('What does it do?', 'ماذا يفعل البرنامج؟')}</h2>
      <div class="groups"><div class="group" style="--r:-1deg"><span class="tape lime"></span><h3>${L('Translates a game', 'يعرّب اللعبة')}</h3><ul class="ticks"><li>${L('Finds the game’s text and translates it with AI that runs on your PC, with no account and no per-word cost', 'يجد نصوص اللعبة ويترجمها بذكاء اصطناعي يعمل على جهازك، بلا حساب ولا تكلفة على الكلمات')}</li><li>${L('Puts the Arabic back into the game with a joined-up Arabic font, and keeps a backup of the original files', 'يعيد العربية إلى اللعبة بخط عربي متصل، ويحتفظ بنسخة احتياطية من الملفات الأصلية')}</li><li>${L('Shows what it will do before it starts; online games protected by anti-cheat are handled more carefully, or not at all', 'يريك ما سيفعله قبل أن يبدأ، والألعاب على الإنترنت المحمية بمضاد الغش يتعامل معها بحذر أكبر أو لا يغيّرها')}</li></ul></div><div class="group" style="--r:0.8deg"><span class="tape pink"></span><h3>${L('Fits your own PC', 'يناسب جهازك')}</h3><ul class="ticks"><li>${L('Finds the games you have installed, from Steam and other stores', 'يجد الألعاب المثبّتة عندك من Steam ومن متاجر أخرى')}</li><li>${L('Takes your corrections to a line and remembers them for the next lines', 'يأخذ تصحيحك لأي سطر ويتذكّره في بقية الأسطر')}</li><li>${L('A queue for several games, with the time it needs', 'طابور لعدة ألعاب مع الوقت الذي يحتاجه')}</li></ul></div></div>
    </section>`);

  /* requirements */
  out.push(`<section class="dt" id="requirements">
      <h2>${L('What your PC needs', 'ما يحتاجه جهازك')}</h2>
      <div class="groups"><div class="group" style="--r:-0.6deg"><span class="tape blue"></span><h3>${L('The PC', 'الجهاز')}</h3><ul class="ticks"><li>${L('Windows 10 or 11, 64-bit', 'ويندوز 10 أو 11، 64 بت')}</li><li>${L('A strong PC: about 32 GB of RAM and a graphics card with plenty of memory. An NVIDIA card is recommended for the local AI translation', 'جهاز قوي: نحو 32 غيغابايت من الذاكرة، وبطاقة رسوميات ذات ذاكرة كبيرة. يُنصح ببطاقة <bdi>NVIDIA</bdi> لتسريع الترجمة بالذكاء الاصطناعي المحلي')}</li><li>${L('If your PC is not enough, Arrabha says so and offers another way', 'إن لم يكفِ جهازك فيخبرك البرنامج بذلك ويعرض عليك طريقة أخرى')}</li></ul></div><div class="group" style="--r:0.8deg"><span class="tape lime"></span><h3>${L('Space and internet', 'المساحة والإنترنت')}</h3><ul class="ticks"><li>${L('About 40 GB of free disk space for the AI models, downloaded once, the first time you start', 'نحو 40 غيغابايت فارغة على القرص لنماذج الذكاء الاصطناعي، وتُنزَّل مرة واحدة عند أول تشغيل')}</li><li>${L('An internet connection for that first setup and for updates; after it, the translation itself runs on your PC', 'اتصال بالإنترنت لذلك الإعداد الأول وللتحديثات؛ وبعده تعمل الترجمة نفسها على جهازك')}</li><li>${L('Free, with no ads and no account', 'مجاني، بلا إعلانات ولا حساب')}</li></ul></div></div>
    </section>`);

  /* install */
  out.push(`<section class="howto" id="install">
      <h2>${L('How do I install it?', 'كيف أثبّته؟')}</h2>
      <ol>
        <li><b>${L('Download the installer', 'نزّل المثبّت')}</b><span>${L('Press “Download for Windows” above.', 'اضغط «نزّل لـ Windows» أعلاه.')}</span></li>
        <li><b>${L('Run it', 'شغّله')}</b><span>${L('Open the file. If Windows warns you, see “Why does Windows warn me?” below.', 'افتح الملف. إن حذّرك ويندوز فاقرأ «لماذا يحذّرني ويندوز؟» أدناه.')}</span></li>
        <li><b>${L('Pick a game', 'اختر لعبة')}</b><span>${L('On the first start Arrabha asks to download the AI models it needs. After that, choose a game.', 'عند أول تشغيل يطلب البرنامج تنزيل نماذج الذكاء الاصطناعي التي يحتاجها. بعد ذلك اختر لعبة.')}</span></li>
      </ol>
    </section>`);

  /* SmartScreen */
  out.push(`<section class="dt" id="antivirus">
      <h2>${L('Why does Windows warn me?', 'لماذا يحذّرني ويندوز؟')}</h2>
      <p>${L('The installer is not code-signed yet, so Windows SmartScreen may warn before it runs (“Windows protected your PC”). That is because the program is new and unsigned, not because the file is known to be harmful.', 'برنامج التثبيت غير موقّع رقمياً بعد، لذا قد يحذّر <bdi>SmartScreen</bdi> في ويندوز قبل تشغيله (<bdi>Windows protected your PC</bdi>). السبب أن البرنامج جديد وغير موقّع، لا أن الملف معروف بضرره.')}</p>
      <p>${L('First check that the file’s SHA-256 matches the one in the Download section, then choose “More info” and “Run anyway”. Some antivirus programs may also warn about a new unsigned program.', 'تحقق أولاً أن بصمة <bdi>SHA-256</bdi> للملف تطابق البصمة في قسم التنزيل، ثم اختر «مزيد من المعلومات» ثم «تشغيل على أي حال». وقد تنبّه بعض برامج الحماية أيضاً من برنامج جديد غير موقّع.')}</p>
    </section>`);

  /* phone */
  out.push(`<section class="dt" id="phone">
      <h2>${L('Arrabha Remote: the Android app', 'عرّبها على الهاتف: تطبيق أندرويد')}</h2>
      <p>${L('A small free Android app that controls Arrabha on your PC from your phone: see your games and how far each translation has got, start one, and get a notice when a game is finished.', 'تطبيق أندرويد صغير ومجاني يتحكم في عرّبها على جهازك من هاتفك: ترى ألعابك وأين وصلت كل ترجمة، وتبدأ ترجمة، ويصلك إشعار حين تنتهي اللعبة.')}</p>
      <div class="dt-actions"><a class="get dark" href="${p.url}">${L(`Download APK (${p.size_en})`, `نزّل APK (${p.size_ar})`)}</a><a class="more" href="${pre}${ar ? 'ar/' : ''}phone/#arrabha-remote">${L('More on the phone apps page →', 'المزيد في صفحة تطبيقات الهاتف ←')}</a><ul class="chips" aria-label="${L('Requirements', 'المتطلبات')}"><li class="fact cut" style="background:var(--lime)">${L('Version', 'الإصدار')} ${esc(p.version)}</li><li class="fact cut" style="background:var(--sun)">${L('Android 8.0 or later', 'أندرويد 8.0 أو أحدث')}</li><li class="fact cut" style="background:var(--blue)">${L('Free', 'مجاني')}</li></ul></div>
      <p>${L('The APK’s SHA-256:', 'بصمة SHA-256 لملف APK:')}</p>
      ${sha(p.sha256)}
      <h3>${L('How does the phone pair with the PC?', 'كيف يرتبط الهاتف بالجهاز؟')}</h3>
      <ol class="ticks"><li>${L('In Arrabha on your PC, turn on phone control. It is off until you do. Arrabha then shows a QR code and a short 8-digit code.', 'في عرّبها على جهازك شغّل التحكم من الهاتف. هو مطفأ حتى تشغّله أنت. فيعرض البرنامج رمز QR ورمزاً قصيراً من 8 أرقام.')}</li><li>${L('Install Arrabha Remote on your phone (allow your browser to install apps if it asks) and open it.', 'ثبّت تطبيق عرّبها على هاتفك (واسمح لمتصفحك بتثبيت التطبيقات إن سأل) وافتحه.')}</li><li>${L('Press “Pair your phone” and scan the code shown on the PC, or type the 8-digit code instead. A code works once and expires after 5 minutes, so keep it private. After pairing, the phone finds your PC by itself.', 'اضغط «اربط هاتفك» وامسح الرمز الظاهر على الجهاز، أو اكتب الرمز المكوّن من 8 أرقام بدلاً منه. يعمل الرمز مرة واحدة وينتهي بعد 5 دقائق، فلا تشاركه مع أحد. وبعد الربط يجد الهاتف جهازك بنفسه.')}</li></ol>
    </section>`);

  /* privacy */
  out.push(`<section class="dt" id="privacy">
      <div class="privacy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4" stroke-linecap="round"/></svg><div><b>${L('Privacy in short', 'الخصوصية باختصار')}</b><p>${L('The translation runs on your PC with local models; there is no account, no ads and no analytics. Arrabha does reach the internet for a few things: it checks GitHub for updates, downloads its tools and AI models (from GitHub and Hugging Face), and looks the game up on public sites such as Wikipedia, Steam and PCGamingWiki to understand its story, sending only the game’s name. Three things are optional: phone notifications through ntfy.sh and phone control through a Cloudflare tunnel (both off until you turn them on), and online AI review tools that you have installed and signed in to yourself (off until you agree; they send game lines and their translation to that company, with your own account). Every connection is listed on the <a href="' + pre + 'privacy/#arrabha">Privacy page</a>.', 'تعمل الترجمة على جهازك بنماذج محلية؛ لا حساب ولا إعلانات ولا تحليلات. لكن البرنامج يتصل بالإنترنت لأمور قليلة: يفحص GitHub بحثاً عن التحديثات، وينزّل أدواته ونماذج الذكاء الاصطناعي (من GitHub و<bdi>Hugging Face</bdi>)، ويبحث عن اللعبة في مواقع عامة مثل <bdi>Wikipedia</bdi> و<bdi>Steam</bdi> و<bdi>PCGamingWiki</bdi> ليفهم قصتها، ولا يرسل إلا اسم اللعبة. وثلاثة أمور اختيارية: إشعارات الهاتف عبر <bdi>ntfy.sh</bdi> والتحكم من الهاتف عبر نفق <bdi>Cloudflare</bdi> (كلاهما مطفأ حتى تشغّله)، وأدوات المراجعة بالذكاء الاصطناعي على الإنترنت التي ثبّتّها وسجّلت الدخول إليها بنفسك (مطفأة حتى توافق؛ وترسل أسطراً من اللعبة وترجمتها إلى شركة الأداة بحسابك أنت). كل اتصال مذكور في <a href="' + pre + 'ar/privacy/#arrabha">صفحة الخصوصية</a>.')}</p></div></div>
    </section>`);

  /* before you start + library */
  out.push(`<section class="dt">
      <div class="privacy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4" stroke-linecap="round"/></svg><div><b>${L('Before you start', 'قبل أن تبدأ')}</b><p>${L('Translations made with Arrabha are unofficial and not made or endorsed by the games’ makers. AI models write them, so a few lines may read oddly. If a game is updated, its translation may need to be made again.', 'التعريبات التي يصنعها البرنامج غير رسمية وليست من صانعي الألعاب ولا بموافقتهم. تكتبها نماذج الذكاء الاصطناعي، فقد تجد جملاً غير موفّقة. وإن حُدّثت اللعبة فقد يلزم إعادة التعريب.')}</p></div></div>
    </section>`);
  out.push(`<section class="dt">
      <h2>${L('Arrabha and Arrabha Library', 'عرّبها ومكتبة عرّبها')}</h2>
      <p>${L('They are two separate apps. Arrabha makes a translation on your PC. <a href="' + pre + 'arrabha-library/">Arrabha Library</a> installs, in one click, the ready-made Arabic localizations we publish.', 'هما برنامجان منفصلان. عرّبها يصنع الترجمة على جهازك، أما <a href="' + pre + 'arrabha-library/ar/">مكتبة عرّبها</a> فتثبّت بنقرة واحدة التعريبات الجاهزة التي ننشرها.')}</p>
      <a class="more" href="${pre}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}">${L('About Arrabha Library →', 'عن مكتبة عرّبها ←')}</a>
    </section>`);
  return out.join('\n    ');
}

export function page(lang, ctx) {
  const t = T[lang], { d, p } = ctx, ar = lang === 'ar', pre = t.pre;
  const url = `https://fastkiwi.app/${t.self}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: ar ? 'عرّبها' : 'Arrabha', alternateName: ar ? 'Arrabha' : 'عرّبها',
    operatingSystem: 'Windows (x64)', applicationCategory: 'GameApplication', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    inLanguage: 'ar', softwareVersion: d.version, downloadUrl: d.url, url,
    publisher: { '@type': 'Organization', '@id': 'https://fastkiwi.app/#org', name: 'FastKiwi', url: 'https://fastkiwi.app/' }
  };
  const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: t.crumbs.map((n, i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: ['https://fastkiwi.app/' + (ar ? 'ar/' : ''), 'https://fastkiwi.app/' + t.hub, url][i] })) };
  const alt = (h, l) => `<link rel="alternate" hreflang="${h}" href="https://fastkiwi.app/${l}">`;
  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
${HEAD_META}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.desc)}">
<link rel="canonical" href="${url}">
${alt('ar', 'ar/arrabha/')}
${alt('en', 'arrabha/')}
${alt('x-default', 'arrabha/')}
<meta name="theme-color" content="#123B2A">
<meta name="color-scheme" content="light">
<link rel="icon" href="${pre}img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="${pre}img/apple-touch-icon.png">
<link rel="manifest" href="${pre}site.webmanifest">
<link rel="preload" href="${pre}fonts/lalezar-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${pre}fonts/mada-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${pre}fk.css">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FastKiwi">
<meta property="og:locale" content="${t.locale}">
<meta property="og:title" content="${esc(t.title)}">
<meta property="og:description" content="${esc(t.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://fastkiwi.app/img/${t.social}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
${JSON.stringify(ld)}
</script>
<script type="application/ld+json">
${JSON.stringify(bc)}
</script>
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
${sprite()}
<div class="page">
  <div class="wrap">
    <header class="nav">
      <a class="brand" href="${pre}${ar ? 'ar/' : ''}"><svg aria-hidden="true" focusable="false"><use href="#kiwi"/></svg>${t.home}</a>
      <a class="lang" href="${pre}${t.other[0]}" hreflang="${t.other[2]}" lang="${t.other[2]}">${t.other[1]}</a>
    </header>

  <main id="main">
    ${body(lang, ctx)}
  </main>
    <footer>
      <span>${t.foot[0]}</span>
      <a href="${pre}${ar ? 'ar/' : ''}privacy/">${t.foot[1]}</a><a href="${pre}${ar ? 'ar/' : ''}support/">${t.foot[2]}</a><a href="${pre}${ar ? 'ar/' : ''}releases/">${t.foot[3]}</a><a href="${pre}${ar ? 'ar/' : ''}downloads/">${t.foot[4]}</a>
    </footer>
  </div>
</div>
<script src="${pre}fk.js" defer></script>
</body>
</html>
`;
}

/* ---------- blocks on the other pages ---------- */
/** The block of one page: [file, marker name, anchor (the block goes BEFORE the first match of it), text] */
export function blocks(ctx) {
  const { d, p, lib } = ctx, out = [];
  const libUrl = lib.download, libMb = Math.round(lib.size / 1048576);
  for (const lang of ['en', 'ar']) {
    const ar = lang === 'ar', pre = ar ? '../../' : '../', sp = ar ? 'ar/' : '', L = (en, a) => (ar ? a : en), f = x => (ar ? 'ar/' : '') + x;
    /* windows: the Arrabha card, before the «soon» card */
    out.push([f('windows/index.html'), 'windows-card', '      <article class="appcard soon"', `      <article class="appcard" style="--r:-1.1deg">
        <span class="tape blue"></span>
        <span class="ver">${L('Version', 'إصدار')}<b>${esc(d.version)}</b></span>
        <div class="ac-head"><span class="big-ico cut" style="background:var(--aqua)"><svg aria-hidden="true" focusable="false"><use href="#i-words"/></svg></span><div><h2>${L('Arrabha™', 'عرّبها <span class="sub-name"><bdi lang="en">Arrabha™</bdi></span>')}</h2><p class="hand">${L('Translates your PC games into Arabic', 'يعرّب ألعاب جهازك إلى العربية')}</p></div></div>
        <p class="desc">${L('Translates PC games into Arabic on your own PC, with AI models that run locally, and puts the Arabic back into the game.', 'يعرّب ألعاب الكمبيوتر إلى العربية على جهازك أنت بنماذج ذكاء اصطناعي محلية، ويعيد النص العربي إلى اللعبة.')}</p>
        <ul class="ticks"><li>${L('Keeps a backup of the game’s original files', 'يحتفظ بنسخة احتياطية من ملفات اللعبة الأصلية')}</li><li>${L('Runs on your PC: no account, no ads', 'يعمل على جهازك: بلا حساب ولا إعلانات')}</li><li>${L('Has an Android app to control it from your phone', 'له تطبيق أندرويد للتحكم به من هاتفك')}</li></ul>
        <div class="actions"><a class="get dark" href="${d.url}" download>${L('Direct download', 'تنزيل مباشر')}</a><a class="more" href="${pre}${sp}arrabha/">${L('Details →', 'التفاصيل ←')}<span class="sr-only"> ${L('Arrabha', 'عرّبها')}</span></a></div>
      </article>`]);
    /* phone: the Arrabha Remote card, after the last card (before the closing of the cards section) */
    out.push([f('phone/index.html'), 'phone-card', '    </section>\n    <section class="howto">', `      <article class="mcard" id="arrabha-remote" style="--r:-0.8deg">
        <span class="tape lime"></span>
        <div class="phone-mock" aria-hidden="true"><div class="screen scan"><div class="doc"><i></i><i></i><i></i><i></i><i></i><span class="h tl"></span><span class="h tr"></span><span class="h bl"></span><span class="h br"></span></div><div class="shutter"></div></div></div>
        <div class="mbody">
          <span class="ver">${L('Version', 'إصدار')}<b>${esc(p.version)}</b></span>
          <div class="ac-head"><span class="big-ico cut" style="background:var(--lime)"><svg aria-hidden="true" focusable="false"><use href="#i-words"/></svg></span><div><h2>${L('Arrabha Remote™', 'عرّبها على الهاتف <span class="sub-name"><bdi lang="en">Arrabha Remote™</bdi></span>')}</h2><p class="hand">${L('Your game translations, from your phone', 'تعريب ألعابك من هاتفك')}</p></div></div>
          <p class="desc">${L('Controls Arrabha, the game translator on your PC, from your phone: see the games and their progress, start a translation and get a notice when it is done.', 'يتحكم في عرّبها، مُعرِّب الألعاب على جهازك، من هاتفك: ترى الألعاب وتقدّمها، وتبدأ ترجمة، ويصلك إشعار حين تنتهي.')}</p>
          <ul class="ticks"><li>${L('Pair once: scan the code Arrabha shows on the PC, or type its 8-digit code', 'تربطه مرة واحدة: امسح الرمز الذي يعرضه عرّبها على الجهاز، أو اكتب رمزه من 8 أرقام')}</li><li>${L('Needs Arrabha on your PC, with phone control turned on (it is off by default)', 'يحتاج عرّبها على جهازك مع تشغيل التحكم من الهاتف (هو مطفأ افتراضياً)')}</li><li>${L('No ads, no accounts, no trackers', 'بلا إعلانات ولا حسابات ولا متتبعات')}</li></ul>
          <p class="req">${L('Android 8.0 or later', 'أندرويد 8.0 أو أحدث')}</p>
          <div class="actions"><a class="get dark" href="${p.url}">${L(`Download APK (${p.size_en})`, `نزّل APK (${p.size_ar})`)}</a><a class="more" href="${pre}${sp}arrabha/#phone">${L('Details →', 'التفاصيل ←')}<span class="sr-only"> ${L('Arrabha Remote', 'عرّبها على الهاتف')}</span></a></div>
        </div>
      </article>
`]);
    /* downloads: official sources, before InstaConvert's «coming soon» card */
    const row = (src, dt, dd) => `    <div data-src="${src}"><dt>${dt}</dt><dd>${dd}</dd></div>`;
    const sec = (id, icon, title, sub, rows) => `<section class="card od-app" id="${id}" aria-labelledby="${id}-title">
  <div class="app-top"><img class="squircle" src="${pre}img/${id}.svg" width="44" height="44" alt=""><h3 id="${id}-title">${title} <span class="sub">${sub}</span></h3></div>
  <dl class="od-src">
${rows.join('\n')}
  </dl>
</section>
`;
    const gh = (repo, label) => `<a href="https://github.com/${OWNER}/${repo}/releases" data-github>${label}</a>`;
    out.push([f('downloads/index.html'), 'downloads-cards', '<section class="card od-app od-soon" id="instaconvert"',
      sec('arrabha-library', 'coral', L('Arrabha Library™', 'مكتبة عرّبها <bdi lang="en">Arrabha Library™</bdi>'), L('Arabic game localizations', 'تعريبات الألعاب العربية'), [
        row('site', L('On this site', 'في هذا الموقع'), `<a href="${pre}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}">${L('Arrabha Library page', 'صفحة مكتبة عرّبها')}</a> · <a href="${pre}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}#antivirus">${L('SHA-256 and antivirus warnings', 'البصمة وتنبيهات برامج الحماية')}</a>`),
        row('github', 'GitHub', gh('arrabha-library', L('Arrabha Library releases on GitHub', 'إصدارات مكتبة عرّبها على GitHub'))),
        row('sha256', 'SHA-256', `${L(`Version ${esc(lib.version)} installer:`, `مثبّت الإصدار ${esc(lib.version)}:`)} <code class="sha">${esc(lib.sha256)}</code>`),
        row('windows', 'Windows', L(`One installer (about ${libMb} MB) for Windows 10 and 11, 64-bit. Not in Microsoft Store or winget.<br><span class="od-state">Updates: the app tells you when a new version is out.</span>`, `مثبّت واحد (نحو ${libMb} م.ب) لويندوز 10 و11، 64 بت. ليس في Microsoft Store ولا winget.<br><span class="od-state">التحديثات: يخبرك البرنامج حين يصدر إصدار جديد.</span>`))]) +
      sec('arrabha', 'aqua', L('Arrabha™', 'عرّبها <bdi lang="en">Arrabha™</bdi>'), L('Game translator', 'مُعرِّب الألعاب'), [
        row('site', L('On this site', 'في هذا الموقع'), `<a href="${pre}${sp}arrabha/">${L('Arrabha page', 'صفحة عرّبها')}</a> · <a href="${pre}${sp}arrabha/#antivirus">${L('SHA-256 and SmartScreen', 'البصمة وتحذير SmartScreen')}</a>`),
        row('github', 'GitHub', gh('arrabha-releases', L('Arrabha releases on GitHub', 'إصدارات عرّبها على GitHub'))),
        row('sha256', 'SHA-256', `<a href="${d.shaUrl}">${d.exe}.sha256</a> ${L('of version', 'للإصدار')} ${esc(d.version)}`),
        row('windows', 'Windows', L(`One installer (${d.size_en}) for Windows 10 and 11, 64-bit, that is not code-signed, so Windows SmartScreen may warn. Not in Microsoft Store or winget.<br><span class="od-state">Updates: the app checks GitHub and updates itself unless you turn that off.</span>`, `مثبّت واحد (${d.size_ar}) لويندوز 10 و11، 64 بت، وهو غير موقّع رقمياً فقد يحذّر SmartScreen. ليس في Microsoft Store ولا winget.<br><span class="od-state">التحديثات: يفحص البرنامج GitHub ويحدّث نفسه ما لم تطفئ ذلك.</span>`))]) +
      sec('arrabha-remote', 'lime', L('Arrabha Remote™', 'عرّبها على الهاتف <bdi lang="en">Arrabha Remote™</bdi>'), L('Control Arrabha from Android', 'التحكم في عرّبها من أندرويد'), [
        row('site', L('On this site', 'في هذا الموقع'), `<a href="${pre}${sp}arrabha/#phone">${L('Arrabha Remote on the Arrabha page', 'عرّبها على الهاتف في صفحة عرّبها')}</a> · <a href="${pre}${sp}phone/#arrabha-remote">${L('Phone apps', 'تطبيقات الهاتف')}</a>`),
        row('github', 'GitHub', gh('arrabha-releases', L('Arrabha Remote releases on GitHub', 'إصدارات عرّبها على الهاتف على GitHub'))),
        row('sha256', 'SHA-256', `${L(`Version ${esc(p.version)} APK:`, `ملف APK للإصدار ${esc(p.version)}:`)} <code class="sha">${esc(p.sha256)}</code>`),
        row('android', 'Android', L('An APK for Android 8.0 or later, from this site and GitHub only. Not on Google Play.<br><span class="od-state">Updates: the app checks GitHub once a day when it opens.</span>', 'ملف APK لأندرويد 8.0 أو أحدث، من هذا الموقع وGitHub فقط. ليس على Google Play.<br><span class="od-state">التحديثات: يفحص التطبيق GitHub مرة في اليوم عند فتحه.</span>'))]) + '\n']);
    /* releases: static entries (the page's other apps read GitHub's API; Arrabha's two repos mix program and phone releases) */
    const rel = (id, icon, title, sub, page, files, note) => `  <section id="${id}" class="rp-app" aria-labelledby="${id}-title">
      <div class="rp-top">
        <img class="squircle" src="${pre}img/${id}.svg" width="56" height="56" alt="">
        <h2 id="${id}-title">${title} <span class="sub">${sub}</span></h2>
        <a class="btn btn-ghost btn-sm" href="${page}">${L('App page', 'صفحة التطبيق')}<span class="sr-only"> · ${sub}</span></a>
      </div>
      <div class="rp-body"><p class="fine">${note}</p><ul class="dl-files">${files}</ul></div>
  </section>
`;
    out.push([f('releases/index.html'), 'releases-sections', '  <p class="note rp-note">',
      rel('arrabha-library', 'coral', L('Arrabha Library™', 'مكتبة عرّبها'), L('Arabic game localizations', 'تعريبات الألعاب العربية'), `${pre}${ar ? 'arrabha-library/ar/' : 'arrabha-library/'}`,
        `<li><a href="${libUrl}">ArrabhaLibrary-Setup-${esc(lib.version)}.exe</a></li>`, L(`Latest version: ${esc(lib.version)}. Release notes and older versions are on GitHub.`, `آخر إصدار: ${esc(lib.version)}. ملاحظات الإصدار والإصدارات الأقدم على GitHub.`) + ` ${gh('arrabha-library', L('Arrabha Library releases on GitHub', 'إصدارات مكتبة عرّبها على GitHub'))}`) +
      rel('arrabha', 'aqua', L('Arrabha™', 'عرّبها'), L('Game translator', 'مُعرِّب الألعاب'), `${pre}${sp}arrabha/`,
        `<li><a href="${d.url}">${d.exe}</a></li><li><a href="${p.url}">${p.apk}</a> (${L('Android remote app', 'تطبيق الهاتف')})</li>`, L(`Latest versions: Arrabha ${esc(d.version)} for Windows, Arrabha Remote ${esc(p.version)} for Android. Release notes are on GitHub.`, `آخر الإصدارات: عرّبها ${esc(d.version)} لويندوز، وعرّبها على الهاتف ${esc(p.version)} لأندرويد. ملاحظات الإصدار على GitHub.`) + ` ${gh('arrabha-releases', L('Arrabha releases on GitHub', 'إصدارات عرّبها على GitHub'))}`)]);
  }
  return out;
}

/** html with the block (re)written between its markers; a first run inserts it before `anchor`. */
export function putBlock(html, name, anchor, text) {
  const block = `${START(name)}\n${text.replace(/\n$/, '')}\n${END}\n`;
  const a = html.indexOf(START(name));
  if (a >= 0) {
    const b = html.indexOf(END, a);
    if (b < 0) throw new Error(`${name}: start marker without an end marker`);
    return html.slice(0, a) + block + html.slice(b + END.length + 1);
  }
  const i = html.indexOf(anchor);
  if (i < 0 || html.indexOf(anchor, i + 1) >= 0) throw new Error(`${name}: anchor not found exactly once`);
  return html.slice(0, i) + block + html.slice(i);
}

/** { path: text } of everything this script writes. */
export function build() {
  const ctx = load(), out = {};
  out['arrabha/index.html'] = page('en', ctx);
  out['ar/arrabha/index.html'] = page('ar', ctx);
  for (const [file, name, anchor, text] of blocks(ctx)) {
    const cur = out[file] ?? fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
    out[file] = putBlock(cur, name, anchor, text);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [file, text] of Object.entries(build())) {
    const p = path.join(ROOT, file);
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') !== text) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); console.log('wrote', file); }
  }
}
