// The Arrabha pages (arrabha/, ar/arrabha/) and the Arrabha blocks on windows/, phone/, downloads/ and releases/ (both languages) are exactly
// what tools/build-arrabha-pages.mjs writes from data/arrabha.json (the one place with the versions) and the catalog's `library`.
// Runs with `npm run test:tools` (Site QA's full path only, like tests/game-pages.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, load, PENDING } from '../tools/build-arrabha-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const RELEASES = 'https://github.com/sarmadiq9090-coder/arrabha-releases/releases/download';

test('data/arrabha.json: versions, fingerprints and sizes are well formed (a not-yet-known fingerprint is the token SHA256_PENDING)', () => {
  const j = JSON.parse(rd('data/arrabha.json'));
  for (const k of ['desktop', 'phone']) {
    assert.match(j[k].version, /^\d+\.\d+\.\d+$/, `${k}.version is SemVer`);
    assert.ok(j[k].sha256 === PENDING || /^[0-9a-f]{64}$/.test(j[k].sha256), `${k}.sha256 is ${PENDING} or 64 hex characters`);
    assert.ok(j[k].size_en && j[k].size_ar, `${k}: a size text in both languages`);
  }
  assert.ok(Number.isInteger(j.phone.size) && j.phone.size > 0, 'the phone app states its size in bytes');
});

test('the committed Arrabha pages and blocks are what tools/build-arrabha-pages.mjs writes', () => {
  for (const [p, s] of Object.entries(build())) assert.equal(rd(p), s, `${p} is up to date: run node tools/build-arrabha-pages.mjs`);
});

test('the two pages: lang/dir, one h1, canonical and hreflang pair, links derived from the version, nothing off-site but GitHub release assets', () => {
  const { d, p } = load();
  for (const [lang, file, url] of [['en', 'arrabha/index.html', 'https://fastkiwi.app/arrabha/'], ['ar', 'ar/arrabha/index.html', 'https://fastkiwi.app/ar/arrabha/']]) {
    const html = rd(file);
    assert.match(html, new RegExp(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`));
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${file}: one h1`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    for (const [h, l] of [['ar', 'https://fastkiwi.app/ar/arrabha/'], ['en', 'https://fastkiwi.app/arrabha/']]) assert.ok(html.includes(`hreflang="${h}" href="${l}"`), `${file}: hreflang ${h}`);
    assert.ok(html.includes(`href="${RELEASES}/v${d.version}/Arrabha-Setup-${d.version}.exe"`), `${file}: installer link`);
    assert.ok(html.includes(`href="${RELEASES}/v${d.version}/Arrabha-Setup-${d.version}.exe.sha256"`), `${file}: .sha256 link`);
    assert.ok(html.includes(`href="${RELEASES}/remote-v${p.version}/arrabha-remote-${p.version}.apk"`), `${file}: APK link`);
    assert.ok(html.includes(p.sha256) && html.includes(String(d.sha256)), `${file}: both fingerprints`);
    for (const m of html.matchAll(/href="(https?:\/\/[^"]+)"/g)) {
      const u = new URL(m[1]);
      assert.ok(u.hostname === 'fastkiwi.app' || (u.hostname === 'github.com' && u.pathname.startsWith('/sarmadiq9090-coder/arrabha-releases/releases/download/')), `${file}: ${m[1]} is on fastkiwi.app or a release asset`);
    }
    assert.ok(/SmartScreen/.test(html), `${file}: the not-signed note`);
    assert.ok(!/open.source|مفتوح(?:ة)? المصدر/i.test(html), `${file}: no open-source claim (the program is proprietary)`);
  }
});

test('the other pages link the same versions; the Library card shows the catalog\'s Library version', () => {
  const { d, p, lib } = load();
  for (const f of ['windows/index.html', 'ar/windows/index.html']) {
    const html = rd(f);
    assert.ok(html.includes(`${RELEASES}/v${d.version}/Arrabha-Setup-${d.version}.exe`), `${f}: Arrabha installer`);
    const i = html.indexOf(lib.download), v = html.lastIndexOf('<span class="ver">', i);
    assert.ok(html.slice(v, html.indexOf('</span>', v)).includes(`<b>${lib.version}</b>`), `${f}: the Library card says ${lib.version}`);
  }
  for (const f of ['phone/index.html', 'ar/phone/index.html']) assert.ok(rd(f).includes(`remote-v${p.version}/arrabha-remote-${p.version}.apk`), `${f}: APK`);
  for (const f of ['downloads/index.html', 'ar/downloads/index.html', 'releases/index.html', 'ar/releases/index.html']) {
    const html = rd(f);
    assert.ok(html.includes(`v${d.version}/Arrabha-Setup-${d.version}.exe`), `${f}: Arrabha`);
    assert.ok(html.includes(`remote-v${p.version}`) || /Remote|الهاتف/.test(html), `${f}: Arrabha Remote`);
    assert.ok(html.includes(lib.version), `${f}: Arrabha Library ${lib.version}`);
  }
  const sm = rd('sitemap.xml');
  for (const u of ['https://fastkiwi.app/arrabha/', 'https://fastkiwi.app/ar/arrabha/']) assert.ok(sm.includes(`<loc>${u}</loc>`), `sitemap: ${u}`);
});
