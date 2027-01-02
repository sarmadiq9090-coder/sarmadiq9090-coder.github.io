/* ar/games/ready/: the search box, and the first games only until «اعرض المزيد». Without it the whole list is there.
   ar/games/ holds only FastKiwi's own games (#rd-own: searched too, never counted) and the first others (data-all names the page with every one): the others are brought at the first search or «اعرض المزيد». */
(function () {
  'use strict';
  var list = document.getElementById('rd-list'), rest = list && list.getAttribute('data-all');
  var STEP = 60, max = rest ? list.children.length : STEP, first0 = max, q = document.getElementById('rd-q'), n = document.getElementById('rd-n'), more = document.getElementById('rd-more');
  if (!list || !q || !n || !more) return;
  var own = document.getElementById('rd-own'), mine = own ? [].slice.call(own.children) : [], all = mine.concat([].slice.call(list.children)), names, getting;
  var boxes = own ? [own.parentNode, list.parentNode] : [], to = function (li) { return new URL(li.querySelector('a').getAttribute('href'), location.href).pathname; };
  var key = function (s) { return s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ''); };
  function read() { names = all.map(function (li) { return key(li.querySelector('a').textContent); }); }
  /* every game, then the work: from the full page, once; if it cannot be read, the visitor goes there */
  function whole(then) {
    if (!rest) return then();
    var base = new URL(rest, location.href);
    getting = getting || fetch(base.href).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) {
      var d = new DOMParser().parseFromString(t, 'text/html');
      var have = {}; all.forEach(function (li) { have[to(li)] = 1; });
      [].slice.call(d.querySelectorAll('#rd-list li')).forEach(function (li) {
        li = document.importNode(li, true);
        [['a', 'href'], ['img', 'src']].forEach(function (x) { var e = li.querySelector(x[0]); if (e) e.setAttribute(x[1], new URL(e.getAttribute(x[1]), base).pathname); });
        if (have[to(li)]) return;
        li.hidden = true; list.appendChild(li); all.push(li);
      });
      rest = ''; read();
    });
    getting.then(then, function () { getting = null; if (then === show) show(); else location.href = base.href; });
  }
  function show() {
    var k = key(q.value), c = 0, o = 0;
    all.forEach(function (li, i) { var on = !k || names[i].indexOf(k) >= 0; if (i < mine.length) { if (on) o++; li.hidden = !on; return; } if (on) c++; li.hidden = !on || c > max; });
    boxes.forEach(function (b, i) { b.hidden = !!k && !(i ? c : o); });
    more.hidden = c <= max && (!rest || !!k);
    n.textContent = k ? (c + o ? 'وجدنا ' + (c + o) : 'لا نتيجة. جرّب جزءاً من الاسم.') : '';
  }
  q.addEventListener('input', function () { max = q.value ? STEP : first0; whole(show); });
  more.addEventListener('click', function (e) { e.preventDefault(); whole(wider); });
  function wider() {
    var first = all.filter(function (li) { return !li.hidden; }).length; max += STEP; show();
    var next = all.filter(function (li) { return !li.hidden; })[first]; if (next) next.querySelector('a').focus();
  }
  read(); show();
})();
