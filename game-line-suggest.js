/* FastKiwi line-suggestion rules, format 1 (Arrabha Library 1.3.0 «اقترح تصحيحاً لهذا السطر»): ONE copy shared by the report page
   (games/report-line/, loaded before game-report-line.js) and the 6-hourly sync (tools/sync-game-requests.mjs imports this file),
   so the page and the sync can never disagree. Defines globalThis.FKSuggest; no network, no DOM.
   The contract is the library's docs/catalog.md ("Line suggestions"):
   - Library -> page: the report address is unchanged; the suggestion rides in the FRAGMENT (never sent to a server):
     #sv=1&b=<base>&w=<why>&s=<text>. sv = 1; b = 8 lower-case hex digits of sha256 over the line's current Arabic (which
     wording it replaces); w = optional, one of WHY; s = the text, percent-encoded UTF-8. Any other key, a repeated key or
     a bad value: the fragment is ignored and only the plain report can be sent.
   - Page -> form: the game-name cell stays `@line|<id>|<version>|<line id>|<reason>`; the note cell carries
     `@sg|1|<line id>|<base>|<why or empty>|<text>`, the text being everything after the fifth `|` (it may hold `|`).
   - The text is untrusted end to end. clean(): NFC; CRLF/CR -> LF; tab -> space; control, format (bidi overrides and
     isolates included), surrogate and line/paragraph-separator characters removed, except LF and ZWNJ, ZWJ, LRM, RLM, ALM
     (Arabic needs them); Arabic-Indic and Persian digits -> 0-9; runs of spaces -> one; each line and the whole trimmed.
     problems(): at most 300 characters (code points), some Arabic, no `< > { } [ ] \` outside the game's own tokens (the
     library's TOKEN_RE: rich-text / BBCode tags, {0}, {name}, %s, %1$s, ${x}, $X$, \n, RPG Maker \N[1], Ren'Py [name]),
     no link, e-mail, @handle or phone-like number (7+ digits in a run: refused here even when the line has it). The site never sees the line's current Arabic, so the checks that need
     it (base matches the line, tokens and numbers kept, line-break count, "not unchanged", length vs the line) are the
     library's before sending and the translator's (Arrabha) before applying anything.
   Text is only ever shown with textContent, never as HTML. */
(function (root) {
  'use strict';
  var FORMAT = 1, MAX_CHARS = 300, MAX_FRAGMENT = 2000;
  var WHY = ['meaning', 'grammar', 'gender', 'english', 'context', 'other'];
  var LINE_RE = /^[0-9a-f]{12}$/, BASE_RE = /^[0-9a-f]{8}$/;
  /* characters removed by clean(): Cc except LF, Cf except ZWNJ ZWJ LRM RLM ALM, lone surrogates, U+2028/U+2029 */
  var DROP_RE = /(?![\n\u200c\u200d\u200e\u200f\u061c])[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu;
  var AR_RE = /[\u0621-\u064a\u0671-\u06d3\u06fa-\u06ff\u0750-\u077f]/;
  var W = '[\\p{L}\\p{N}_]';      /* Python's Unicode \w */
  var TOKEN_RE = new RegExp(
    '</?[A-Za-z][\\p{L}\\p{N}_\\-]*(?:[= ][^<>\\n]*)?/?>|<#[0-9A-Fa-f]{3,8}>' +
    '|\\{\\{[A-Z]\\}\\}|\\{\\p{Nd}+(?:[,:][^{}]*)?\\}|\\{\\[[^\\]]+\\]\\}|\\{/?[A-Za-z_][\\p{L}\\p{N}_.]*(?:=[^{}]*)?\\}|\\$\\{' + W + '+\\}' +
    '|\\$[A-Z][A-Z0-9_]*\\$|%[-+#0]*\\p{Nd}*(?:\\.\\p{Nd}+)?[sdifxXeEgGcu%]|%\\p{Nd}+\\$[sd]' +
    '|\\\\[A-Za-z]{1,3}\\[[^\\]\\n]{0,20}\\]|\\\\[nrt{}|.!<>^$]' +
    '|\\[/?[A-Za-z_]' + W + '*(?:=[^\\]\\n]*)?\\]', 'gu');
  var MARKUP_RE = /[<>{}[\]\\]/;
  /* the library's popular.py rules (link, e-mail, @handle, phone-like digit run), on the text without its tokens */
  var LINK_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.)|\S@\S+\.\S|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|gg|tv|me|ly|app|dev|xyz|ru|cn|info|biz|co|ws|to|cc|link|click|shop|store|site|online|top|vip)\b/i;
  var HANDLE_RE = /(?:^|[^\p{L}\p{N}_])@[\p{L}\p{N}_.]{2,}/u;
  var PHONE_RE = /\+?\p{Nd}(?:[\s().\/-]*\p{Nd}){6,}/u;

  function chars(s) { return Array.from(s).length; }

  /** The suggestion as plain text (see the header). Never throws. */
  function clean(text) {
    var t = String(text == null ? '' : text).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(DROP_RE, '');
    t = t.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x6f0); });
    return t.split('\n').map(function (x) { return x.replace(/ {2,}/g, ' ').trim(); }).join('\n').trim();
  }

  /** The text with the game's tokens replaced by a space (markup and contact details are judged outside them). */
  function plain(text) { return String(text).replace(TOKEN_RE, ' '); }

  /** Problem codes of an already cleaned text ([] = it can be sent): empty, long, arabic, markup, contact (link, e-mail, @handle),
      number (a run of 7 or more digits, which may be a phone number: refused even when the line itself has it, since the site
      cannot see the line and the text is public; the player can still send the report alone). */
  function problems(text) {
    var t = String(text == null ? '' : text), out = [];
    if (!t.trim()) return ['empty'];
    if (chars(t) > MAX_CHARS) out.push('long');
    if (!AR_RE.test(t)) out.push('arabic');
    var p = plain(t);
    if (MARKUP_RE.test(p)) out.push('markup');
    if (LINK_RE.test(p) || HANDLE_RE.test(p)) out.push('contact');
    if (PHONE_RE.test(p)) out.push('number');
    return out;
  }

  /** True when `text` is exactly what clean() gives and has no problem: what the sync keeps. */
  function valid(text) { return typeof text === 'string' && clean(text) === text && problems(text).length === 0; }

  /** location.hash -> {base, why, text} (text cleaned, maybe with problems) or null when it is not a format-1 fragment.
      Strict: only sv, b, w, s, each at most once; sv=1; b 8 lower-case hex; w empty or one of WHY; s present. */
  function parseFragment(hash) {
    var h = String(hash == null ? '' : hash);
    if (h.charAt(0) === '#') h = h.slice(1);
    if (!h || h.length > MAX_FRAGMENT) return null;
    var got = {}, parts = h.split('&');
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      if (eq < 1) return null;
      var k = parts[i].slice(0, eq), v;
      if (['sv', 'b', 'w', 's'].indexOf(k) < 0 || Object.prototype.hasOwnProperty.call(got, k)) return null;
      try { v = decodeURIComponent(parts[i].slice(eq + 1)); } catch (e) { return null; }
      got[k] = v;
    }
    if (got.sv !== String(FORMAT) || !BASE_RE.test(got.b || '') || typeof got.s !== 'string') return null;
    var why = got.w || '';
    if (why && WHY.indexOf(why) < 0) return null;
    if (chars(got.s) > 4 * MAX_CHARS) return null;
    return { base: got.b, why: why, text: clean(got.s) };
  }

  /** The note cell the page posts with the report. */
  function noteCell(line, base, why, text) { return '@sg|' + FORMAT + '|' + line + '|' + base + '|' + (why || '') + '|' + text; }

  /** A note cell -> {line, base, why, text} or null. The text is everything after the fifth `|`; it must already be valid. */
  function parseNote(cell) {
    var t = String(cell == null ? '' : cell);
    if (t.slice(0, 4) !== '@sg|') return null;
    var p = t.split('|');
    if (p.length < 6) return null;
    var text = p.slice(5).join('|');
    if (p[1] !== String(FORMAT) || !LINE_RE.test(p[2]) || !BASE_RE.test(p[3]) || (p[4] && WHY.indexOf(p[4]) < 0) || !valid(text)) return null;
    return { line: p[2], base: p[3], why: p[4], text: text };
  }

  root.FKSuggest = { FORMAT: FORMAT, MAX_CHARS: MAX_CHARS, MAX_FRAGMENT: MAX_FRAGMENT, WHY: WHY, TOKEN_RE: TOKEN_RE, clean: clean, plain: plain, problems: problems,
    valid: valid, parseFragment: parseFragment, noteCell: noteCell, parseNote: parseNote, chars: chars };
})(typeof globalThis !== 'undefined' ? globalThis : this);
