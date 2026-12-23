/* Spanish quick toggle: swaps the main labels (tabs, status badges, headings) to Spanish.
   The plan sentences stay in English; the full Spanish guide is como-funciona.html. */
(function () {
  'use strict';
  var KEY = 'eagleScoutCalculator.lang';
  var ES = {
    'Your Data': 'Tus datos', 'Report Card': 'Boleta', 'On Track': '¿A tiempo?', 'Path Graph': 'Gráficas', 'Rank Facts': 'Rangos',
    'My Scout': 'Mi scout', 'Troop': 'Tropa',
    'What to do next': 'Qué hacer ahora', 'Simple view': 'Vista sencilla',
    'See the numbers, graphs and full plan': 'Ver números, gráficas y el plan completo',
    'Rank': 'Rango', 'Merit badges': 'Insignias de mérito', 'Eagle-required': 'Requeridas para Eagle', 'Overall': 'Total',
    'Velocity needed': 'Velocidad necesaria', 'Time to 18': 'Tiempo hasta los 18',
    '· lower = more breathing room': '· menor = más margen',
    'Met for Eagle': 'Cumplido para Eagle', '✓ Met for Eagle': '✓ Cumplido para Eagle', '✓ Electives met': '✓ Optativas cumplidas',
    'Print Eagle Scout Calculator Report': 'Imprimir el informe',
    'Time to grow': 'Tiempo para crecer', 'Just getting started': 'Apenas empezando', 'Behind typical pace': 'Detrás del ritmo típico',
    'Ahead': 'Adelantado', 'On track': 'En camino', 'Behind the goal age, OK for 18': 'Detrás de la edad meta, a tiempo para los 18',
    'At risk': 'En riesgo', 'No recent activity': 'Sin actividad reciente', 'Eagle earned': 'Eagle obtenido', 'Aged out': 'Pasó la edad',
    'About the scout': 'Sobre el scout', 'Rank dates': 'Fechas de rango', 'Eagle merit badges': 'Insignias para Eagle',
    'Month-by-month plan': 'Plan mes a mes', 'Ranks over time': 'Rangos en el tiempo', 'Merit badges over time': 'Insignias en el tiempo',
    'Time left vs. work left': 'Tiempo que queda vs. trabajo que queda'
  };
  var RX = [[/^Your next (\d) things$/, 'Tus próximos $1 pasos'], [/^Your next 1 thing$/, 'Tu próximo paso'], [/^Next: (.+)$/, 'Siguiente: $1'], [/^(\d+) days until 18$/, '$1 días para los 18']];
  var orig = new WeakMap(), on = false, busy = false, obs = null;
  try { on = localStorage.getItem(KEY) === 'es'; } catch (e) { /* private mode */ }

  function es(t) {
    if (Object.prototype.hasOwnProperty.call(ES, t)) return ES[t];
    for (var i = 0; i < RX.length; i++) if (RX[i][0].test(t)) return t.replace(RX[i][0], RX[i][1]);
    return null;
  }
  function walk(fn) {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; return p && /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(p.nodeName) || (p && p.closest && p.closest('#print-plan, #print-roster, .no-es')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    var list = []; while (w.nextNode()) list.push(w.currentNode); list.forEach(fn);
  }
  function translate() {
    busy = true;
    walk(function (n) {
      var t = n.nodeValue.trim(); if (!t) return;
      var s = es(t);
      if (s && s !== t) { orig.set(n, n.nodeValue); n.nodeValue = n.nodeValue.replace(t, s); if (n.parentNode.setAttribute) n.parentNode.setAttribute('lang', 'es'); }
    });
    busy = false;
  }
  function restore() {
    busy = true;
    walk(function (n) { if (orig.has(n)) { n.nodeValue = orig.get(n); orig.delete(n); if (n.parentNode.removeAttribute) n.parentNode.removeAttribute('lang'); } });
    busy = false;
  }
  var queued = false;
  function schedule() { if (queued || busy || !on) return; queued = true; requestAnimationFrame(function () { queued = false; translate(); }); }
  function button() {
    var b = document.getElementById('lang-toggle'); if (!b) return;
    b.textContent = on ? 'In English' : 'Español';
    b.setAttribute('lang', on ? 'en' : 'es');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function set(v) {
    on = v;
    try { localStorage.setItem(KEY, v ? 'es' : 'en'); } catch (e) { /* private mode */ }
    if (v) { translate(); if (!obs) { obs = new MutationObserver(schedule); obs.observe(document.body, { childList: true, subtree: true, characterData: true }); } }
    else { if (obs) { obs.disconnect(); obs = null; } restore(); }
    button();
  }
  // Printing stays in English (the printed report is for the Scoutmaster and the troop).
  window.addEventListener('beforeprint', function () { if (on) { if (obs) obs.disconnect(); restore(); } });
  window.addEventListener('afterprint', function () { if (on) { translate(); if (obs) obs.observe(document.body, { childList: true, subtree: true, characterData: true }); } });
  function init() {
    var b = document.getElementById('lang-toggle');
    if (b) b.addEventListener('click', function () { set(!on); });
    button();
    if (on) set(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.EagleLang = { set: set, isOn: function () { return on; } };
})();
