/* FastKiwi «قريباً» / "Coming soon" on games/ and ar/games/: the top-level `upcoming` list of data/arabic-games.json (same origin),
   the localizations being made now that Arrabha Library 1.3.0 announces with nothing to download. The section stays hidden while
   the list is empty or cannot be read. Items are checked like the library's catalog.py validate_upcoming (a bad item, a repeated
   id or an id already published in `games` is skipped; the first 200 only) and shown with textContent only, never as HTML.
   No image and nothing from another site is loaded. */
(function () {
  'use strict';
  var sec = document.getElementById('soon'), list = document.getElementById('soon-list');
  if (!sec || !list || !window.fetch) return;
  var ar = document.documentElement.lang === 'ar', MAX = 200;
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/, EXP_RE = /^([0-9]{4})-([0-9]{2})(?:-([0-9]{2}))?$/;
  var STORES = { steam: 'Steam', gog: 'GOG', epic: 'Epic Games', other: ar ? 'متجر آخر' : 'Another store' };
  var T = ar ? { badge: 'قريباً', expected: 'متوقع' } : { badge: 'Coming soon', expected: 'expected' };
  var len = function (s) { return Array.from(s).length; };
  function ok(u) {
    if (!u || typeof u !== 'object' || Array.isArray(u) || typeof u.id !== 'string' || !ID_RE.test(u.id)) return false;
    if (!['name_ar', 'name_en'].every(function (k) { return typeof u[k] === 'string' && u[k].replace(/[\s\x1c-\x1f\x85]+/g, '') && len(u[k]) <= 200; })) return false;
    if (!Object.prototype.hasOwnProperty.call(STORES, u.store)) return false;
    var appid = u.appid == null ? '' : String(u.appid);
    if ((u.store === 'steam' || appid) && !/^[0-9]{1,10}$/.test(appid)) return false;
    if (u.note_ar != null && (typeof u.note_ar !== 'string' || len(u.note_ar) > 1000)) return false;
    if (u.expected != null && u.expected !== '' && !(typeof u.expected === 'string' && EXP_RE.test(u.expected))) return false;
    if (u.epic_app != null && u.epic_app !== '' && !(typeof u.epic_app === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(u.epic_app))) return false;
    if (u.gog_id != null && u.gog_id !== '' && !/^[0-9]{1,20}$/.test(String(u.gog_id))) return false;
    return true;
  }
  function when(s) {
    var m = EXP_RE.exec(s || ''); if (!m) return '';
    try {
      var d = new Date(Date.UTC(+m[1], +m[2] - 1, +(m[3] || 1)));
      if (isNaN(d) || d.getUTCMonth() !== +m[2] - 1) return s;
      var o = m[3] ? { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' } : { year: 'numeric', month: 'long', timeZone: 'UTC' };
      return new Intl.DateTimeFormat(ar ? 'ar-u-nu-latn' : 'en-GB', o).format(d);
    } catch (e) { return s; }
  }
  function el(tag, cls, text, lang) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (lang) { e.lang = lang; e.dir = lang === 'ar' ? 'rtl' : 'ltr'; }
    return e;
  }
  fetch(sec.getAttribute('data-src'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (cat) {
    var raw = cat && Array.isArray(cat.upcoming) ? cat.upcoming.slice(0, MAX) : [];
    var have = {}, seen = {}, items = [];
    (Array.isArray(cat.games) ? cat.games : []).forEach(function (g) { if (g && typeof g.id === 'string') have[g.id] = 1; });
    raw.forEach(function (u) { if (ok(u) && !seen[u.id] && !have[u.id]) { seen[u.id] = 1; items.push(u); } });
    if (!items.length) return;
    items.forEach(function (u, i) {
      var li = el('li', 'soon-item');
      li.style.setProperty('--r', ['-0.6deg', '0.5deg', '-0.4deg', '0.7deg'][i % 4]);
      li.setAttribute('data-game', u.id);
      li.appendChild(el('span', 'st soon-st', T.badge));
      li.appendChild(el('h3', '', (ar ? u.name_ar : u.name_en).trim(), ar ? 'ar' : 'en'));
      var alt = el('p', 'alt'); alt.appendChild(el('bdi', '', (ar ? u.name_en : u.name_ar).trim(), ar ? 'en' : 'ar')); li.appendChild(alt);   /* the other name, aligned with the card */
      var meta = STORES[u.store], w = when(u.expected);
      if (w) meta += ' · ' + T.expected + ' ' + w;
      li.appendChild(el('p', 'soon-meta', meta));
      if (u.note_ar && u.note_ar.trim()) li.appendChild(el('p', 'soon-note', u.note_ar.trim(), 'ar'));
      list.appendChild(li);
    });
    sec.hidden = false;
  }).catch(function () { /* no list, no section */ });
})();
