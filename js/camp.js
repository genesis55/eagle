/* Troop mode, "Camp stats": which merit badges scouts finished at summer camp, by age and by rank.
   Names appear only when a number is hovered or tapped. Worked out in this browser from the TroopMaster report; nothing is sent anywhere. */
window.EagleCamp = (() => {
  'use strict';
  const E = window.Eagle, $ = (q) => document.querySelector(q), DAY = 86400000;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const summer = (d) => d.getMonth() >= 5 && d.getMonth() <= 7;
  let list = [], opt = { by: 'age', year: '', when: 'camp' };

  const ageOn = (dob, d) => d.getFullYear() - dob.getFullYear() - (d.getMonth() < dob.getMonth() || (d.getMonth() === dob.getMonth() && d.getDate() < dob.getDate()) ? 1 : 0);
  // Rank held going into that day (from the dated ranks)
  const rankOn = (s, d) => Object.entries(s.state.rankDates || {}).reduce((m, [k, v]) => { const x = E.parse(v); return x && x < d ? Math.max(m, +k) : m; }, 0);

  // One line per dated badge finished from June to August
  function summerBadges(scouts) {
    const out = [];
    scouts.forEach((s, i) => {
      const dob = E.parse(s.state.birthday); if (!dob) return;
      const dated = s.dated || Object.fromEntries(Object.values(s.state.eagleMB || {}).filter((v) => v && v.date).map((v) => [v.name, v.date]));
      Object.entries(dated).forEach(([name, iso]) => { const d = E.parse(iso); if (d && summer(d)) out.push({ i, name, d, year: d.getFullYear(), age: ageOn(dob, d), rank: rankOn(s, d) }); });
    });
    return out;
  }
  // Camp week: the 7 days each summer with the most badges, if at least 5 badges and 3 scouts share it
  function campWeeks(items) {
    const weeks = {};
    [...new Set(items.map((x) => x.year))].forEach((y) => {
      const of = items.filter((x) => x.year === y); let best = null;
      of.forEach(({ d }) => { const w = of.filter((x) => x.d >= d && x.d - d < 6.5 * DAY); if (!best || w.length > best.w.length || (w.length === best.w.length && d < best.from)) best = { from: d, w }; });
      if (best && best.w.length >= 5 && new Set(best.w.map((x) => x.i)).size >= 3) weeks[y] = { from: best.from, to: new Date(Math.max(...best.w.map((x) => +x.d))) };
    });
    return weeks;
  }
  function stats(scouts, o = opt) {
    const all = summerBadges(scouts), weeks = campWeeks(all);
    const inCamp = (d) => { const w = weeks[d.getFullYear()]; return !!w && d >= w.from && d <= w.to; };
    const years = [...new Set(all.map((x) => x.year))].filter((y) => o.when !== 'camp' || weeks[y]).sort((a, b) => b - a);
    const items = all.filter((x) => (o.when !== 'camp' || inCamp(x.d)) && (!o.year || x.year === +o.year));
    const col = (x) => (o.by === 'age' ? x.age : x.rank), row = (x) => (o.by === 'both' ? x.age : x.name);
    const cols = [...new Set(items.map(col))].sort((a, b) => a - b), rows = {};
    items.forEach((x) => { const r = rows[row(x)] = rows[row(x)] || { total: 0, n: {} }; r.total++; r.n[col(x)] = (r.n[col(x)] || 0) + 1; });
    const order = Object.keys(rows).sort((a, b) => (o.by === 'both' ? a - b : rows[b].total - rows[a].total || (a < b ? -1 : 1)));
    // Badges started in those same days and still open
    const open = {}, openWho = {};
    scouts.forEach((s) => (s.partial || []).forEach((p) => { const d = E.parse(p.start); if (!d || !summer(d) || (o.year && d.getFullYear() !== +o.year)) return;
      const w = weeks[d.getFullYear()]; if (o.when === 'camp' && !(w && d >= new Date(+w.to - 7.5 * DAY) && d <= w.to)) return; const n = p.name.replace(/[*#]+/g, '').trim(); open[n] = (open[n] || 0) + 1; (openWho[n] = openWho[n] || []).push(`${s.display || s.name || ''} (${p.pct || 0}%)`); }));
    return { items, weeks, years, cols, rows, order, open, openWho, col, row, scouts: new Set(items.map((x) => x.i)).size };
  }

  const day = (d) => E.fmt(d).replace(/, \d{4}$/, '');
  function render(scouts) {
    if (scouts) list = scouts;
    const box = $('#camp-body'); if (!box) return;
    let s = stats(list);
    if (opt.year && !s.years.includes(+opt.year)) { opt.year = ''; s = stats(list); }
    $('#camp-year').innerHTML = '<option value="">All summers</option>' + s.years.map((y) => `<option${String(y) === String(opt.year) ? ' selected' : ''}>${y}</option>`).join('');
    $('#camp-when').value = opt.when; $('#camp-by').value = opt.by;
    if (!s.items.length) {
      box.innerHTML = `<p class="mb-0">${opt.when === 'camp' ? 'No camp week found in this report. The app looks for a week in June, July or August when at least 3 scouts finished 5 or more dated badges. Try <strong>All of June to August</strong>.' : 'No dated badges from June, July or August in this report.'}</p>`; return;
    }
    const max = Math.max(...s.order.flatMap((k) => Object.values(s.rows[k].n))), rankCols = opt.by !== 'age';
    const shade = (n) => ` class="${n ? 'p' + Math.ceil(5 * n / max) : 'zero'}"`; // classes, not inline styles: the site's security rules block those
    const eagle = new Set(E.BADGES.flatMap(([, ns]) => ns)), given = list.reduce((m, x) => m + Object.keys(x.dated || {}).length, 0), had = list.reduce((m, x) => m + (x.total || 0), 0);
    const TS = window.EagleTroopStats, people = (k, c) => TS.who(s.items.filter((x) => (k === null || String(s.row(x)) === String(k)) && (c === null || s.col(x) === c))
      .map((x) => `${list[x.i].display || list[x.i].name || ''}${k === null || opt.by === 'both' ? ', ' + x.name : ''}${opt.year ? '' : ' (' + x.year + ')'}`).sort());
    TS.clearTips(box);
    const old = list.some((x) => !x.dated);
    const head = (c) => (rankCols ? E.RANKS[c] : `Age ${c}`), rowName = (k) => (opt.by === 'both' ? `Age ${k}` : k + (eagle.has(k) ? ' *' : ''));
    const yrs = s.years.filter((y) => !opt.year || y === +opt.year), top = opt.by === 'both' ? null : s.order[0];
    const opens = Object.entries(s.open).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), sum = (c) => s.order.reduce((m, k) => m + (s.rows[k].n[c] || 0), 0);
    box.innerHTML = `${old ? '<p class="small plan-note mb-2"><strong>Load the report again to see more.</strong> This remembered copy was saved before the app read elective badge dates, so only Eagle-required badges are counted.</p>' : ''}<p class="mb-2"><strong>${s.items.length} badge${s.items.length === 1 ? '' : 's'}</strong> finished by ${s.scouts} scout${s.scouts === 1 ? '' : 's'} over ${yrs.length} summer${yrs.length === 1 ? '' : 's'}.${top ? ` Most often: <strong>${esc(top)}</strong> (${s.rows[top].total}).` : ''}</p>
      <div class="table-responsive"><table class="table table-sm small align-middle camp-tbl">
        <thead><tr><th scope="col">${opt.by === 'both' ? 'Age at camp' : 'Merit badge'}</th>${s.cols.map((c) => `<th scope="col">${head(c)}</th>`).join('')}<th scope="col">Total</th></tr></thead>
        <tbody>${s.order.map((k) => `<tr><th scope="row">${esc(rowName(k))}</th>${s.cols.map((c) => { const n = s.rows[k].n[c] || 0; return `<td${shade(n)}${n ? people(k, c) : ''}>${n || '·'}</td>`; }).join('')}<td class="tot"${people(k, null)}>${s.rows[k].total}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Total</th>${s.cols.map((c) => `<td>${sum(c)}</td>`).join('')}<td class="tot">${s.items.length}</td></tr></tfoot></table></div>
      ${opt.when === 'camp' ? `<p class="small mb-2"><strong>Camp weeks found:</strong> ${yrs.map((y) => `${day(s.weeks[y].from)}${+s.weeks[y].from === +s.weeks[y].to ? '' : ' to ' + day(s.weeks[y].to)}, ${y}`).join('; ')}. This is a best guess from the badge dates.</p>` : ''}
      ${opens.length ? `<p class="small mb-2"><strong>Started then and not finished yet:</strong> ${opens.map(([n, c]) => `<span class="open-mb"${TS.who(s.openWho[n].sort())}>${esc(n)} (${c})</span>`).join(', ')}. Good ones to offer a counselor for this fall or winter.</p>` : ''}
      <p class="small text-body-secondary mb-0">${opt.by === 'both' ? '' : '* Eagle-required. '}Darker means more badges. Age and rank are what the scout was on the day the badge was finished. ${given && had > given ? `This report gives dates for ${given} of the ${had} badges earned, so the real numbers are higher. ` : ''}Only scouts still in the report are included. Hover over or tap a number to see names.</p>`;
    TS.tips(box);
  }

  // The three troop pages: Scouts, Troop stats, Camp stats
  const PAGES = { list: '#t-list', stats: '#t-stats', camp: '#t-camp' };
  function show(p) {
    Object.entries(PAGES).forEach(([k, q]) => { const b = $('#tv-' + k), on = k === p; $(q).hidden = !on; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    if (p === 'camp') render();
    if (p === 'stats') window.EagleTroopStats.render(list);
  }
  Object.keys(PAGES).forEach((k) => $('#tv-' + k).addEventListener('click', () => show(k)));
  [['#camp-by', 'by'], ['#camp-year', 'year'], ['#camp-when', 'when']].forEach(([q, k]) => $(q).addEventListener('change', (e) => { opt[k] = e.target.value; render(); }));
  document.addEventListener('eagle:troop-loaded', (e) => render(e.detail));
  return { stats, render, show };
})();
