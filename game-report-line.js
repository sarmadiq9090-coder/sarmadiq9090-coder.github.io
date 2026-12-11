/* FastKiwi «report a wrong line» (games/report-line/ and ar/games/report-line/), opened by Arrabha Library as
   ?id=<catalog id>&v=<translation version>&l=<line id>&r=<reason code> after the player picked the line in the library.
   - The game is looked up in data/arabic-games.json (same origin); an unknown id, a bad version, a line id that is not 12
     lower-case hex digits or an unknown reason shows "open it from the app", no form. The reason is preselected; the player
     confirms or changes it (one of six fixed codes).
   - On submit only, one POST (no-cors, urlencoded) to the same FastKiwi Google Form as the requests and rating pages, with
     the game-name field set to the machine value `@line|<id>|<version>|<line id>|<reason>` and no note: no free text, and
     never the line's text (it stays in the library, on the player's PC). tools/sync-game-requests.mjs keeps these rows out
     of the requests list and turns them into data/line-reports.json. Nothing is loaded from Google when the page opens.
   - A suggested correction (Arrabha Library 1.3.0, «اقترح تصحيحاً لهذا السطر») rides in the address's FRAGMENT, which the
     browser never sends to a server: #sv=1&b=<base>&w=<why>&s=<text> (game-line-suggest.js reads it strictly). Only then the
     page shows the text (editable, textContent only, never HTML), says that it becomes public, lets the player remove it,
     shows exactly what is sent, and posts it in the note field as `@sg|1|<line id>|<base>|<why>|<text>` beside the
     unchanged `@line` value; the sync publishes it in data/line-suggestions.json. A fragment that cannot be read is
     ignored (a note says so) and the plain report is sent.
   - After a send the button stays off for 60 seconds (localStorage when available); a hidden honeypot field catches bots. */
(function () {
  'use strict';
  var ENDPOINT = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  var F_NAME = 'entry.1768988093', F_NOTE = 'entry.731059280', COOLDOWN = 60000, KEY = 'fk-rl-last';
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/, VER_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/, LINE_RE = /^[0-9a-f]{12}$/;
  var REASONS = ['wrong', 'english', 'clipped', 'broken', 'names', 'spelling'];
  var SG = window.FKSuggest || null;
  var doc = document, ar = doc.documentElement.lang === 'ar';
  var T = ar ? {
    need: 'اختر سبب المشكلة أولاً.', thanks: 'شكراً! وصل بلاغك. يراه صانع التعريب خلال ساعات ويراجع السطر.',
    thanksSg: 'شكراً! وصل بلاغك واقتراحك. يراه صانع التعريب خلال ساعات، ويظهر الاقتراح على الموقع خلال ست ساعات تقريباً.',
    wait: 'يمكنك الإرسال مرة أخرى بعد قليل.', fail: 'تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.', none: 'لم تختر',
    sg: { empty: 'اكتب تصحيحك للسطر، أو ألغِ اختيار «أرسل تصحيحي المقترح مع البلاغ».', long: 'اقتراحك أطول من 300 حرف. اختصره.',
      arabic: 'اكتب التصحيح بالعربية.', markup: 'التصحيح نص عادي فقط: احذف الرموز < > { } [ ] \\ التي ليست في السطر.',
      contact: 'لا تكتب روابط أو بريداً أو حسابات أو أرقام هواتف: الاقتراح يُنشر للعموم.',
      number: 'لا نستطيع نشر رقم من سبع خانات أو أكثر لأنه قد يكون رقم هاتف، حتى لو كان في السطر. ألغِ اختيار «أرسل تصحيحي المقترح مع البلاغ» ليُرسل البلاغ وحده.' }
  } : {
    need: 'Please choose what is wrong first.', thanks: 'Thank you! Your report arrived. The localization’s maker sees it within a few hours and checks the line.',
    thanksSg: 'Thank you! Your report and your suggestion arrived. The localization’s maker sees them within a few hours; the suggestion appears on the site within about six hours.',
    wait: 'You can send again in a moment.', fail: 'Could not send. Check your connection and try again.', none: 'Not chosen',
    sg: { empty: 'Write your correction of the line, or untick “Send my suggested correction with the report”.', long: 'Your suggestion is longer than 300 characters. Please shorten it.',
      arabic: 'Please write the correction in Arabic.', markup: 'Plain text only: remove the < > { } [ ] \\ characters that are not in the line.',
      contact: 'No links, e-mail addresses, accounts or phone numbers: the suggestion is public.',
      number: 'A number of seven or more digits cannot be published, as it may be a phone number, even when the line has it. Untick “Send my suggested correction with the report” to send the report alone.' }
  };
  var box = doc.querySelector('.rl-form'), form = doc.getElementById('rl-form'), bad = doc.getElementById('rl-bad');
  if (!box || !form || !bad) return;
  var q; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
  var get = function (k) { return q ? (q.get(k) || '') : ''; };
  var id = get('id'), ver = get('v'), line = get('l'), reason0 = get('r');
  var valid = ID_RE.test(id) && VER_RE.test(ver) && LINE_RE.test(line) && REASONS.indexOf(reason0) >= 0;
  /* the suggestion, only from a format-1 fragment that reads cleanly */
  var hash = location.hash || '', sug = valid && SG && hash.length > 1 ? SG.parseFragment(hash) : null;
  /* the language switch keeps the game, version, line and reason (and a readable suggestion, still only in the fragment) */
  var lang = doc.querySelector('header.nav a.lang');
  if (lang && valid) lang.setAttribute('href', lang.getAttribute('href').split('?')[0] + '?id=' + encodeURIComponent(id) + '&v=' + encodeURIComponent(ver) + '&l=' + line + '&r=' + reason0 + (sug ? hash : ''));
  function badLink() { bad.hidden = false; form.hidden = true; }
  if (!valid) { badLink(); return; }

  fetch(box.getAttribute('data-src'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (cat) {
    var g = null, list = cat && Array.isArray(cat.games) ? cat.games : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) { g = list[i]; break; }
    if (!g) { badLink(); return; }
    doc.getElementById('rl-name').textContent = (ar ? g.name_ar : g.name_en) || g.name_en || g.name_ar || id;
    doc.getElementById('rl-ver').textContent = ver;
    doc.getElementById('rl-line').textContent = line;
    doc.getElementById('rl-game').hidden = false;
    var pre = form.querySelector('input[name=reason][value=' + reason0 + ']');
    if (pre) pre.checked = true;
    form.hidden = false;
    start(g);
  }).catch(badLink);

  /* the suggestion block (cloned from the page's <template>, so without a suggestion the form has no text box at all) */
  function suggestion() {
    var tpl = doc.getElementById('rl-sg-tpl');
    if (hash.length > 1 && !sug) { var nb = doc.getElementById('rl-sg-bad'); if (nb) nb.hidden = false; }
    if (!sug || !tpl || !tpl.content) return null;
    form.insertBefore(tpl.content.cloneNode(true), tpl);
    var el = function (x) { return doc.getElementById(x); };
    var on = el('rl-sg-on'), text = el('rl-sg-text'), why = el('rl-sg-why'), err = el('rl-sg-err'), body = el('rl-sg-body'), n = doc.querySelector('#rl-sg-count [data-n]');
    var priv = el('rl-priv'), privSg = el('rl-priv-sg');
    text.value = sug.text;
    why.value = SG.WHY.indexOf(sug.why) >= 0 ? sug.why : '';
    var v = function (k) { return doc.querySelector('.rl-sends [data-v=' + k + ']'); };
    function reasonNow() { var r = form.querySelector('input[name=reason]:checked'); return r ? r.value : ''; }
    function state() {
      var t = SG.clean(text.value), w = why.value, r = reasonNow();
      return { on: on.checked, text: t, why: SG.WHY.indexOf(w) >= 0 ? w : '', reason: r, problems: on.checked ? SG.problems(t) : [] };
    }
    function show(s, withError) {
      body.hidden = !s.on;
      n.textContent = String(SG.chars(s.text));
      var r = form.querySelector('input[name=reason]:checked');
      v('id').textContent = id; v('ver').textContent = ver; v('line').textContent = line;
      v('reason').textContent = r ? r.parentNode.textContent.trim() : T.none;
      v('why').textContent = s.why ? why.options[why.selectedIndex].textContent : T.none;
      v('base').textContent = sug.base; v('text').textContent = s.text;
      doc.querySelectorAll('.rl-sends [data-sg]').forEach(function (li) { li.hidden = !s.on; });
      v('cell').textContent = '@line|' + id + '|' + ver + '|' + line + '|' + (s.reason || '?');
      v('note').textContent = s.on ? SG.noteCell(line, sug.base, s.why, s.text) : '';
      v('note').hidden = !s.on;
      if (priv && privSg) { priv.hidden = s.on; privSg.hidden = !s.on; }
      var msg = withError && s.problems.length ? s.problems.map(function (p) { return T.sg[p] || ''; }).join(' ') : '';
      err.textContent = msg; err.hidden = !msg;
      text.setAttribute('aria-invalid', msg ? 'true' : 'false');
    }
    var shown = false;
    var refresh = function () { show(state(), shown); };
    text.addEventListener('input', refresh); why.addEventListener('change', refresh); on.addEventListener('change', refresh); form.addEventListener('change', refresh);
    show(state(), false);
    return { state: state, check: function () { shown = true; var s = state(); show(s, true); if (s.problems.length) text.focus(); return s; } };
  }

  function start() {
    var hp = form.elements.website, btn = form.querySelector('button[type=submit]'), msg = doc.getElementById('rl-msg'), timer = null;
    var sg = suggestion();
    function say(text, isBad) { msg.textContent = text; msg.className = 'rq-msg' + (text ? (isBad ? ' bad' : ' good') : ''); }
    function lastSent() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
    function remember() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* private mode: the in-page timer still works */ } }
    function cool(ms) { if (ms <= 0) return; btn.disabled = true; clearTimeout(timer); timer = setTimeout(function () { btn.disabled = false; }, ms); }
    var left = COOLDOWN - (Date.now() - lastSent());
    if (left > 0 && left <= COOLDOWN) cool(left);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) { say(T.wait, true); return; }
      var r = form.querySelector('input[name=reason]:checked'), reason = r ? r.value : '';
      if (REASONS.indexOf(reason) < 0) { say(T.need, true); return; }
      var s = sg ? sg.check() : null;
      if (s && s.on && s.problems.length) { say('', false); return; }
      var withSg = !!(s && s.on);
      var done = function () { remember(); cool(COOLDOWN); say(withSg ? T.thanksSg : T.thanks, false); };
      if (hp && hp.value) { done(); return; } /* a bot filled the hidden field: look successful, send nothing */
      btn.disabled = true;
      var body = new URLSearchParams(); body.set(F_NAME, '@line|' + id + '|' + ver + '|' + line + '|' + reason);
      if (withSg) body.set(F_NOTE, SG.noteCell(line, sug.base, s.why, s.text));
      fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .then(done, function () { btn.disabled = false; say(T.fail, true); });
    });
    form.addEventListener('change', function () { if (msg.classList.contains('bad')) say('', false); });
  }
})();
