// The workflows that write generated files, under main's ruleset (pull request + required check "qa"; a pull request opened by a
// workflow's token gets no checks): none of them may push main or open a pull request. Each one either publishes data on a branch
// of its own (game-requests.yml: game-data, tests/game-requests.test.mjs; catalog-sign.yml: catalog-signed), leaves a commit on an
// unprotected branch for a session to land (sync.yml: sync/pending), or only reports (catalog-pages.yml, store-listings.yml).
// The push steps run here against a local bare remote, as in CI (bash).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF = f => fs.readFileSync(path.join(ROOT, '.github', 'workflows', f), 'utf8').replace(/\r\n/g, '\n');
const NO_BASH = process.platform === 'win32' && !process.env.SHELL ? 'needs bash' : false;

/** The shell of the step whose name starts with `name` (its `run: |` block, de-indented). */
function stepRun(y, name) {
  const at = y.indexOf(`- name: ${name}`); assert.ok(at > 0, `step "${name}"`);
  const from = y.indexOf('run: |\n', at) + 'run: |\n'.length, next = y.indexOf('\n      - ', from);
  return y.slice(from, next < 0 ? undefined : next).split('\n').map(l => l.replace(/^ {10}/, '')).join('\n');
}
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
/** A bare remote with main, and a work clone of it (LF, its own identity). */
function repo(files) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-wf-')), remote = path.join(tmp, 'remote.git'), work = path.join(tmp, 'work');
  git(tmp, 'init', '-q', '--bare', remote); git(tmp, 'init', '-q', work);
  for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['core.autocrlf', 'false']]) git(work, 'config', k, v);
  put(work, files);
  git(work, 'add', '-A'); git(work, 'commit', '-qm', 'main'); git(work, 'remote', 'add', 'origin', remote); git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
  return { tmp, remote, work };
}
function put(dir, files) { for (const [f, v] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), v); } }
function runStep(r, body, env) {
  const script = path.join(r.tmp, 'step.sh'); fs.writeFileSync(script, 'set -eo pipefail\n' + body);
  const p = spawnSync('bash', [script], { cwd: r.work, encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: r.tmp, GITHUB_STEP_SUMMARY: path.join(r.tmp, 'summary.md'), ...env } });
  return { code: p.status, out: p.stdout + p.stderr };
}
const heads = remote => git(remote, 'for-each-ref', '--format=%(refname)', 'refs/heads').split('\n').filter(Boolean).sort();

test('no workflow pushes main or opens, merges or approves a pull request', () => {
  /* mirror.yml pushes main to the GitLab mirror (remote "gitlab", its own key), never to this repository */
  for (const f of fs.readdirSync(path.join(ROOT, '.github', 'workflows')).filter(f => f.endsWith('.yml') && f !== 'mirror.yml')) {
    const y = WF(f);
    assert.doesNotMatch(y, /HEAD:main|:refs\/heads\/main\b|git push origin HEAD\b|git pull --rebase origin main/, `${f}: never pushes main`);
    assert.doesNotMatch(y, /\bgh pr (create|merge|review)\b|pulls\/\d|\/merge\b|--admin/, `${f}: no pull request is opened, merged or approved`);
    assert.doesNotMatch(y, /^\s+pull-requests: write/m, `${f}: no pull-requests: write`);
    for (const line of y.split('\n').filter(l => /\bgit push\b/.test(l) && !/^\s*#/.test(l)))
      assert.match(line, /refs\/heads\/\$(DATA_BRANCH|SIG_BRANCH|PENDING_BRANCH)"?$/, `${f}: a push only to its own branch variable: ${line.trim()}`);
  }
  assert.deepEqual(WF('mirror.yml').split('\n').filter(l => /\bgit push\b/.test(l) && !/^\s*#/.test(l)).map(l => l.trim()), ['git push --no-force gitlab $refs'], 'mirror.yml: GitLab only');
});

/* ---------- catalog-pages.yml: read-only, says when the translators pages on main are stale ---------- */
test('catalog-pages.yml: read-only; runs the generator in its checkout and warns when the pages on main are stale', () => {
  const y = WF('catalog-pages.yml');
  assert.match(y, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(y, /contents: write|git (push|commit)|secrets\./);
  assert.match(y, /persist-credentials: false/, 'no token left in the checkout');
  assert.match(y, /run: node tools\/translators-page\.mjs\n/);
  assert.match(y, /::warning title=Translators pages out of date::/);
});

/* ---------- store-listings.yml: read-only, fails with the listings that changed state ---------- */
test('store-listings.yml: read-only; fails naming the listings that changed state; the committed pages follow data/listings.json', () => {
  const y = WF('store-listings.yml');
  assert.match(y, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(y, /contents: write|git (push|commit)|secrets\./);
  assert.match(y, /persist-credentials: false/);
  assert.match(y, /run: node tools\/sync-listings\.mjs\n/);
  /* the committed buttons follow data/listings.json (what `node tools/sync-listings.mjs --offline` writes when a session lands a change) */
  const listings = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'listings.json'), 'utf8')).listings;
  for (const f of ['phone/index.html', 'ar/phone/index.html', 'apps/scan-kiwi/index.html', 'ar/apps/scan-kiwi/index.html', 'apps/remember-me-android/index.html', 'ar/apps/remember-me-android/index.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of html.matchAll(/<a class="store-chip" data-listing="([a-z0-9-]+)" href="([^"]*)"( hidden)?>/g)) {
      const l = listings.find(x => x.id === m[1]); assert.ok(l, `${f}: ${m[1]} is in data/listings.json`);
      assert.equal(m[2], l.url, `${f}: ${m[1]} links its listing`); assert.equal(!m[3], l.live, `${f}: ${m[1]} shown only while live`);
    }
  }
});

test('the failing step of store-listings.yml, run on a changed checkout: exit 1, names the listing; unchanged: exit 0', { skip: NO_BASH }, () => {
  const body = stepRun(WF('store-listings.yml'), 'Fail with the listings that changed state');
  const L = live => JSON.stringify({ schema: 1, listings: [{ id: 'apkpure-x', live: true }, { id: 'fdroid-x', live } ] }, null, 2) + '\n';
  const r = repo({ 'data/listings.json': L(false), 'p/index.html': '<a class="store-chip" data-listing="fdroid-x" href="u" hidden>' });
  try {
    let res = runStep(r, body, {});
    assert.equal(res.code, 0, res.out); assert.match(res.out, /No listing changed state\./);
    put(r.work, { 'data/listings.json': L(true), 'p/index.html': '<a class="store-chip" data-listing="fdroid-x" href="u">' });
    res = runStep(r, body, {});
    assert.equal(res.code, 1, res.out);
    assert.match(res.out, /::error title=Store listing changed::Store listings changed state: fdroid-x: live true\./);
    assert.doesNotMatch(res.out, /apkpure-x/, 'only the listing that changed');
    assert.deepEqual(heads(r.remote), ['refs/heads/main'], 'nothing pushed');
  } finally { fs.rmSync(r.tmp, { recursive: true, force: true }); }
});

/* ---------- catalog-sign.yml: the catalog and its signature, one pair from one main commit, on catalog-signed ---------- */
test('catalog-sign.yml: signs, then publishes the pair on catalog-signed only; the key only in the env of the steps that need it', () => {
  const y = WF('catalog-sign.yml');
  assert.match(y, /^permissions: \{\}$/m, 'no default permissions');
  assert.match(y, /\n {4}permissions:\n {6}contents: write[^\n]*\n {4}env:\n {6}SIG_BRANCH: catalog-signed\n/, 'the job asks for contents: write only');
  assert.doesNotMatch(y, /pull-requests:|actions:|issues:|id-token:/);
  assert.equal(y.match(/secrets\.CATALOG_SIGNING_KEY/g).length, 2, 'the secret is read in two step envs only (is it set? / sign)');
  assert.doesNotMatch(y, /echo[^\n]*\$CATALOG_SIGNING_KEY|CATALOG_SIGNING_KEY[^\n]*>>|set -x/, 'the key is never printed or written');
  const sign = y.indexOf('run: python app/tools/catalog_key.py sign data/arabic-games.json\n'), pub = y.indexOf('- name: Publish the catalog');
  assert.ok(sign > 0 && pub > sign, 'sign, then publish');
  const body = stepRun(y, 'Publish the catalog');
  assert.match(body, /blob="\$\(git rev-parse "HEAD:\$CATALOG"\)"/);
  assert.match(body, /git update-index --add --cacheinfo "100644,\$blob,\$CATALOG"/, 'the published catalog is the committed blob');
  assert.match(body, /commit="\$\(git commit-tree "\$tree" -m /); assert.doesNotMatch(body, /commit-tree[^\n]* -p /, 'parentless');
});

test('the publish step of catalog-sign.yml, run against a local remote: the pair from one commit; no change, no push; never main', { skip: NO_BASH }, () => {
  const body = stepRun(WF('catalog-sign.yml'), 'Publish the catalog');
  const CAT = 'data/arabic-games.json', SIG = CAT + '.sig';
  const r = repo({ [CAT]: '{"games":[1]}\n', 'index.html': 'site' });
  const env = { SIG_BRANCH: 'catalog-signed' };
  try {
    /* no .sig written: nothing is published */
    let res = runStep(r, body, env);
    assert.equal(res.code, 1); assert.match(res.out, /no data\/arabic-games\.json\.sig was written/); assert.deepEqual(heads(r.remote), ['refs/heads/main']);
    /* the work-tree catalog is not the committed one: nothing is published */
    put(r.work, { [CAT]: '{"games":[2]}\n', [SIG]: 'c2lnMQ==\n' });
    res = runStep(r, body, env);
    assert.equal(res.code, 1); assert.match(res.out, /is not the committed catalog/); assert.deepEqual(heads(r.remote), ['refs/heads/main']);
    /* the signed catalog = HEAD's: the branch is created with README + the pair */
    put(r.work, { [CAT]: '{"games":[1]}\n' });
    res = runStep(r, body, env); assert.equal(res.code, 0, res.out);
    const c1 = git(r.remote, 'rev-parse', 'catalog-signed');
    assert.deepEqual(git(r.remote, 'ls-tree', '-r', '--name-only', c1).split('\n').sort(), ['README.md', CAT, SIG].sort(), 'only the pair and a README');
    assert.equal(git(r.remote, 'rev-list', '--count', c1), '1', 'parentless');
    assert.equal(git(r.remote, 'rev-parse', `${c1}:${CAT}`), git(r.work, 'rev-parse', `HEAD:${CAT}`), 'the catalog blob of the main commit');
    assert.equal(git(r.remote, 'show', `${c1}:${SIG}`), 'c2lnMQ==');
    /* again: nothing changed, no push */
    res = runStep(r, body, env); assert.match(res.out, /Nothing changed\./); assert.equal(git(r.remote, 'rev-parse', 'catalog-signed'), c1);
    /* a new catalog on main and its new signature: one new parentless commit, both files replaced together */
    put(r.work, { [CAT]: '{"games":[1,2]}\n' }); git(r.work, 'commit', '-qam', 'catalog'); git(r.work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    put(r.work, { [SIG]: 'c2lnMg==\n' });
    res = runStep(r, body, env); assert.equal(res.code, 0, res.out);
    const c2 = git(r.remote, 'rev-parse', 'catalog-signed');
    assert.notEqual(c2, c1); assert.equal(git(r.remote, 'rev-list', '--count', c2), '1');
    assert.equal(git(r.remote, 'show', `${c2}:${CAT}`), '{"games":[1,2]}'); assert.equal(git(r.remote, 'show', `${c2}:${SIG}`), 'c2lnMg==');
    assert.equal(git(r.remote, 'rev-parse', 'main'), git(r.work, 'rev-parse', 'HEAD'), 'main untouched');
    assert.deepEqual(heads(r.remote), ['refs/heads/catalog-signed', 'refs/heads/main']);
  } finally { fs.rmSync(r.tmp, { recursive: true, force: true }); }
});

/* ---------- sync.yml: one commit on top of main on sync/pending, for a session to land with its own pull request ---------- */
const SYNC_PATHS = ['instawords/index.html', 'releases.xml', 'ar/releases.xml', 'index.html', 'ar/index.html', 'releases/index.html', 'ar/releases/index.html',
  'lemon/index.html', 'ar/lemon/index.html', 'site.js', 'game-localizations/translators/index.html', 'ar/game-localizations/translators/index.html'];

test('sync.yml: no pull request, no pull-requests permission; QA (with the translators pages rewritten) before the push to sync/pending', () => {
  const y = WF('sync.yml');
  assert.match(y, /^permissions:\n {2}contents: write[^\n]*\n\n/m, 'contents: write and nothing else');
  assert.doesNotMatch(y, /\bgh (pr|api|workflow)\b|GH_TOKEN/);
  const tr = y.indexOf('run: node tools/translators-page.mjs\n'), qa = y.indexOf('- name: QA\n'), push = y.indexOf('- name: Put the changes on the branch sync/pending');
  assert.ok(tr > 0 && qa > tr && push > qa, 'translators pages, then QA, then the branch');
  const body = stepRun(y, 'Put the changes on the branch sync/pending');
  for (const p of ['game-localizations/translators/index.html', 'ar/game-localizations/translators/index.html', 'releases.xml', 'instawords']) assert.ok(body.includes(p), p);
  assert.match(y, /PENDING_BRANCH: sync\/pending\n/);
});

test('the branch step of sync.yml, run against a local remote: one commit on main; no change, no push; main moved: rebuilt; all landed: deleted', { skip: NO_BASH }, () => {
  const body = stepRun(WF('sync.yml'), 'Put the changes on the branch sync/pending');
  const r = repo(Object.fromEntries(SYNC_PATHS.map(p => [p, 'v1 ' + p + '\n'])));
  const env = { PENDING_BRANCH: 'sync/pending', TAFKET_SHA: 'abc1234', GITHUB_RUN_ID: '1' };
  try {
    let res = runStep(r, body, env);
    assert.equal(res.code, 0, res.out); assert.match(res.out, /Nothing changed\./); assert.deepEqual(heads(r.remote), ['refs/heads/main'], 'nothing to land: no branch');
    /* a feed changed: one commit whose parent is main */
    put(r.work, { 'releases.xml': 'v2 feed\n' });
    res = runStep(r, body, env); assert.equal(res.code, 0, res.out);
    const main1 = git(r.work, 'rev-parse', 'HEAD'), p1 = git(r.remote, 'rev-parse', 'sync/pending');
    assert.equal(git(r.remote, 'rev-parse', `${p1}^1`), main1, 'on top of main'); assert.equal(git(r.remote, 'rev-list', '--count', `${main1}..${p1}`), '1');
    assert.equal(git(r.remote, 'diff', '--name-only', main1, p1), 'releases.xml', 'only the generated change');
    assert.match(fs.readFileSync(path.join(r.tmp, 'summary.md'), 'utf8'), /Sync waiting for a pull request/);
    /* the same change on the same main: no push */
    res = runStep(r, body, env); assert.match(res.out, /already holds this change/); assert.equal(git(r.remote, 'rev-parse', 'sync/pending'), p1);
    /* main moved: the branch is rebuilt on the new main */
    git(r.work, 'reset', '-q', '--hard'); put(r.work, { 'other.txt': 'x' }); git(r.work, 'add', 'other.txt'); git(r.work, 'commit', '-qm', 'other'); git(r.work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    put(r.work, { 'releases.xml': 'v2 feed\n', 'ar/game-localizations/translators/index.html': 'v2 tr\n' });
    res = runStep(r, body, env); assert.equal(res.code, 0, res.out);
    const main2 = git(r.work, 'rev-parse', 'HEAD'), p2 = git(r.remote, 'rev-parse', 'sync/pending');
    assert.notEqual(p2, p1); assert.equal(git(r.remote, 'rev-parse', `${p2}^1`), main2);
    assert.deepEqual(git(r.remote, 'diff', '--name-only', main2, p2).split('\n').sort(), ['ar/game-localizations/translators/index.html', 'releases.xml']);
    /* a session landed it on main (its own commit): the next run finds nothing and deletes the branch */
    git(r.work, 'reset', '-q'); git(r.work, 'add', '-A'); git(r.work, 'commit', '-qm', 'landed'); git(r.work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    res = runStep(r, body, env); assert.equal(res.code, 0, res.out); assert.match(res.out, /sync\/pending deleted/);
    assert.deepEqual(heads(r.remote), ['refs/heads/main']);
    assert.equal(git(r.remote, 'rev-parse', 'main'), git(r.work, 'rev-parse', 'HEAD'), 'main is only what the test pushed');
  } finally { fs.rmSync(r.tmp, { recursive: true, force: true }); }
});
