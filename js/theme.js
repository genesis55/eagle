/* Dark mode: follow the device setting. Printing always uses light colors. */
(function () {
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function apply(dark) {
    root.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
    if (window.Chart && window.Chart.defaults) {
      window.Chart.defaults.color = dark ? '#c9d1d9' : '#666';
      window.Chart.defaults.borderColor = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.1)';
    }
  }
  function sync() { apply(!!(mq && mq.matches)); }
  sync();
  // Runs fn with light chart colors (for chart pictures in the printed report).
  function withLight(fn) { var d = root.getAttribute("data-bs-theme") === "dark"; if (d) apply(false); try { return fn(); } finally { if (d) apply(true); } }
  window.EagleTheme = { sync: sync, withLight: withLight };
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', function () { sync(); window.dispatchEvent(new Event('eagle-theme')); });
    else if (mq.addListener) mq.addListener(sync);
  }
  function wasDark() { return root.getAttribute('data-bs-theme') === 'dark'; }
  var printFlip = false;
  window.addEventListener('beforeprint', function () { printFlip = wasDark(); apply(false); if (printFlip) window.dispatchEvent(new Event('eagle-theme')); });
  window.addEventListener('afterprint', function () { sync(); if (printFlip && wasDark()) window.dispatchEvent(new Event('eagle-theme')); printFlip = false; });
  document.addEventListener('DOMContentLoaded', sync);
})();
