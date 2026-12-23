/* Troop mode: read a TroopMaster "Individual Progress Report" PDF in the browser.
   The file never leaves the browser. Emails, phones and counselors are skipped; a BSA ID is only hashed into a key for remembering settings. */
(function () {
  'use strict';
  const E = window.Eagle;
  const $ = (s) => document.querySelector(s);
  const $$ = (q) => [...document.querySelectorAll(q)];
  const DAY = 86400000;
  const DB = 'eagleTroop', STORE = 'kv', KEY = 'troop', YEAR = 365 * DAY;

  let scouts = [];      // parsed scouts, memory only unless "remember" is on
  let view = [];        // filtered + sorted roster
  let page = 0, sortKey = 'name', sortDir = 1;
  let current = -1;     // index into view of the scout being shown

  // ---------- Text extraction ----------
  // The PDF reader is large and only leaders reading a TroopMaster report need it: load it on the first PDF
  function loadPdfLib() {
    if (window.pdfjsLib) return Promise.resolve(true);
    return new Promise((ok) => {
      const s = document.createElement('script'); s.src = 'vendor/pdf.min.js';
      s.onload = () => { if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; ok(!!window.pdfjsLib); };
      s.onerror = () => ok(false);
      document.head.appendChild(s);
    });
  }

  async function readPdf(file, onProgress) {
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, verbosity: 0, disableFontFace: true, useSystemFonts: false }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      // Each text item becomes a line; items on the same row are joined only when they touch.
      let prev = null;
      tc.items.forEach((it) => {
        const s = it.str;
        if (!s.trim()) { prev = null; return; }
        const x = it.transform[4], y = it.transform[5];
        if (prev && Math.abs(prev.y - y) < 1 && x - prev.xEnd < 3) { prev.line.s += s; prev.xEnd = x + it.width; return; }
        const line = { s, page: p };
        lines.push(line);
        prev = { line, y, xEnd: x + it.width };
      });
      onProgress(p, pdf.numPages);
    }
    lines.forEach((l) => { l.s = l.s.replace(/\s+/g, ' ').trim(); });
    return { lines: lines.filter((l) => l.s), pages: pdf.numPages };
  }

  // ---------- Parsing ----------
  const DATE = /^(\d{2})\/(\d{2})\/(\d{2})$/;
  const toDate = (s) => {
    const m = DATE.exec(s); if (!m) return null;
    let y = +m[3]; const cur = new Date().getFullYear() % 100;
    y += y <= cur + 1 ? 2000 : 1900;
    const d = new Date(y, +m[1] - 1, +m[2]); return isNaN(d) ? null : d;
  };
  const LABELS = ['Name:', 'Email:', 'Patrol:', 'Phone:', 'Rank:', 'Date:', 'Date of Birth:', 'Age:', 'Position:', 'Date Joined Unit:', 'BSA ID:'];
  const SKIP = new Set(['Email:', 'Phone:', 'BSA ID:']);
  const RANK_NAMES = { 'scout': 1, 'tenderfoot': 2, 'second class': 3, 'first class': 4, 'star': 5, 'life': 6, 'eagle': 7, 'eagle scout': 7 };
  const norm = (s) => s.toLowerCase().replace(/[*#]/g, '').replace(/\b(in|the|of|and)\b/g, '').replace(/[^a-z]/g, '');
  const BADGE_KEY = {}; // normalized name -> {slot, name}
  E.BADGES.forEach(([slot, names]) => names.forEach((n) => { BADGE_KEY[norm(n)] = { slot, name: n }; }));

  function splitScouts(lines) {
    const blocks = [];
    let cur = null;
    lines.forEach((l, i) => {
      if (/Troop\s+\S+\s+Individual Progress/i.test(l.s)) {
        // A header not followed by "Name:" is a continuation page of the same scout.
        const next = lines.slice(i + 1, i + 3).map((x) => x.s).join(' ');
        if (cur && !/^Name:/i.test(next)) return;
        // The report's print date sits just above the header (MM/DD/YYYY)
        const pd = i > 0 && /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(lines[i - 1].s);
        cur = { page: l.page, lines: [], printed: pd ? new Date(+pd[3], +pd[1] - 1, +pd[2]) : null }; blocks.push(cur); return;
      }
      if (cur && !/^Page \d+$/i.test(l.s)) cur.lines.push(l.s);
    });
    return blocks;
  }

  function parseScout(L) {
    const out = { fields: {}, rankDates: {}, reqDates: {}, lineDates: {}, earned: [], partial: [], dates: [], projectDone: false };
    let i = 0;
    // Header label/value pairs (stop at Next Rank or the summary)
    for (; i < L.length; i++) {
      const s = L[i];
      if (/^Next Rank:/i.test(s) || /^Advancement Summary/i.test(s)) break;
      const lab = LABELS.find((x) => s === x || s.startsWith(x + ' '));
      if (!lab) continue;
      let v = s.slice(lab.length).trim();
      if (!v && i + 1 < L.length && !LABELS.some((x) => L[i + 1].startsWith(x)) && !/^Next Rank:/i.test(L[i + 1])) { v = L[i + 1]; i++; }
      if (lab === 'BSA ID:' && v && !out.idRaw) out.idRaw = v.trim(); // only hashed into a key below, never kept
      if (!SKIP.has(lab) && !(lab in out.fields)) out.fields[lab] = v;
    }
    // Requirements: a line followed by a date line is complete
    let inList = false;
    for (; i < L.length; i++) {
      const s = L[i];
      if (/^Advancement Summary/i.test(s)) break;
      if (/^Next Rank:/i.test(s)) { out.nextRank = s.replace(/^Next Rank:\s*/i, '').replace(/\(.*\)/, '').trim(); continue; }
      if (/^\*\*Eagle required badges must come/i.test(s)) { inList = true; continue; }
      const por = /^Position of Responsibility\s*\((\d+)\s*days? remaining\)/i.exec(s);
      if (por) { out.porDaysLeft = +por[1]; continue; }
      const nextIsDate = i + 1 < L.length && DATE.test(L[i + 1]);
      if (DATE.test(s)) continue;
      if (nextIsDate && !inList) {
        const d = toDate(L[i + 1]);
        out.dates.push(d);
        if (/^Eagle Project$/i.test(s)) out.projectDone = true;
        const k = norm(s);
        out.lineDates[k] = d; // electives too: matched to the earned list later
        if (BADGE_KEY[k]) out.reqDates[k] = d;
      }
    }
    // Advancement summary
    let total = null, badgeText = '';
    for (; i < L.length; i++) {
      const s = L[i];
      if (/^Partial Merit Badges/i.test(s)) break;
      let m = /^(\d+) Merit Badges/i.exec(s);
      if (m) { total = +m[1]; continue; }
      m = /^(\d{2}\/\d{2}\/\d{2})\s+(.+)$/.exec(s);
      if (m && RANK_NAMES[m[2].toLowerCase()]) { out.rankDates[RANK_NAMES[m[2].toLowerCase()]] = toDate(m[1]); continue; }
      if (DATE.test(s) && i + 1 < L.length && RANK_NAMES[L[i + 1].toLowerCase()]) { out.rankDates[RANK_NAMES[L[i + 1].toLowerCase()]] = toDate(s); i++; continue; }
      if (/^Rank Advancements|^Advancement Summary/i.test(s)) continue;
      if (total !== null) badgeText += ' ' + s;
    }
    out.total = total;
    out.earned = total === 0 ? [] : badgeText.split(',').map((x) => x.trim()).filter((x) => x && !DATE.test(x) && !/^Page \d+$/i.test(x));
    // Partial badges
    let p = null;
    for (; i < L.length; i++) {
      let s = L[i];
      if (/\(\d{4}\)$/.test(s) && /^:\s*\d+%$/.test(L[i + 1] || '')) { s += ' ' + L[i + 1]; i++; }
      const m = /^(.+?)\s*\((\d{4})\)\s*:\s*(\d+)%$/.exec(s);
      if (m) { p = { name: m[1], pct: +m[3] }; out.partial.push(p); continue; }
      if (!p) continue;
      if (/^Start Date:/i.test(s)) { const d = toDate(s.replace(/^Start Date:\s*/i, '') || L[i + 1] || ''); if (d) p.start = d; }
      if (/^Last Progress:/i.test(s)) { const d = toDate(s.replace(/^Last Progress:\s*/i, '') || L[i + 1] || ''); if (d) { p.last = d; out.dates.push(d); } }
    }
    return out;
  }

  function estGrade(dob) {
    const t = new Date();
    const sy = t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1; // school year starts in Aug/Sep
    let age = sy - dob.getFullYear();
    if (dob.getMonth() > 8 || (dob.getMonth() === 8 && dob.getDate() > 1)) age--; // age on Sep 1
    const g = age - 5;
    return g >= 1 && g <= 12 ? g : null;
  }

  // Position of responsibility start, estimated. TroopMaster counts the requirement in days (120 for Star,
  // 180 for Life and Eagle) and shows what is left: "Position of Responsibility (60 days remaining)".
  // The full count left means none served yet, so nothing to estimate; otherwise start = print date - days served.
  function porStart(raw, f, rank) {
    if (rank < 4 || rank > 6 || raw.porDaysLeft == null || !(f['Position:'] || '').trim()) return '';
    const need = E.RULES[rank + 1].tenure * 30, served = need - raw.porDaysLeft;
    if (served <= 0 || served >= need) return '';
    const d = new Date(raw.printed || E.today()); d.setDate(d.getDate() - served);
    return E.iso(d);
  }
  function toScout(raw, page) {
    const f = raw.fields;
    const dob = raw.dob || toDate(f['Date of Birth:'] || '');
    const name = (f['Name:'] || '').trim();
    if (!name || !dob) return null;
    const rankName = (f['Rank:'] || '').toLowerCase();
    let rank = RANK_NAMES[rankName] || 0;
    Object.keys(raw.rankDates).forEach((k) => { rank = Math.max(rank, +k); });
    const rd = {};
    Object.entries(raw.rankDates).forEach(([k, d]) => { if (d) rd[k] = E.iso(d); });
    if (rank && !rd[rank] && toDate(f['Date:'] || '')) rd[rank] = E.iso(toDate(f['Date:']));
    // Eagle-required slots from the earned list; extras count as electives
    const eagleMB = {};
    let filled = 0, extraEagle = 0;
    const electives = [];
    const asElective = (n) => { n = String(n).replace(/[*#]+/g, '').replace(/\s+\d{1,2}\/\d{1,2}\/\d{2,4}.*$/, '').trim(); if (n && !electives.includes(n)) electives.push(n); };
    raw.earned.forEach((b) => {
      const hit = BADGE_KEY[norm(b)];
      if (!hit) { asElective(b); return; }
      const d = raw.reqDates[norm(b)], iso = d ? E.iso(d) : '', had = eagleMB[hit.slot];
      if (!had) { eagleMB[hit.slot] = { name: hit.name, date: iso }; filled++; return; }
      // Both badges of a pick-one row (e.g. Environmental Science and Sustainability): one fills the Eagle row,
      // the other is an elective. The Eagle row takes the one completed first (or the one with a date).
      if (iso && (!had.date || iso < had.date)) { asElective(had.name); eagleMB[hit.slot] = { name: hit.name, date: iso }; } else asElective(b);
    });
    const total = raw.total != null ? raw.total : raw.earned.length;
    const joined = toDate(f['Date Joined Unit:'] || '');
    const dates = raw.dates.concat(Object.values(raw.rankDates)).filter(Boolean);
    if (joined) dates.push(joined);
    const last = dates.length ? new Date(Math.max(...dates.map(Number))) : null;
    const state = {
      birthday: E.iso(dob), grade: String(estGrade(dob) || ''), rank, rankDates: rd, eagleMB,
      otherMB: Math.max(0, total - filled - extraEagle), targetEagle: '', lastActivity: last ? E.iso(last) : '', project: raw.projectDone ? 3 : 0,
      electives: electives.sort(),
      porStart: porStart(raw, f, rank),
    };
    // Started Eagle-required badges (partials in the report) go first in the plan: finishing is faster than starting
    const started = [...new Set(raw.partial.map((p) => (BADGE_KEY[norm(p.name)] || {}).slot).filter((l) => l && !eagleMB[l]))];
    if (started.length) state.mbOrder = started.concat(E.CORE.map(([l]) => l).filter((l) => !started.includes(l)));
    const [lastN, firstN] = name.split(',').map((x) => (x || '').trim());
    return {
      idRaw: raw.idRaw || name + '|' + E.iso(dob), page, name, display: firstN ? `${firstN} ${lastN}` : name,
      patrol: f['Patrol:'] || '', position: f['Position:'] || '', age: +f['Age:'] || null,
      grade: estGrade(dob), dob, total, eagleCount: filled,
      last, partial: raw.partial.map((x) => ({ name: x.name, pct: x.pct, start: x.start ? E.iso(x.start) : '', last: x.last ? E.iso(x.last) : '' })),
      // every earned badge the report gives a date for, electives included (for Camp stats)
      dated: Object.fromEntries(raw.earned.map((b) => b.replace(/\s+\d{1,2}\/\d{1,2}\/\d{2,4}.*$/, '')).map((b) => [(BADGE_KEY[norm(b)] || {}).name || b.replace(/[*#]+/g, '').trim(), raw.lineDates[norm(b)]]).filter(([, d]) => d).map(([n, d]) => [n, E.iso(d)])),
      state,
    };
  }

  function analyse(s) {
    const r = E.computeFor(s.state);
    // Badges that count toward Eagle's 21 (13 required + up to 8 others), and electives beyond the 8
    s.toward = Math.min(r.c.towardEagle, 21); s.extra = Math.max(0, r.c.other - 8);
    s.status = r.o ? r.o.status : { key: 'none', label: '–', cls: 'secondary' };
    s.eagleDate = r.o ? r.o.eagle : null;
    s.eagleVel = r.o && r.o.r < 7 && isFinite(r.o.velocity) ? r.o.velocity : null; s.velVsDl = r.o && r.o.vsDl;
    s.turns18 = new Date(s.dob.getFullYear() + 18, s.dob.getMonth(), s.dob.getDate());
    // 18 and over: out of the program, so not "at risk". All requirements done → a board may still be pending.
    if (s.state.rank < 7 && s.turns18 <= E.today()) {
      const ready = s.state.rank >= 6 && s.toward >= 21 && s.eagleCount >= 13;
      s.status = ready ? { key: 'aged', label: 'Aged out – check board', cls: 'secondary' } : { key: 'aged', label: 'Aged out', cls: 'secondary' };
      s.eagleDate = null; s.eagleVel = null;
    }
    s.inactive = s.state.rank >= 7 || s.status.key === 'aged';
    return s;
  }

  // ---------- Storage (IndexedDB, opt-in) ----------
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function idbOp(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, mode); const st = tx.objectStore(STORE);
      const req = fn(st); tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
    });
  }
  const strip = (s) => Object.assign({}, s, { inactive: undefined, status: undefined, eagleDate: undefined, turns18: undefined, eagleVel: undefined });
  async function remember() { await idbOp('readwrite', (st) => st.put({ savedAt: Date.now(), scouts: scouts.map(strip) }, KEY)); }
  function rememberedMsg() { $('#ipr-status').textContent = `${scouts.length} scouts remembered on this device until ${E.fmt(new Date(Date.now() + YEAR))}. Each visit extends it; after a year without use it is erased.`; }
  async function forget() { try { await idbOp('readwrite', (st) => st.delete(KEY)); } catch (e) { /* ignore */ } }
  async function recall() {
    try {
      const rec = await idbOp('readonly', (st) => st.get(KEY));
      if (!rec) return null;
      if (!rec.savedAt || Date.now() - rec.savedAt > YEAR) { await forget(); return null; }
      rec.savedAt = Date.now(); // a visit counts as use: restart the year
      await idbOp('readwrite', (st) => st.put(rec, KEY));
      return rec;
    } catch (e) { return null; }
  }

  // ---------- UI ----------
  const fmt = (d) => (d ? E.fmt(d) : '–');
  const daysAgo = (d) => (d ? Math.floor((E.today() - d) / DAY) : Infinity);
  const COLS = [
    ['name', 'Name'], ['patrol', 'Patrol'], ['age', 'Age'], ['grade', 'Grade*'], ['rank', 'Rank'],
    ['toward', 'Badges toward Eagle'], ['eagleCount', 'Eagle-required'], ['eagleVel', 'Velocity needed'], ['last', 'Last activity'],
    ['eagleDate', 'Earliest Eagle'], ['status', 'Status'],
  ];
  const TIPS = {
    name: 'Name from the report. Click a name to open that scout\'s full dashboard (read-only). Click any column title to sort.',
    patrol: 'Patrol from the report.',
    age: 'Age as printed in the report.',
    grade: 'Estimated school grade from the birthday, using a Sep 1 cutoff. Not in the report, so it may be off by one.',
    rank: 'Current rank and the date it was earned.',
    toward: 'Merit badges that count toward Eagle\'s 21: the Eagle-required ones plus up to 8 others. "+N extra" is electives beyond the 8 (they count for Star and Life, not for Eagle). Hover a number for the total earned.',
    eagleCount: 'Eagle-required badges done, out of the 13 needed. Citizenship in Society, if earned, counts as an elective. An either/or group (like Emergency Prep or Lifesaving) counts once.',
    eagleVel: () => `How much of the time left the work left needs. 0.5 means the work fills half the time left: room for breaks. Over 1.0 means it no longer fits. Measured to the goal age (${E.NORM()}), or to the 18th birthday ("vs 18") once that age is less than 6 months away or past. Lower is better.`,
    last: 'Latest dated entry in the report (rank, badge or requirement). Red if 90+ days ago. Eagle project work has no dates, and the report may be out of date if TroopMaster is not kept current.',
    eagleDate: 'The earliest Eagle date if the scout works with no breaks: badges keep moving and each rank comes as soon as its minimum time allows. The same date as on that scout\'s On Track tab. The line under it is the spare time before the 18th birthday (red under 6 months).',
    status: 'Ahead / On track / Behind the goal age: compared with the goal age. Behind typical pace (or Just getting started, for no rank or Scout): rank is below where a typical scout this age is. At risk: may not finish by 18. No recent activity: no dated entries for 12+ months. Aged out: 18 or older.',
  };
  const tip = (k) => { const t = typeof TIPS[k] === 'function' ? TIPS[k]() : TIPS[k]; return t ? `<button type="button" class="info-tip" data-bs-toggle="tooltip" aria-label="About this column" data-bs-title="${esc(t)}">i</button>` : ''; };
  const sortVal = (s, k) => (k === 'rank' ? s.state.rank : k === 'status' ? ['risk', 'slow', 'behind', 'inactive', 'on', 'ahead', 'done', 'aged', 'none'].indexOf(s.status.key)
    : k === 'spare' ? spareMonths(s) : k === 'last' || k === 'eagleDate' ? (s[k] ? +s[k] : 0) : s[k] == null ? -1 : s[k]);
  // Months between the earliest Eagle date and the 18th birthday: the smaller, the closer to the deadline.
  // Eagles, aged-out and inactive scouts sort last; a scout with no possible date sorts first.
  const spareMonths = (s) => (s.state.rank >= 7 || s.status.key === 'aged' || s.inactive ? 1e6 : !s.eagleDate ? -1e6
    : Math.floor((s.turns18 - s.eagleDate) / (30.44 * 864e5)));

  function setMode(troop) {
    $('#troop-view').hidden = !troop;
    $('#indiv-view').hidden = troop;
    $('#mode-troop').className = 'btn btn-sm ' + (troop ? 'btn-light active' : 'btn-outline-light');
    $('#mode-me').className = 'btn btn-sm ' + (!troop ? 'btn-light active' : 'btn-outline-light');
  }

  function showMe() { $('#troop-banner').hidden = true; current = -1; E.exitView(); setMode(false); }

  function applyFilters() {
    const q = $('#t-search').value.trim().toLowerCase();
    const st = $('#t-status').value, rk = $('#t-rank').value, inact = $('#t-inactive').checked, showAged = $('#t-aged').checked || st === 'aged';
    view = scouts.filter((s) => (!q || s.name.toLowerCase().includes(q) || s.display.toLowerCase().includes(q) || s.patrol.toLowerCase().includes(q))
      && (!st || s.status.key === st) && (rk === '' || String(s.state.rank) === rk) && (!inact || daysAgo(s.last) >= 90) && (showAged || s.status.key !== 'aged'));
    view.sort((a, b) => { if (a.inactive !== b.inactive) return a.inactive ? 1 : -1; const x = sortVal(a, sortKey), y = sortVal(b, sortKey); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    renderRoster();
  }

  function renderRoster() {
    const size = +$('#t-size').value, pages = Math.max(1, Math.ceil(view.length / size));
    page = Math.min(page, pages - 1);
    $$('#t-head [data-bs-toggle="tooltip"]').forEach((el) => bootstrap.Tooltip.getInstance(el)?.dispose());
    $('#t-head').innerHTML = COLS.map(([k, n]) => { const w = n.split(' '), last = w.pop(); return `<th data-k="${k}">${w.length ? esc(w.join(' ')) + ' ' : ''}<span class="text-nowrap">${esc(last)}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}${tip(k)}</span></th>`; }).join('');
    $$('#t-head [data-bs-toggle="tooltip"]').forEach((el) => new bootstrap.Tooltip(el, { trigger: 'hover focus', container: 'body' }));
    $('#t-body').innerHTML = view.slice(page * size, page * size + size).map((s, j) => {
      const idx = page * size + j, stale = daysAgo(s.last) >= 90;
      return `<tr data-i="${idx}" class="${s.inactive ? 'row-inactive' : ''}"><td><a href="#" class="link-primary">${esc(s.name)}</a><div class="t-patrol">${esc(s.patrol)}</div></td><td>${esc(s.patrol)}</td><td>${s.age ?? '–'}</td><td>${s.grade ?? '–'}</td>
        <td>${E.RANKS[s.state.rank]}<div class="text-body-secondary">${s.state.rankDates[s.state.rank] ? fmt(E.parse(s.state.rankDates[s.state.rank])) : ''}</div></td>
        <td title="${s.total} earned">${s.toward}/21${s.extra ? `<div class="small text-success">+${s.extra} extra</div>` : ''}</td><td>${s.eagleCount}/13</td><td>${s.inactive ? '–' : s.eagleVel != null ? E.velTxt(s.eagleVel) + (s.velVsDl ? ' vs 18' : '') : 'past 18'}</td>
        <td class="${stale ? 'text-danger' : ''}">${fmt(s.last)}</td><td>${s.state.rank >= 7 ? 'Earned' : s.inactive ? '–' : fmt(s.eagleDate)}${spareHtml(s)}</td>
        <td><span class="badge text-bg-${s.status.cls}">${s.status.label}</span></td></tr>`;
    }).join('') || `<tr><td colspan="${COLS.length}" class="text-body-secondary">No scouts match.</td></tr>`;
    document.querySelectorAll('#t-body tr[data-i]').forEach((tr) => [...tr.cells].forEach((td, i) => { td.dataset.label = COLS[i][1].replace('*', ''); }));
    $('#t-count').textContent = `${view.length} of ${scouts.length} scouts · click a name for the full dashboard · * grade estimated from the birthday · hover the i next to a column title for what it means`;
    const btn = (p, label, dis, act) => `<li class="page-item ${dis ? 'disabled' : ''} ${act ? 'active' : ''}"><a class="page-link" href="#" data-p="${p}">${label}</a></li>`;
    let h = btn(page - 1, '‹', page === 0);
    for (let p = 0; p < pages; p++) if (pages <= 7 || Math.abs(p - page) <= 2 || p === 0 || p === pages - 1) h += btn(p, p + 1, false, p === page);
    $('#t-pages').innerHTML = h + btn(page + 1, '›', page >= pages - 1);
  }
  const spareHtml = (s) => { const m = spareMonths(s); if (Math.abs(m) >= 1e6) return '';
    return `<div class="small ${m < 6 ? 'text-danger' : 'text-body-secondary'}">${m < 0 ? 'after 18' : m === 0 ? 'right at 18' : m + ' mo before 18'}</div>`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function renderSummary() {
    const by = (f) => scouts.reduce((m, s) => { const k = f(s); m[k] = (m[k] || 0) + 1; return m; }, {});
    const active = scouts.filter((s) => !s.inactive);
    const st = active.filter((s) => s.state.rank < 7 && s.status.key !== 'aged').reduce((m, s) => { m[s.status.label] = (m[s.status.label] || 0) + 1; return m; }, {}), rk = by((s) => E.RANKS[s.state.rank]);
    const stale = active.filter((s) => daysAgo(s.last) >= 90).length;
    const eagles = scouts.filter((s) => s.state.rank >= 7).length, aged = scouts.filter((s) => s.status.key === 'aged').length;
    const soon = scouts.filter((s) => s.state.rank < 7 && s.turns18 > E.today()).sort((a, b) => a.turns18 - b.turns18).slice(0, 5);
    // Coming up: who needs a leader's attention soon.
    const t = E.today(), soon60 = E.addMonths(t, 2);
    const ready = [], ending = [], project = []; let waiting = 0;
    active.forEach((s) => {
      const r = s.state.rank;
      if (r < 4 || r > 6) return;
      const since = E.parse(s.state.rankDates[r]); if (!since) return;
      const need = E.RULES[r + 1], done = E.addMonths(since, need.tenure);
      const badgesOk = (r + 1 === 7 ? s.toward : s.total) >= need.mb && s.eagleCount >= need.emb;
      if (r === 6 && badgesOk) project.push({ s, d: done, note: s.state.project >= 3 ? 'project done: ready for Eagle board' : done <= t ? 'Life time done' : 'Life time done ' + fmt(done) });
      else if (done <= t && badgesOk) ready.push({ s, d: done, note: `for ${E.RANKS[r + 1]}${s.state.porStart ? '' : '; check the position of responsibility'}` });
      else if (done > t && done <= soon60) ending.push({ s, d: done, note: `${E.RANKS[r + 1]} time done ${fmt(done)}${badgesOk ? ', badges in' : ', still needs badges'}` });
      else if (done <= t) waiting++;
    });
    const li = (u) => `<li><a href="#" class="up-open" data-page="${u.s.page}">${esc(u.s.display)}</a> (${E.RANKS[u.s.state.rank]}) — ${u.note}</li>`;
    const group = (title, list) => `<div class="col-md-4"><div class="fw-semibold small">${title} <span class="badge rounded-pill text-bg-light border">${list.length}</span></div>
      <ul class="small mb-0 ps-3">${list.sort((a, b) => a.d - b.d).map(li).join('') || '<li class="text-body-secondary">None</li>'}</ul></div>`;
    const upList = `<div class="row g-2">${group('Ready for conference and board', ready)}${group('Time in rank ends in the next 60 days', ending)}${group('Life with every badge: Eagle project next', project)}</div>` +
      (waiting ? `<div class="small text-body-secondary mt-1">${waiting} more have finished their time in rank but still need merit badges.</div>` : '');
    // Badge demand: how many active scouts working toward Eagle still need each Eagle-required badge
    const working = active.filter((s) => s.state.rank < 7 && s.status.key !== 'aged');
    // Class planner: Star and Life scouts need their Eagle-required badges next, so those count as "soon"
    const demand = E.CORE.map(([l, ns]) => { const need = working.filter((s) => !(s.state.eagleMB || {})[l]); return { name: ns.join(' / '), n: need.length, soon: need.filter((s) => s.state.rank >= 5).length }; })
      .filter((d) => d.n).sort((a, b) => b.soon - a.soon || b.n - a.n);
    const top = demand.length ? demand[0].n && Math.max(...demand.map((d) => d.n)) : 1;
    const demandHtml = `<div class="col-12"><h3 class="h6 mb-1">Merit badge class planner <span class="small fw-normal text-body-secondary">· Eagle-required badges still needed by scouts working toward Eagle. Offer the ones at the top first, and line up counselors.</span></h3>
      <div class="small mb-1"><span class="demand-key soon"></span> Star or Life Scouts: need it soon <span class="demand-key later ms-2"></span> younger scouts: later</div>
      <div class="demand">${demand.map((d) => `<div class="demand-row"><span class="demand-name">${esc(d.name)}</span><span class="demand-bar"><span class="demand-fill soon" data-w="${Math.round(d.soon / top * 100)}"></span><span class="demand-fill later" data-w="${Math.round((d.n - d.soon) / top * 100)}"></span></span><strong>${d.n}${d.soon ? ` <span class="fw-normal text-body-secondary">(${d.soon} soon)</span>` : ''}</strong></div>`).join('') || '<div class="small text-body-secondary">Every scout has them all.</div>'}</div></div>`;
    $('#troop-summary').innerHTML = `
      <div class="d-flex justify-content-end mb-1"><button type="button" class="btn btn-sm btn-outline-primary no-print" id="t-print-summary">Print troop summary</button></div>
      <div class="row g-3">
        <div class="col-md-4"><h3 class="h6">${Object.values(st).reduce((a, b) => a + b, 0)} scouts working toward Eagle, by status</h3>${Object.entries(st).map(([k, v]) => `<span class="sum-chip">${k}: <strong>${v}</strong></span>`).join('')}
          <div class="small mt-1"><span class="text-danger">${stale}</span> of them with nothing new in the report for 90+ days</div>
          <div class="small text-body-secondary">Not counted: ${eagles} Eagle${eagles === 1 ? '' : 's'}, ${aged} aged out (18+)</div></div>
        <div class="col-md-4"><h3 class="h6">By rank</h3>${E.RANKS.filter((r) => rk[r]).map((r) => `<span class="sum-chip">${r}: <strong>${rk[r]}</strong></span>`).join('')}</div>
        ${demandHtml}
        <div class="col-12 coming-up"><h3 class="h6 mb-1">Coming up <span class="small fw-normal text-body-secondary">· active scouts with a dated First Class, Star or Life</span></h3>${upList}</div>
        <div class="col-md-4"><h3 class="h6">Next to turn 18</h3><ul class="small mb-0 ps-3">${soon.map((s) => `<li>${esc(s.display)} — ${fmt(s.turns18)} (${E.RANKS[s.state.rank]})</li>`).join('') || '<li>None</li>'}</ul></div>
      </div>`;
    $('#troop-summary').querySelectorAll('[data-w]').forEach((e) => { e.style.width = e.dataset.w + '%'; });
    $('#t-print-summary').onclick = () => {
      // One page for the committee: the summary only, no names beyond what the summary already shows
      const pr = $('#print-roster');
      // Same look as the scout report: title block with a navy rule, margins on every page, footer with the QR code
      pr.innerHTML = `<table class="tr-frame"><thead><tr><td class="tr-space-top"></td></tr></thead><tbody><tr><td>
        <div class="pp-head tr-head"><img class="pp-logo" src="img/logo.svg" width="44" height="44" alt=""><div class="pp-title"><h1>Troop Summary</h1><div class="pp-tag">Eagle Scout Calculator · A teaching and planning tool for scouts, parents and Scoutmasters</div></div>
          <div class="pp-meta">Printed ${fmt(E.today())}<br>${scouts.length} scouts in the report</div></div>
        <div class="tr-body">${$('#troop-summary').innerHTML}</div>
      </td></tr></tbody><tfoot><tr><td class="tr-space-bottom"></td></tr></tfoot></table>
      <div class="tr-foot"><span><strong>Eagle Scout Calculator · tinyurl.com/EagleScoutCalculator</strong><br>Dates are estimates, not an official advancement record; check Scoutbook. For troop leaders: contains scout names, so share with care.</span>
        <figure class="pp-qrbox"><img class="pp-qr" src="img/qr-eaglescoutcalculator.png" width="64" height="64" alt="QR code for tinyurl.com/EagleScoutCalculator"><figcaption>Scan to open the free calculator. It holds no troop data.</figcaption></figure></div>`;
      pr.querySelectorAll('.no-print, button').forEach((b) => b.remove());
      pr.querySelectorAll('[data-w]').forEach((e) => { e.style.width = e.dataset.w + '%'; }); // copied HTML loses the widths
      if (pr.parentNode !== document.body) document.body.appendChild(pr); // the print rule shows only the page's top level
      document.body.classList.add('print-roster'); document.title = `Eagle Scout Calculator - Troop Summary - ${E.fileDate()}`; // the name the PDF is saved under
      const done = () => { document.body.classList.remove('print-roster'); pr.innerHTML = ''; window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
    };
    const ranks = [...new Set(scouts.map((s) => s.state.rank))].sort((a, b) => a - b);
    $('#t-rank').innerHTML = '<option value="">All ranks</option>' + ranks.map((r) => `<option value="${r}">${E.RANKS[r]}</option>`).join('');
    $('#t-status').innerHTML = '<option value="">All statuses</option>' + [['risk', 'At risk'], ['slow', 'Behind typical pace / Just getting started'], ['inactive', 'No recent activity (12+ months)'], ['behind', 'Behind the goal age, OK for 18'], ['on', 'On track'], ['ahead', 'Ahead'], ['done', 'Eagle earned'], ['aged', 'Aged out (18+)']].map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  }

  // Each scout's key: HMAC-SHA-256 of the BSA ID (or name + birthday) with a random secret made once on this device
  // and kept only here. The ID is never stored, and without this device's secret a key cannot be matched to an ID
  // by trying every possible ID. Settings saved under the older plain-hash key are moved to the new key.
  const SECRET_KEY = 'eagleScoutCalculator.deviceSecret';
  function deviceSecret() {
    let hex = ''; try { hex = localStorage.getItem(SECRET_KEY) || ''; } catch (e) { /* no storage */ }
    if (!/^[0-9a-f]{64}$/.test(hex)) {
      hex = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem(SECRET_KEY, hex); } catch (e) { /* this visit only */ }
    }
    return Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));
  }
  const toHex = (buf) => [...new Uint8Array(buf).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  async function addKeys(list) {
    if (!crypto.subtle) { list.forEach((s) => { delete s.idRaw; }); return list; }
    const hk = await crypto.subtle.importKey('raw', deviceSecret(), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    for (const s of list) {
      const raw = s.idRaw; delete s.idRaw;
      if (s.key || !raw) continue;
      const data = new TextEncoder().encode('eagle-scout-calculator:' + raw);
      s.key = toHex(await crypto.subtle.sign('HMAC', hk, data));
      E.movePrefs(toHex(await crypto.subtle.digest('SHA-256', data)), s.key); // the older key, if any settings sit there
    }
    return list;
  }
  function load(list) {
    E.troopReloaded();
    scouts = list.map(analyse);
    $('#troop-body').hidden = !scouts.length;
    page = 0; renderSummary(); applyFilters();
    document.dispatchEvent(new CustomEvent('eagle:troop-loaded', { detail: scouts }));
  }

  document.addEventListener('eagle:norm', () => { if (scouts.length) { scouts.forEach(analyse); renderSummary(); applyFilters(); } });

  function openScout(i) {
    if (i < 0 || i >= view.length) return;
    current = i;
    const s = view[i];
    // First name only travels with a family link (TroopMaster names are "Last, First Middle")
    const first = ((s.name.split(',')[1] || s.display || '').trim().split(/\s+/)[0]) || '';
    E.viewScout(Object.assign({}, s.state, { key: s.key || '', name: first, lastInitial: s.name.includes(',') ? s.name.trim().charAt(0) : '' }));
    setMode(false);
    $('#mode-me').className = 'btn btn-sm btn-outline-light';
    const partial = s.partial.length ? `<details class="small mt-1"><summary>${s.partial.length} partial merit badge${s.partial.length > 1 ? 's' : ''}</summary><ul class="mb-0">${s.partial.map((p) => `<li>${esc(p.name)} — ${p.pct}%${p.last ? ', last progress ' + fmt(E.parse(p.last)) : ''}</li>`).join('')}</ul></details>` : '';
    $('#troop-banner').hidden = false;
    $('#troop-banner').innerHTML = `<div class="troop-banner"><div class="d-flex flex-wrap align-items-center gap-2">
      <a href="#" id="tb-back" class="small">← Back to troop</a>
      <strong class="ms-2">${esc(s.display)}</strong><span class="small text-body-secondary">${esc(s.patrol)}${s.position ? ' · ' + esc(s.position) : ''} · last activity ${fmt(s.last)} · ${i + 1} of ${view.length}</span>
      <button type="button" class="btn btn-sm btn-outline-primary ms-auto" id="tb-send">Send to family</button><div class="btn-group btn-group-sm"><button class="btn btn-outline-secondary" id="tb-prev" ${i === 0 ? 'disabled' : ''}>‹ Prev</button><button class="btn btn-outline-secondary" id="tb-next" ${i >= view.length - 1 ? 'disabled' : ''}>Next ›</button></div></div>
      <div class="small text-body-secondary">Troop data: changes stay with this scout until the tab is closed (pace, summer break and badge order are remembered on this device); your own scout is untouched. Grade is estimated.</div>${partial}</div>`;
    $('#tb-back').onclick = (e) => { e.preventDefault(); backToTroop(); };
    $('#tb-send').onclick = () => {
      const tab = document.querySelector('[data-bs-target="#tab-data"]'); if (tab) bootstrap.Tab.getOrCreateInstance(tab).show();
      setTimeout(() => { const c = $('#transfer-card'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.remove('flash-card'); void c.offsetWidth; c.classList.add('flash-card'); }, 200);
    };
    $('#tb-prev').onclick = () => openScout(current - 1);
    $('#tb-next').onclick = () => openScout(current + 1);
    window.scrollTo(0, 0);
  }

  function backToTroop() { $('#troop-banner').hidden = true; current = -1; E.exitView(); setMode(true); }

  // ---------- Scoutbook (draft): the Advancement CSV plus the roster CSV ----------
  // Built from the column names people describe (BSA Member ID, First Name, Last Name, Advancement Type, Advancement,
  // Date Completed...). Columns are found by their header, never by position. Emails, phones and addresses are never read;
  // the BSA ID is only hashed into a key, like the TroopMaster import.
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const nonEmpty = rows.filter((r) => r.some((c) => c.trim()));
    if (!nonEmpty.length) return { head: [], rows: [] };
    const head = nonEmpty[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, ' '));
    return { head, rows: nonEmpty.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()]))) };
  }
  const col = (o, ...names) => { for (const n of names) if (o[n]) return o[n]; return ''; };
  const anyDate = (v) => {
    v = String(v || '').trim(); let m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) return new Date(+m[1], m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v))) return new Date(+m[3], m[1] - 1, +m[2]);
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(v))) return toDate(`${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`);
    return null;
  };
  const isAdvancement = (t) => t.head.includes('advancement type') && t.head.includes('advancement');
  const isRoster = (t) => !isAdvancement(t) && ['dob', 'date of birth', 'birthdate', 'birth date'].some((h) => t.head.includes(h));
  // First and last name, from two columns or one ("Last, First" or "First Last")
  const namesOf = (o) => { let f = col(o, 'first name', 'first'), l = col(o, 'last name', 'last'); const n = col(o, 'name', 'scout name', 'member name', 'scout');
    if (!f && !l && n) { if (n.includes(',')) [l, f] = n.split(',').map((x) => x.trim()); else { const w = n.trim().split(/\s+/); l = w.pop(); f = w.join(' '); } } return [f || '', l || '']; };
  const nameKey = (o) => namesOf(o).join('|').toLowerCase();
  const idOf = (o) => col(o, 'bsa member id', 'bsa id', 'memberid', 'member id') || nameKey(o);
  const rankOf = (n) => RANK_NAMES[String(n).toLowerCase().replace(/\s*(rank|scout)$/, '').trim()] || RANK_NAMES[String(n).toLowerCase().trim()] || 0;
  // tables: parsed CSVs. Returns { scouts, result, note } with result one of the RESULTS words.
  function readScoutbook(tables) {
    const adv = tables.find(isAdvancement), roster = tables.find(isRoster);
    if (!adv) return { scouts: [], result: 'not a pdf', note: 'This CSV is not a Scoutbook Advancement export. In Scoutbook Plus, use Reports, then Quick Export, then Advancement.' };
    if (!roster) return { scouts: [], result: 'scoutbook', note: 'This is the Scoutbook Advancement file. Add the roster export too (it has the birthdays): choose both files at once.' };
    const people = {};
    const byName = {};
    roster.rows.forEach((o) => { const id = idOf(o); if (!id || id === '|') return; people[id] = { o, dob: anyDate(col(o, 'dob', 'date of birth', 'birthdate', 'birth date')) }; byName[nameKey(o)] = id; });
    const raws = {};
    adv.rows.forEach((o) => {
      let id = idOf(o); if (!people[id]) id = byName[nameKey(o)]; const p = people[id]; if (!p) return;
      const d = anyDate(col(o, 'date completed', 'datecompleted', 'awarded date', 'date awarded')); if (!d) return;
      const raw = raws[id] || (raws[id] = { fields: {}, rankDates: {}, reqDates: {}, lineDates: {}, earned: [], partial: [], dates: [], projectDone: false, total: null, porDaysLeft: null });
      const type = col(o, 'advancement type').toLowerCase(), name = col(o, 'advancement').replace(/\s*\(v\.?\s*\d+\)\s*$/i, '').trim();
      raw.dates.push(d);
      if (type === 'rank') { const k = rankOf(name); if (k && (!raw.rankDates[k] || d < raw.rankDates[k])) raw.rankDates[k] = d; }
      else if (type === 'merit badge') {
        if (!raw.earned.some((b) => norm(b) === norm(name))) raw.earned.push(name);
        raw.lineDates[norm(name)] = d; if (BADGE_KEY[norm(name)]) raw.reqDates[norm(name)] = d;
      } else if (type === 'rank requirement' && /^eagle/i.test(name) && /\b5\b/.test(col(o, 'requirement', 'advancement'))) raw.projectDone = true;
    });
    const out = []; let missingDob = 0;
    Object.entries(people).forEach(([id, p]) => {
      if (!p.dob) { missingDob++; return; }
      const raw = raws[id] || { fields: {}, rankDates: {}, reqDates: {}, lineDates: {}, earned: [], partial: [], dates: [], projectDone: false, total: null, porDaysLeft: null };
      const o = p.o, [fn, last] = namesOf(o), first = col(o, 'nickname') || fn;
      raw.dob = p.dob; raw.idRaw = /\d/.test(id) ? id : '';
      raw.fields = { 'Name:': last ? `${last}, ${first}` : first, 'Patrol:': col(o, 'patrol name', 'patrol') };
      const sc = toScout(raw, 1); if (sc) out.push(sc);
    });
    const result = !out.length ? 'no scouts read' : missingDob ? 'some scouts not read' : 'ok';
    return { scouts: out, result, note: missingDob ? `${missingDob} scout${missingDob > 1 ? 's have' : ' has'} no birthday in the roster and could not be read.` : '' };
  }
  async function handleCsv(files) {
    const tables = await Promise.all(files.map(async (f) => parseCsv(await f.text())));
    const { scouts: ok, result, note } = readScoutbook(tables);
    load(await addKeys(ok));
    announce(result);
    $('#ipr-progress-wrap').hidden = true;
    $('#ipr-status').innerHTML = (ok.length ? `Read the Scoutbook files (beta): <strong>${ok.length} scouts</strong>. Scoutbook import is in beta: check a few scouts against Scoutbook, and tell us on GitHub if something looks wrong.` : '') +
      (note ? ` <span class="text-danger">${esc(note)}</span>` : '');
    return ok;
  }

  // ---------- Did the report read properly? ----------
  // If TroopMaster changes its report, the owner needs to hear about it. The result is one of these fixed words, never
  // anything from the file. stats.js counts it (anonymous), and a daily GitHub check reads the counts.
  const RESULTS = {
    ok: '',
    'some scouts not read': 'Some scouts could not be read.',
    'badge counts differ': 'Some merit badges may be missing: the badge lists do not match the totals printed in the report.',
    'parts missing': 'Part of the report was not found: the advancement summary. Make the report again with every checkbox ticked.',
    'no scouts read': 'The scouts in this report could not be read. TroopMaster may have changed its report.',
    'not recognized': 'This does not look like a TroopMaster Individual Progress Report.',
    'no text': 'This PDF has no text in it. It may be a scan or a photo: use the PDF downloaded from TroopMaster.',
    'scoutbook': 'This looks like a Scoutbook report, but not the Advancement and roster CSV exports this page reads.',
    'not a pdf': 'This file is not a PDF. Use the Individual Progress Report PDF from TroopMaster.',
    'pdf error': 'This PDF could not be opened. Download it again from TroopMaster, without a password.',
  };
  const MAYBE_CHANGED = ['some scouts not read', 'badge counts differ', 'parts missing', 'no scouts read', 'not recognized'];
  // lines: the report's text; blocks: the scouts found, with .raw (parsed) and .scout (null when it could not be read)
  function importResult(lines, blocks) {
    if (!lines.length) return 'no text';
    if (!blocks.length) return lines.some((l) => /scoutbook/i.test(l.s)) ? 'scoutbook' : 'not recognized';
    const good = blocks.filter((b) => b.scout);
    if (!good.length) return 'no scouts read';
    if (good.length < blocks.length) return 'some scouts not read';
    if (good.filter((b) => b.raw.total == null).length > good.length / 2) return 'parts missing';
    if (good.some((b) => b.raw.total != null && b.raw.total !== b.raw.earned.length)) return 'badge counts differ';
    return 'ok';
  }
  // For a problem report: which of OUR headings were found and how often. Only numbers, so no scout data can get in.
  function layoutText(result, pages, lines, blocks) {
    const n = (re) => lines.filter((l) => re.test(l.s)).length;
    return [`Result: ${result}`, `Pages: ${pages}, lines: ${lines.length}`, `Scouts found: ${blocks.length}, read: ${blocks.filter((b) => b.scout).length}`,
      `Report title: ${n(/Troop\s+\S+\s+Individual Progress/i)}`, ...LABELS.map((x) => `${x} ${n(new RegExp('^' + x, 'i'))}`),
      `Next Rank: ${n(/^Next Rank:/i)}`, `Advancement Summary: ${n(/^Advancement Summary/i)}`, `Merit Badges total: ${n(/^\d+ Merit Badges/i)}`,
      `Partial Merit Badges: ${n(/^Partial Merit Badges/i)}`, `Dates MM/DD/YY: ${n(DATE)}`, `Dates MM/DD/YYYY: ${n(/^\d{1,2}\/\d{1,2}\/\d{4}$/)}`].join('\n');
  }
  function problemHtml(result, layout) {
    if (!MAYBE_CHANGED.includes(result)) return '';
    const url = 'https://github.com/genesis55/eagle/issues/new?' + new URLSearchParams({ title: 'TroopMaster report did not import: ' + result,
      body: `Which TroopMaster are you using (web or desktop), and when did this start?\n\n\n**Please do not attach the report or type any scout's name: this page is public.**\n\nCounts only, no scout data:\n\`\`\`\n${layout}\n\`\`\`` });
    return `<details class="mt-2 import-problem"><summary>Report this problem</summary><p class="mb-1 mt-1">If this is a new Individual Progress Report with every checkbox ticked, TroopMaster may have changed it. <a href="${esc(url)}" target="_blank" rel="noopener">Tell us on GitHub</a> (needs a free account; you can read it before it is sent). It holds only these counts, nothing about your scouts. Never attach the report there: that page is public.</p><pre class="small mb-0">${esc(layout)}</pre></details>`;
  }
  const announce = (result) => document.dispatchEvent(new CustomEvent('eagle:troop-import', { detail: result }));

  async function handleFile(input) {
    const files = [...(input instanceof FileList || Array.isArray(input) ? input : input ? [input] : [])];
    const file = files[0];
    if (!file) return;
    const csv = files.every((f) => /\.csv$/i.test(f.name) || /csv/.test(f.type));
    if (csv) { await forget(); scouts = []; view = []; $('#troop-body').hidden = true; try { const ok = await handleCsv(files); if ($('#troop-remember').checked && ok.length) { await remember(); rememberedMsg(); } } catch (e) { announce('pdf error'); $('#ipr-status').innerHTML = `<span class="text-danger">This file could not be read.</span> (${esc(e.message || e)})`; } return; }
    if (!(await loadPdfLib())) { $('#ipr-status').textContent = 'The PDF reader did not load (check the internet connection).'; return; }
    // Each upload is fresh: drop the previous troop from memory and from this device first.
    await forget(); scouts = []; view = []; $('#troop-body').hidden = true;
    $('#ipr-progress-wrap').hidden = false; $('#ipr-status').textContent = 'Reading…';
    try {
      const head = new TextDecoder('latin1').decode(await file.slice(0, 4096).arrayBuffer());
      if (!head.includes('%PDF')) { // a spreadsheet, a web page...
        const res = /scoutbook/i.test(head + ' ' + file.name) ? 'scoutbook' : 'not a pdf';
        announce(res); $('#ipr-progress-wrap').hidden = true; $('#ipr-status').innerHTML = `<span class="text-danger">${RESULTS[res]}</span>`; return;
      }
      const { lines, pages } = await readPdf(file, (p, n) => { $('#ipr-progress').style.width = Math.round(p / n * 100) + '%'; });
      const blocks = splitScouts(lines);
      const ok = [], bad = [];
      blocks.forEach((b) => { b.raw = Object.assign(parseScout(b.lines), { printed: b.printed }); const s = b.scout = toScout(b.raw, b.page); if (s) ok.push(s); else bad.push(b.page); });
      const result = importResult(lines, blocks), layout = layoutText(result, pages, lines, blocks);
      load(await addKeys(ok));
      announce(result);
      $('#ipr-status').innerHTML = `Read ${pages} pages: <strong>${ok.length} scouts</strong>.` +
        (bad.length ? ` <span class="text-danger">Could not read the scout starting on page${bad.length > 1 ? 's' : ''} ${bad.join(', ')}.</span>` : '') +
        (RESULTS[result] ? ` <span class="text-danger">${RESULTS[result]}</span>` : '') + problemHtml(result, layout);
      if ($('#troop-remember').checked) { await remember(); rememberedMsg(); }
      else if (ok.length) {
        $('#remember-count').textContent = `${ok.length} scout${ok.length > 1 ? 's' : ''}`;
        bootstrap.Modal.getOrCreateInstance($('#remember-modal')).show();
      }
    } catch (e) {
      announce('pdf error');
      $('#ipr-status').innerHTML = `<span class="text-danger">${RESULTS['pdf error']}</span> (${esc(e.message || e)})`;
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    $('#mode-troop').onclick = () => { if (current >= 0) backToTroop(); else setMode(true); };
    $('#mode-me').onclick = showMe;
    $('#ipr-file').onchange = (e) => handleFile(e.target.files);
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => handleFile(e.dataTransfer.files));
    $('#troop-remember').onchange = async (e) => {
      if (e.target.checked && scouts.length) { await remember(); rememberedMsg(); }
      else if (!e.target.checked) { await forget(); if (scouts.length) $('#ipr-status').textContent = `${scouts.length} scouts in memory only: forgotten when this tab closes.`; }
    };
    $('#remember-yes').onclick = async () => {
      $('#troop-remember').checked = true; await remember(); rememberedMsg();
      bootstrap.Modal.getInstance($('#remember-modal'))?.hide();
    };
    $('#remember-no').onclick = () => { $('#ipr-status').append(` Kept in this tab only: erased when you close it. Tick "Remember this troop" below to keep it.`); };
    $('#troop-forget').onclick = async () => {
      await forget(); E.forgetScoutPrefs(); scouts = []; view = []; $('#troop-remember').checked = false; $('#troop-body').hidden = true;
      $('#ipr-status').textContent = 'Troop data cleared from memory and this device.'; $('#ipr-progress-wrap').hidden = true; $('#ipr-file').value = '';
    };
    ['#t-search', '#t-status', '#t-rank', '#t-inactive', '#t-aged', '#t-size'].forEach((s) => $(s).addEventListener('input', () => { page = 0; applyFilters(); }));
    $('#t-deadline').onclick = () => { sortKey = 'spare'; sortDir = 1; page = 0; applyFilters(); };
    $('#t-head').onclick = (e) => { if (e.target.closest('.info-tip')) return; const k = e.target.closest('th')?.dataset.k; if (!k) return; sortDir = sortKey === k ? -sortDir : 1; sortKey = k; applyFilters(); };
    $('#troop-summary').onclick = (e) => {
      const a = e.target.closest('.up-open'); if (!a) return; e.preventDefault();
      let i = view.findIndex((s) => String(s.page) === a.dataset.page);
      if (i < 0) { ['#t-search', '#t-status', '#t-rank'].forEach((q) => { $(q).value = ''; }); $('#t-inactive').checked = false; $('#t-aged').checked = true; applyFilters(); i = view.findIndex((s) => String(s.page) === a.dataset.page); }
      openScout(i);
    };
    $('#t-body').onclick = (e) => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; e.preventDefault(); openScout(+tr.dataset.i); };
    $('#t-pages').onclick = (e) => { const a = e.target.closest('a[data-p]'); if (!a) return; e.preventDefault(); const p = +a.dataset.p; if (p >= 0) { page = p; renderRoster(); } };
    const rec = await recall();
    if (rec) {
      rec.scouts.forEach((s) => { s.state = E.migrate(s.state); s.dob = new Date(s.dob); s.last = s.last ? new Date(s.last) : null; s.eagleCount = E.CORE.filter(([l]) => s.state.eagleMB[l]).length; });
      $('#troop-remember').checked = true; load(rec.scouts);
      $('#ipr-status').textContent = `${rec.scouts.length} scouts remembered on this device until ${E.fmt(new Date(rec.savedAt + YEAR))}. Each visit extends it; after a year without use it is erased.`;
    }
  });

  // Exposed for the local fixture test only.
  window.EagleTroop = { scouts: () => scouts, read: handleFile, addKeys, parseCsv, readScoutbook: (texts) => readScoutbook(texts.map(parseCsv)), results: Object.keys(RESULTS), parseLines: (lines) => splitScouts(lines.map((s) => ({ s, page: 1 }))).map((b) => toScout(Object.assign(parseScout(b.lines), { printed: b.printed }), b.page)) };
})();
