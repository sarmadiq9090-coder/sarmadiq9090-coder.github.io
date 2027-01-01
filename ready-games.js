/* ar/games/ready/: the search box, and the first games only until «اعرض المزيد». Without it the whole list is there. */
(function () {
  'use strict';
  var STEP = 60, max = STEP, q = document.getElementById('rd-q'), n = document.getElementById('rd-n'), more = document.getElementById('rd-more');
  var all = [].slice.call(document.querySelectorAll('#rd-list li'));
  if (!q || !n || !more) return;
  var key = function (s) { return s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ''); };
  var names = all.map(function (li) { return key(li.querySelector('a').textContent); });
  function show() {
    var k = key(q.value), c = 0;
    all.forEach(function (li, i) { var on = !k || names[i].indexOf(k) >= 0; if (on) c++; li.hidden = !on || c > max; });
    more.hidden = c <= max;
    n.textContent = k ? (c ? 'وجدنا ' + c : 'لا نتيجة. جرّب جزءاً من الاسم.') : '';
  }
  q.addEventListener('input', function () { max = STEP; show(); });
  more.addEventListener('click', function () {
    var first = all.filter(function (li) { return !li.hidden; }).length; max += STEP; show();
    var next = all.filter(function (li) { return !li.hidden; })[first]; if (next) next.querySelector('a').focus();
  });
  show();
})();
