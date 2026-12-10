// Rules for data/arabic-games.json that do not depend on which games are in it, so a pull request that only adds or updates
// an entry (Arrabha's «انشر» button writes exactly that) is checked as strictly as the hand-made ones, and passes when valid.
// catalogProblems(data, { root, base, schema }) -> array of "where: problem" strings (empty when the catalog is fine).
//   root   the site checkout (a game page is looked up there; a missing page is fine: pages are optional)
//   base   the catalog of the base branch (origin/main), or null: an existing entry may not change its file without a version bump
//   schema data/arabic-games.schema.json (structure)
// The limits mirror the app's own parser (arrabha-library arrabha_library/catalog.py validate_entry): an entry the app would skip
// silently must fail here instead.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { validate } from './json-schema.mjs';

export const SITE_REPO = 'sarmadiq9090-coder/sarmadiq9090-coder.github.io';
export const ZIP_RE = new RegExp(`^https://github\\.com/${SITE_REPO.replace(/[.]/g, '\\.')}/releases/download/[A-Za-z0-9._-]+/[A-Za-z0-9._%-]+\\.zip$`);
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/;   // ≤ 40 in the app; ≤ 16 here so the rating page (games/rate/) accepts it
export const DIGITS_RE = /^[0-9]{1,20}$/;
export const SHA_RE = /^[0-9a-f]{64}$/;
export const LIMITS = { name: 200, note_ar: 2000, quality_ar: 80, translator: 80, enable_ar: 1000, issue: 300, issues: 20, detect: 2, shots: 10, mirrors: 5, zip: 4 * 2 ** 30 };
const ARABIC = /[؀-ۿ]/;
const HOSTS = ['github.com', 'fastkiwi.app'];

function urlProblem(u, hosts = HOSTS) {
  let url; try { url = new URL(u); } catch { return 'not a URL'; }
  if (url.protocol !== 'https:') return 'not https';
  if (!hosts.includes(url.hostname)) return `host ${url.hostname} is not one of ${hosts}`;
  if (url.username || url.password || url.port) return 'credentials or a port';
  return '';
}
function relProblem(p) {
  return typeof p === 'string' && p && !/^([a-zA-Z]:|[\\/])/.test(p) && !/\\/.test(p) && !p.split('/').includes('..') && !p.split('/').includes('.') && !/[\u0000-\u001f]/.test(p)
    ? '' : `unsafe relative path ${JSON.stringify(p)}`;
}
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** The on-site file of a page URL (index.html), or null when the URL is not on fastkiwi.app. */
export function pageFile(root, page) {
  let u; try { u = new URL(page); } catch { return null; }
  if (u.hostname !== 'fastkiwi.app') return null;
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  if (rel.split('/').includes('..')) return null;
  return path.join(root, rel, rel === '' || rel.endsWith('/') ? 'index.html' : '');
}

/** The problems of one entry, independent of the other entries. */
export function entryProblems(g, root) {
  const out = [], id = g && typeof g.id === 'string' ? g.id : '?', P = m => out.push(`${id}: ${m}`);
  if (!g || typeof g !== 'object') return [`?: not an object`];
  if (!ID_RE.test(g.id || '')) P('id must be lowercase letters, digits and dashes (at most 64)');
  for (const k of ['name_ar', 'name_en']) if (!str(g[k], LIMITS.name) || g[k] !== g[k].trim()) P(`${k}: 1-${LIMITS.name} characters, no outer spaces`);
  if (typeof g.note_ar !== 'string' || g.note_ar.length > LIMITS.note_ar || (g.note_ar && !ARABIC.test(g.note_ar)) || g.note_ar !== g.note_ar.trim()) P(`note_ar: Arabic, at most ${LIMITS.note_ar}`);
  if (g.quality_ar !== undefined && (typeof g.quality_ar !== 'string' || g.quality_ar.length > LIMITS.quality_ar || (g.quality_ar && !ARABIC.test(g.quality_ar)) || g.quality_ar !== g.quality_ar.trim()))
    P(`quality_ar: Arabic, at most ${LIMITS.quality_ar} characters (the app skips a longer one)`);
  if (g.translator !== undefined && (typeof g.translator !== 'string' || g.translator.length > LIMITS.translator || g.translator !== g.translator.trim() || /@|https?:|www\.|[<>"]/i.test(g.translator)))
    P(`translator: a plain name of at most ${LIMITS.translator} characters, no contact details or links`);
  if (g.enable_ar !== undefined && !str(g.enable_ar, LIMITS.enable_ar)) P(`enable_ar: at most ${LIMITS.enable_ar}`);
  if (g.store !== 'steam' || !/^[0-9]{1,10}$/.test(g.appid || '')) P('a Steam entry with a numeric appid (at most 10 digits)');
  if (typeof g.version !== 'string' || !VERSION_RE.test(g.version)) P('version: 1-16 of letters, digits, dots and dashes (e.g. 1, 1.02, 1.01.03)');
  if (g.build_id !== undefined && !DIGITS_RE.test(String(g.build_id))) P('build_id: digits');
  if (g.tested_builds !== undefined && (!Array.isArray(g.tested_builds) || !g.tested_builds.length || g.tested_builds.length > 200 || !g.tested_builds.every(b => typeof b === 'string' && DIGITS_RE.test(b)))) P('tested_builds: a list of digit strings');
  if (!['copy', 'page'].includes(g.install)) P('install: copy or page');
  if (g.toggle_hint !== undefined && typeof g.toggle_hint !== 'boolean') P('toggle_hint: true or false');
  if (!Array.isArray(g.detect) || g.detect.length < 1 || g.detect.length > LIMITS.detect) P(`detect: 1-${LIMITS.detect} paths`);
  else for (const d of g.detect) { const w = relProblem(String(d).replace(/\/$/, '')); if (w) P('detect: ' + w); }
  const rm = g.removal;
  if (!rm || typeof rm !== 'object' || Array.isArray(rm)) P('removal: an object with delete, dirs, restore');
  else for (const k of ['delete', 'dirs', 'restore']) {
    if (!Array.isArray(rm[k])) { P(`removal.${k}: a list`); continue; }
    for (const p of rm[k]) { const w = relProblem(p); if (w) P(`removal.${k}: ${w}`); }
    if (new Set(rm[k]).size !== rm[k].length) P(`removal.${k}: duplicates`);
  }
  for (const k of ['known_issues_ar', 'changes_ar']) if (g[k] !== undefined && (!Array.isArray(g[k]) || g[k].length > LIMITS.issues || !g[k].every(x => str(x, LIMITS.issue)))) P(`${k}: at most ${LIMITS.issues} lines of at most ${LIMITS.issue}`);
  const pw = urlProblem(g.page, ['fastkiwi.app']); if (pw) P('page: ' + pw);
  for (const s of g.shots || []) for (const k of ['before', 'after']) { const w = urlProblem(s && s[k]); if (w) P(`shots.${k}: ${w}`); }
  if (g.shots !== undefined && (!Array.isArray(g.shots) || g.shots.length > LIMITS.shots)) P(`shots: at most ${LIMITS.shots}`);
  if (g.report_url !== undefined && !/^https:\/\/github\.com\/[^/?#]+\/[^/?#]+\/issues\/new$/.test(g.report_url)) P('report_url: https://github.com/<owner>/<repo>/issues/new');
  if (g.sha256 !== undefined && !SHA_RE.test(g.sha256)) P('sha256: 64 lowercase hex');
  if (g.size !== undefined && !(Number.isInteger(g.size) && g.size > 0 && g.size <= LIMITS.zip)) P('size: bytes, more than 0 and at most 4 GiB');
  if (g.install === 'copy') {
    for (const f of ['zip_url', 'sha256', 'size']) if (g[f] === undefined) P(`copy entry needs ${f}`);
    if (!g.build_id && !(g.tested_builds || []).length) P('copy entry needs build_id or tested_builds');
    if (rm && Array.isArray(rm.delete) && Array.isArray(rm.dirs) && rm.delete.length + rm.dirs.length === 0) P('copy entry must say what to remove');
    let local = null;
    if (typeof g.zip_url === 'string') {
      try { const u = new URL(g.zip_url); if (u.hostname === 'fastkiwi.app' && u.protocol === 'https:' && !u.search && !u.hash) local = path.join(root, decodeURIComponent(u.pathname)); } catch { /* reported below */ }
      if (!ZIP_RE.test(g.zip_url) && !local) P(`zip_url: a .zip on this site's GitHub releases (https://github.com/${SITE_REPO}/releases/download/<tag>/<file>.zip) or a file on fastkiwi.app`);
    }
    for (const m of g.mirrors || []) if (!ZIP_RE.test(m) && urlProblem(m)) P('mirrors: ' + urlProblem(m));
    if (local) {
      if (!fs.existsSync(local)) P(`zip_url: ${g.zip_url} is not in this repo`);
      else { const b = fs.readFileSync(local); if (b.length !== g.size) P('zip_url: the file size differs from size'); }
    }
  } else if (g.zip_url !== undefined) P('zip_url only on copy entries');
  if (g.dest !== undefined && g.install !== 'copy') P('dest only on copy entries');
  /* the game's page is optional (an entry published from the app comes before its page); when it is in this repo it must be
     the page of this game, and when it states the current file's sha256 it must state the current version and build too */
  const f = pageFile(root, g.page);
  if (f && fs.existsSync(f)) {
    const html = fs.readFileSync(f, 'utf8');
    if (g.sha256 && html.includes(g.sha256) && !(html.includes(g.version) && (!g.build_id || html.includes(g.build_id))))
      P(`${g.page} shows this file's sha256 but not version ${g.version}${g.build_id ? ' and build ' + g.build_id : ''}`);
  }
  return out;
}

/** An existing entry's file (zip_url, sha256, size) may change only together with its version. */
export function baseProblems(data, base) {
  if (!base || !Array.isArray(base.games)) return [];
  const old = new Map(base.games.filter(g => g && typeof g.id === 'string').map(g => [g.id, g])), out = [];
  for (const g of data.games || []) {
    const o = g && old.get(g.id); if (!o) continue;
    const changed = ['zip_url', 'sha256', 'size'].filter(k => JSON.stringify(o[k]) !== JSON.stringify(g[k]));
    if (changed.length && o.version === g.version) out.push(`${g.id}: ${changed.join(', ')} changed without a new version (still ${g.version})`);
  }
  return out;
}

export function catalogProblems(data, { root, base = null, schema = null } = {}) {
  const out = schema ? validate(schema, data).map(x => 'schema: ' + x) : [];
  const games = Array.isArray(data && data.games) ? data.games : [];
  const ids = new Set();
  for (const g of games) {
    if (g && ids.has(g.id)) out.push(`${g.id}: id is used twice`);
    if (g) ids.add(g.id);
    out.push(...entryProblems(g, root));
  }
  return out.concat(baseProblems(data, base));
}

/** The catalog at a git ref (default origin/main, or $CATALOG_BASE_REF), or null when git or the ref is not there. */
export function baseCatalog(root, ref = process.env.CATALOG_BASE_REF || 'origin/main') {
  try {
    const text = execFileSync('git', ['-C', root, 'show', `${ref}:data/arabic-games.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(text);
  } catch { return null; }
}
