/* FastKiwi «report a wrong line» (games/report-line/ and ar/games/report-line/), opened by Arrabha Library as
   ?id=<catalog id>&v=<translation version>&l=<line id>&r=<reason code> after the player picked the line in the library.
   - The game is looked up in data/arabic-games.json (same origin); an unknown id, a bad version, a line id that is not 12
     lower-case hex digits or an unknown reason shows "open it from the app", no form. The reason is preselected; the player
     confirms or changes it (one of six fixed codes).
   - On submit only, one POST (no-cors, urlencoded) to the same FastKiwi Google Form as the requests and rating pages, with
     the game-name field set to the machine value `@line|<id>|<version>|<line id>|<reason>` and no note: no free text, and
     never the line's text (it stays in the library, on the player's PC). tools/sync-game-requests.mjs keeps these rows out
     of the requests list and turns them into data/line-reports.json. Nothing is loaded from Google when the page opens.
   - After a send the button stays off for 60 seconds (localStorage when available); a hidden honeypot field catches bots. */
(function () {
  'use strict';
  var ENDPOINT = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  var F_NAME = 'entry.1768988093', COOLDOWN = 60000, KEY = 'fk-rl-last';
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/, VER_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/, LINE_RE = /^[0-9a-f]{12}$/;
  var REASONS = ['wrong', 'english', 'clipped', 'broken', 'names', 'spelling'];
  var doc = document, ar = doc.documentElement.lang === 'ar';
  var T = ar ? {
    need: 'اختر سبب المشكلة أولاً.', thanks: 'شكراً! وصل بلاغك. يراه صانع التعريب خلال ساعات ويراجع السطر.',
    wait: 'يمكنك الإرسال مرة أخرى بعد قليل.', fail: 'تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.'
  } : {
    need: 'Please choose what is wrong first.', thanks: 'Thank you! Your report arrived. The localization’s maker sees it within a few hours and checks the line.',
    wait: 'You can send again in a moment.', fail: 'Could not send. Check your connection and try again.'
  };
  var box = doc.querySelector('.rl-form'), form = doc.getElementById('rl-form'), bad = doc.getElementById('rl-bad');
  if (!box || !form || !bad) return;
  var q; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
  var get = function (k) { return q ? (q.get(k) || '') : ''; };
  var id = get('id'), ver = get('v'), line = get('l'), reason0 = get('r');
  var valid = ID_RE.test(id) && VER_RE.test(ver) && LINE_RE.test(line) && REASONS.indexOf(reason0) >= 0;
  /* the language switch keeps the game, version, line and reason */
  var lang = doc.querySelector('header.nav a.lang');
  if (lang && valid) lang.setAttribute('href', lang.getAttribute('href').split('?')[0] + '?id=' + encodeURIComponent(id) + '&v=' + encodeURIComponent(ver) + '&l=' + line + '&r=' + reason0);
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
    start();
  }).catch(badLink);

  function start() {
    var hp = form.elements.website, btn = form.querySelector('button[type=submit]'), msg = doc.getElementById('rl-msg'), timer = null;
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
      var done = function () { remember(); cool(COOLDOWN); say(T.thanks, false); };
      if (hp && hp.value) { done(); return; } /* a bot filled the hidden field: look successful, send nothing */
      btn.disabled = true;
      var body = new URLSearchParams(); body.set(F_NAME, '@line|' + id + '|' + ver + '|' + line + '|' + reason);
      fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .then(done, function () { btn.disabled = false; say(T.fail, true); });
    });
    form.addEventListener('change', function () { if (msg.classList.contains('bad')) say('', false); });
  }
})();
