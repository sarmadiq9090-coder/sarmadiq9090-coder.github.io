/* FastKiwi localization ratings (games/rate/ and ar/games/rate/), opened by Arrabha Library as ?id=<catalog id>&v=<translation version>.
   - The game is looked up in data/arabic-games.json (same origin); an unknown id or a bad version shows "open it from the app", no form.
   - On submit only, one POST (no-cors, urlencoded) to the same FastKiwi Google Form as the requests page, with the game-name field set to
     the machine value `@rate|<id>|<version>|<stars>|<reason>` and no note: no free text at all. tools/sync-game-requests.mjs keeps these
     rows out of the requests list and turns them into data/ratings.json. Nothing is loaded from Google when the page opens.
   - After a send the button stays off for 60 seconds (localStorage when available); a hidden honeypot field catches bots. */
(function () {
  'use strict';
  var ENDPOINT = 'https://docs.google.com/forms/d/e/1FAIpQLScE6PPBrCk_42sjPmX9vYK7bpqQAbBB9jLr2uaHspzhzkwnYg/formResponse';
  var F_NAME = 'entry.1768988093', COOLDOWN = 60000, KEY = 'fk-rt-last';
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/, VER_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,15}$/;
  var REASONS = ['great', 'errors', 'font', 'clipped', 'english', 'update'];
  var doc = document, ar = doc.documentElement.lang === 'ar';
  var T = ar ? {
    need: 'اختر عدد النجوم والسبب أولاً.', thanks: 'شكراً! وصل تقييمك. تظهر الأرقام في المكتبة خلال ساعات حين يقيّم ثلاثة أشخاص على الأقل.',
    wait: 'يمكنك الإرسال مرة أخرى بعد قليل.', fail: 'تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.'
  } : {
    need: 'Please choose the stars and a reason first.', thanks: 'Thank you! Your rating arrived. The numbers show in the library within a few hours, once at least three people have rated.',
    wait: 'You can send again in a moment.', fail: 'Could not send. Check your connection and try again.'
  };
  var box = doc.querySelector('.rt-form'), form = doc.getElementById('rt-form'), bad = doc.getElementById('rt-bad');
  if (!box || !form || !bad) return;
  var q; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
  var id = q ? (q.get('id') || '') : '', ver = q ? (q.get('v') || '') : '';
  /* the language switch keeps the game and version */
  var lang = doc.querySelector('header.nav a.lang');
  if (lang && ID_RE.test(id) && VER_RE.test(ver)) lang.setAttribute('href', lang.getAttribute('href').split('?')[0] + '?id=' + encodeURIComponent(id) + '&v=' + encodeURIComponent(ver));
  function badLink() { bad.hidden = false; form.hidden = true; }
  if (!ID_RE.test(id) || !VER_RE.test(ver)) { badLink(); return; }

  fetch(box.getAttribute('data-src'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (cat) {
    var g = null, list = cat && Array.isArray(cat.games) ? cat.games : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) { g = list[i]; break; }
    if (!g) { badLink(); return; }
    doc.getElementById('rt-name').textContent = (ar ? g.name_ar : g.name_en) || g.name_en || g.name_ar || id;
    doc.getElementById('rt-ver').textContent = ver;
    doc.getElementById('rt-game').hidden = false;
    form.hidden = false;
    start();
  }).catch(badLink);

  function start() {
    var hp = form.elements.website, btn = form.querySelector('button[type=submit]'), msg = doc.getElementById('rt-msg'), timer = null;
    function say(text, isBad) { msg.textContent = text; msg.className = 'rq-msg' + (text ? (isBad ? ' bad' : ' good') : ''); }
    function lastSent() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
    function remember() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* private mode: the in-page timer still works */ } }
    function cool(ms) { if (ms <= 0) return; btn.disabled = true; clearTimeout(timer); timer = setTimeout(function () { btn.disabled = false; }, ms); }
    function picked(n) { var r = form.querySelector('input[name=' + n + ']:checked'); return r ? r.value : ''; }
    var left = COOLDOWN - (Date.now() - lastSent());
    if (left > 0 && left <= COOLDOWN) cool(left);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) { say(T.wait, true); return; }
      var stars = picked('stars'), reason = picked('reason');
      if (!/^[1-5]$/.test(stars) || REASONS.indexOf(reason) < 0) { say(T.need, true); return; }
      var done = function () { remember(); cool(COOLDOWN); form.reset(); say(T.thanks, false); };
      if (hp && hp.value) { done(); return; } /* a bot filled the hidden field: look successful, send nothing */
      btn.disabled = true;
      var body = new URLSearchParams(); body.set(F_NAME, '@rate|' + id + '|' + ver + '|' + stars + '|' + reason);
      fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .then(done, function () { btn.disabled = false; say(T.fail, true); });
    });
    form.addEventListener('change', function () { if (msg.classList.contains('bad')) say('', false); });
  }
})();
