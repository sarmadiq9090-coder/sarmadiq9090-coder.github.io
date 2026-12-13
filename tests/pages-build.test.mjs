// What GitHub Pages publishes (tools/build-pages.mjs, .github/workflows/pages.yml): no internal file, every file the pages load, and the
// <meta> Content-Security-Policy and referrer policy on every FastKiwi page (tools/lib/headmeta.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, internal } from '../tools/build-pages.mjs';
import { CSP, REFERRER, EXEMPT } from '../tools/lib/headmeta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-pages-'));
const files = build(out);

test('the published folder holds no internal file', () => {
  for (const p of ['CLAUDE.md', 'README.md', 'package.json', 'package-lock.json', 'docs/apps-data.md', 'tests/qa.mjs', '.github/workflows/pages.yml', '.gitignore', 'tools/build-pages.mjs', 'tools/translators-page.mjs', 'tools/lib/headmeta.mjs'])
    assert.ok(!fs.existsSync(path.join(out, p)), `${p} is not published`);
  assert.deepEqual(files.filter(internal), []);
  assert.ok(!files.some(f => /^(docs|tests|\.github)\//.test(f)));
});

test('what the site needs is published: CNAME, 404, the IndexNow key, the data files the apps read, the Toolbox', () => {
  for (const p of ['CNAME', '404.html', 'index.html', 'robots.txt', 'sitemap.xml', 'llms.txt', '965c86191a799732a28a31772e96c023.txt', 'data/arabic-games.json', 'data/arabic-numbers.json', 'data/apps.json',
    'tools/index.html', 'tools/pdf/index.html', 'tools/sw.js', 'tools/lib/i18n.js', 'tafqit/Tafqit.bas', 'img/favicon.svg'])
    assert.ok(fs.existsSync(path.join(out, p)), `${p} is published`);
});

test('every local file a published page links, loads or runs is in the published folder', () => {
  const missing = [];
  for (const f of files.filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    for (const m of html.matchAll(/(?<![-\w])(?:href|src)="([^"#?]+)[^"]*"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|arrabha:|data:|tel:|javascript:)/.test(u)) continue;
      const t = u.startsWith('/') ? path.join(out, u) : path.join(out, path.dirname(f), u);
      if (!fs.existsSync(t) && !fs.existsSync(path.join(t, 'index.html'))) missing.push(`${f} -> ${u}`);
    }
  }
  assert.deepEqual(missing.filter(x => !/^(arabic-file-search|Remember-Me)\//.test(x.split(' -> ')[1].replace(/^(\.\.\/|\/)+/, ''))), [], 'local references resolve (the sibling repositories\' pages arabic-file-search/ and Remember-Me/ are served by their own Pages)');
});

test('the Content-Security-Policy and referrer <meta> are on every FastKiwi page, exactly as tools/lib/headmeta.mjs says', () => {
  const pages = tracked.filter(f => f.endsWith('.html') && !EXEMPT(f));
  assert.ok(pages.length > 60);
  for (const f of pages) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`), `${f}: CSP meta`);
    assert.ok(html.includes(`<meta name="referrer" content="${REFERRER}">`), `${f}: referrer meta`);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>/, `${f}: no inline script (the policy would block it)`);
    assert.doesNotMatch(html, /\son[a-z]+="/, `${f}: no inline event handler`);
  }
  assert.doesNotMatch(CSP, /unsafe-eval|script-src[^;]*unsafe-inline|frame-ancestors|report-uri|sandbox/);
});

test('pages.yml publishes only the built folder and writes nothing to the repository', () => {
  const y = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(y, /node tools\/build-pages\.mjs _site/);
  assert.match(y, /path: _site\n/);
  assert.match(y, /^permissions:\n {2}contents: read\n {2}pages: write\n {2}id-token: write\n/m);
  assert.doesNotMatch(y, /git (push|commit)|contents: write/);
  for (const m of y.matchAll(/uses: (\S+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, `${m[1]} is pinned to a commit`);
});
