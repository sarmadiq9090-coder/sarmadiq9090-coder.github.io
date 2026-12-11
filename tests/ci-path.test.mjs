// The light path of Site QA (tools/ci-path.mjs, tools/check-catalog-zips.mjs, .github/workflows/site-qa.yml): which changes may
// skip the long browser QA, and the zip check it runs instead. No network: the downloads are a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { choosePath, LIGHT_FILES } from '../tools/ci-path.mjs';
import { changedEntries, checkEntry } from '../tools/check-catalog-zips.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('choosePath: only the catalog (and its generated pages) is light; anything else, or nothing, is full', () => {
  assert.equal(choosePath(['data/arabic-games.json']), 'light');
  assert.equal(choosePath(['data/arabic-games.json', 'game-localizations/translators/index.html', 'ar/game-localizations/translators/index.html']), 'light');
  assert.equal(choosePath(['data/arabic-games.json', '']), 'light');
  for (const other of ['.github/workflows/site-qa.yml', '.github/workflows/catalog-pages.yml', 'tools/ci-path.mjs', 'tests/qa.mjs', 'tests/lib/catalog-rules.mjs',
    'data/arabic-games.schema.json', 'game-localizations/cat-mail-co/index.html', 'index.html', 'data/arabic-games.json.sig', 'Data/arabic-games.json', './data/arabic-games.json'])
    assert.equal(choosePath(['data/arabic-games.json', other]), 'full', other);
  assert.equal(choosePath(['game-localizations/translators/index.html']), 'full', 'generated pages alone are not a catalog change');
  assert.equal(choosePath([]), 'full'); assert.equal(choosePath(null), 'full');
  assert.deepEqual([...LIGHT_FILES].sort(), ['ar/game-localizations/translators/index.html', 'data/arabic-games.json', 'game-localizations/translators/index.html']);
});

test('ci-path CLI (dry run as the workflow calls it): reads git\'s list on stdin', () => {
  const run = input => execFileSync(process.execPath, ['tools/ci-path.mjs'], { cwd: ROOT, input, encoding: 'utf8' }).split('\n')[0];
  assert.equal(run('data/arabic-games.json\n'), 'path=light');
  assert.equal(run('data/arabic-games.json\n.github/workflows/site-qa.yml\n'), 'path=full');
  assert.equal(run(''), 'path=full');
});

test('site-qa.yml: one always-run job named qa decides the path from git, the long steps only on the full path', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/site-qa.yml', import.meta.url), 'utf8');
  assert.match(y, /\njobs:\n {2}qa:\n/, 'the job (the required check) is still "qa"');
  assert.doesNotMatch(y, /^\s+paths(-ignore)?:/m, 'no path filter on the trigger: the check always reports');
  assert.match(y, /files="\$\(git diff --name-only HEAD\^1 HEAD\)"/, 'a pull request: its merge commit against the base');
  assert.match(y, /printf '%s\\n' "\$files" \| node tools\/ci-path\.mjs --github-output/);
  assert.doesNotMatch(y, /github\.event\.pull_request\.(labels|title|body|head\.ref)/, 'nothing the pull request writes chooses the path');
  for (const step of ['Install Playwright', 'Browser QA', 'PDF Kit', 'Tools tests']) {
    const at = y.indexOf(`- name: ${step}`); assert.ok(at > 0, step);
    assert.match(y.slice(at, at + 300), /if: .*steps\.path\.outputs\.path == 'full'/, `${step} runs only on the full path`);
  }
  for (const step of ['Pages written from the catalog', 'Catalog rules', 'Catalog zips']) {
    const at = y.indexOf(`- name: ${step}`); assert.ok(at > 0, step);
    assert.match(y.slice(at, at + 300), /if: steps\.path\.outputs\.path == 'light'/, `${step} on the light path`);
  }
  /* the translators pages are written in CI only for a catalog-only change; on the full path a stale page fails the tests */
  assert.equal(y.match(/node tools\/translators-page\.mjs/g).length, 1, 'the generator runs in one step only (the light one)');
});

test('changedEntries: new entries and entries whose file changed; page entries and unchanged ones are skipped', () => {
  const a = { id: 'a', install: 'copy', zip_url: 'https://github.com/x/y/releases/download/t/a.zip', sha256: '1'.repeat(64), size: 1 };
  const b = { ...a, id: 'b' }, c = { id: 'c', install: 'page' };
  assert.deepEqual(changedEntries({ games: [a, b, c] }, { games: [a] }).map(g => g.id), ['b']);
  assert.deepEqual(changedEntries({ games: [{ ...a, size: 2 }] }, { games: [a] }).map(g => g.id), ['a']);
  assert.deepEqual(changedEntries({ games: [a] }, null).map(g => g.id), ['a']);
});

const body = Buffer.from('PK fake zip bytes');
const GOOD = { id: 'g', zip_url: 'https://github.com/o/r/releases/download/t/g.zip', size: body.length, sha256: crypto.createHash('sha256').update(body).digest('hex') };
function fakeFetch({ to = 'https://objects.githubusercontent.com/x', len = body.length, bytes = body, status = 200 } = {}) {
  return async (url, init) => {
    if (new URL(url).hostname === 'github.com') return new Response(null, { status: 302, headers: { location: to } });
    if (init.method === 'HEAD') return new Response(null, { status, headers: { 'content-length': String(len) } });
    return new Response(bytes, { status });
  };
}
test('checkEntry: the release asset is there with its size and sha256; redirects only to GitHub hosts', async () => {
  assert.deepEqual(await checkEntry(GOOD, { fetchImpl: fakeFetch() }), []);
  assert.match((await checkEntry(GOOD, { fetchImpl: fakeFetch({ status: 404 }) })).join(), /answers 404/);
  assert.match((await checkEntry(GOOD, { fetchImpl: fakeFetch({ len: 5 }) })).join(), /the file is 5 bytes/);
  assert.match((await checkEntry(GOOD, { fetchImpl: fakeFetch({ bytes: Buffer.from('PK other bytes 12') }) })).join(), /sha256 of the file differs/);
  assert.match((await checkEntry(GOOD, { fetchImpl: fakeFetch({ to: 'https://evil.example/x' }) })).join(), /refused host evil\.example/);
  assert.match((await checkEntry({ ...GOOD, zip_url: 'http://github.com/o/r/x.zip' }, { fetchImpl: fakeFetch() })).join(), /refused/);
  assert.deepEqual(await checkEntry({ ...GOOD, sha256: '0'.repeat(64) }, { fetchImpl: fakeFetch(), maxDownload: 4 }), [], 'over the download cap: size only');
});

test('checkEntry: each patch of the entry is on the release with its size and sha256 too', async () => {
  const patchBody = Buffer.from('PK fake patch'), P = { from_sha256: '1'.repeat(64), url: 'https://github.com/o/r/releases/download/t/g-1-to-2.patch.zip', size: patchBody.length,
    sha256: crypto.createHash('sha256').update(patchBody).digest('hex') };
  const fetchBoth = (patch = patchBody) => async (url, init) => {
    const u = new URL(url);
    if (u.hostname === 'github.com') return new Response(null, { status: 302, headers: { location: 'https://objects.githubusercontent.com' + u.pathname } });
    const b = u.pathname.endsWith('.patch.zip') ? patch : body;
    if (init.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-length': String(b.length) } });
    return new Response(b, { status: 200 });
  };
  assert.deepEqual(await checkEntry({ ...GOOD, patches: [P] }, { fetchImpl: fetchBoth() }), []);
  assert.match((await checkEntry({ ...GOOD, patches: [P] }, { fetchImpl: fetchBoth(Buffer.from('PK other patch')) })).join(), /g patch 1: the file is 14 bytes/);
  assert.match((await checkEntry({ ...GOOD, patches: [{ ...P, url: 'https://evil.example/p.zip' }] }, { fetchImpl: fetchBoth() })).join(), /g patch 1: .*refused host evil\.example/);
});
