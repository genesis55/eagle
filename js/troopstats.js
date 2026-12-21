/* Troop mode, "Troop stats": the troop at a glance. Names appear only when a number is hovered or tapped.
   Worked out in this browser from the TroopMaster report; nothing is sent anywhere. */
window.EagleTroopStats = (() => {
  'use strict';
  const E = window.Eagle, $ = (q) => document.querySelector(q), BLUE = '#1f5fa0', GREEN = '#198754', GOLD = '#d4a017', GREY = '#8a929a';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const tally = (list) => { const m = {}; list.forEach((k) => { m[k] = (m[k] || 0) + 1; }); return m; };
  const top = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
  const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const charts = {};
  // Names behind a number: a tooltip on hover, keyboard focus or tap (iPad)
  const who = (names) => (names.length ? ` tabindex="0" data-names="${esc(names.join('\n'))}"` : '');
  function tips(box) {
    if (!window.bootstrap) return;
    box.querySelectorAll('[data-names]').forEach((el) => new bootstrap.Tooltip(el, { trigger: 'hover focus', container: 'body', customClass: 'names-tip', title: el.dataset.names, fallbackPlacements: ['bottom', 'right', 'left'] }));
  }
  function clearTips(box) { if (window.bootstrap) box.querySelectorAll('[data-names]').forEach((el) => bootstrap.Tooltip.getInstance(el)?.dispose()); }
  const called = (l) => l.map((s) => s.display || s.name || '').filter(Boolean).sort();
  let list = [];

  function stats(scouts, t = E.today()) {
    const now = scouts.filter((s) => !s.turns18 || s.turns18 > t); // under 18, Eagles included
    const path = now.filter((s) => s.state.rank < 7);
    const ranks = scouts.flatMap((s) => Object.entries(s.state.rankDates || {}).map(([k, v]) => ({ k: +k, d: E.parse(v) })).filter((x) => x.d && x.d <= t));
    const yearAgo = E.addMonths(t, -12), names = (s) => Object.values(s.state.eagleMB || {}).filter(Boolean).map((v) => v.name).concat(s.state.electives || []);
    // Months from one rank to the next: the middle scout, where at least 3 scouts have both dates
    const pace = [2, 3, 4, 5, 6, 7].map((k) => {
      const m = scouts.map((s) => [E.parse((s.state.rankDates || {})[k - 1]), E.parse((s.state.rankDates || {})[k])]).filter(([a, b]) => a && b && b >= a).map(([a, b]) => E.monthsBetween(a, b));
      return { k, n: m.length, months: m.length >= 3 ? median(m) : null, typical: E.RULES[k].typical };
    });
    const eagleAges = scouts.map((s) => { const b = E.parse(s.state.birthday), e = E.parse((s.state.rankDates || {})[7]); return b && e ? E.monthsBetween(b, e) / 12 : null; }).filter(Boolean);
    const older = path.filter((s) => s.state.rank >= 4), slots = E.BADGES.filter(([l]) => E.CORE.some(([c]) => c === l));
    const patrols = {};
    now.forEach((s) => { const p = patrols[s.patrol || 'Unassigned'] = patrols[s.patrol || 'Unassigned'] || { n: 0, age: 0, badges: 0, up: 0, fc: 0 };
      p.n++; p.age += s.age || 0; p.badges += s.total || 0; if (s.state.rank >= 4) p.fc++;
      if (Object.values(s.state.rankDates || {}).some((v) => { const d = E.parse(v); return d && d > yearAgo && d <= t; })) p.up++; });
    return {
      now, path, badges: now.reduce((m, s) => m + (s.total || 0), 0), avgAge: now.length ? now.reduce((m, s) => m + (s.age || 0), 0) / now.length : 0,
      lastYear: ranks.filter((x) => x.d > yearAgo).length, moved: now.filter((s) => Object.values(s.state.rankDates || {}).some((v) => { const d = E.parse(v); return d && d > yearAgo && d <= t; })).length,
      eagles: scouts.filter((s) => s.state.rank >= 7).length, eagleAge: eagleAges.length >= 3 ? median(eagleAges) : null,
      byRank: E.RANKS.map((_, k) => now.filter((s) => s.state.rank === k).length),
      years: Array.from({ length: 6 }, (_, i) => t.getFullYear() - 5 + i).map((y) => ({ y, early: ranks.filter((x) => x.d.getFullYear() === y && x.k <= 4).length, late: ranks.filter((x) => x.d.getFullYear() === y && x.k > 4).length })),
      months: MONTHS.map((_, m) => ranks.filter((x) => x.d.getMonth() === m).length), rankCount: ranks.length,
      pace, popular: top(tally(now.flatMap(names)), 12), variety: new Set(now.flatMap(names)).size,
      need: slots.map(([l, ns]) => [ns.join(' / '), older.filter((s) => !(s.state.eagleMB || {})[l]).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), older: older.length,
      whoRank: E.RANKS.map((_, k) => called(now.filter((s) => s.state.rank === k))),
      whoHas: (n) => called(now.filter((s) => names(s).includes(n))), whoNeeds: (label) => { const [l] = slots.find(([, ns]) => ns.join(' / ') === label); return called(older.filter((s) => !(s.state.eagleMB || {})[l])); },
      whoClose: (n) => path.flatMap((s) => (s.partial || []).filter((p) => p.pct >= 75 && p.pct < 100 && p.name.replace(/[*#]+/g, '').trim() === n).map((p) => `${s.display || s.name} (${p.pct}%)`)).sort(),
      close: top(tally(path.flatMap((s) => (s.partial || []).filter((p) => p.pct >= 75 && p.pct < 100).map((p) => p.name.replace(/[*#]+/g, '').trim()))), 12),
      patrols: Object.entries(patrols).sort((a, b) => (a[0] === 'Unassigned') - (b[0] === 'Unassigned') || (a[0] < b[0] ? -1 : 1)),
    };
  }

  function draw(id, type, labels, sets, o = {}) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
    const el = document.getElementById(id); if (!el || !window.Chart) return;
    const flat = type === 'hbar', val = flat ? 'x' : 'y', cat = flat ? 'y' : 'x';
    charts[id] = new Chart(el, { type: 'bar', data: { labels, datasets: sets.map((d) => ({ maxBarThickness: 24, borderRadius: 4, borderSkipped: 'start', ...d })) }, options: {
      animation: false, maintainAspectRatio: false, indexAxis: cat,
      scales: { [val]: { stacked: !!o.stacked, beginAtZero: true, display: !flat, ticks: { precision: 0 }, grid: { display: !flat } }, [cat]: { stacked: !!o.stacked, grid: { display: false }, ticks: { autoSkip: false } } },
      plugins: { ...(o.names ? { tooltip: { displayColors: false, callbacks: { label: (c) => { const l = o.names[c.dataIndex], out = []; for (let i = 0; i < l.length; i += 3) out.push(l.slice(i, i + 3).join(', ')); return out; } } } } : {}), legend: { display: sets.length > 1, labels: { boxWidth: 12, boxHeight: 12 } }, ...(o.texts ? { barText: { texts: o.texts, plain: true } } : {}) } } });
  }
  const card = (id, title, note, body, wide) => `<div class="${wide ? 'col-12' : 'col-lg-6'}"><div class="card h-100"><div class="card-body"><h3 class="h6 mb-1">${title}</h3><p class="small text-body-secondary mb-2">${note}</p>${body || `<div class="ts-chart" id="${id}-box"><canvas id="${id}" role="img" aria-label="${esc(title)}"></canvas></div>`}</div></div></div>`;
  const tile = (big, small, sub) => `<div class="col-6 col-md-4 col-xl-2"><div class="ts-tile"><div class="ts-big">${big}</div><div class="ts-lab">${small}</div>${sub ? `<div class="ts-sub">${sub}</div>` : ''}</div></div>`;

  function render(scouts) {
    if (scouts) list = scouts;
    const box = $('#ts-body'); if (!box || $('#t-stats').hidden) return; // drawn when the page is opened
    const s = stats(list), max = Math.max(1, ...s.byRank), busiest = s.months.indexOf(Math.max(...s.months));
    clearTips(box);
    if (!s.now.length) { box.innerHTML = '<p>No scouts under 18 in this report.</p>'; return; }
    const paced = s.pace.filter((p) => p.months !== null);
    box.innerHTML = `
      <div class="row g-2 mb-3">
        ${tile(s.now.length, 'scouts under 18', `average age ${s.avgAge.toFixed(1)}`)}
        ${tile(s.badges.toLocaleString('en-US'), 'merit badges earned', `${(s.badges / s.now.length).toFixed(1)} per scout`)}
        ${tile(s.variety, 'different badges', 'out of about 140')}
        ${tile(s.lastYear, 'ranks earned', 'in the last 12 months')}
        ${tile(Math.round(100 * s.moved / s.now.length) + '%', 'moved up a rank', 'in the last 12 months')}
        ${tile(s.eagles, `Eagle Scout${s.eagles === 1 ? '' : 's'} in this report`, s.eagleAge ? `middle age ${s.eagleAge.toFixed(1)}` : '')}
      </div>
      <div class="card mb-3"><div class="card-body"><h3 class="h6 mb-1">The trail to Eagle</h3><p class="small text-body-secondary mb-2">Where the ${s.now.length} scouts under 18 are today. A healthy troop has scouts all along the trail.</p>
        <div class="ts-trail">${s.byRank.map((n, k) => `<div class="ts-step"${who(s.whoRank[k])}><div class="ts-col"><div class="ts-fill v${Math.round(10 * n / max)}"></div></div><div class="ts-n">${n}</div>${E.IMAGES[E.RANKS[k]] ? `<img src="${E.IMAGES[E.RANKS[k]]}" alt="" width="40" height="40">` : '<div class="ts-noimg"></div>'}<div class="ts-name">${E.RANKS[k]}</div></div>`).join('')}</div></div></div>
      <div class="row g-3">
        ${card('ts-years', 'Ranks earned each year', 'Only scouts still in the report are counted, so earlier years look smaller than they were.')}
        ${card('ts-months', 'When ranks are earned', `All years together. The busiest month is <strong>${MONTHS[busiest]}</strong> (${s.months[busiest]} of ${s.rankCount}).`)}
        ${card('ts-pop', 'Favorite merit badges', 'Most earned by today\'s scouts. Gold is Eagle-required.')}
        ${card('ts-need', 'Counselors to line up next', `Eagle-required badges still needed by the ${s1(s.older, 'scout')} at First Class, Star or Life.`, s.need.length ? '' : '<p class="mb-0">None needed right now.</p>')}
        ${card('ts-pace', 'Months between ranks', 'Your troop\'s middle scout next to the calculator\'s planning pace. Not a race: slower often means more campouts and more time to lead.', paced.length ? '' : '<p class="mb-0">Needs at least 3 scouts with both rank dates.</p>')}
        ${card('', 'Almost there', 'Badges a scout has started and is at least 75% through. One counselor evening could finish several.', s.close.length ? `<div>${s.close.map(([n, c]) => `<span class="sum-chip"${who(s.whoClose(n))}>${esc(n)}: <strong>${c}</strong></span>`).join('')}</div>` : '<p class="mb-0">None in this report.</p>')}
        ${card('', 'Patrols', 'A snapshot, not a contest: patrols with younger scouts will have fewer badges.', `<div class="table-responsive"><table class="table table-sm small mb-0 ts-pat"><thead><tr><th>Patrol</th><th>Scouts</th><th>Average age</th><th>First Class or above</th><th>Badges per scout</th><th>Moved up in 12 months</th></tr></thead><tbody>${s.patrols.map(([n, p]) => `<tr><th scope="row">${esc(n)}</th><td>${p.n}</td><td>${(p.age / p.n).toFixed(1)}</td><td>${p.fc}</td><td>${(p.badges / p.n).toFixed(1)}</td><td>${p.up} of ${p.n}</td></tr>`).join('')}</tbody></table></div>`, true)}
      </div>
      <p class="small text-body-secondary mt-3 mb-0">Hover over or tap the trail, a badge bar or an "Almost there" badge to see names. Worked out on this device from the TroopMaster report. Scouts who left the troop are not in the report, so they are not counted.</p>`;
    tips(box);
    const eagle = new Set(E.BADGES.flatMap(([, ns]) => ns)), tall = (id, n) => { const b = document.getElementById(id + '-box'); if (b) b.style.height = Math.max(120, 28 * n + 16) + 'px'; };
    draw('ts-years', 'bar', s.years.map((x) => x.y), [{ label: 'Scout to First Class', data: s.years.map((x) => x.early), backgroundColor: BLUE }, { label: 'Star, Life, Eagle', data: s.years.map((x) => x.late), backgroundColor: GOLD }], { stacked: true });
    draw('ts-months', 'bar', MONTHS, [{ label: 'Ranks earned', data: s.months, backgroundColor: MONTHS.map((_, i) => (i === busiest ? GREEN : BLUE)) }]);
    tall('ts-pop', s.popular.length); draw('ts-pop', 'hbar', s.popular.map(([n]) => n), [{ label: 'Scouts who earned it', data: s.popular.map(([, n]) => n), backgroundColor: s.popular.map(([n]) => (eagle.has(n) ? '#946c00' : BLUE)) }], { texts: s.popular.map(([, n]) => String(n)), names: s.popular.map(([n]) => s.whoHas(n)) });
    if (s.need.length) { tall('ts-need', s.need.length); draw('ts-need', 'hbar', s.need.map(([n]) => n.split(' / ')), [{ label: 'Scouts who need it', data: s.need.map(([, n]) => n), backgroundColor: BLUE }], { texts: s.need.map(([, n]) => String(n)), names: s.need.map(([n]) => s.whoNeeds(n)) }); }
    if (paced.length) draw('ts-pace', 'bar', paced.map((p) => E.RANKS[p.k].split(' ')), [{ label: 'Your troop', data: paced.map((p) => Math.round(p.months * 10) / 10), backgroundColor: BLUE }, { label: 'Planning pace', data: paced.map((p) => p.typical), backgroundColor: GREY }]);
  }
  document.addEventListener('eagle:troop-loaded', (e) => render(e.detail));
  return { stats, render, charts, who, tips, clearTips };
})();
