// Rules for data/arabic-games.json that do not depend on which games are in it, so a pull request that only adds or updates
// an entry (Arrabha's «انشر» button writes exactly that) is checked as strictly as the hand-made ones, and passes when valid.
// catalogProblems(data, { root, base, schema }) -> array of "where: problem" strings (empty when the catalog is fine).
//   root   the site checkout (a game page is looked up there; a missing page is fine: pages are optional)
//   base   the catalog of the base branch (origin/main), or null: an existing entry may not change its file without a version bump
//   schema data/arabic-games.schema.json (structure)
//   keys   publisher public keys (raw), null = none; default: data/publisher-keys.json under root when it exists (tools/catalog-signatures.mjs)
// The limits mirror the app's own parser (arrabha-library arrabha_library/catalog.py validate_entry): an entry the app would skip
// silently must fail here instead. The same goes for the optional top-level `upcoming` list («قريباً», Arrabha Library 1.3.0,
// catalog.py validate_upcoming / parse_upcoming): an item the app would skip fails, and so do two rules the app only tolerates
// (more than 200 items: it reads the first 200; an id that is already a published entry: it hides the item), so a translator's
// pull request that publishes a game must take it off `upcoming` in the same change.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { validate } from './json-schema.mjs';
import { loadPublisherKeys, signatureReport, unsignedAgain } from '../../tools/catalog-signatures.mjs';

export const SITE_REPO = 'sarmadiq9090-coder/sarmadiq9090-coder.github.io';
export const ZIP_RE = new RegExp(`^https://github\\.com/${SITE_REPO.replace(/[.]/g, '\\.')}/releases/download/[A-Za-z0-9._-]+/[A-Za-z0-9._%-]+\\.zip$`);
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/;   // ≤ 40 in the app; ≤ 16 here so the rating page (games/rate/) accepts it
export const DIGITS_RE = /^[0-9]{1,20}$/;
export const SHA_RE = /^[0-9a-f]{64}$/;
export const UPCOMING = { max: 200, note_ar: 1000, stores: ['steam', 'gog', 'epic', 'other'] };
export const EXPECTED_RE = /^[0-9]{4}-[0-9]{2}(-[0-9]{2})?$/;   // YYYY-MM or YYYY-MM-DD
export const EPIC_RE = /^[A-Za-z0-9._-]{1,100}$/;
export const LIMITS = { name: 200, note_ar: 2000, quality_ar: 80, translator: 80, enable_ar: 1000, issue: 300, issues: 20, detect: 2, shots: 10, mirrors: 5, patches: 5, zip: 4 * 2 ** 30 };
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
    /* patches (library patch format 1, made by Arrabha's patchzip / the library's tools/make_patch.py): the library drops the WHOLE
       entry for one bad patch (catalog.validate_entry), so each one is checked here */
    if (g.patches !== undefined) {
      if (!Array.isArray(g.patches) || g.patches.length < 1 || g.patches.length > LIMITS.patches) P(`patches: 1-${LIMITS.patches} items`);
      else {
        const from = new Set();
        g.patches.forEach((x, i) => {
          const Q = m => P(`patches[${i}]: ${m}`);
          if (!x || typeof x !== 'object' || Array.isArray(x)) return Q('an object {from_sha256, sha256, size, url}');
          for (const k of ['from_sha256', 'sha256']) if (!SHA_RE.test(x[k] || '')) Q(`${k}: 64 lowercase hex`);
          if (!(Number.isInteger(x.size) && x.size > 0 && Number.isInteger(g.size) && x.size <= g.size)) Q('size: bytes, more than 0 and at most the entry\'s size');
          if (typeof x.url !== 'string' || !ZIP_RE.test(x.url)) Q(`url: a .zip on this site's GitHub releases (https://github.com/${SITE_REPO}/releases/download/<tag>/<file>.zip)`);
          if (x.from_sha256 === g.sha256) Q('from_sha256 is this version\'s own file (a patch starts from an earlier version)');
          if (x.sha256 === g.sha256) Q('sha256 is the whole zip\'s, not the patch file\'s');
          if (from.has(x.from_sha256)) Q('two patches from the same version');
          from.add(x.from_sha256);
        });
      }
    }
    if (local) {
      if (!fs.existsSync(local)) P(`zip_url: ${g.zip_url} is not in this repo`);
      else { const b = fs.readFileSync(local); if (b.length !== g.size) P('zip_url: the file size differs from size'); }
    }
  } else if (g.zip_url !== undefined) P('zip_url only on copy entries');
  if (g.patches !== undefined && g.install !== 'copy') P('patches only on copy entries');
  if (g.dest !== undefined && g.install !== 'copy') P('dest only on copy entries');
  if (g.enable_ar !== undefined && !ARABIC.test(String(g.enable_ar))) P('enable_ar: Arabic');
  /* oneclick (Arrabha Library 1.3.2, catalog.py _oneclick): a page entry the library installs itself. The library keeps the
     entry a PAGE entry when its oneclick is invalid (no one-press install, nothing skipped), so each rule is checked here */
  if (g.oneclick !== undefined) oneclickProblems(g, root).forEach(m => P('oneclick: ' + m));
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

export const MODS_DIRS = ['%LOCALAPPDATA%/Introversion/Prison Architect/mods'];   // catalog.py KNOWN_MODS_DIRS
export const BUILD_FORMATS = ['ctbar1'];
const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,99}$/;
const MAX_BUILD_FILE = 2 * 2 ** 30;

/** The problems of an entry's oneclick, as catalog.py _oneclick judges it (plus: a file kept in this repo matches). */
export function oneclickProblems(g, root) {
  const o = g.oneclick, out = [], P = m => out.push(m);
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ['an object'];
  if (g.install !== 'page') P('only on a page entry (its install stays page for libraries up to 1.3.1)');
  if (!['mod', 'build'].includes(o.kind)) P('kind: mod or build');
  const w = urlProblem(o.zip_url, ['fastkiwi.app', 'github.com']); if (w) P('zip_url: ' + w);
  if (typeof o.zip_url === 'string' && /\.exe($|\?)/i.test(o.zip_url)) P('zip_url: never an .exe');
  if (!SHA_RE.test(o.sha256 || '')) P('sha256: 64 lowercase hex');
  if (!(Number.isInteger(o.size) && o.size > 0 && o.size <= LIMITS.zip)) P('size: bytes, more than 0 and at most 4 GiB');
  if (o.kind === 'mod') {
    if (!MODS_DIRS.includes(o.mods_dir)) P(`mods_dir: one the library knows (${MODS_DIRS.join(', ')})`);
    if (typeof o.folder !== 'string' || !PLAIN_NAME.test(o.folder) || /[. ]$/.test(o.folder)) P('folder: a plain folder name');
    const files = o.files;
    if (!Array.isArray(files) || !files.length || files.length > 10000) P('files: 1-10000 paths');
    else {
      for (const f of files) { const r = relProblem(f); if (r || !String(f).startsWith(o.folder + '/')) P(`files: ${r || `${f} is not inside ${o.folder}/`}`); }
      if (new Set(files.map(f => String(f).toLowerCase())).size !== files.length) P('files: duplicates');
    }
  } else if (o.kind === 'build') {
    if (!BUILD_FORMATS.includes(o.format)) P(`format: ${BUILD_FORMATS.join(' or ')}`);
    for (const k of ['target', 'patch']) if (typeof o[k] !== 'string' || !PLAIN_NAME.test(o[k]) || /[. ]$/.test(o[k])) P(`${k}: a plain file name`);
    for (const k of ['from_sha256', 'to_sha256']) if (!SHA_RE.test(o[k] || '')) P(`${k}: 64 lowercase hex`);
    for (const k of ['from_size', 'to_size']) if (!(Number.isInteger(o[k]) && o[k] > 0 && o[k] <= MAX_BUILD_FILE)) P(`${k}: bytes, more than 0 and at most 2 GiB`);
    if (o.from_sha256 && o.from_sha256 === o.to_sha256) P('from_sha256 equals to_sha256');
    if (!DIGITS_RE.test(String(g.build_id || ''))) P('a build entry needs build_id (the Steam build the patch was made from)');
  }
  let local = null;
  try { const u = new URL(o.zip_url); if (u.hostname === 'fastkiwi.app' && !u.search && !u.hash) local = path.join(root || '.', decodeURIComponent(u.pathname)); } catch { /* reported above */ }
  if (local && root) {
    if (!fs.existsSync(local)) P(`zip_url: ${o.zip_url} is not in this repo`);
    else if (fs.statSync(local).size !== o.size) P('zip_url: the file size differs from size');
  }
  return out;
}

const cp = s => [...s].length;   // Python's len(): code points
const pyBlank = s => !s.replace(/[\s\x1c-\x1f\x85]+/g, '');   // Python's str.strip() also strips U+001C-U+001F and U+0085

/** The problems of one «قريباً» item, as catalog.py validate_upcoming judges it ('' when the app keeps it). */
export function upcomingItemProblem(u) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) return 'not an object';
  if (typeof u.id !== 'string' || !ID_RE.test(u.id)) return 'bad id (lowercase letters, digits and dashes, at most 64)';
  for (const k of ['name_ar', 'name_en']) if (typeof u[k] !== 'string' || pyBlank(u[k]) || cp(u[k]) > LIMITS.name) return `bad ${k} (1-${LIMITS.name} characters)`;
  if (!UPCOMING.stores.includes(u.store)) return 'store must be one of ' + UPCOMING.stores.join('/');
  const appid = u.appid === undefined || u.appid === null ? '' : String(u.appid);
  if ((u.store === 'steam' || appid) && !/^[0-9]{1,10}$/.test(appid)) return 'bad appid (digits, at most 10; required for steam)';
  if (u.note_ar !== undefined && (typeof u.note_ar !== 'string' || cp(u.note_ar) > UPCOMING.note_ar)) return `bad note_ar (at most ${UPCOMING.note_ar} characters)`;
  if (u.expected !== undefined && u.expected !== '' && (typeof u.expected !== 'string' || !EXPECTED_RE.test(u.expected))) return 'expected must be YYYY-MM or YYYY-MM-DD';
  if (u.epic_app !== undefined && u.epic_app !== '' && (typeof u.epic_app !== 'string' || !EPIC_RE.test(u.epic_app))) return 'bad epic_app';
  if (u.gog_id !== undefined && u.gog_id !== '' && !/^[0-9]{1,20}$/.test(String(u.gog_id))) return 'bad gog_id';
  return '';
}

/** The top-level «قريباً» list: [] when absent; every item valid, unique ids, at most 200, none already published in `games`. */
export function upcomingProblems(data) {
  if (!data || typeof data !== 'object' || !('upcoming' in data)) return [];
  const list = data.upcoming, out = [];
  if (!Array.isArray(list)) return ['upcoming: must be a list (the app then shows no «قريباً» at all)'];
  if (list.length > UPCOMING.max) out.push(`upcoming: ${list.length} items, at most ${UPCOMING.max} (the app reads only the first ${UPCOMING.max})`);
  const games = new Set((Array.isArray(data.games) ? data.games : []).filter(g => g && typeof g.id === 'string').map(g => g.id)), seen = new Set();
  list.forEach((u, i) => {
    const id = u && typeof u.id === 'string' ? u.id : '?', w = upcomingItemProblem(u);
    if (w) out.push(`upcoming[${i}] ${id}: ${w} (the app would skip it)`);
    if (seen.has(id)) out.push(`upcoming[${i}] ${id}: id is used twice`);
    seen.add(id);
    if (games.has(id)) out.push(`upcoming[${i}] ${id}: already published in games (take it off upcoming in the same change)`);
  });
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
    if (o.oneclick && g.oneclick && o.oneclick.sha256 !== g.oneclick.sha256 && o.version === g.version) out.push(`${g.id}: oneclick.sha256 changed without a new version (still ${g.version})`);
  }
  return out.concat(unsignedAgain(data, base));
}

export function catalogProblems(data, { root, base = null, schema = null, keys } = {}) {
  const out = schema ? validate(schema, data).map(x => 'schema: ' + x) : [];
  out.push(...signatureReport(data, keys === undefined ? (root ? loadPublisherKeys(root) : null) : keys).problems);
  const games = Array.isArray(data && data.games) ? data.games : [];
  const ids = new Set();
  for (const g of games) {
    if (g && ids.has(g.id)) out.push(`${g.id}: id is used twice`);
    if (g) ids.add(g.id);
    out.push(...entryProblems(g, root));
  }
  if (data && 'line_suggestions' in data && data.line_suggestions !== 1) out.push('line_suggestions: 1 (the report page takes suggestions of format 1) or absent');
  return out.concat(upcomingProblems(data), baseProblems(data, base));
}

/** The catalog at a git ref (default origin/main, or $CATALOG_BASE_REF), or null when git or the ref is not there. */
export function baseCatalog(root, ref = process.env.CATALOG_BASE_REF || 'origin/main') {
  try {
    const text = execFileSync('git', ['-C', root, 'show', `${ref}:data/arabic-games.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(text);
  } catch { return null; }
}
