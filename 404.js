/* 404.html is served at any address. Under /ar/ it shows Arabic (right-to-left); everywhere else it stays as written (English, with the Arabic line).
   Every element to switch carries its Arabic in data-ar (and data-ar-href / data-ar-lang); no network requests. */
(function () {
  var p = location.pathname;
  if (p !== '/ar' && p.indexOf('/ar/') !== 0) return;
  var root = document.documentElement;
  root.lang = 'ar'; root.dir = 'rtl';
  document.querySelectorAll('[data-ar]').forEach(function (el) {
    el.textContent = el.getAttribute('data-ar');
    if (el.hasAttribute('data-ar-href')) el.setAttribute('href', el.getAttribute('data-ar-href'));
    var l = el.getAttribute('data-ar-lang');
    if (l) { el.lang = l; el.setAttribute('hreflang', l); if (l === 'en') el.dir = 'ltr'; } else { el.removeAttribute('lang'); el.removeAttribute('hreflang'); el.removeAttribute('dir'); }
  });
  document.querySelectorAll('[data-ar-href]:not([data-ar])').forEach(function (el) { el.setAttribute('href', el.getAttribute('data-ar-href')); });
  document.title = 'الصفحة غير موجودة | فاست كيوي';
})();
