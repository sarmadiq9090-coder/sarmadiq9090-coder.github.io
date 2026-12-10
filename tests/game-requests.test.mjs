// Unit tests for tools/sync-game-requests.mjs (CSV parser, name normaliser, grouping, URL and contact stripping, damping, the deny-list,
// the star ratings, the line reports), with fixture CSV text; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseCsv, normaliseName, stripUrls, cleanText, parseTimestamp, toRequests, groupRequests, buildJson, MAX_NAME, MAX_NOTE,
  stripPersonal, hasContact, loadDenylist, denied, damp, parseRating, toRatings, aggregateRatings, buildRatingsJson, catalogIds,
  BURST_MS, DAY_CAP, MIN_SHOWN, REASONS, RATE_DAY_CAP, RATE_MIN_SHOWN, MAX_VERSIONS, parseLineReport, toLineReports, aggregateLineReports,
  buildLineReportsJson, LINE_REASONS, LINE_DAY_CAP, LINE_SAME_DAY_CAP, MAX_LINES_PER_GAME, isRatingCell } from '../tools/sync-game-requests.mjs';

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
