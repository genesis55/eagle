/* Opens this site's own pages (requirements, how it works, privacy) on top of the calculator, instead of leaving it.
   Nothing is reloaded, so the tab, the scroll position and a troop held only in memory are all still there on the way back. */
(function () {
  'use strict';
  const PAGE = /^(requirements|how|como-funciona|privacy)\.html$/;
  let box = null, from = null;

  function close() { // take the page away and give the focus back
    if (!box) return;
    box.remove(); box = null;
    document.documentElement.classList.remove('page-open');
    if (from && from.isConnected) from.focus({ preventScroll: true });
    from = null;
  }
  function back() { if (!box) return; close(); history.back(); } // also drops the step added in open()

  function open(url, title, link) {
    if (box) return;
    from = link;
    box = document.createElement('div');
    box.id = 'page-view'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    const f = document.createElement('iframe');
    f.title = title; f.src = url;
    f.addEventListener('load', () => { // every page loaded in it: its Back link and Esc return to the calculator
      const d = f.contentDocument; if (!d) return;
      d.addEventListener('click', (e) => { const a = e.target.closest('a[href="./"]'); if (a) { e.preventDefault(); back(); } });
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
      f.focus();
    });
    box.appendChild(f); document.body.appendChild(box);
    document.documentElement.classList.add('page-open');
    history.pushState({ page: url }, ''); // so the browser's Back button returns to the calculator too
  }
  window.addEventListener('popstate', (e) => { if (!(e.state && e.state.page)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab, if they ask for one
    const a = e.target.closest('a[href]'); if (!a || a.target === '_blank') return;
    const u = new URL(a.href);
    if (u.origin !== location.origin || !PAGE.test(u.pathname.split('/').pop())) return;
    e.preventDefault(); open(a.href, a.title || a.textContent.trim(), a);
  });
})();
