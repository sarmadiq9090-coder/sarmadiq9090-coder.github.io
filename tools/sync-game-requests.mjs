#!/usr/bin/env node
// Turns the public CSV of the game-localization requests (a Google Form owned by FastKiwi, answers published as CSV)
// into data/game-requests.json, which games/requests/ and ar/games/requests/ render, and the star ratings sent from
// games/rate/ (rows whose game name is the machine value `@rate|<id>|<version>|<stars>|<reason>`) into data/ratings.json,
// which Arrabha Library shows, and the line reports sent from games/report-line/ (`@line|<id>|<version>|<line id>|<reason>`:
// only ids and a reason code, never the line's text) into data/line-reports.json, which the owner's Arrabha reads, and the
// suggested corrections some of those reports carry in their note cell (`@sg|1|<line id>|<base>|<why>|<text>`, Arrabha Library
// 1.3.0) into data/line-suggestions.json (PUBLIC text: checked again with the page's own rules, game-line-suggest.js, and the
// owner's blocklist tools/suggestion-blocklist.txt). Rating and line-report rows never appear in the requests list.
// Node >= 22, no dependencies.
// Usage: node tools/sync-game-requests.mjs [--root <site dir>] [--file <responses.csv>] [--url <csv url>]
//        node tools/sync-game-requests.mjs --block <game id> <version> <line id> <n> [--suggestions <file>]   (prints the blocklist
//          line for the n-th suggestion of that line in data/line-suggestions.json: the safe way, no shell quoting of the text;
//          --suggestions: the published copy, `git show origin/game-data:data/line-suggestions.json`, as main's copy is frozen)
//        node tools/sync-game-requests.mjs --block-hash '<suggested text>'   (the same from the text; single quotes, as $ and ` expand in "...")
//   --file reads a local CSV instead of fetching (tests, offline use). GAME_REQUESTS_CSV_URL overrides the default URL.
// Nothing is written when the fetch fails, and the file is only rewritten when its content changes (the output has no
// "now" timestamp: `updated` is the date of the newest request, so identical input gives byte-identical output).
// Requests are public: URLs, e-mail addresses, @handles, phone-like numbers and control characters are stripped, lengths are
// capped. Without a server the counts can't be made unspoofable; they are damped instead: a burst of identical rows counts
// once, one name counts at most DAY_CAP times per UTC day, a name is shown only from MIN_SHOWN requests, and names with
// links, contact details or a word of tools/request-denylist.txt are dropped. Ratings get the same damping.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import '../game-line-suggest.js';           // defines globalThis.FKSuggest: the report page's own suggestion rules
const SG = globalThis.FKSuggest;

export const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vStIvpzSsT1eM_XmjHX3x8kuOlU8V1LLD0bT3YDIohEZt8tXBsS8yUFO_SRrMlSoy_WsAng5dA1Z3lR/pub?gid=119119638&single=true&output=csv';
export const MAX_NAME = 80, MAX_NOTE = 300, MAX_NOTES = 5, MAX_GAMES = 300;
export const BURST_MS = 10 * 60 * 1000;   // identical rows closer than this to the previous identical one count once
export const DAY_CAP = 3;                 // one game name counts at most this many times per UTC day
export const MIN_SHOWN = 2;               // a name is listed from this many (damped) requests
export const RATE_PREFIX = '@rate|';
export const REASONS = ['great', 'errors', 'font', 'clipped', 'english', 'update']; // games/rate/: the only reasons, no free text
export const RATE_DAY_CAP = 5;            // ratings of one game id counted per UTC day
export const RATE_MIN_SHOWN = 3;          // a game's numbers are published from this many ratings
export const MAX_VERSIONS = 10;           // per-version breakdown: the newest versions only
export const RATE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const RATE_VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/;
export const LINE_PREFIX = '@line|';
// games/report-line/: the only reasons (wrong translation, a word left in English, text cut off or out of place, letters
// reversed or broken apart, a name or term not consistent, a spelling mistake); the same list in Arrabha and the library
export const LINE_REASONS = ['wrong', 'english', 'clipped', 'broken', 'names', 'spelling'];
export const LINE_ID_RE = /^[0-9a-f]{12}$/;   // Arrabha's line id: 12 hex digits of a hash (never a path or text)
export const LINE_DAY_CAP = 20;           // line reports of one game id counted per UTC day
export const LINE_SAME_DAY_CAP = 3;       // reports of one line (any reason) counted per UTC day
export const MAX_LINES_PER_GAME = 200;    // data/line-reports.json keeps a game's most reported lines only
export const SG_PREFIX = '@sg|';
export const SG_WHY = SG.WHY;              // meaning, grammar, gender, english, context, other (or none)
export const SG_PER_LINE = 3;             // data/line-suggestions.json: the most suggested texts of a line
export const SG_VERSION_RE = /^(?=.{1,16}$)[0-9]+(\.[0-9]+)*$/;   // every version a published entry can have (the catalog's ^[0-9]+(\.[0-9]+)*$ within the library's 16-character VERSION_RE), never newer than the catalog's

/** RFC 4180 CSV: quoted fields, "" escapes, newlines inside quotes, CRLF or LF, BOM. Returns an array of rows (arrays of strings). */
export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = []; let row = [], field = '', quoted = false, i = 0, started = false;
  const endRow = () => { row.push(field); field = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; started = false; };
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } quoted = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { quoted = true; started = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; started = true; i++; continue; }
    if (c === '\r') { i++; if (text[i] === '\n') i++; endRow(); continue; }
    if (c === '\n') { i++; endRow(); continue; }
    field += c; started = true; i++;
  }
  if (started || field !== '' || row.length) endRow();
  return rows;
}

const URL_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S*/gi;
const EMAIL_RE = /\S+@\S+\.\S+/g;
const DOMAIN_RE = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|gg|tv|me|ly|app|dev|xyz|ru|cn|info|biz|co|ws|to|cc|link|click|shop|store|site|online|top|vip)\b(?:\/\S*)?/gi;
// control characters and invisible/bidi formatting characters (kept out of public text)
const INVISIBLE_RE = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;

const HANDLE_RE = /(^|[^\p{L}\p{N}_])@[\p{L}\p{N}_.]{2,}/gu;
// 7+ digits in one run, allowing spaces, dots, dashes, slashes and brackets between them, an optional leading + (phone numbers)
const PHONE_RE = /\+?[0-9٠-٩۰-۹](?:[\s().\/-]*[0-9٠-٩۰-۹]){6,}/g;

/** Removes links, e-mail addresses and bare domains. */
export function stripUrls(s) { return String(s ?? '').replace(URL_RE, ' ').replace(EMAIL_RE, ' ').replace(DOMAIN_RE, ' '); }

/** Removes what could identify or reach a person: links, e-mail, @handles, phone-like digit runs (the same rules as game-requests.js). */
export function stripPersonal(s) { return stripUrls(s).replace(HANDLE_RE, '$1 ').replace(PHONE_RE, ' '); }

/** True when a name carries a link, an e-mail, an @handle or a phone-like number: such a row is dropped, not cleaned. */
export function hasContact(s) {
  const t = String(s ?? '');
  return [URL_RE, EMAIL_RE, DOMAIN_RE, HANDLE_RE, PHONE_RE].some(re => { re.lastIndex = 0; const hit = re.test(t); re.lastIndex = 0; return hit; });
}

/** Plain public text: no URLs or contact details, no control or invisible characters, one-line spaces, trimmed, capped at `max` characters (not UTF-16 units). */
export function cleanText(s, max) {
  let t = String(s ?? '').replace(/[\r\n\t\u2028\u2029]+/g, ' ');
  t = stripPersonal(t).replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
  const chars = [...t];
  return (chars.length > max ? chars.slice(0, max).join('').trim() : t);
}

/** The key two spellings of the same game share: case, spaces, punctuation, diacritics, tatweel, hamza-alef forms and digit shapes folded. */
export function normaliseName(s) {
  return String(s ?? '').normalize('NFKC').toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')                 // Arabic diacritics, tatweel
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه') // alef with hamza/madda/wasla, alef maqsura, ta marbuta
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0))
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** "11/28/2026 14:03:22" (US order, Google's default), "28/11/2026 ..." when the first number can't be a month, or ISO. Returns ms (UTC) or null. */
export function parseTimestamp(s) {
  s = String(s ?? '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s))) {
    y = +m[3]; mo = +m[1]; d = +m[2];
    if (mo > 12 && d <= 12) [mo, d] = [d, mo];
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = Date.UTC(y, mo - 1, d, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return Number.isNaN(t) || new Date(t).getUTCMonth() !== mo - 1 ? null : t;
}

/** tools/request-denylist.txt: one word or phrase per line (# comments). A name containing one as a whole word (after
    normaliseName's folding, per word) is dropped. Kept small on purpose: spam and adult words, not opinions. */
export function loadDenylist(file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'request-denylist.txt')) {
  try {
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).map(l => l.replace(/#.*/, '').trim()).filter(Boolean)
      .map(l => l.split(/\s+/).map(normaliseName).filter(Boolean)).filter(w => w.length);
  } catch { return []; }
}
const words = s => String(s ?? '').normalize('NFKC').split(/[^\p{L}\p{N}]+/u).map(normaliseName).filter(Boolean);
/** True when the name contains a deny-listed word or phrase (whole words only: "Assassin's Creed" never matches "ass"). */
export function denied(name, deny) {
  const w = words(name);
  return deny.some(phrase => w.some((_, i) => phrase.every((p, j) => w[i + j] === p)));
}

/** True for a game-name cell that is a machine row, a rating or a line report (it never counts as a request, even when malformed). */
export const isRatingCell = cell => { const t = String(cell ?? '').trim(); return t.startsWith(RATE_PREFIX) || t.startsWith(LINE_PREFIX); };

/** CSV text -> clean request rows [{ts, name, note}]. Dropped: the header, rows without a readable timestamp, rating rows,
    names with no real letters, names with a link / e-mail / @handle / phone number, and names with a deny-listed word. */
export function toRequests(csvText, deny = loadDenylist()) {
  const out = [];
  for (const r of parseCsv(csvText)) {
    const ts = parseTimestamp(r[0]); if (ts === null) continue;
    if (isRatingCell(r[1])) continue;
    const raw = String(r[1] ?? '');
    if (hasContact(raw)) continue;
    const name = cleanText(raw, MAX_NAME);
    if ([...name].length < 2 || !/\p{L}/u.test(name)) continue; // empty, one character, or no letters at all (punctuation, digits only)
    if (denied(name, deny)) continue;
    out.push({ ts, name, note: String(r[2] ?? '').trim().startsWith(SG_PREFIX) ? '' : cleanText(r[2], MAX_NOTE) }); // a suggestion cell is never a request note
  }
  return out;
}

const isoDay = ts => new Date(ts).toISOString().slice(0, 10);

/** The damping shared by requests and ratings, on rows sorted by time: a row identical (same `same(row)`) to the previous
    identical row less than BURST_MS before it counts once (the window slides, so a steady flood counts once), and at most
    `cap` rows per `group(row)` per UTC day count. Returns the rows that count, in time order. */
export function damp(rows, { same, group, cap }) {
  const lastSeen = new Map(), perDay = new Map(), out = [];
  for (const r of [...rows].sort((a, b) => a.ts - b.ts)) {
    const k = same(r), prev = lastSeen.get(k);
    lastSeen.set(k, r.ts);
    if (prev !== undefined && r.ts - prev < BURST_MS) continue;
    const d = group(r) + '\u0000' + isoDay(r.ts), n = perDay.get(d) || 0;
    if (n >= cap) continue;
    perDay.set(d, n + 1); out.push(r);
  }
  return out;
}

/** Groups rows by normaliseName after damping; only names with at least `minCount` counted requests; sorted by count, then
    newest, then key. Display name = the most used spelling (newest wins a tie). */
export function groupRequests(rows, { minCount = MIN_SHOWN } = {}) {
  const counted = damp(rows, { same: r => normaliseName(r.name) + '\u0000' + normaliseName(r.note), group: r => normaliseName(r.name), cap: DAY_CAP });
  const groups = new Map();
  for (const r of counted) {
    const key = normaliseName(r.name); if (!key) continue;
    if (!groups.has(key)) groups.set(key, { key, items: [] });
    groups.get(key).items.push(r);
  }
  const list = [];
  for (const g of groups.values()) {
    if (g.items.length < minCount) continue;
    const spell = new Map();
    for (const it of g.items) { const e = spell.get(it.name) || { n: 0, ts: 0 }; e.n++; e.ts = Math.max(e.ts, it.ts); spell.set(it.name, e); }
    const name = [...spell.entries()].sort((a, b) => b[1].n - a[1].n || b[1].ts - a[1].ts || (a[0] < b[0] ? -1 : 1))[0][0];
    const latest = Math.max(...g.items.map(i => i.ts));
    const seen = new Set(), notes = [];
    for (const it of [...g.items].sort((a, b) => b.ts - a.ts || (a.note < b.note ? -1 : 1))) {
      const nk = normaliseName(it.note); if (!nk || seen.has(nk)) continue;
      seen.add(nk); if (notes.length < MAX_NOTES) notes.push(it.note);
    }
    list.push({ key: g.key, ts: latest, entry: { name, count: g.items.length, latest: isoDay(latest), notes } });
  }
  list.sort((a, b) => b.entry.count - a.entry.count || b.ts - a.ts || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return list.slice(0, MAX_GAMES).map(x => x.entry);
}

/** The whole file as text (2-space JSON + trailing newline), identical for identical input. */
export function buildJson(csvText, opts = {}) {
  const rows = toRequests(csvText, opts.deny);
  const updated = rows.length ? isoDay(Math.max(...rows.map(r => r.ts))) : null;
  return JSON.stringify({ updated, requests: groupRequests(rows, opts) }, null, 2) + '\n';
}

/* ---------- star ratings (games/rate/): `@rate|<id>|<version>|<stars>|<reason>` in the game-name cell, an empty note ---------- */

/** One game-name cell -> {id, version, stars, reason} or null. Strict: the id must be in the catalog, stars 1-5, reason in REASONS. */
export function parseRating(cell, ids) {
  const t = String(cell ?? '').trim();
  if (!t.startsWith(RATE_PREFIX) || t.length > 120) return null;
  const p = t.slice(RATE_PREFIX.length).split('|');
  if (p.length !== 4) return null;
  const [id, version, stars, reason] = p;
  if (!RATE_ID_RE.test(id) || !ids.has(id) || !RATE_VERSION_RE.test(version) || !/^[1-5]$/.test(stars) || !REASONS.includes(reason)) return null;
  return { id, version, stars: +stars, reason };
}

/** CSV text -> valid rating rows [{ts, id, version, stars, reason}]. */
export function toRatings(csvText, ids) {
  const out = [];
  for (const r of parseCsv(csvText)) {
    const ts = parseTimestamp(r[0]); if (ts === null) continue;
    const x = parseRating(r[1], ids); if (x) out.push({ ts, ...x });
  }
  return out;
}

const avg1 = (sum, n) => Math.round((sum / n) * 10) / 10;

/** Ratings after damping -> { updated, min_count, reasons, games: { <id>: { count, average, reasons: {code: n}, versions: { <v>: {count, average} } } } }.
    A game is listed only from RATE_MIN_SHOWN counted ratings; per-version numbers for its MAX_VERSIONS most recently rated versions. */
export function aggregateRatings(rows, { minCount = RATE_MIN_SHOWN } = {}) {
  const counted = damp(rows, { same: r => [r.id, r.version, r.stars, r.reason].join('|'), group: r => r.id, cap: RATE_DAY_CAP });
  const by = new Map();
  for (const r of counted) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  const games = {};
  for (const id of [...by.keys()].sort()) {
    const list = by.get(id);
    if (list.length < minCount) continue;
    const reasons = Object.fromEntries(REASONS.map(c => [c, list.filter(r => r.reason === c).length]));
    const vers = new Map();
    for (const r of list) { const v = vers.get(r.version) || { n: 0, sum: 0, ts: 0 }; v.n++; v.sum += r.stars; v.ts = Math.max(v.ts, r.ts); vers.set(r.version, v); }
    const versions = Object.fromEntries([...vers.entries()].sort((a, b) => b[1].ts - a[1].ts || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_VERSIONS)
      .map(([v, x]) => [v, { count: x.n, average: avg1(x.sum, x.n) }]));
    games[id] = { count: list.length, average: avg1(list.reduce((a, r) => a + r.stars, 0), list.length), reasons, versions };
  }
  const updated = counted.length ? isoDay(Math.max(...counted.map(r => r.ts))) : null;
  return { updated, min_count: minCount, reasons: REASONS, games };
}

/** data/ratings.json as text (2-space JSON + trailing newline), identical for identical input. */
export function buildRatingsJson(csvText, ids, opts = {}) {
  return JSON.stringify(aggregateRatings(toRatings(csvText, ids), opts), null, 2) + '\n';
}

/* ---------- line reports (games/report-line/): `@line|<id>|<version>|<line id>|<reason>` in the game-name cell, an empty note ---------- */

/** One game-name cell -> {id, version, line, reason} or null. Strict: the id must be in the catalog, the line id 12 lower-case
    hex digits, the reason in LINE_REASONS, exactly four fields. */
export function parseLineReport(cell, ids) {
  const t = String(cell ?? '').trim();
  if (!t.startsWith(LINE_PREFIX) || t.length > 120) return null;
  const p = t.slice(LINE_PREFIX.length).split('|');
  if (p.length !== 4) return null;
  const [id, version, line, reason] = p;
  if (!RATE_ID_RE.test(id) || !ids.has(id) || !RATE_VERSION_RE.test(version) || !LINE_ID_RE.test(line) || !LINE_REASONS.includes(reason)) return null;
  return { id, version, line, reason };
}

/** CSV text -> valid line-report rows [{ts, id, version, line, reason}]. */
export function toLineReports(csvText, ids) {
  const out = [];
  for (const r of parseCsv(csvText)) {
    const ts = parseTimestamp(r[0]); if (ts === null) continue;
    const x = parseLineReport(r[1], ids); if (x) out.push({ ts, ...x });
  }
  return out;
}

/** Line reports after damping (a burst of the same report counts once, LINE_SAME_DAY_CAP per line per day, LINE_DAY_CAP per
    game per day) -> { updated, reasons, max_lines, games: { <id>: { <version>: { <line id>: { count, reasons: {code: n} } } } } }.
    Per game: its MAX_VERSIONS most recently reported versions and its MAX_LINES_PER_GAME most reported lines (ties: the
    newest report, then the line id), so the file stays small whatever is sent. */
export function aggregateLineReports(rows) {
  const lineDamped = damp(rows, { same: r => [r.id, r.version, r.line, r.reason].join('|'), group: r => [r.id, r.version, r.line].join('|'), cap: LINE_SAME_DAY_CAP });
  const perDay = new Map(), counted = [];
  for (const r of lineDamped) {               // in time order: the first LINE_DAY_CAP reports of a game each UTC day count
    const d = r.id + '\u0000' + isoDay(r.ts), n = perDay.get(d) || 0;
    if (n >= LINE_DAY_CAP) continue;
    perDay.set(d, n + 1); counted.push(r);
  }
  const by = new Map();
  for (const r of counted) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  const games = {};
  for (const id of [...by.keys()].sort()) {
    const vts = new Map();
    for (const r of by.get(id)) vts.set(r.version, Math.max(vts.get(r.version) || 0, r.ts));
    const keepV = new Set([...vts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_VERSIONS).map(x => x[0]));
    const lines = new Map();
    for (const r of by.get(id)) {
      if (!keepV.has(r.version)) continue;
      const k = r.version + '|' + r.line, e = lines.get(k) || { version: r.version, line: r.line, count: 0, ts: 0, reasons: {} };
      e.count++; e.ts = Math.max(e.ts, r.ts); e.reasons[r.reason] = (e.reasons[r.reason] || 0) + 1; lines.set(k, e);
    }
    const top = [...lines.values()].sort((a, b) => b.count - a.count || b.ts - a.ts || (a.version + a.line < b.version + b.line ? -1 : 1)).slice(0, MAX_LINES_PER_GAME);
    const g = {};
    for (const v of [...keepV].sort()) {
      const ls = top.filter(e => e.version === v).sort((a, b) => (a.line < b.line ? -1 : 1));
      if (ls.length) g[v] = Object.fromEntries(ls.map(e => [e.line, { count: e.count, reasons: Object.fromEntries(LINE_REASONS.filter(c => e.reasons[c]).map(c => [c, e.reasons[c]])) }]));
    }
    if (Object.keys(g).length) games[id] = g;
  }
  const updated = counted.length ? isoDay(Math.max(...counted.map(r => r.ts))) : null;
  return { updated, reasons: LINE_REASONS, max_lines: MAX_LINES_PER_GAME, games };
}

/** data/line-reports.json as text (2-space JSON + trailing newline), identical for identical input. */
export function buildLineReportsJson(csvText, ids) {
  return JSON.stringify(aggregateLineReports(toLineReports(csvText, ids)), null, 2) + '\n';
}

/* ---------- line suggestions (games/report-line/ opened with a #sv=1 fragment): the note cell of a valid `@line` row ---------- */

/** "1.02" vs "1.1" by numbers: -1, 0 or 1. */
export function compareVersions(a, b) {
  const x = String(a).split('.'), y = String(b).split('.'), n = s => (s || '0').replace(/^0+(?=.)/, '');   // exact for any digit count
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = n(x[i]), q = n(y[i]);
    if (p !== q) return p.length !== q.length ? (p.length < q.length ? -1 : 1) : (p < q ? -1 : 1);
  }
  return 0;
}

/** The blocklist key of a text: sha256 (hex) of its folded form (normaliseName: case, spaces, punctuation, tashkeel, tatweel,
    hamza-alef forms and digit shapes folded), so a respaced or re-vowelled copy of a removed suggestion stays removed. */
export const blockKey = text => crypto.createHash('sha256').update(normaliseName(text), 'utf8').digest('hex');

/** tools/suggestion-blocklist.txt: one blockKey per line (64 hex; `# ...` comments), never the abusive text itself (this repo
    is public). A missing file is an empty list. */
export function loadSuggestionBlocklist(file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'suggestion-blocklist.txt')) {
  try {
    return new Set(fs.readFileSync(file, 'utf8').split(/\r?\n/).map(l => l.replace(/#.*/, '').trim().toLowerCase()).filter(l => /^[0-9a-f]{64}$/.test(l)));
  } catch { return new Set(); }
}

/** One CSV row's game-name and note cells -> {id, version, line, reason, base, why, ar} or null. Kept only when the name cell is a
    valid line report of a catalog game whose version is catalog-style and not newer than the catalog's, the note is a format-1
    suggestion for the SAME line whose text passes the page's rules unchanged (game-line-suggest.js: already clean, at most 300
    characters, some Arabic, no markup outside the game's tokens, no contact details), and the text is neither on the
    blocklist nor carries a word of tools/request-denylist.txt. */
export function parseSuggestion(nameCell, noteCell, versions, { block = new Set(), deny = [] } = {}) {
  const rep = parseLineReport(nameCell, new Set(versions.keys()));
  if (!rep) return null;
  const cur = versions.get(rep.id);
  if (!SG_VERSION_RE.test(rep.version) || (cur && SG_VERSION_RE.test(cur) && compareVersions(rep.version, cur) > 0)) return null;
  const raw = String(noteCell ?? '');
  if (raw.length > 4 * SG.MAX_CHARS) return null;
  const sg = SG.parseNote(raw.replace(/\r\n?/g, '\n'));
  if (!sg || sg.line !== rep.line) return null;
  if (block.has(blockKey(sg.text)) || denied(sg.text, deny)) return null;
  return { ...rep, base: sg.base, why: sg.why, ar: sg.text };
}

/** CSV text -> valid suggestion rows [{ts, id, version, line, reason, base, why, ar}]. */
export function toLineSuggestions(csvText, versions, opts = {}) {
  const out = [];
  for (const r of parseCsv(csvText)) {
    const ts = parseTimestamp(r[0]); if (ts === null) continue;
    const x = parseSuggestion(r[1], r[2], versions, opts); if (x) out.push({ ts, ...x });
  }
  return out;
}

/** Suggestions after the reports' damping (a burst of the same suggestion counts once, LINE_SAME_DAY_CAP per line per day,
    LINE_DAY_CAP per game per day) -> { format: 1, updated, games: { <id>: { <version>: { <line id>: [{ar, base, why, count}] } } } }.
    Identical texts (same base) are merged into `count` (`why`: the most given); SG_PER_LINE per line, most suggested first;
    per game MAX_LINES_PER_GAME lines and MAX_VERSIONS versions (the newest by number; none is newer than the catalog's current one),
    so made-up old versions can never push the current one out. */
export function aggregateLineSuggestions(rows, versions = new Map()) {
  const lineDamped = damp(rows, { same: r => [r.id, r.version, r.line, r.base, r.ar].join('|'), group: r => [r.id, r.version, r.line].join('|'), cap: LINE_SAME_DAY_CAP });
  const perDay = new Map(), counted = [];
  for (const r of lineDamped) {               // in time order: the first LINE_DAY_CAP suggestions of a game each UTC day count
    const d = r.id + '\u0000' + isoDay(r.ts), n = perDay.get(d) || 0;
    if (n >= LINE_DAY_CAP) continue;
    perDay.set(d, n + 1); counted.push(r);
  }
  const by = new Map();
  for (const r of counted) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  const games = {}, order = [...SG_WHY, ''];
  for (const id of [...by.keys()].sort()) {
    const cur = versions.get(id), vts = new Map();
    for (const r of by.get(id)) vts.set(r.version, Math.max(vts.get(r.version) || 0, r.ts));
    const keepV = new Set([...vts.keys()].sort((a, b) => (b === cur) - (a === cur) || compareVersions(b, a) || (a < b ? -1 : 1)).slice(0, MAX_VERSIONS));
    const lines = new Map();
    for (const r of by.get(id)) {
      if (!keepV.has(r.version)) continue;
      const k = r.version + '|' + r.line, e = lines.get(k) || { version: r.version, line: r.line, count: 0, ts: 0, texts: new Map() };
      e.count++; e.ts = Math.max(e.ts, r.ts);
      const tk = r.base + '|' + r.ar, t = e.texts.get(tk) || { ar: r.ar, base: r.base, count: 0, ts: 0, whys: {} };
      t.count++; t.ts = Math.max(t.ts, r.ts); t.whys[r.why] = (t.whys[r.why] || 0) + 1;
      e.texts.set(tk, t); lines.set(k, e);
    }
    const top = [...lines.values()].sort((a, b) => b.count - a.count || b.ts - a.ts || (a.version + a.line < b.version + b.line ? -1 : 1)).slice(0, MAX_LINES_PER_GAME);
    const g = {};
    for (const v of [...keepV].sort()) {
      const ls = top.filter(e => e.version === v).sort((a, b) => (a.line < b.line ? -1 : 1));
      if (!ls.length) continue;
      g[v] = Object.fromEntries(ls.map(e => [e.line, [...e.texts.values()]
        .sort((a, b) => b.count - a.count || b.ts - a.ts || (a.ar < b.ar ? -1 : a.ar > b.ar ? 1 : 0)).slice(0, SG_PER_LINE)
        .map(t => ({ ar: t.ar, base: t.base, why: Object.keys(t.whys).sort((a, b) => t.whys[b] - t.whys[a] || order.indexOf(a) - order.indexOf(b))[0], count: t.count }))]));
    }
    if (Object.keys(g).length) games[id] = g;
  }
  const updated = counted.length ? isoDay(Math.max(...counted.map(r => r.ts))) : null;
  return { format: SG.FORMAT, updated, games };
}

export const SG_MAX_BYTES = 4000000;   // the library refuses a file over 4 MiB: stay well under it

/** data/line-suggestions.json as text (2-space JSON + trailing newline), identical for identical input. Over SG_MAX_BYTES, the
    least-suggested lines (fewest suggestions in all, then oldest version, then line id) are dropped until it fits. */
export function buildLineSuggestionsJson(csvText, versions, opts = {}) {
  const a = aggregateLineSuggestions(toLineSuggestions(csvText, versions, opts), versions), maxBytes = opts.maxBytes || SG_MAX_BYTES;
  let out = JSON.stringify(a, null, 2) + '\n';
  if (Buffer.byteLength(out) <= maxBytes) return out;
  const all = [];
  for (const [id, g] of Object.entries(a.games)) for (const [v, ls] of Object.entries(g)) for (const [l, list] of Object.entries(ls))
    all.push({ id, v, l, n: list.reduce((s, t) => s + t.count, 0), size: Buffer.byteLength(JSON.stringify(list, null, 2)) + l.length + 16 });
  all.sort((x, y) => x.n - y.n || compareVersions(x.v, y.v) || (x.id + x.l < y.id + y.l ? -1 : 1));
  let over = Buffer.byteLength(out) - maxBytes;
  for (const e of all) {
    if (over <= 0) break;
    delete a.games[e.id][e.v][e.l]; over -= e.size;
    if (!Object.keys(a.games[e.id][e.v]).length) delete a.games[e.id][e.v];
    if (!Object.keys(a.games[e.id]).length) delete a.games[e.id];
  }
  out = JSON.stringify(a, null, 2) + '\n';
  return Buffer.byteLength(out) <= maxBytes || !Object.keys(a.games).length ? out : buildLineSuggestionsJson(csvText, versions, { ...opts, maxBytes: maxBytes - (Buffer.byteLength(out) - maxBytes) - 1024 });
}

/** id -> current translation version in data/arabic-games.json under `root` (a suggestion for any other id is dropped). */
export function catalogVersions(root) {
  try { return new Map((JSON.parse(fs.readFileSync(path.join(root, 'data', 'arabic-games.json'), 'utf8')).games || []).filter(g => g && typeof g.id === 'string').map(g => [g.id, String(g.version ?? '')])); }
  catch { return new Map(); }
}

/** The ids of data/arabic-games.json under `root` (a rating for any other id is dropped). */
export function catalogIds(root) {
  try { return new Set((JSON.parse(fs.readFileSync(path.join(root, 'data', 'arabic-games.json'), 'utf8')).games || []).map(g => g && g.id).filter(x => typeof x === 'string')); }
  catch { return new Set(); }
}

function writeIfChanged(file, out) {
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
  if (old === out) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  return true;
}

async function main() {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes('--block')) {           // the blocklist line of a published suggestion, picked by game, version, line and position
    // --suggestions <file>: the PUBLISHED copy (git show origin/game-data:data/line-suggestions.json > file); without it, the
    // root's data/line-suggestions.json, which on main is a frozen seed (the sync publishes on the game-data branch)
    const i = args.indexOf('--block'), [gid, v, l, n] = args.slice(i + 1, i + 5);
    const r = path.resolve(opt('--root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
    const from = opt('--suggestions') ? path.resolve(opt('--suggestions')) : path.join(r, 'data', 'line-suggestions.json');
    let s;
    try { s = JSON.parse(fs.readFileSync(from, 'utf8')).games?.[gid]?.[v]?.[l]?.[(+n || 1) - 1]; } catch { s = null; }
    if (!s || typeof s.ar !== 'string') { console.error('sync-game-requests: no such suggestion (usage: --block <game id> <version> <line id> <n, from 1> [--suggestions <published copy>])'); process.exit(1); }
    console.log(`${blockKey(s.ar)}  # ${new Date().toISOString().slice(0, 10)} ${gid} ${v} ${l}`); return;
  }
  if (args.includes('--block-hash')) {     // the blocklist line that removes a suggested text for good (also respaced or re-vowelled copies)
    const t = opt('--block-hash');
    if (!t || !normaliseName(t)) { console.error('sync-game-requests: --block-hash needs the suggested text'); process.exit(1); }
    console.log(blockKey(t)); return;
  }
  const root = path.resolve(opt('--root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  let csv;
  if (opt('--file')) csv = fs.readFileSync(opt('--file'), 'utf8');
  else {
    const url = opt('--url') || process.env.GAME_REQUESTS_CSV_URL || CSV_URL;
    const res = await fetch(url, { headers: { 'user-agent': 'fastkiwi-site-sync' }, signal: AbortSignal.timeout(30000), redirect: 'follow' });
    if (!res.ok) { console.error(`sync-game-requests: ${res.status} from the responses sheet; nothing written`); process.exit(1); }
    csv = await res.text();
  }
  if (/^\s*<(!doctype|html)/i.test(csv)) { console.error('sync-game-requests: got a web page instead of CSV (is the sheet still published?); nothing written'); process.exit(1); }
  const ids = catalogIds(root);
  if (!ids.size) { console.error('sync-game-requests: data/arabic-games.json has no ids; nothing written'); process.exit(1); }
  const out = buildJson(csv), rout = buildRatingsJson(csv, ids), lout = buildLineReportsJson(csv, ids);
  const a = writeIfChanged(path.join(root, 'data', 'game-requests.json'), out);
  const b = writeIfChanged(path.join(root, 'data', 'ratings.json'), rout);
  console.log(a ? `sync-game-requests: updated data/game-requests.json (${JSON.parse(out).requests.length} games)` : 'sync-game-requests: requests unchanged');
  console.log(b ? `sync-game-requests: updated data/ratings.json (${Object.keys(JSON.parse(rout).games).length} games)` : 'sync-game-requests: ratings unchanged');
  const c = writeIfChanged(path.join(root, 'data', 'line-reports.json'), lout);
  console.log(c ? `sync-game-requests: updated data/line-reports.json (${Object.keys(JSON.parse(lout).games).length} games)` : 'sync-game-requests: line reports unchanged');
  const sout = buildLineSuggestionsJson(csv, catalogVersions(root), { block: loadSuggestionBlocklist(path.join(root, 'tools', 'suggestion-blocklist.txt')), deny: loadDenylist(path.join(root, 'tools', 'request-denylist.txt')) });
  const d = writeIfChanged(path.join(root, 'data', 'line-suggestions.json'), sout);
  console.log(d ? `sync-game-requests: updated data/line-suggestions.json (${Object.keys(JSON.parse(sout).games).length} games)` : 'sync-game-requests: line suggestions unchanged');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
