/* FastKiwi translators pages (game-localizations/translators/ and ar/game-localizations/translators/).
   The list is written into the page by tools/translators-page.mjs from data/arabic-games.json: static HTML, what search engines
   and visitors without JavaScript see. Arrabha's «انشر» adds a game to the catalog with a pull request that changes only the
   catalog, so the page on main can lag behind it until the next pull request that runs the generator. This script reads the
   same-origin catalog (the path in data-src on .groups: fastkiwi.app only, nothing else is contacted) and, only when its grouping
   differs from the page's, draws the list again the way the generator does: named translators A→Z, then the entries without one,
   catalog order inside a group. A game keeps the link the page already has for it; a game the page does not list yet is shown
   without a link (its page may not exist). Every value is set with textContent: a catalog name can never become markup. */
(function () {
  'use strict';
  var doc = document, box = doc.querySelector('.groups[data-src]');
  if (!box || typeof fetch !== 'function') return;
  var ar = doc.documentElement.lang === 'ar';
  var TAPES = ['lime', 'pink', 'blue'], TILT = ['-1deg', '0.8deg', '-0.6deg'], LATIN = /^[\x20-\x7E]+$/;
  var UNNAMED = ar ? 'لم يُذكر اسم المعرّب' : 'Translator not named';
  function count(n) {
    if (!ar) return n === 1 ? '1 game' : n + ' games';
    return n === 1 ? 'لعبة واحدة' : n === 2 ? 'لعبتان' : n <= 10 ? n + ' ألعاب' : n + ' لعبة';
  }
  function str(v) { return typeof v === 'string' ? v : ''; }
  /* the generator's groups(): the same keys, the same order */
  function groups(games) {
    var by = {}, keys = [];
    games.forEach(function (g) {
      if (!g || typeof g !== 'object' || !str(g.id)) return;
      var k = str(g.translator).trim();
      if (!Object.prototype.hasOwnProperty.call(by, k)) { by[k] = []; keys.push(k); }
      by[k].push(g);
    });
    var named = keys.filter(Boolean).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
    if (Object.prototype.hasOwnProperty.call(by, '')) named.push('');
    return named.map(function (k) { return { name: k, games: by[k] }; });
  }
  function shapeOf(gs) { return JSON.stringify(gs.map(function (gr) { return [gr.name, gr.games.map(function (g) { return g.id; })]; })); }
  function shapeOfPage() {
    return JSON.stringify([].map.call(box.querySelectorAll('[data-translator]'), function (c) {
      return [c.getAttribute('data-translator') || '', [].map.call(c.querySelectorAll('[data-game]'), function (a) { return a.getAttribute('data-game'); })];
    }));
  }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function draw(gs) {
    var links = {};
    [].forEach.call(box.querySelectorAll('a[data-game]'), function (a) { links[a.getAttribute('data-game')] = a.getAttribute('href'); });
    box.textContent = '';
    gs.forEach(function (gr, i) {
      var card = el('div', 'group');
      card.setAttribute('data-translator', gr.name);
      card.style.setProperty('--r', TILT[i % 3]);
      card.appendChild(el('span', 'tape ' + TAPES[i % 3]));
      var h = el('h3');
      if (gr.name) h.appendChild(el('bdi', '', gr.name)); else h.textContent = UNNAMED;
      card.appendChild(h);
      card.appendChild(el('p', 'hand', count(gr.games.length)));
      var ul = el('ul', 'ticks');
      gr.games.forEach(function (g) {
        var n = str(ar ? g.name_ar : g.name_en) || str(g.name_en) || g.id, href = links[g.id];
        var item = el(href ? 'a' : 'span');
        if (href) item.setAttribute('href', href);
        item.setAttribute('data-game', g.id);
        if (ar && LATIN.test(n)) item.setAttribute('lang', 'en');
        item.appendChild(el('bdi', '', n));
        var li = el('li'); li.appendChild(item); ul.appendChild(li);
      });
      card.appendChild(ul);
      box.appendChild(card);
    });
  }
  fetch(box.getAttribute('data-src'), { cache: 'no-cache', credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cat) {
      if (!cat || !Array.isArray(cat.games)) return;
      var gs = groups(cat.games);
      if (gs.length && shapeOf(gs) !== shapeOfPage()) draw(gs);
    })
    .catch(function () { /* offline or not JSON: the static list stays */ });
})();
