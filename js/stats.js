/* Eagle Scout Calculator — visit counting with GoatCounter (no cookies, no personal data).
   Sends one tiny image request per page view and per tab opened. Never sends scout data:
   only the page path, the tab name, whether a troop report could be read, the screen width and the referring site.
   Off until GC_CODE is set, and only on the published site (not localhost). */
(function () {
  'use strict';
  const GC_CODE = 'eaglescoutcalculator'; // GoatCounter site code, e.g. 'eaglescoutcalc' for eaglescoutcalc.goatcounter.com
  if (!GC_CODE || !/\.github\.io$/.test(location.hostname)) return;
  // Public visit total in the footer (GoatCounter's public counter: two numbers, nothing about visitors; published site only)
  fetch(`https://${GC_CODE}.goatcounter.com/counter/TOTAL.json`).then((r) => (r.ok ? r.json() : null)).then((j) => {
    const el = document.getElementById('visit-count'), n = j && parseInt(String(j.count).replace(/\D/g, ''), 10);
    if (el && n) { el.textContent = ` · ${n.toLocaleString()} visits`; el.hidden = false; }
  }).catch(() => {});
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
  // Owner switch: open the site with #nocount to stop counting this browser, #count to start again.
  try {
    if (location.hash === '#nocount') { localStorage.setItem('eagleScoutCalculator.nocount', '1'); alert('Visits from this browser will no longer be counted.'); }
    if (location.hash === '#count') { localStorage.removeItem('eagleScoutCalculator.nocount'); alert('Visits from this browser will be counted again.'); }
    if (localStorage.getItem('eagleScoutCalculator.nocount')) return;
  } catch (e) { /* storage blocked: count as normal */ }

  function count(path, title, isEvent) {
    const q = new URLSearchParams({ p: path, t: title, s: String(screen.width), rnd: Math.random().toString(36).slice(2) });
    if (isEvent) q.set('e', 'true');
    else if (document.referrer && !document.referrer.startsWith(location.origin)) q.set('r', new URL(document.referrer).origin);
    new Image().src = `https://${GC_CODE}.goatcounter.com/count?${q}`;
  }

  count('/', document.title, false);
  document.addEventListener('shown.bs.tab', (e) => {
    const name = (e.target.textContent || '').trim();
    if (name) count('tab: ' + name, name, true);
  });
  ['#mode-troop', '#mode-me'].forEach((sel) => {
    const b = document.querySelector(sel);
    if (b) b.addEventListener('click', () => count('mode: ' + b.textContent.trim(), b.textContent.trim(), true));
  });
  // How a troop report import went: one of the fixed words in troop.js ("ok", "no scouts read"...), never anything from the file.
  // tools/check-imports.mjs reads these counts and opens a GitHub issue when imports stop working.
  document.addEventListener('eagle:troop-import', (e) => {
    if (window.EagleTroop && window.EagleTroop.results.includes(e.detail)) count('troop import: ' + e.detail, 'troop import: ' + e.detail, true);
  });
})();
