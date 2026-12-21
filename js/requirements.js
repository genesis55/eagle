/* Opens the rank or badge named in the address (requirements.html#cooking). Nothing is stored or sent. */
(function () {
  'use strict';
  function openHash() {
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.tagName === 'DETAILS') { el.open = true; el.scrollIntoView({ behavior: 'instant' }); }
  }
  window.addEventListener('hashchange', openHash);
  openHash();
  window.addEventListener('load', openHash); // again once the pictures and styles are in
})();
