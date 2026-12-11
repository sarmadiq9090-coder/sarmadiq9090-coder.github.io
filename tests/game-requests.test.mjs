// Unit tests for tools/sync-game-requests.mjs (CSV parser, name normaliser, grouping, URL and contact stripping, damping, the deny-list,
// the star ratings, the line reports, the line suggestions), with fixture CSV text; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseCsv, normaliseName, stripUrls, cleanText, parseTimestamp, toRequests, groupRequests, buildJson, MAX_NAME, MAX_NOTE,
  stripPersonal, hasContact, loadDenylist, denied, damp, parseRating, toRatings, aggregateRatings, buildRatingsJson, catalogIds,
  BURST_MS, DAY_CAP, MIN_SHOWN, REASONS, RATE_DAY_CAP, RATE_MIN_SHOWN, MAX_VERSIONS, parseLineReport, toLineReports, aggregateLineReports,
  buildLineReportsJson, LINE_REASONS, LINE_DAY_CAP, LINE_SAME_DAY_CAP, MAX_LINES_PER_GAME, isRatingCell, parseSuggestion, aggregateLineSuggestions,
  buildLineSuggestionsJson, blockKey, loadSuggestionBlocklist, catalogVersions, compareVersions, SG_VERSION_RE, MAX_NOTES, MAX_GAMES } from '../tools/sync-game-requests.mjs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const FIXTURE = fs.readFileSync(fileURLToPath(new URL('./fixtures/game-requests.csv', import.meta.url)), 'utf8');

test('parseCsv: quotes, escaped quotes, newlines inside quotes, CRLF, BOM, trailing newline', () => {
  assert.deepEqual(parseCsv('a,b,c\n1,2,3\n'), [['a', 'b', 'c'], ['1', '2', '3']]);
  assert.deepEqual(parseCsv('﻿a,"b,1","c ""q"""\r\n"x\ny",,z'), [['a', 'b,1', 'c "q"'], ['x\ny', '', 'z']]);
  assert.deepEqual(parseCsv('a,b\r\n\r\n1,2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv('a,,'), [['a', '', '']]);
});

test('normaliseName: case, spaces, punctuation, Arabic hamza-alef and digit folding', () => {
  assert.equal(normaliseName('Hades  II'), normaliseName('hades ii'));
  assert.equal(normaliseName('Half-Life 2'), 'halflife2');
  assert.equal(normaliseName('أحمد'), normaliseName('احمد'));
  assert.equal(normaliseName('إسلام آباد'), normaliseName('اسلام اباد'));
  assert.equal(normaliseName('لُعْبَة'), normaliseName('لعبه'));
  assert.equal(normaliseName('GTA ٥'), normaliseName('gta 5'));
  assert.notEqual(normaliseName('Hades'), normaliseName('Hades II'));
  assert.equal(normaliseName('!!!'), '');
});

test('stripUrls / cleanText: links, e-mail, bare domains, control and bidi characters, length caps', () => {
  assert.equal(cleanText('see https://evil.example/x?y=1 now', 50), 'see now');
  assert.equal(cleanText('go to www.spam.com/buy or spam.ru', 50), 'go to or');
  assert.equal(cleanText('mail a@b.co please', 50), 'mail please');
  assert.equal(stripUrls('ftp://x.y/z'), ' ');
  assert.equal(cleanText('a\u0000b‏c‮d\ne\tf', 50), 'abcd e f');
  assert.equal(cleanText('x'.repeat(500), MAX_NAME).length, MAX_NAME);
  assert.equal([...cleanText('😀'.repeat(400), MAX_NOTE)].length, MAX_NOTE);
  assert.equal(cleanText('<script>alert(1)</script>', 50), '<script>alert(1)</script>'); // kept as text; the page never renders HTML
});

test('parseTimestamp: US order, day-first when unambiguous, ISO, junk', () => {
  assert.equal(new Date(parseTimestamp('11/28/2026 14:03:22')).toISOString(), '2026-11-28T14:03:22.000Z');
  assert.equal(new Date(parseTimestamp('28/11/2026 1:02:03')).toISOString(), '2026-11-28T01:02:03.000Z');
  assert.equal(new Date(parseTimestamp('2026-11-28 14:03')).toISOString(), '2026-11-28T14:03:00.000Z');
  assert.equal(parseTimestamp('Timestamp'), null);
  assert.equal(parseTimestamp('13/45/2026'), null);
  assert.equal(parseTimestamp(''), null);
});

test('toRequests: drops the header, bad dates, empty and punctuation-only names', () => {
  const rows = toRequests(FIXTURE);
  assert.deepEqual(rows.map(r => r.name), ['Hades II', 'hades ii', 'الأسطورة', 'الاسطوره', '"Quoted" Game', 'Celeste']);
  assert.equal(rows[1].note, 'Steam, please with a second line');
  assert.equal(rows[3].note, 'see and now');
  assert.equal(rows[4].note, 'mail me');
});

test('groupRequests: merged by normalised name, sorted by count then newest, notes unique and newest first', () => {
  const g = groupRequests(toRequests(FIXTURE), { minCount: 1 });
  assert.deepEqual(g.map(x => [x.name, x.count, x.latest]), [
    ['الاسطوره', 2, '2026-11-23'], ['hades ii', 2, '2026-11-21'], ['Celeste', 1, '2026-11-27'], ['"Quoted" Game', 1, '2026-11-24']]);
  assert.deepEqual(g[1].notes, ['Steam, please with a second line', 'Steam']); // newest first
});

test('groupRequests: ties on count go to the newest, the display name is the most used spelling, notes capped at 5', () => {
  const t = Date.UTC(2026, 10, 1);
  const rows = [['Doom', 1], ['DOOM', 3], ['doom', 2], ['Doom', 4], ['Zed', 9], ['Alpha', 9]].map(([name, d]) => ({ ts: t + d * 864e5, name, note: 'n' + d }));
  const g = groupRequests(rows, { minCount: 1 });
  assert.deepEqual(g.map(x => [x.name, x.count]), [['Doom', 4], ['Alpha', 1], ['Zed', 1]]); // Zed and Alpha tie on count and day: sorted by key
  assert.equal(g[0].name, 'Doom');
  assert.deepEqual(g[0].notes, ['n4', 'n3', 'n2', 'n1']);
  const many = Array.from({ length: 9 }, (_, i) => ({ ts: t + i * 864e5, name: 'Same', note: 'note ' + i }));
  assert.equal(groupRequests(many)[0].notes.length, 5);
});

test('buildJson: deterministic, empty list for a header-only CSV, updated = newest request date', () => {
  assert.equal(buildJson(FIXTURE), buildJson(FIXTURE));
  assert.equal(JSON.parse(buildJson(FIXTURE)).updated, '2026-11-27');
  assert.deepEqual(JSON.parse(buildJson('Timestamp,Game,Note\n')), { updated: null, requests: [] });
  assert.ok(buildJson(FIXTURE).endsWith('\n'));
});

test('the minimum count: a name asked for once is not listed (MIN_SHOWN = 2)', () => {
  assert.equal(MIN_SHOWN, 2);
  assert.deepEqual(groupRequests(toRequests(FIXTURE)).map(x => [x.name, x.count]), [['الاسطوره', 2], ['hades ii', 2]]);
  assert.deepEqual(JSON.parse(buildJson(FIXTURE)).requests.map(x => x.name), ['الاسطوره', 'hades ii']);
});

test('stripPersonal / hasContact: e-mail, links, @handles and phone-like numbers go; game names with digits stay', () => {
  const t = cleanText('Steam. mail ali.k@example.com or +964 770 123 4567, @ali_gamer, https://t.me/x (0770) 123-4567 ٠٧٧٠١٢٣٤٥٦٧ build 2', MAX_NOTE);
  assert.doesNotMatch(t, /@|https?:|t\.me|(?:[0-9٠-٩][\s().\/-]*){7}/);
  assert.match(t, /^Steam\. mail or/); assert.match(t, /build 2$/);
  assert.equal(stripPersonal('ping @someone now').replace(/\s+/g, ' '), 'ping now');
  for (const n of ['GTA 5', 'Half-Life 2', '2064: Read Only Memories', 'Fallout 76', 'One Million Coins', 'Hades II']) assert.equal(hasContact(n), false, n);
  for (const n of ['me@mail.com', 'see www.x.com', 'game.ru', '@handle', 'call 07701234567', 'https://x.y']) assert.equal(hasContact(n), true, n);
});

test('toRequests: rating rows (even malformed), names with links or contact details, and deny-listed names are dropped', () => {
  const csv = ['Timestamp,Game,Note', '11/20/2026 10:00:00,@rate|cat-mail-co|1|5|great,', '11/20/2026 10:01:00,@rate|junk,', '11/20/2026 10:02:00,  @rate|x|1|9|nope,',
    '11/20/2026 10:03:00,Buy at shop.com,', '11/20/2026 10:04:00,mail me@x.io,', '11/20/2026 10:05:00,@gamer,', '11/20/2026 10:06:00,call 0770 123 4567,',
    '11/20/2026 10:07:00,Free Casino Night,', '11/20/2026 10:08:00,Casinos of Light,', '11/20/2026 10:09:00,Real Game,note'].join('\n');
  const deny = [['casino']];
  assert.deepEqual(toRequests(csv, deny).map(r => r.name), ['Casinos of Light', 'Real Game']);
  assert.ok(!buildJson(csv, { deny, minCount: 1 }).includes('@rate'));
});

test('denied / loadDenylist: whole words after folding, phrases, comments; the shipped list loads', () => {
  const deny = [['sex'], ['free', 'money'], [normaliseName('قمار')]];
  assert.equal(denied('SEX game', deny), true); assert.equal(denied('Sexy Beach', deny), false);
  assert.equal(denied('Free Money Simulator', deny), true); assert.equal(denied('Free to Play Money', deny), false);
  assert.equal(denied('لعبة القمار', deny), false); assert.equal(denied('لعبة قمار', deny), true);
  const list = loadDenylist();
  assert.ok(list.length >= 10 && list.every(w => w.length >= 1 && w.every(x => x === normaliseName(x))), 'tools/request-denylist.txt loads, folded');
  assert.equal(denied("Assassin's Creed", list), false);
});

test('damping: a burst of identical rows counts once (sliding window), DAY_CAP per name per UTC day', () => {
  const t = Date.UTC(2026, 10, 1, 8), row = (ms, name = 'Spam Game', note = '') => ({ ts: t + ms, name, note });
  const burst = Array.from({ length: 200 }, (_, i) => row(i * 1000));                   // 200 identical in 200 s
  assert.equal(groupRequests(burst, { minCount: 1 })[0].count, 1);
  const stream = Array.from({ length: 40 }, (_, i) => row(i * (BURST_MS - 60000)));       // one every 9 minutes: still one burst
  assert.equal(groupRequests(stream, { minCount: 1 })[0].count, 1);
  const spaced = [row(0), row(BURST_MS + 1)];                                             // a quiet gap: counts twice
  assert.equal(groupRequests(spaced, { minCount: 1 })[0].count, 2);
  const varied = Array.from({ length: 20 }, (_, i) => row(i * 1000, 'Spam Game', 'note ' + i)); // different notes, same day
  assert.equal(groupRequests(varied, { minCount: 1 })[0].count, DAY_CAP);
  const twoDays = Array.from({ length: 20 }, (_, i) => row(i * 1000 + (i % 2) * 864e5, 'Spam Game', 'note ' + i));
  assert.equal(groupRequests(twoDays, { minCount: 1 })[0].count, 2 * DAY_CAP);
  assert.deepEqual(damp([], { same: x => x, group: x => x, cap: 1 }), []);
});

const IDS = new Set(['cat-mail-co', 'prison-architect']);
test('parseRating: strict id (in the catalog), version, stars 1-5, reason from the list', () => {
  assert.deepEqual(parseRating('@rate|cat-mail-co|1.01.03|4|font', IDS), { id: 'cat-mail-co', version: '1.01.03', stars: 4, reason: 'font' });
  assert.deepEqual(parseRating(' @rate|prison-architect|1|1|update ', IDS), { id: 'prison-architect', version: '1', stars: 1, reason: 'update' });
  for (const bad of ['@rate|unknown-game|1|5|great', '@rate|cat-mail-co|1|0|great', '@rate|cat-mail-co|1|6|great', '@rate|cat-mail-co|1|4.5|great',
    '@rate|cat-mail-co|1|5|nice', '@rate|cat-mail-co||5|great', '@rate|cat-mail-co|1 0|5|great', '@rate|cat-mail-co|' + '9'.repeat(17) + '|5|great',
    '@rate|cat-mail-co|1|5|great|extra', '@rate|Cat-Mail-Co|1|5|great', 'rate|cat-mail-co|1|5|great', '@rate|cat-mail-co|1|5|great<script>', ''])
    assert.equal(parseRating(bad, IDS), null, bad);
  assert.deepEqual(REASONS, ['great', 'errors', 'font', 'clipped', 'english', 'update']);
});

test('ratings: hidden below RATE_MIN_SHOWN, average to one decimal, reasons and versions counted, unknown ids dropped', () => {
  const t = Date.UTC(2026, 10, 1, 8), H = 3600e3;
  const rows = [
    { ts: t, id: 'cat-mail-co', version: '1.01.03', stars: 5, reason: 'great' },
    { ts: t + H, id: 'cat-mail-co', version: '1.01.03', stars: 4, reason: 'font' },
    { ts: t + 2 * H, id: 'cat-mail-co', version: '1.01.02', stars: 2, reason: 'errors' },
    { ts: t + 3 * H, id: 'cat-mail-co', version: '1.01.03', stars: 4, reason: 'font' },
    { ts: t, id: 'prison-architect', version: '1.02', stars: 5, reason: 'great' },
    { ts: t + H, id: 'prison-architect', version: '1.02', stars: 5, reason: 'great' }];
  const a = aggregateRatings(rows);
  assert.equal(RATE_MIN_SHOWN, 3);
  assert.deepEqual(Object.keys(a.games), ['cat-mail-co'], 'two ratings are not published');
  assert.deepEqual(a.games['cat-mail-co'], { count: 4, average: 3.8, reasons: { great: 1, errors: 1, font: 2, clipped: 0, english: 0, update: 0 },
    versions: { '1.01.03': { count: 3, average: 4.3 }, '1.01.02': { count: 1, average: 2 } } });
  assert.deepEqual([a.updated, a.min_count, a.reasons], ['2026-11-01', 3, REASONS]);
});

test('ratings damping: identical bursts count once, RATE_DAY_CAP per game per day, at most MAX_VERSIONS versions', () => {
  const t = Date.UTC(2026, 10, 1, 8);
  const flood = Array.from({ length: 500 }, (_, i) => ({ ts: t + i * 1000, id: 'cat-mail-co', version: '1', stars: 1, reason: 'errors' }));
  assert.equal(aggregateRatings(flood, { minCount: 1 }).games['cat-mail-co'].count, 1);
  const mixed = Array.from({ length: 50 }, (_, i) => ({ ts: t + i * 1000, id: 'cat-mail-co', version: '1', stars: 1 + (i % 5), reason: REASONS[i % 6] }));
  assert.equal(aggregateRatings(mixed, { minCount: 1 }).games['cat-mail-co'].count, RATE_DAY_CAP);
  const vers = Array.from({ length: 15 }, (_, i) => ({ ts: t + i * 864e5, id: 'cat-mail-co', version: '1.' + i, stars: 3, reason: 'great' }));
  const v = aggregateRatings(vers).games['cat-mail-co'].versions;
  assert.equal(Object.keys(v).length, MAX_VERSIONS); assert.equal(Object.keys(v)[0], '1.14', 'newest first');
});

test('toRatings / buildRatingsJson from CSV: only valid rows, deterministic; the shipped file has the right shape', () => {
  const csv = ['Timestamp,Game,Note', '11/20/2026 10:00:00,@rate|cat-mail-co|1.01.03|5|great,', '11/20/2026 11:00:00,@rate|cat-mail-co|1.01.03|3|font,',
    '11/20/2026 12:00:00,@rate|cat-mail-co|1.01.03|4|english,', '11/20/2026 12:30:00,@rate|cat-mail-co|1.01.03|4|english,note is ignored',
    '11/20/2026 13:00:00,@rate|evil|1|5|great,', 'not a date,@rate|cat-mail-co|1|5|great,', '11/21/2026 09:00:00,Hades II,'].join('\n');
  assert.equal(toRatings(csv, IDS).length, 4);
  const j = JSON.parse(buildRatingsJson(csv, IDS));
  assert.deepEqual(j.games['cat-mail-co'], { count: 4, average: 4, reasons: { great: 1, errors: 0, font: 1, clipped: 0, english: 2, update: 0 }, versions: { '1.01.03': { count: 4, average: 4 } } });
  assert.equal(j.updated, '2026-11-20');
  assert.equal(buildRatingsJson(csv, IDS), buildRatingsJson(csv, IDS));
  const root = fileURLToPath(new URL('..', import.meta.url));
  // the shipped file is rewritten by the bot with real ratings: check its shape, not its content
  const ids = catalogIds(root);
  assert.ok(ids.size > 0, 'the catalog has ids');
  const shipped = JSON.parse(fs.readFileSync(new URL('../data/ratings.json', import.meta.url), 'utf8'));
  const empty = JSON.parse(buildRatingsJson('Timestamp,Game,Note\n', ids));
  assert.deepEqual(Object.keys(shipped).sort(), Object.keys(empty).sort());
  assert.ok(shipped.updated === null || /^\d{4}-\d{2}-\d{2}$/.test(shipped.updated));
  assert.equal(shipped.min_count, empty.min_count); assert.deepEqual(shipped.reasons, empty.reasons);
  for (const [id, g] of Object.entries(shipped.games)) {
    assert.ok(ids.has(id), `${id} is in the catalog`);
    assert.ok(Number.isInteger(g.count) && g.count >= shipped.min_count && g.average >= 1 && g.average <= 5, id);
    assert.deepEqual(Object.keys(g.reasons).sort(), [...shipped.reasons].sort(), id);
  }
});

/* ---------- line reports (games/report-line/): `@line|<id>|<version>|<line id>|<reason>`, ids and a code only ---------- */
const L1 = '0123456789ab', L2 = 'fedcba987654';
test('parseLineReport: strict id (in the catalog), version, 12-hex line id, reason from the list, exactly four fields', () => {
  assert.deepEqual(parseLineReport(`@line|cat-mail-co|1.01.03|${L1}|wrong`, IDS), { id: 'cat-mail-co', version: '1.01.03', line: L1, reason: 'wrong' });
  assert.deepEqual(parseLineReport(` @line|prison-architect|1|${L2}|spelling `, IDS), { id: 'prison-architect', version: '1', line: L2, reason: 'spelling' });
  for (const bad of [`@line|unknown-game|1|${L1}|wrong`, `@line|cat-mail-co|1|${L1.toUpperCase()}|wrong`, `@line|cat-mail-co|1|${L1}0|wrong`,
    `@line|cat-mail-co|1|0123456789a|wrong`, `@line|cat-mail-co|1|../../etc/pa|wrong`, `@line|cat-mail-co|1|${L1}|great`, `@line|cat-mail-co|1|${L1}|`,
    `@line|cat-mail-co||${L1}|wrong`, `@line|cat-mail-co|1|${L1}|wrong|extra`, `@line|cat-mail-co|1|${L1}`, `@line|Cat-Mail-Co|1|${L1}|wrong`,
    `line|cat-mail-co|1|${L1}|wrong`, `@rate|cat-mail-co|1|${L1}|wrong`, `@line|cat-mail-co|1|${L1}|wrong<script>`,
    `@line|cat-mail-co|1|${L1}|wrong` + ' '.repeat(200) + 'x', `@line|cat-mail-co|1|${L1}|افتح الباب`, ''])
    assert.equal(parseLineReport(bad, IDS), null, bad);
  assert.deepEqual(LINE_REASONS, ['wrong', 'english', 'clipped', 'broken', 'names', 'spelling']);   // the same list in Arrabha and the library
});

test('line-report rows are never requests (even malformed), and rating rows are never line reports', () => {
  const csv = ['Timestamp,Game,Note', `11/20/2026 10:00:00,@line|cat-mail-co|1|${L1}|wrong,`, '11/20/2026 10:01:00,@line|junk,', '11/20/2026 10:02:00,  @line|x,',
    '11/20/2026 10:03:00,@rate|cat-mail-co|1|5|great,', '11/20/2026 10:04:00,Real Game,note'].join('\n');
  assert.ok(isRatingCell(' @line|x') && isRatingCell('@rate|x') && !isRatingCell('line game'));
  assert.deepEqual(toRequests(csv, []).map(r => r.name), ['Real Game']);
  assert.ok(!buildJson(csv, { deny: [], minCount: 1 }).includes('@line'));
  assert.equal(toLineReports(csv, IDS).length, 1);
  assert.equal(JSON.parse(buildRatingsJson(csv, IDS)).games['cat-mail-co'], undefined, 'one rating: below the minimum, and no line row counted as a rating');
});

test('line reports: per game, per version, per line: counts per reason; versions and the line cap', () => {
  const t = Date.UTC(2026, 10, 1, 8), H = 3600e3;
  const r = (h, line, reason, version = '2', id = 'cat-mail-co') => ({ ts: t + h * H, id, version, line, reason });
  const a = aggregateLineReports([r(0, L1, 'wrong'), r(1, L1, 'wrong'), r(2, L1, 'spelling'), r(3, L2, 'english'), r(4, L1, 'broken', '1'), r(5, L2, 'names', '2', 'prison-architect')]);
  assert.deepEqual(a.games, {
    'cat-mail-co': { 1: { [L1]: { count: 1, reasons: { broken: 1 } } }, 2: { [L1]: { count: 3, reasons: { wrong: 2, spelling: 1 } }, [L2]: { count: 1, reasons: { english: 1 } } } },
    'prison-architect': { 2: { [L2]: { count: 1, reasons: { names: 1 } } } } });
  assert.deepEqual([a.updated, a.reasons, a.max_lines], ['2026-11-01', LINE_REASONS, MAX_LINES_PER_GAME]);
  const many = Array.from({ length: MAX_LINES_PER_GAME + 40 }, (_, i) => r(i * 24, i.toString(16).padStart(12, '0'), 'wrong'));   // one a day
  many.push(r(1, '000000000000', 'english'));                                                                                 // the first line twice
  const g = aggregateLineReports(many).games['cat-mail-co']['2'];
  assert.equal(Object.keys(g).length, MAX_LINES_PER_GAME, 'capped');
  assert.equal(g['000000000000'].count, 2, 'the most reported line is kept');
  const vers = Array.from({ length: 15 }, (_, i) => r(i * 24, L1, 'wrong', '1.' + i));
  assert.deepEqual(Object.keys(aggregateLineReports(vers).games['cat-mail-co']).length, MAX_VERSIONS);
  assert.ok(!('1.0' in aggregateLineReports(vers).games['cat-mail-co']), 'the oldest versions go');
});

test('line reports damping: a flood counts once, LINE_SAME_DAY_CAP per line per day, LINE_DAY_CAP per game per day', () => {
  const t = Date.UTC(2026, 10, 1, 8), row = (s, line = L1, reason = 'wrong') => ({ ts: t + s * 1000, id: 'cat-mail-co', version: '1', line, reason });
  const flood = Array.from({ length: 1000 }, (_, i) => row(i));
  assert.equal(aggregateLineReports(flood).games['cat-mail-co']['1'][L1].count, 1);
  const reasons = Array.from({ length: 30 }, (_, i) => row(i, L1, LINE_REASONS[i % 6]));
  assert.equal(aggregateLineReports(reasons).games['cat-mail-co']['1'][L1].count, LINE_SAME_DAY_CAP);
  const lines = Array.from({ length: 100 }, (_, i) => row(i, i.toString(16).padStart(12, 'a')));
  assert.equal(Object.keys(aggregateLineReports(lines).games['cat-mail-co']['1']).length, LINE_DAY_CAP);
  const twoDays = Array.from({ length: 100 }, (_, i) => row(i + (i % 2) * 86400, i.toString(16).padStart(12, 'a')));
  assert.equal(Object.keys(aggregateLineReports(twoDays).games['cat-mail-co']['1']).length, 2 * LINE_DAY_CAP);
});

test('buildLineReportsJson from hostile CSV: only valid rows, deterministic; the shipped file has the right shape', () => {
  const csv = ['Timestamp,Game,Note', `11/20/2026 10:00:00,@line|cat-mail-co|1|${L1}|wrong,`, `11/20/2026 11:00:00,"@line|cat-mail-co|1|${L1}|english","note ignored"`,
    `11/20/2026 12:00:00,@line|evil|1|${L1}|wrong,`, `not a date,@line|cat-mail-co|1|${L1}|wrong,`, `11/20/2026 13:00:00,"@line|cat-mail-co|1|${L1}|wrong\n",`,
    `11/20/2026 14:00:00,@line|cat-mail-co|1|${L1}|wrong|<img src=x>,`, '11/21/2026 09:00:00,Hades II,'].join('\n');
  const j = JSON.parse(buildLineReportsJson(csv, IDS));
  assert.deepEqual(j.games, { 'cat-mail-co': { 1: { [L1]: { count: 3, reasons: { wrong: 2, english: 1 } } } } });
  assert.equal(buildLineReportsJson(csv, IDS), buildLineReportsJson(csv, IDS));
  const root = fileURLToPath(new URL('..', import.meta.url)), ids = catalogIds(root);
  const shipped = JSON.parse(fs.readFileSync(new URL('../data/line-reports.json', import.meta.url), 'utf8'));
  const empty = JSON.parse(buildLineReportsJson('Timestamp,Game,Note\n', ids));
  assert.deepEqual(Object.keys(shipped).sort(), Object.keys(empty).sort());
  assert.deepEqual([shipped.reasons, shipped.max_lines], [empty.reasons, empty.max_lines]);
  for (const [id, g] of Object.entries(shipped.games)) {
    assert.ok(ids.has(id), `${id} is in the catalog`);
    for (const [v, lines] of Object.entries(g)) for (const [l, x] of Object.entries(lines))
      assert.ok(/^[0-9a-f]{12}$/.test(l) && Number.isInteger(x.count) && Object.keys(x.reasons).every(c => LINE_REASONS.includes(c)), `${id} ${v} ${l}`);
  }
});

/* ---------- line suggestions (Arrabha Library 1.3.0): the note cell `@sg|1|<line id>|<base>|<why>|<text>` of a valid `@line` row,
   checked with the report page's own rules (game-line-suggest.js) and turned into the PUBLIC data/line-suggestions.json ---------- */
const SG = globalThis.FKSuggest;   // loaded by tools/sync-game-requests.mjs
const VERS = new Map([['cat-mail-co', '1.01.03'], ['prison-architect', '1.02']]);
const B1 = 'a1b2c3d4', TXT = 'أرسل الرسالة إلى {0} الآن';
const cell = (line = L1, reason = 'wrong', v = '1.01.03', id = 'cat-mail-co') => `@line|${id}|${v}|${line}|${reason}`;
const note = (text = TXT, base = B1, why = 'meaning', line = L1) => `@sg|1|${line}|${base}|${why}|${text}`;
const csvQ = s => '"' + String(s).replace(/"/g, '""') + '"';
const rowsCsv = rows => ['Timestamp,Game,Note', ...rows.map(([ts, n, t]) => [ts, csvQ(n), csvQ(t ?? '')].join(','))].join('\n');

test('suggestion rules (game-line-suggest.js): clean() strips control and bidi characters, keeps ZWNJ/ZWJ/LRM/RLM/ALM, folds digits', () => {
  assert.equal(SG.clean('  افتح\t\tالباب  '), 'افتح الباب');
  assert.equal(SG.clean('سطر\r\nثانٍ\rثالث'), 'سطر\nثانٍ\nثالث', 'line breaks kept, CRLF and CR become LF');
  const bidi = ['\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069', '\u0000', '\u0007', '\u001b', '\u007f', '\u00ad', '\ufeff', '\u2028', '\u2029', '\u200b'];
  assert.equal(SG.clean('اف' + bidi.join('') + 'تح'), 'افتح', 'overrides, isolates, controls, soft hyphen, BOM, zero-width space, separators removed');
  assert.equal(SG.clean('لا\u200cبأس\u200d\u200e\u200f\u061c'), 'لا\u200cبأس\u200d\u200e\u200f\u061c', 'ZWNJ, ZWJ, LRM, RLM, ALM kept');
  assert.equal(SG.clean('اربح \u0661\u0662\u0663 و\u06f4\u06f5'), 'اربح 123 و45');
  assert.equal(SG.clean('e\u0301'), '\u00e9', 'NFC');
});

test('suggestion rules: problems() (length, Arabic, markup outside tokens, contact details); game tokens are allowed', () => {
  assert.deepEqual(SG.problems(TXT), []);
  assert.deepEqual(SG.problems('<b>مرحبا</b> %s %1$s ${x} $GOLD$ \\n \\N[1] [name] {i} {player}'), [], 'rich text, placeholders and engine codes');
  assert.deepEqual(SG.problems('سطر|مع|فواصل'), [], 'a | is plain text (it is the last field of the note)');
  assert.deepEqual(SG.problems(''), ['empty']);
  assert.deepEqual(SG.problems('ج'.repeat(SG.MAX_CHARS)), []);
  assert.ok(SG.problems('ج'.repeat(SG.MAX_CHARS + 1)).includes('long'));
  assert.ok(SG.problems('😀'.repeat(150) + 'ج'.repeat(150)).length === 0, '300 code points, not UTF-16 units');
  assert.ok(SG.problems('Open the door').includes('arabic'));
  for (const m of ['مرحبا < أقل', 'مرحبا {', 'مرحبا ] [', 'مرحبا \\ ']) assert.ok(SG.problems(m).includes('markup'), m);
  for (const c of ['زر www.spam.com', 'زر spam.ru الآن', 'راسلني a@b.co', 'تابع @handle_1', 'زر https://x.y'])
    assert.ok(SG.problems(c).includes('contact'), c);
  /* 7+ digits in a run may be a phone number: refused with its own code (even a score the line has; the site cannot see the line) */
  for (const c of ['اتصل 0790 123 4567', 'اتصل +9647901234567', 'اربح 1000000 قطعة', 'التاريخ 10/20/30/40'])
    assert.deepEqual(SG.problems(c), ['number'], c);
  assert.deepEqual(SG.problems('اربح 1,000,000 قطعة و 123456 نقطة'), [], 'grouped digits and runs of up to 6 pass');
  /* markup-shaped tokens pass the context-free rules (the library checks them against the line): the site only ever shows text */
  assert.deepEqual(SG.problems('مرحبا <script>alert(1)</script>'), []);
});

test('suggestion rules: the fragment is read strictly', () => {
  const enc = encodeURIComponent;
  assert.deepEqual(SG.parseFragment(`#sv=1&b=${B1}&w=grammar&s=${enc(TXT)}`), { base: B1, why: 'grammar', text: TXT });
  assert.deepEqual(SG.parseFragment(`#sv=1&b=${B1}&s=${enc('  سطر\u202e  ')}`), { base: B1, why: '', text: 'سطر' }, 'no w; the text is cleaned');
  for (const bad of ['', '#', `#sv=2&b=${B1}&s=x`, `#sv=1&b=${B1.toUpperCase()}&s=x`, `#sv=1&b=a1b2c3d&s=x`, `#sv=1&b=${B1}&w=evil&s=x`, `#sv=1&b=${B1}`,
    `#sv=1&b=${B1}&s=x&s=y`, `#sv=1&b=${B1}&s=x&extra=1`, `#sv=1&b=${B1}&s=%E0%A4%A`, `#sv=1&b=${B1}&s`, `#sv=1&b=${B1}&s=` + 'x'.repeat(2000), `#sv=1&b=${B1}&s=${'ج'.repeat(1201)}`])
    assert.equal(SG.parseFragment(bad), null, bad.slice(0, 60));
});

test('suggestion rules: the note cell round trip; the text is everything after the fifth |', () => {
  const t = 'خيار أ \\| خيار ب|ج';
  assert.deepEqual(SG.parseNote(SG.noteCell(L1, B1, '', t)), { line: L1, base: B1, why: '', text: t });
  for (const bad of [`@sg|2|${L1}|${B1}||${TXT}`, `@sg|1|${L1.toUpperCase()}|${B1}||${TXT}`, `@sg|1|${L1}|${B1}|evil|${TXT}`, `@sg|1|${L1}|zzzzzzzz||${TXT}`, `@sg|1|${L1}|${B1}|`,
    `@sg|1|${L1}|${B1}||  ${TXT}`, `@sg|1|${L1}|${B1}||${TXT}\u202e`, `@sg|1|${L1}|${B1}||<img src=x onerror=alert(1)`, `sg|1|${L1}|${B1}||${TXT}`, ''])
    assert.equal(SG.parseNote(bad), null, bad);
});

test('parseSuggestion from hostile cells: only a clean suggestion on a valid report of the same line is kept', () => {
  assert.deepEqual(parseSuggestion(cell(), note(), VERS), { id: 'cat-mail-co', version: '1.01.03', line: L1, reason: 'wrong', base: B1, why: 'meaning', ar: TXT });
  assert.deepEqual(parseSuggestion(cell(L1, 'wrong', '1'), note('سطر أول\r\nسطر ثانٍ'), VERS).ar, 'سطر أول\nسطر ثانٍ', 'an older version; CRLF from the sheet');
  const cases = {
    'overlong': [cell(), note('ج'.repeat(301))],
    'flood of text in the cell': [cell(), note('ج'.repeat(5000))],
    'markup': [cell(), note('مرحبا <img src=x onerror=alert(1)')],
    'stray brace': [cell(), note('مرحبا {')],
    'bidi override': [cell(), note('مرحبا\u202eابحث')],
    'control character': [cell(), note('مرحبا\u0007')],
    'not cleaned (outer spaces)': [cell(), note(' مرحبا ')],
    'no Arabic': [cell(), note('hello there')],
    'a link': [cell(), note('زوروا spam.ru')],
    'a phone number': [cell(), note('اتصل 07901234567')],
    'an @handle': [cell(), note('تابع @spammer')],
    'wrong base (7 hex)': [cell(), note(TXT, 'a1b2c3d')],
    'wrong base (upper case)': [cell(), note(TXT, 'A1B2C3D4')],
    'wrong base (not hex)': [cell(), note(TXT, 'ghijklmn')],
    'unknown why': [cell(), note(TXT, B1, 'spam')],
    'another line than the report': [cell(), note(TXT, B1, 'meaning', L2)],
    'unknown game': [cell(L1, 'wrong', '1', 'evil-game'), note()],
    'version newer than the catalog': [cell(L1, 'wrong', '9.9'), note()],
    'version not a catalog version': [cell(L1, 'wrong', 'beta-1'), note()],
    'unknown reason in the report': [cell(L1, 'great'), note()],
    'separator injected into the report': [cell() + '|x', note()],
    'format 2': [cell(), note().replace('@sg|1|', '@sg|2|')],
    'missing fields': [cell(), `@sg|1|${L1}|${B1}`],
    'empty text': [cell(), note('')],
    'no report cell (a request row)': ['Hades II', note()],
  };
  for (const [why, [n, t]] of Object.entries(cases)) assert.equal(parseSuggestion(n, t, VERS), null, why);
});

test('the blocklist (hashes only, folded) and the deny-list remove a suggestion for good; --block-hash prints the key', () => {
  const block = new Set([blockKey(TXT)]);
  assert.equal(parseSuggestion(cell(), note(TXT), VERS, { block }), null);
  assert.equal(parseSuggestion(cell(), note('أَرسل  الرسالة الى {0}، الآن!'), VERS, { block }), null, 'a respaced, re-vowelled, re-punctuated copy is the same key');
  assert.ok(parseSuggestion(cell(), note('أرسل الرسالة إلى {0} غداً'), VERS, { block }), 'another text stays');
  assert.equal(parseSuggestion(cell(), note('هذا casino رائع'), VERS, { deny: [['casino']] }), null, 'a deny-listed word');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-block-'));
  try {
    const f = path.join(tmp, 'b.txt');
    fs.writeFileSync(f, `# removed 2026-12-11\n${blockKey(TXT).toUpperCase()}  # abusive\nnot a hash\n\n${'0'.repeat(63)}\n`);
    assert.deepEqual([...loadSuggestionBlocklist(f)], [blockKey(TXT)]);
    assert.equal(loadSuggestionBlocklist(path.join(tmp, 'missing.txt')).size, 0);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const shipped = fs.readFileSync(new URL('../tools/suggestion-blocklist.txt', import.meta.url), 'utf8');
  assert.ok(shipped.split(/\r?\n/).map(l => l.replace(/#.*/, '').trim()).filter(Boolean).every(l => /^[0-9a-f]{64}$/i.test(l)), 'the shipped blocklist holds keys only, never a text');
  const out = execFileSync(process.execPath, ['tools/sync-game-requests.mjs', '--block-hash', TXT], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  assert.equal(out.trim(), blockKey(TXT));
  /* --block picks a published suggestion by game, version, line and position: no shell quoting of a text with $ or backticks */
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blk-')), tricky = 'اربح $GOLD$ و ${x} الآن';
  try {
    fs.mkdirSync(path.join(root2, 'data'));
    fs.writeFileSync(path.join(root2, 'data', 'line-suggestions.json'), JSON.stringify({ format: 1, updated: '2026-12-11', games: { 'cat-mail-co': { '1.01.03': { [L1]: [{ ar: TXT, base: B1, why: '', count: 2 }, { ar: tricky, base: B1, why: '', count: 1 }] } } } }));
    const run = (...a) => execFileSync(process.execPath, ['tools/sync-game-requests.mjs', '--root', root2, '--block', ...a], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
    assert.match(run('cat-mail-co', '1.01.03', L1, '2'), new RegExp('^' + blockKey(tricky) + '  # \\d{4}-\\d\\d-\\d\\d cat-mail-co 1\\.01\\.03 ' + L1 + '\\n$'));
    assert.throws(() => run('cat-mail-co', '1.01.03', L1, '3'), 'no such suggestion: exit 1');
    /* --suggestions: the published copy (main's is a frozen seed), read instead of the root's */
    const pub = path.join(root2, 'published.json');
    fs.writeFileSync(pub, JSON.stringify({ format: 1, updated: '2026-12-12', games: { 'cat-mail-co': { '1.01.03': { [L1]: [{ ar: tricky, base: B1, why: '', count: 3 }] } } } }));
    assert.match(run('cat-mail-co', '1.01.03', L1, '1', '--suggestions', pub), new RegExp('^' + blockKey(tricky) + '  # '));
    assert.throws(() => run('cat-mail-co', '1.01.03', L1, '2', '--suggestions', pub), 'the published copy has one suggestion there');
    assert.deepEqual([...loadSuggestionBlocklist(path.join(root2, 'none'))], []);
  } finally { fs.rmSync(root2, { recursive: true, force: true }); }
});

test('the shipped blocklist carries the key of the developer\'s test suggestion (cat-mail-co 1.01.03, line 000000000000), never its text', () => {
  // the key of that text (blockKey, as --block-hash prints it); the text itself stays out of this public repository
  const DEV_TEST = '6f4c698c3b497430c49cfc2d6cf7ae1c6761698c1af0cab4a1d4803aa0359f82';
  const shipped = loadSuggestionBlocklist();   // the sync's own loader and default path (tools/suggestion-blocklist.txt)
  assert.ok(shipped.has(DEV_TEST), 'the key is on the shipped list');
  // the sync drops every suggestion whose key is on that list (parseSuggestion: block.has(blockKey(text))), as the test above shows
  assert.ok(parseSuggestion(cell('000000000000'), note(TXT, B1, 'meaning', '000000000000'), VERS, { block: shipped }), 'another text on the same line stays');
});

test('data/game-requests.json (written by the sync, read by games/requests/): the shape the sync writes', () => {
  const shipped = JSON.parse(fs.readFileSync(new URL('../data/game-requests.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(shipped), ['updated', 'requests']);
  assert.ok(shipped.updated === null || /^\d{4}-\d{2}-\d{2}$/.test(shipped.updated));
  assert.ok(Array.isArray(shipped.requests) && shipped.requests.length <= MAX_GAMES);
  for (const r of shipped.requests) {
    assert.deepEqual(Object.keys(r), ['name', 'count', 'latest', 'notes'], JSON.stringify(r).slice(0, 80));
    assert.ok(typeof r.name === 'string' && r.name.trim() && r.name.length <= MAX_NAME, r.name);
    assert.ok(Number.isInteger(r.count) && r.count >= MIN_SHOWN && /^\d{4}-\d{2}-\d{2}$/.test(r.latest), r.name);
    assert.ok(Array.isArray(r.notes) && r.notes.length <= MAX_NOTES && r.notes.every(n => typeof n === 'string' && n.length <= MAX_NOTE), r.name);
  }
});

test('line suggestions: identical texts merged, at most 3 per line by count, the most given why; damping like the reports', () => {
  const t = Date.UTC(2026, 10, 1, 8), H = 3600000;
  const r = (h, ar, why = 'meaning', line = L1, version = '1.01.03', base = B1) => ({ ts: t + h * H, id: 'cat-mail-co', version, line, reason: 'wrong', base, why, ar });
  const rows = [r(0, 'نص أ', 'grammar'), r(1, 'نص أ'), r(2, 'نص أ'), r(24, 'نص ب'), r(25, 'نص ب'), r(26, 'نص ج'), r(48, 'نص د'), r(49, 'نص د', ''), r(50, 'نص د', 'other'), r(51, 'نص هـ')];
  const a = aggregateLineSuggestions(rows, VERS);
  assert.deepEqual(a.games['cat-mail-co']['1.01.03'][L1], [{ ar: 'نص د', base: B1, why: 'meaning', count: 3 }, { ar: 'نص أ', base: B1, why: 'meaning', count: 3 }, { ar: 'نص ب', base: B1, why: 'meaning', count: 2 }]);
  assert.deepEqual([a.format, a.updated], [1, '2026-11-03']);
  const flood = Array.from({ length: 500 }, (_, i) => r(i / 3600, 'نص أ'));          // one per second for 500 s: a burst
  assert.equal(aggregateLineSuggestions(flood, VERS).games['cat-mail-co']['1.01.03'][L1][0].count, 1);
  const spread = Array.from({ length: 50 }, (_, i) => r(i, 'نص أ'));                    // one an hour for 50 h (08:00 day 1 to 09:00 day 3): 3 a day
  assert.equal(aggregateLineSuggestions(spread, VERS).games['cat-mail-co']['1.01.03'][L1][0].count, 3 * 3);
  const lines = Array.from({ length: 100 }, (_, i) => r(i / 60, 'نص', 'meaning', i.toString(16).padStart(12, 'a')));
  assert.equal(Object.keys(aggregateLineSuggestions(lines, VERS).games['cat-mail-co']['1.01.03']).length, LINE_DAY_CAP, 'per game per day');
  const many = Array.from({ length: 300 }, (_, i) => r(i * 24, 'نص', 'meaning', i.toString(16).padStart(12, '0')));
  assert.equal(Object.keys(aggregateLineSuggestions(many, VERS).games['cat-mail-co']['1.01.03']).length, MAX_LINES_PER_GAME, '200 lines per game');
  /* made-up old versions cannot push the catalog's current one out */
  const fake = [r(0, 'نص', 'meaning', L1, '1.01.03'), ...Array.from({ length: 15 }, (_, i) => r(24 * (i + 1), 'نص', 'meaning', L1, '0.' + i))];
  const vs = Object.keys(aggregateLineSuggestions(fake, VERS).games['cat-mail-co']);
  assert.equal(vs.length, MAX_VERSIONS); assert.ok(vs.includes('1.01.03'), 'the current version stays');
  assert.deepEqual(vs.filter(v => v !== '1.01.03').sort((a, b) => compareVersions(a, b)), Array.from({ length: 9 }, (_, i) => '0.' + (i + 6)), 'then the newest by number');
});

test('suggestion versions: every version a published entry can have (catalog pattern, library length 16); exact order', () => {
  for (const v of ['1', '1.02', '1.01.03', '1.2.3.4.5.6.7.8', '1234567', '20261211.1', '9999999999999999']) assert.ok(SG_VERSION_RE.test(v), v);
  for (const v of ['', '1.', '.1', '1..2', 'v1', '1.0-beta', '1.2.3.4.5.6.7.8.9', '12345678901234567', '١']) assert.ok(!SG_VERSION_RE.test(v), v);
  assert.deepEqual(['1.10', '1.9', '1.02', '1.2.0', '9007199254740993', '9007199254740992'].sort(compareVersions),
    ['1.02', '1.2.0', '1.9', '1.10', '9007199254740992', '9007199254740993']);
  assert.equal(compareVersions('1.2', '1.2.0'), 0);
  const big = new Map([['cat-mail-co', '1.2.3.4.5.6.7.8']]), cell = '@line|cat-mail-co|1.2.3.4.5.6.7.8|' + L1 + '|wrong';
  assert.ok(parseSuggestion(cell, SG.noteCell(L1, B1, '', 'نص مقترح'), big), 'a long published version is accepted');
});

test('buildLineSuggestionsJson from a hostile CSV: valid rows only, deterministic, schema-valid; the shipped file is valid and every text passes the rules', async () => {
  const { validate } = await import('./lib/json-schema.mjs');
  const schema = JSON.parse(fs.readFileSync(new URL('../data/line-suggestions.schema.json', import.meta.url), 'utf8'));
  const csv = rowsCsv([
    ['11/20/2026 10:00:00', cell(), note()],
    ['11/20/2026 11:00:00', cell(L1, 'spelling'), note(TXT, B1, 'grammar')],
    ['11/20/2026 12:00:00', cell(), note('<script>alert(1)</script>{')],
    ['11/20/2026 12:30:00', cell(), note('مرحبا\u202eابحث')],
    ['11/20/2026 13:00:00', cell(L1, 'wrong', '1', 'evil'), note()],
    ['11/20/2026 14:00:00', cell(), note(TXT, B1, 'meaning', L2)],
    ['11/20/2026 15:00:00', 'Hades II', note()],
    ['not a date', cell(), note()],
    ['11/20/2026 16:00:00', cell(L2, 'english', '1.02', 'prison-architect'), note('سطر أول\nسطر ثانٍ', 'ffffffff', '', L2)],
  ]);
  const text = buildLineSuggestionsJson(csv, VERS), j = JSON.parse(text);
  assert.deepEqual(j, { format: 1, updated: '2026-11-20', games: {
    'cat-mail-co': { '1.01.03': { [L1]: [{ ar: TXT, base: B1, why: 'meaning', count: 2 }] } },
    'prison-architect': { '1.02': { [L2]: [{ ar: 'سطر أول\nسطر ثانٍ', base: 'ffffffff', why: '', count: 1 }] } } } });
  assert.equal(text, buildLineSuggestionsJson(csv, VERS));
  assert.deepEqual(validate(schema, j), []);
  /* over the size cap (the library refuses a file over 4 MiB) the least-suggested line goes first */
  const small = buildLineSuggestionsJson(csv, VERS, { maxBytes: Buffer.byteLength(text) - 1 });
  assert.ok(Buffer.byteLength(small) < Buffer.byteLength(text));
  assert.deepEqual(JSON.parse(small).games, { 'cat-mail-co': j.games['cat-mail-co'] }, 'the line with 1 suggestion is dropped, the one with 2 kept');
  assert.deepEqual(JSON.parse(buildLineSuggestionsJson(csv, VERS, { maxBytes: 60 })).games, {}, 'never over the cap');
  assert.equal(JSON.parse(buildJson(csv, { deny: [], minCount: 1 })).requests.find(x => x.name === 'Hades II').notes.length, 0, 'a suggestion cell is never a request note');
  for (const bad of [d => { d.format = 2; }, d => { d.games['cat-mail-co']['1.01.03'][L1][0].ar = 'ج'.repeat(301); }, d => { d.games['cat-mail-co']['1.01.03'][L1][0].base = 'XYZ'; },
    d => { d.games['cat-mail-co']['1.01.03'][L1][0].why = 'spam'; }, d => { d.games['cat-mail-co']['1.01.03'][L1][0].count = 0; }, d => { d.games['cat-mail-co']['1.01.03'][L1][0].html = '<b>'; },
    d => { d.games['cat-mail-co']['1.01.03'][L1] = Array(4).fill(d.games['cat-mail-co']['1.01.03'][L1][0]); }, d => { d.games['Evil Game'] = {}; }, d => { d.games['cat-mail-co']['beta'] = d.games['cat-mail-co']['1.01.03']; },
    d => { d.games['cat-mail-co']['1.01.03']['../etc/passwd'] = []; }, d => { d.updated = 5; }])
    { const d = structuredClone(j); bad(d); assert.ok(validate(schema, d).length > 0, String(bad)); }
  /* the shipped file: what the sync writes for no suggestions, or rows that pass the same rules */
  const root = fileURLToPath(new URL('..', import.meta.url));
  const shipped = JSON.parse(fs.readFileSync(path.join(root, 'data', 'line-suggestions.json'), 'utf8'));
  assert.deepEqual(validate(schema, shipped), []);
  assert.deepEqual(Object.keys(shipped), ['format', 'updated', 'games']);
  const vers = catalogVersions(root);
  for (const [id, g] of Object.entries(shipped.games)) {
    assert.ok(vers.has(id), `${id} is in the catalog`);
    let n = 0;
    for (const lines of Object.values(g)) for (const list of Object.values(lines)) { n++; for (const s of list) assert.ok(SG.valid(s.ar), `${id}: ${s.ar}`); }
    assert.ok(n <= MAX_LINES_PER_GAME, `${id}: at most ${MAX_LINES_PER_GAME} lines`);
  }
  if (!Object.keys(shipped.games).length) assert.equal(fs.readFileSync(path.join(root, 'data', 'line-suggestions.json'), 'utf8').replace(/\r\n/g, '\n'), buildLineSuggestionsJson('Timestamp,Game,Note\n', vers));
});

/* ---------- where the data is published: the game-data branch (main is protected and only keeps a frozen copy) ---------- */
const WF = () => fs.readFileSync(new URL('../.github/workflows/game-requests.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const FOUR = ['data/game-requests.json', 'data/ratings.json', 'data/line-reports.json', 'data/line-suggestions.json'];
const LIVE_BASE = 'https://raw.githubusercontent.com/sarmadiq9090-coder/sarmadiq9090-coder.github.io/game-data/';

test('game-requests.yml: publishes the four files on game-data only, after their tests; never main, no pull request, least privilege', () => {
  const y = WF();
  assert.match(y, /^permissions: \{\}$/m, 'no default permissions');
  const job = y.slice(y.indexOf('\n  sync:'));
  assert.match(job, /\n {4}permissions:\n {6}contents: write[^\n]*\n {4}env:/, 'the job asks for contents: write and nothing else');
  assert.doesNotMatch(y, /pull-requests:|actions:|checks:|pages:|id-token:/, 'no other permission');
  assert.doesNotMatch(y, /\bgh (pr|workflow|api)\b|--admin|secrets\./, 'no pull request, dispatch, API call, bypass or secret');
  assert.doesNotMatch(y, /HEAD:main|refs\/heads\/main|git push(?![^\n]*refs\/heads\/\$DATA_BRANCH)/, 'the only push goes to the data branch');
  assert.match(y, /DATA_BRANCH: game-data\n/);
  assert.match(y, /\n {2}group: game-requests\n {2}cancel-in-progress: false\n/, 'one sync at a time');
  assert.match(y, /paths:\n {6}- tools\/suggestion-blocklist\.txt\n {6}- tools\/request-denylist\.txt\n/, 'a blocklist or deny-list change runs it at once');
  assert.match(y, /FILES=\(data\/game-requests\.json data\/ratings\.json data\/line-reports\.json data\/line-suggestions\.json\)/);
  for (const f of FOUR) assert.ok(y.includes(f), f);
  const sync = y.indexOf('run: node tools/sync-game-requests.mjs\n'), check = y.indexOf('run: node --test tests/game-requests.test.mjs\n'), pub = y.indexOf('- name: Publish');
  assert.ok(sync > 0 && check > sync && pub > check, 'sync, then the schema and shape tests, then publish (a failed test stops the job)');
  assert.match(y, /export GIT_INDEX_FILE="\$RUNNER_TEMP\/game-data\.index"/, 'the branch tree is built apart from main\'s checkout');
  assert.match(y, /git update-index --add --cacheinfo "100644,\$h,README\.md"/);
  assert.match(y, /git update-index --add --cacheinfo "100644,\$h,\$f"/);
  assert.match(y, /\[ "\$\(git rev-parse "\$old\^\{tree\}"\)" = "\$tree" \]; then\n\s+echo "Nothing changed\."; exit 0/, 'no change, no push');
  assert.match(y, /commit="\$\(git commit-tree "\$tree" -m /, 'one parentless commit (no -p: no history of removed suggestions)');
  assert.doesNotMatch(y, /commit-tree[^\n]* -p /);
  assert.match(y, /git push --force-with-lease="refs\/heads\/\$DATA_BRANCH:\$old" origin "\$commit:refs\/heads\/\$DATA_BRANCH"/);
  assert.match(y, /git ls-remote --exit-code --heads origin "refs\/heads\/\$DATA_BRANCH"[\s\S]*?"\$rc" -ne 2/, 'a missing branch (exit 2) is created; any other error stops');
});

test('the publish step of game-requests.yml, run against a local remote: creates game-data, then pushes only on change, one parentless commit', { skip: process.platform === 'win32' && !process.env.SHELL ? 'needs bash' : false }, () => {
  const y = WF(), at = y.indexOf('- name: Publish'), body = y.slice(y.indexOf('run: |\n', at) + 8).split('\n').map(l => l.replace(/^ {10}/, '')).join('\n');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-gd-')), git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  try {
    const remote = path.join(tmp, 'remote.git'), work = path.join(tmp, 'work');
    git(tmp, 'init', '-q', '--bare', remote); git(tmp, 'init', '-q', work);
    git(work, 'config', 'user.email', 't@t'); git(work, 'config', 'user.name', 't'); git(work, 'config', 'core.autocrlf', 'false');
    fs.mkdirSync(path.join(work, 'data'));
    const put = v => { for (const f of FOUR) fs.writeFileSync(path.join(work, f), JSON.stringify({ f, v }) + '\n'); };
    put(1); fs.writeFileSync(path.join(work, 'index.html'), 'site');
    git(work, 'add', '-A'); git(work, 'commit', '-qm', 'main'); git(work, 'remote', 'add', 'origin', remote); git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    const script = path.join(tmp, 'publish.sh'); fs.writeFileSync(script, 'set -eo pipefail\n' + body);
    const run = () => execFileSync('bash', [script], { cwd: work, encoding: 'utf8', env: { ...process.env, DATA_BRANCH: 'game-data', RUNNER_TEMP: tmp, GITHUB_SHA: 'abc' } });
    run();
    const c1 = git(remote, 'rev-parse', 'game-data');
    assert.deepEqual(git(remote, 'ls-tree', '-r', '--name-only', c1).split('\n').sort(), ['README.md', ...FOUR].sort(), 'only the four files and a README');
    assert.equal(git(remote, 'rev-list', '--count', c1), '1', 'parentless');
    assert.equal(git(remote, 'show', `${c1}:data/ratings.json`), JSON.stringify({ f: 'data/ratings.json', v: 1 }));
    assert.match(run(), /Nothing changed\./); assert.equal(git(remote, 'rev-parse', 'game-data'), c1, 'no change, no push');
    put(2); run();
    const c2 = git(remote, 'rev-parse', 'game-data');
    assert.notEqual(c2, c1); assert.equal(git(remote, 'rev-list', '--count', c2), '1', 'still one commit: the old data is gone');
    assert.equal(git(remote, 'show', `${c2}:data/line-suggestions.json`), JSON.stringify({ f: 'data/line-suggestions.json', v: 2 }));
    assert.equal(git(remote, 'rev-parse', 'main'), git(work, 'rev-parse', 'HEAD'), 'main untouched');
    assert.deepEqual(git(work, 'status', '--porcelain').split('\n').map(l => l.trim()).sort(), FOUR.map(f => `M ${f}`).sort(), 'main\'s checkout and index untouched');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* the requests page's reader (game-requests.js) in a tiny fake page: the published copy first, the same-origin one when it fails */
async function runRequestsPage(answers) {
  const vm = await import('node:vm');
  const src = fs.readFileSync(new URL('../game-requests.js', import.meta.url), 'utf8');
  const mk = () => { const e = { children: [], style: { setProperty() {} }, attrs: {}, hidden: true, textContent: '', className: '',
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); return c; } };
    Object.defineProperty(e, 'textContent', { get() { return this._t || ''; }, set(v) { this._t = v; if (v === '') this.children = []; } }); return e; };
  const list = mk(), empty = mk(); list.attrs['data-src'] = '../../data/game-requests.json';
  const calls = [];
  const fetch = (url, opts) => { calls.push({ url, opts: { ...opts, signal: undefined } }); const a = answers[url];
    if (!a) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({ ok: a.status === 200, status: a.status, json: () => Promise.resolve().then(() => JSON.parse(a.body)) }); };
  const document = { documentElement: { lang: 'en' }, createElement: mk, getElementById: id => ({ 'rq-list': list, 'rq-empty': empty })[id] || null };
  vm.runInNewContext(src, { document, fetch, setTimeout, clearTimeout, AbortController, URLSearchParams, Intl, Date, localStorage: undefined, location: { search: '' } });
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  const names = list.children.map(li => li.children.find(c => c.children && c.children.length)?.children[0]?.textContent);
  return { calls, names, empty: empty.hidden ? '' : empty.textContent };
}

test('requests page: reads the game-data copy first (no cookies, no referrer), the same-origin copy when it fails or is not a requests list', async () => {
  const LIVE = LIVE_BASE + 'data/game-requests.json', SITE = '../../data/game-requests.json';
  const js = fs.readFileSync(new URL('../game-requests.js', import.meta.url), 'utf8');
  assert.ok(js.includes(`'${LIVE}'`), 'the exact published URL');
  const list = n => JSON.stringify({ updated: '2026-12-01', requests: [{ name: n, count: 2, latest: '2026-12-01', notes: [] }] });
  let r = await runRequestsPage({ [LIVE]: { status: 200, body: list('live') }, [SITE]: { status: 200, body: list('site') } });
  assert.deepEqual(r.names, ['live']); assert.deepEqual(r.calls.map(c => c.url), [LIVE]);
  assert.deepEqual([r.calls[0].opts.credentials, r.calls[0].opts.referrerPolicy, r.calls[0].opts.mode], ['omit', 'no-referrer', 'cors']);
  for (const [why, live] of [['offline', undefined], ['404', { status: 404, body: '404: Not Found' }], ['not JSON', { status: 200, body: '<html>' }],
    ['wrong shape', { status: 200, body: '{"requests":{}}' }], ['null', { status: 200, body: 'null' }]]) {
    r = await runRequestsPage({ [LIVE]: live, [SITE]: { status: 200, body: list('site') } });
    assert.deepEqual(r.names, ['site'], why); assert.deepEqual(r.calls.map(c => c.url), [LIVE, SITE], why);
  }
  r = await runRequestsPage({});
  assert.deepEqual(r.names, []); assert.equal(r.empty, 'Could not load the list right now.');
});

test('the requests pages: no Content-Security-Policy that would block the published copy (none today)', () => {
  for (const p of ['games/requests/index.html', 'ar/games/requests/index.html']) {
    const h = fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    const csp = h.match(/http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']*)/i);
    if (csp) assert.match(csp[1], /connect-src[^;]*https:\/\/raw\.githubusercontent\.com/, `${p}: connect-src allows the published copy`);
    assert.match(h, /<script src="[./]*game-requests\.js" defer><\/script>/, p);
  }
});
