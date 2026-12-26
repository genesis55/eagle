/* Automated tests for the Eagle Scout Calculator.
   Open test/index.html from a local server (or let GitHub Actions run it). Uses only invented data. */
(async function () {
  'use strict';
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? '' : String(detail ?? '') }); document.getElementById('summary').textContent = `Running… ${results.length} done (last: ${name})`; };
  const frame = document.getElementById('app');
  await new Promise((r) => (frame.contentDocument && frame.contentDocument.readyState === 'complete' ? r() : frame.addEventListener('load', r, { once: true })));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 100 && !(frame.contentWindow.Eagle && frame.contentWindow.EagleTroop); i++) await wait(100);
  const w = frame.contentWindow, E = w.Eagle, T = w.EagleTroop;
  const DAY = 86400000;
  const iso = (d) => d.toISOString().slice(0, 10);
  const daysAgo = (n) => iso(new Date(Date.now() - n * DAY));
  const born = (years) => iso(new Date(Date.now() - years * 365.25 * DAY));
  const all13 = () => Object.fromEntries(E.CORE.map(([l, ns]) => [l, { name: ns[0], date: '' }]));
  const scout = (o) => Object.assign({ birthday: born(14), rank: 0, rankDates: {}, eagleMB: {}, otherMB: '0', project: 0, targetEagle: '' }, o);
  const run = (o) => E.computeFor(scout(o)).o;

  try {
    w.localStorage.clear();

    // ---------- Rules ----------
    check('Eagle needs 13 Eagle-required badges (2026 rules)', E.RULES[7].emb === 13 && E.CORE.length === 13, `${E.RULES[7].emb} / ${E.CORE.length}`);
    check('Citizenship in Society is not in the Eagle-required list', !E.BADGES.some(([, ns]) => ns.includes('Citizenship in Society')));
    const core = Object.fromEntries(E.CORE.map(([l, ns]) => [l, { name: ns[0], date: '' }]));
    let c = E.computeFor(scout({ eagleMB: Object.assign({ d: { name: 'Citizenship in Society' } }, core), otherMB: '7' })).c;
    check('An old save with Citizenship in Society ticked: it becomes the 8th elective, 21 toward Eagle', c.emb === 13 && c.other === 8 && c.towardEagle === 21, JSON.stringify(c));
    c = E.computeFor(scout({ eagleMB: { a: {}, b: {}, c: {}, d: {} }, otherMB: '2' })).c;
    check('Citizenship in Society no longer counts as Eagle-required for Star', c.emb === 3 && c.other === 3, JSON.stringify(c));
    const cl = w.EagleExtras.clean({ birthday: '2012-01-01', rank: 3, eagleMB: { d: { name: 'Citizenship in Society', date: '' } }, otherMB: 2, electives: ['Art', 'Chess'] });
    check('A link or file with Citizenship in Society ticked adds it to the electives', cl && cl.otherMB === 3 && !cl.eagleMB.d && cl.electives.includes('Citizenship in Society'), cl && JSON.stringify(cl));
    check('Default goal age is 16½', E.NORM() === '16½', E.NORM());
    check('Velocity text caps at 5+', E.velTxt(97) === '5+' && E.velTxt(0.456) === '0.46', `${E.velTxt(97)} ${E.velTxt(0.456)}`);

    // ---------- Status and velocity ----------
    let o = run({ birthday: born(16), rank: 7, rankDates: { 7: daysAgo(30) } });
    check('Eagle earned: status done', o.status.key === 'done', o.status.key);

    o = run({ birthday: born(13.6), rank: 0 });
    check('13½ with no rank: Behind typical pace, not Ahead', o.status.key === 'slow', o.status.key);
    check('13½ with no rank: labeled Just getting started, and not Time to grow', o.status.label === 'Just getting started' && !E.growing(o), o.status.label);

    o = run({ birthday: born(11.3), rank: 1, rankDates: { 1: daysAgo(30) } });
    check('New 11-year-old Scout: Ahead or On track', ['ahead', 'on'].includes(o.status.key), o.status.key);
    check('Velocity needed is low with lots of time left', o.velocity < 0.8, o.velocity);

    o = run({ birthday: born(15), rank: 6, rankDates: { 1: daysAgo(1500), 6: daysAgo(250) }, eagleMB: all13(), otherMB: '8', project: 3 });
    check('Life with every badge and project done: Ahead', o.status.key === 'ahead', o.status.key);

    o = run({ birthday: born(16.9), rank: 6, rankDates: { 1: daysAgo(1800), 6: daysAgo(100) }, eagleMB: all13(), otherMB: '8', project: 1 });
    { const g = (y, r, x) => { const st = scout(Object.assign({ birthday: born(y), rank: r }, x)); w.Eagle.viewScout(st); const out = { on: w.Eagle.growing(w.Eagle.current().o), text: ['ontrack', 'report', 'next-steps', 'next-rank-card'].map((id) => (frame.contentDocument.getElementById(id) || {}).textContent || '').join(' '), kpi: frame.contentDocument.getElementById('kpi-vel-name').textContent }; return out; };
      const a = g(12, 1), b = g(15.7, 5), d = g(12, 5, { pace: 'fast' });
      check('Under 15½: skills and fun first, no velocity tile, no "Behind", no start-by year', a.on && a.kpi === 'Time to 18' && /have fun outdoors/.test(a.text) && !/Behind typical|by 20\d\d|Earliest date/.test(a.text), JSON.stringify(a).slice(0, 400));
      check('From 15½, or on the Fastest pace, the dates and velocity show', !b.on && b.kpi === 'Velocity needed' && !d.on, `${b.on} ${b.kpi} ${d.on}`);
check('Help card: Cubmaster advice for a new scout', (g(10.9, 0), /Cubmaster/.test(frame.contentDocument.getElementById('help-roles').textContent)));
      w.Eagle.exitView(); }
    check('Near the average age: velocity measured to 18', o.vsDl === true && isFinite(o.velocity) && o.velocity < 5, `${o.vsDl} ${o.velocity}`);

    o = run({ birthday: born(17.6), rank: 4, rankDates: { 4: daysAgo(30) } });
    check('17½ and First Class: At risk', o.status.key === 'risk', o.status.key);

    o = run({ birthday: born(14), rank: 4, rankDates: { 1: daysAgo(900), 4: daysAgo(500) }, lastActivity: daysAgo(400) });
    check('No dated activity for 400 days: No recent activity', o.status.key === 'inactive', o.status.key);
    o = run({ birthday: born(15), rank: 6, rankDates: { 1: daysAgo(1500), 6: daysAgo(300) }, eagleMB: all13(), otherMB: '8', lastActivity: daysAgo(400) });
    check('Every badge in: no-activity flag not used', o.status.key !== 'inactive', o.status.key);

    const base = run({ birthday: born(14), rank: 6, rankDates: { 6: daysAgo(150) } });
    const later = run({ birthday: born(14), rank: 6 });
    check('Missing Life date assumes earned today (longer path)', later.critical >= base.critical, `${later.critical} vs ${base.critical}`);

    const aged = run({ birthday: born(19), rank: 6, rankDates: { 6: E.iso(new Date(Date.now() - 900 * 864e5)) } });
    check('19 and not Eagle: Aged out', aged.status.key === 'aged', aged.status.key);
    check('18 tomorrow is not aged out yet', run({ birthday: E.iso(new Date(Date.now() - (18 * 365.25 - 1) * 864e5)), rank: 6 }).status.key !== 'aged');
    E.viewScout(scout({ rank: 5, eagleMB: { a: { name: 'First Aid', date: '' } }, otherMB: '6' }));
    const rep = frame.contentDocument.getElementById('report').textContent;
    check('Report Card: 6 electives leaves 2 more (Eagle needs 8)', /Eagle-required \(12\):/.test(rep) && /2 more elective badges/.test(rep), rep.slice(0, 300));
    E.exitView();
    // Citizenship in Society must never be suggested as still needed (only its own optional row may name it)
    E.viewScout(scout({ rank: 4, rankDates: { 4: E.iso(new Date(Date.now() - 200 * 864e5)) }, eagleMB: { a: { name: 'First Aid', date: '' } }, otherMB: '6' }));
    const doc = frame.contentDocument, main = doc.querySelector('main').cloneNode(true);
    main.querySelectorAll('#badge-list li.optional').forEach((e) => e.remove());
    const txt = main.textContent;
    check('Citizenship in Society never listed as still needed', !txt.includes('Citizenship in Society') && /more of these for Star:/.test(txt), (txt.match(/.{0,80}Citizenship in Society.{0,40}/) || [''])[0]);
    E.viewScout(scout({ rank: 6, rankDates: { 6: E.iso(new Date(Date.now() - 300 * 864e5)) }, eagleMB: { a: { name: 'First Aid', date: '' } }, otherMB: '14' }));
    const rung = [...frame.contentDocument.querySelectorAll('#rank-ladder .rung')].pop().textContent;
    const todayTxt = E.fmt ? E.fmt(new Date()) : new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    check('Life with time done but 12 badges left: earliest Eagle is not today', !rung.includes(todayTxt), rung);
    E.exitView();

    // ---------- 18th birthday edge cases (board of review can follow 18) ----------
    const inDays = (n) => iso(new Date(Date.now() + n * DAY));
    const turns18In = (n) => { const d = new Date(Date.now() + n * DAY); d.setFullYear(d.getFullYear() - 18); return iso(d); };
    o = run({ birthday: turns18In(190), rank: 6, rankDates: { 6: daysAgo(0) }, eagleMB: all13(), otherMB: '8', project: 3 });
    check('Requirements done before 18, board after: not late', o && !o.late && o.ready < o.dl && o.eagle >= o.dl, o && `${iso(o.ready)} ${iso(o.eagle)} dl ${iso(o.dl)}`);
    check('Work left vs 18 leaves out the board', o && o.critical - o.work === E.BOARD_DAYS && o.velWork === o.work, o && `${o.work} ${o.critical} ${o.velWork}`);
    o = run({ birthday: turns18In(150), rank: 6, rankDates: { 6: daysAgo(0) }, eagleMB: all13(), otherMB: '8', project: 3 });
    check('Requirements not done before 18: late and At risk', o && o.late && o.status.key === 'risk', o && `${o.late} ${o.status.key}`);

    // ---------- Position of responsibility ----------
    const lifeBase = { birthday: born(15), rank: 6, rankDates: { 6: daysAgo(60) }, eagleMB: all13(), otherMB: '8', project: 3 };
    const noPor = run(lifeBase), latePor = run(Object.assign({}, lifeBase, { porStart: daysAgo(0) }));
    check('Position started after Life pushes the 6 months as Life', latePor.lifeTenureEnd - noPor.lifeTenureEnd > 55 * DAY, `${iso(noPor.lifeTenureEnd)} → ${iso(latePor.lifeTenureEnd)}`);
    const earlyPor = run(Object.assign({}, lifeBase, { porStart: daysAgo(400) }));
    check('Position held since before Life changes nothing', +earlyPor.lifeTenureEnd === +noPor.lifeTenureEnd);

    // ---------- Average age already past: the 18th birthday decides ----------
    o = run({ birthday: born(17.1), rank: 5, rankDates: { 5: daysAgo(10) } });
    check('Near/past the average age: velocity vs 18, never "Behind typical pace"', o && o.vsDl && o.status.key !== 'slow', o && `${o.vsDl} ${o.status.key}`);

    // ---------- Moving a scout to another device ----------
    const X = w.EagleExtras;
    const dirty = X.clean({ birthday: '2011-02-03<script>', grade: '<b>', rank: 42, eagleMB: { a: { name: '<img src=x onerror=alert(1)>' }, b: { name: E.BADGES.find((b) => b[0] === 'b')[1][0], date: '2025-01-01' } }, otherMB: '-3', rankDates: { 9: '2020-01-01', 5: 'x' } });
    check('Shared data is cleaned: only known badges, dates and ranges', dirty.birthday === '' && dirty.grade === '' && dirty.rank === 7 && !dirty.eagleMB.a && dirty.eagleMB.b && dirty.otherMB === 0 && !Object.keys(dirty.rankDates).length, JSON.stringify(dirty));
    const sample = scout({ birthday: born(14), rank: 4, rankDates: { 4: daysAgo(100) }, otherMB: '3', porStart: daysAgo(20) });
    const oldConfirm = w.confirm; w.confirm = () => true;
    // Reads the data inside a #z link (deflate-raw, base64url)
    const unz = async (body) => { const b = body.match(/#z([\w-]+)/)[1]; const u8 = Uint8Array.from(w.atob(b.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      return new w.Response(new w.Blob([u8]).stream().pipeThrough(new w.DecompressionStream('deflate-raw'))).text(); };
    E.replaceState(Object.assign(E.current().state, { rank: 2 }));
    await X.openLink('#d=' + X.toB64(JSON.stringify(sample)));
    w.confirm = oldConfirm;
    check('Old links without encrypted name and birthday are refused', E.current().state.rank === 2 && /link has expired/.test(w.document.body.textContent), E.current().state.rank);
    check('Share link is removed from the address bar', !w.location.hash.includes('d='), w.location.hash);
    E.replaceState(X.clean(sample));
    { // Fastest for a scout under 15½: a warning with a way back to the goal age
      const was = Object.assign({}, E.current().state);
      E.replaceState(Object.assign(E.current().state, { birthday: born(12), rank: 1, rankDates: {}, pace: 'fast' })); await wait(50);
      const D = frame.contentDocument, warn = D.getElementById('pace-young'), opt = D.querySelector('#plan-pace option[value=fast]').textContent;
      check('Fastest under 15½: warning shown and the menu says it is for 15½ and up', !!warn && /15½ and up/.test(opt), `${!!warn} ${opt}`);
      D.getElementById('pace-goal')?.click(); await wait(50);
      check('Use the goal age button switches the pace back', E.current().state.pace === 'goal' && !D.getElementById('pace-young'), E.current().state.pace);
      E.replaceState(Object.assign(E.current().state, { birthday: born(16), pace: 'fast' })); await wait(50);
      check('Fastest at 16: no warning', !D.getElementById('pace-young'));
      E.replaceState(Object.assign(E.current().state, { rank: 0 })); await wait(50);
      check('No rank yet: step 2 says Optional, not Filled in', D.getElementById('step2-status').textContent === 'Optional', D.getElementById('step2-status').textContent);
      E.replaceState(Object.assign(E.current().state, { birthday: '' })); await wait(50);
      const tabHidden = (k) => D.querySelector(`[data-bs-target="#tab-${k}"]`).parentElement.hidden;
      check('No birthday: only Your Data shows; the other tabs are hidden', ['report', 'ontrack', 'graph', 'facts'].every(tabHidden) && !tabHidden('data'));
      E.replaceState(Object.assign(E.current().state, { birthday: born(16) })); await wait(50);
      check('With a birthday the tabs come back', !['report', 'ontrack', 'graph', 'facts'].some(tabHidden));
      E.replaceState(was); await wait(50); }
    { // Simple view: on for a young scout, a click shows everything, and the choice is remembered
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, kpisShown = () => w.getComputedStyle(D.querySelector('.kpis')).display !== 'none';
      w.localStorage.removeItem('eagleScoutCalculator.view');
      E.replaceState(Object.assign(E.current().state, { birthday: born(12), rank: 1, rankDates: {} })); await wait(50);
      const shown = [...D.querySelectorAll('#next-steps > li')].filter((li) => w.getComputedStyle(li).display !== 'none').length;
      check('Simple view for a 12-year-old: 3 next steps, no numbers, other tabs hidden but On Track kept', D.body.classList.contains('simple-view') && shown <= 3 && !kpisShown() && !D.querySelector('[data-bs-target="#tab-ontrack"]').parentElement.hidden && D.querySelector('[data-bs-target="#tab-graph"]').parentElement.hidden && /Your next/.test(D.getElementById('next-title').textContent), `${shown} ${kpisShown()}`);
      D.getElementById('view-toggle').click(); await wait(50);
      check('One click shows the numbers and tabs, and it is remembered', !D.body.classList.contains('simple-view') && kpisShown() && !D.querySelector('[data-bs-target="#tab-graph"]').parentElement.hidden && w.localStorage.getItem('eagleScoutCalculator.view') === 'full');
      w.localStorage.removeItem('eagleScoutCalculator.view');
      E.replaceState(Object.assign(E.current().state, { birthday: born(16) })); await wait(50);
      check('Full view by default from 15½', !D.body.classList.contains('simple-view'));
      w.localStorage.removeItem('eagleScoutCalculator.viewTroop');
      w.Eagle.viewScout(scout({ birthday: born(12), rank: 1 })); await wait(50);
      const fullFirst = !D.body.classList.contains('simple-view');
      D.getElementById('view-toggle').click(); await wait(50);
      const simpleNow = D.body.classList.contains('simple-view');
      w.Eagle.viewScout(scout({ birthday: born(12.5), rank: 2 })); await wait(50);
      check('Troop scouts: full view first, Simple view works, and it stays on for the next scout', fullFirst && simpleNow && D.body.classList.contains('simple-view'), `${fullFirst} ${simpleNow}`);
      w.localStorage.removeItem('eagleScoutCalculator.viewTroop'); w.Eagle.exitView(); await wait(50);
      E.replaceState(was); await wait(50); }
    { // Badges first: spread from today to the Life board of review, the project months kept clear, and a warning naming any overflow
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, X = w.EagleExtras, mbx = (n) => ({ name: n, date: iso(new Date(Date.now() - 300 * DAY)) });
      E.replaceState(Object.assign(E.current().state, { birthday: born(14.8), rank: 5, rankDates: { 5: iso(new Date(Date.now() - 80 * DAY)) }, eagleMB: { l: mbx('Swimming'), a: mbx('First Aid'), m: mbx('Camping'), g: mbx('Cooking'), b: mbx('Citizenship in the Community') }, otherMB: 3, electives: [], parallel: 2, pace: 'goal', targetEagle: '', summer: '', project: 0, mbOrder: null })); await wait(60);
      const sc = X.schedule(), life = +sc.ranks[6], late = sc.badges.filter((m) => +m.end > life + DAY);
      const req = sc.badges.filter((m) => m.name !== 'Elective'), reqLate = req.filter((m) => +m.end > life + DAY).length;
      const atOnce = Math.max(...sc.badges.map((m) => sc.badges.filter((q) => !q.camp && !m.camp && q.start <= m.start && q.end > m.start).length));
      const warn = D.getElementById('badge-overflow');
      check('Badges first: most required badges done by Life, at most 2 at once, overflow listed in a warning', reqLate <= 1 && atOnce <= 2 && late.length === sc.overflow.length && (!late.length || (warn && /electives?/.test(warn.textContent))), `${reqLate} ${atOnce} ${late.length} ${sc.overflow.length} ${!!warn}`);
      E.replaceState(Object.assign(E.current().state, { otherMB: 8, eagleMB: Object.assign({}, E.current().state.eagleMB, { j: mbx('Environmental Science'), i: mbx('Emergency Preparedness'), c: mbx('Citizenship in the Nation'), f: mbx('Communication'), e: mbx('Citizenship in the World') }) })); await wait(60);
      const sc2 = X.schedule();
      check('Few badges left: all done before the Life board of review, no warning', sc2.overflow.length === 0 && !D.getElementById('badge-overflow'), JSON.stringify(sc2.overflow));
      E.replaceState(was); await wait(50); }
    { // Spare time: badges spaced out (not back to back), the 90-day one first, none starting in July or August
      const was = Object.assign({}, E.current().state), X = w.EagleExtras, mbx = (n) => ({ name: n, date: iso(new Date(Date.now() - 300 * DAY)) });
      const all = { l: 'Swimming', a: 'First Aid', b: 'Citizenship in the Community', c: 'Citizenship in the Nation', e: 'Citizenship in the World', f: 'Communication', h: 'Personal Fitness', i: 'Emergency Preparedness', j: 'Environmental Science', n: 'Family Life' };
      E.replaceState(Object.assign(E.current().state, { birthday: born(16), rank: 6, rankDates: { 6: iso(new Date(Date.now() - 190 * DAY)) }, porStart: iso(new Date(Date.now() + 80 * DAY)), eagleMB: Object.fromEntries(Object.entries(all).map(([k, n]) => [k, mbx(n)])), otherMB: 8, electives: [], parallel: 2, pace: 'goal', targetEagle: '', summer: '', project: 2, mbOrder: null })); await wait(60);
      const b = X.schedule().badges, starts = b.map((m) => +m.start).sort((x, y) => x - y);
      const spaced = starts.every((v, i) => !i || v - starts[i - 1] > 20 * DAY) || starts.length < 2;
      const most = Math.max(...b.map((m) => b.filter((q) => q.start <= m.start && q.end > m.start).length));
      const summer = b.filter((m) => !m.camp && (m.start.getMonth() === 6 || m.start.getMonth() === 7)).length;
      check('Spare time: badge starts spaced out, at most 2 at once, the 90-day badge first, none starting in July or August', spaced && most <= 2 && b[0].days >= 90 && !summer, `${spaced} ${most} ${b[0] && b[0].name} ${summer}`);
      E.replaceState(was); await wait(50); }
    { // A month of cushion before 18: only for scouts pushing the limit, or a target date in the last month
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, X = w.EagleExtras, mbx = (n) => ({ name: n, date: iso(new Date(Date.now() - 300 * DAY)) });
      const all = { l: 'Swimming', a: 'First Aid', b: 'Citizenship in the Community', c: 'Citizenship in the Nation', e: 'Citizenship in the World', f: 'Communication', h: 'Personal Fitness', i: 'Emergency Preparedness', j: 'Environmental Science', n: 'Family Life' };
      const set = (age, tg) => E.replaceState(Object.assign(E.current().state, { birthday: born(age), rank: 6, rankDates: { 6: iso(new Date(Date.now() - 190 * DAY)) }, porStart: '', eagleMB: Object.fromEntries(Object.entries(all).map(([k, n]) => [k, mbx(n)])), otherMB: 8, electives: [], parallel: 2, pace: 'goal', targetEagle: tg || '', summer: '', project: 0, mbOrder: null }));
      set(16); await wait(60); const relaxed = !D.getElementById('cushion-note');
      const dl = () => E.current().dl; set(16, ''); await wait(40); const late = iso(new Date(+dl() - 10 * DAY));
      set(16, late); await wait(60); const s2 = X.schedule(), n2 = D.getElementById('cushion-note'), kept = +s2.ready > +dl() - 30 * DAY && !!n2 && /No month of cushion/.test(n2.textContent) && /Consider moving it up/.test(n2.textContent);
      E.replaceState(Object.assign(E.current().state, { birthday: born(17.6), rank: 4, rankDates: { 4: iso(new Date(Date.now() - 30 * DAY)) }, eagleMB: {}, otherMB: 0, targetEagle: '' })); await wait(60);
      const cantMake = !D.getElementById('cushion-note') && !X.events().some((e) => /Aim to be done/.test(e.text));
      check('Cushion: no note for a relaxed scout or one who cannot finish before 18; a target in the last month before 18 is kept, with a warning to move it up', relaxed && kept && cantMake, `${relaxed} ${kept} ${cantMake}`);
      E.replaceState(was); await wait(50); }
    { // Example scout and the Eagle project guide
      const was = Object.assign({}, E.current().state), D = frame.contentDocument;
      D.getElementById('example-btn').click(); await wait(80);
      const ex = E.current().state.name === 'Sam (example)' && E.current().state.rank === 5 && !D.getElementById('example-bar').hidden && (!!w.localStorage.getItem('eagleScoutCalculator.view') || !D.body.classList.contains('simple-view'));
      D.querySelector('[data-bs-target="#tab-ontrack"]').click(); await wait(60);
      const g0 = D.querySelector('.proj-guide');
      E.replaceState(Object.assign(E.current().state, { project: 2 })); await wait(60);
      const g = D.querySelector('.proj-guide'), now = g && g.querySelector('.proj-now strong');
      D.getElementById('example-clear').click(); await wait(80);
      const cleared = !E.current().state.name && !E.current().state.birthday && D.getElementById('example-bar').hidden && !D.getElementById('welcome').hidden;
      check('Example scout loads (Star, 14) with a banner, and clears back to an empty start', ex && cleared, `${ex} ${cleared}`);
      check('Eagle project guide: shown from Star, opened at the stage set ("Plan and carry it out" once approved), done steps ticked', !!g0 && !!g && g.open && now && now.textContent === 'Plan and carry it out' && g.querySelectorAll('.proj-done').length === 2, now && now.textContent);
      E.replaceState(was); await wait(50); }
    { // Near 18: past the birthday, in the last month, just before, and comfortable. Each gets the right notes and no others
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, X = w.EagleExtras, mbx = (n) => ({ name: n, date: iso(new Date(Date.now() - 300 * DAY)) });
      const all = { l: 'Swimming', a: 'First Aid', m: 'Camping', g: 'Cooking', b: 'Citizenship in the Community', c: 'Citizenship in the Nation', e: 'Citizenship in the World', f: 'Communication', h: 'Personal Fitness', i: 'Emergency Preparedness', j: 'Environmental Science', n: 'Family Life', k: 'Personal Management' };
      const life = (bd) => E.replaceState(Object.assign(E.current().state, { birthday: bd, rank: 6, rankDates: { 6: iso(new Date(Date.now() - 60 * DAY)) }, porStart: '', eagleMB: Object.fromEntries(Object.entries(all).map(([k, n]) => [k, mbx(n)])), otherMB: 8, electives: [], parallel: 2, pace: 'goal', targetEagle: '', summer: '', project: 0, mbOrder: null }));
      const bdFor = (dl) => { const d = new Date(dl); d.setFullYear(d.getFullYear() - 18); return iso(d); };
      const look = () => ({ past: !!D.getElementById('past18-note'), cush: !!D.getElementById('cushion-note'), aim: X.events().some((e) => /Aim to be done/.test(e.text)) });
      life(born(17.2)); await wait(60); const ready = +X.schedule().ready; // the fastest finish, which does not depend on the birthday here
      const res = {};
      for (const [k, gap] of [['past', -40], ['lastMonth', 15], ['justBefore', 50], ['comfortable', 400]]) { life(bdFor(ready + gap * DAY)); await wait(60); res[k] = look(); }
      const ok = res.past.past && !res.past.cush && !res.past.aim
        && !res.lastMonth.past && res.lastMonth.cush && res.lastMonth.aim
        && !res.justBefore.past && !res.justBefore.cush && !res.justBefore.aim
        && !res.comfortable.past && !res.comfortable.cush && !res.comfortable.aim;
      check('Near 18: past 18 gets the red note only; the last month gets the cushion note; just before and comfortable get neither', ok, JSON.stringify(res));
      E.replaceState(was); await wait(50); }
    { // The saved PDF's name: the scout's name and today's date, so a new save does not replace the last one
      const was = Object.assign({}, E.current().state), D = frame.contentDocument;
      E.replaceState(Object.assign(E.current().state, { name: 'Sam', birthday: born(14), rank: 3 })); await wait(50);
      w.dispatchEvent(new w.Event('beforeprint')); const t1 = D.title; w.dispatchEvent(new w.Event('afterprint'));
      check('Saved report name: "Eagle Scout Calculator - Sam - " and the date', /^Eagle Scout Calculator - Sam - \d{4}-\d{2}-\d{2}$/.test(t1), t1);
      E.replaceState(was); await wait(50); }
    { // Clearing the example scout opens step 1 and puts the cursor in the birthday field
      const was = Object.assign({}, E.current().state), D = frame.contentDocument;
      D.getElementById('example-btn').click(); await wait(150); D.getElementById('example-clear').click(); await wait(700);
      check('Clear the example: the cursor lands in the birthday field', D.activeElement && D.activeElement.id === 'birthday' && D.getElementById('step1').classList.contains('show'), D.activeElement && D.activeElement.id);
      E.replaceState(was); await wait(50); }
    { // Steady pace: nearly 16, Star, 8 Eagle-required badges left. 16½ would need no breaks, so the plan aims about 6 months before 18,
      // with breaks between badges, never more than 2 at once, all done by the Life board
      const was = Object.assign({}, E.current().state), X = w.EagleExtras, mbx = (n) => ({ name: n, date: iso(new Date(Date.now() - 300 * DAY)) });
      E.replaceState(Object.assign(E.current().state, { birthday: born(15.85), rank: 5, rankDates: { 5: iso(new Date(Date.now() - 150 * DAY)) }, porStart: '', eagleMB: { l: mbx('Swimming'), a: mbx('First Aid'), c: mbx('Citizenship in the Nation'), h: mbx('Personal Fitness'), j: mbx('Environmental Science') }, otherMB: 9, electives: [], parallel: 2, pace: 'goal', targetEagle: '', summer: '', project: 0, mbOrder: null })); await wait(80);
      const p = X.paceInfo(), s = X.schedule(), bs = s.badges;
      const most = Math.max(...bs.map((m) => bs.filter((q) => q.start <= m.start && q.end > m.start).length));
      const gaps = bs.filter((m) => bs.some((q) => q !== m && +q.end < +m.start && +m.start - +q.end >= 20 * DAY)).length;
      const ok = p.steady && most <= 2 && gaps > 0 && bs.every((m) => +m.end <= +s.ranks[6] + DAY) && +s.ranks[7] < +E.current().dl;
      check('Steady pace: 16½ would need no breaks, so the plan spaces the badges (2 at once at most) and aims before 18', ok, `${p.steady} ${most} ${gaps}`);
      E.replaceState(was); await wait(50); }
    { // Missing Star/Life/position dates: the deadline notes end by asking for them; with the dates entered, no request
      const was = Object.assign({}, E.current().state), D = frame.contentDocument;
      E.replaceState(Object.assign(E.current().state, { birthday: born(17.05), rank: 5, rankDates: {}, porStart: '', eagleMB: {}, otherMB: 0, targetEagle: '', pace: 'goal', project: 0, mbOrder: null })); await wait(80);
      const n1 = D.getElementById('past18-note'), a = !!n1 && /Add the Star and position of responsibility dates/.test(n1.textContent);
      const d = iso(new Date(Date.now() - 30 * DAY)); E.replaceState(Object.assign(E.current().state, { rankDates: { 5: d }, porStart: d })); await wait(80);
      const n2 = D.getElementById('past18-note'), b = !!n2 && !/more accurate/.test(n2.textContent);
      check('Missing rank dates: the after-18 note asks for the Star and position dates; once entered it does not', a && b, `${a} ${b}`);
      E.replaceState(was); await wait(50); }
    { // Spanish toggle: labels switch to Spanish and back, stay Spanish after a change, and the choice is remembered
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, tab = () => D.querySelector('[data-bs-target="#tab-data"]').textContent;
      E.replaceState(Object.assign(E.current().state, { birthday: born(16), rank: 5 })); await wait(50);
      D.getElementById('lang-toggle').click(); await wait(80);
      const es1 = tab() === 'Tus datos' && D.getElementById('next-title').textContent === 'Qué hacer ahora' && w.localStorage.getItem('eagleScoutCalculator.lang') === 'es';
      E.replaceState(Object.assign(E.current().state, { rank: 6 })); await wait(80);
      const pill = D.querySelector('#kpi-vel-pill .badge'), es2 = tab() === 'Tus datos' && !!pill && !/^(On track|Ahead|At risk|Behind)/.test(pill.textContent);
      D.getElementById('lang-toggle').click(); await wait(80);
      check('Spanish toggle: tabs, headings and status in Spanish, kept after a change, and back to English', es1 && es2 && tab() === 'Your Data' && D.getElementById('lang-toggle').textContent === 'Español', `${es1} ${es2} ${tab()} ${pill && pill.textContent}`);
      w.localStorage.removeItem('eagleScoutCalculator.lang'); E.replaceState(was); await wait(50); }
    { // With a target date, the monthly plan does not also list the goal age (it is no longer the goal)
      const was = Object.assign({}, E.current().state), D = frame.contentDocument;
      E.replaceState(Object.assign(E.current().state, { birthday: born(15.9), rank: 5, rankDates: { 5: iso(new Date(Date.now() - 200 * DAY)) }, pace: 'goal', targetEagle: '' })); await wait(50);
      const before = /Goal age \(/.test(D.getElementById('plan').textContent);
      E.replaceState(Object.assign(E.current().state, { targetEagle: iso(new Date(Date.now() + 600 * DAY)) })); await wait(50);
      check('Target date set: the plan drops the goal-age line', before && !/Goal age \(/.test(D.getElementById('plan').textContent), String(before));
      E.replaceState(was); await wait(50); }
    // New-style link (#z, compressed) round trip
    E.replaceState(Object.assign(E.current().state, { pace: 'avg' }));
    const zHash = (await X.familyMessage()).body.match(/#z[\w-]+/)[0];
    E.replaceState(Object.assign(E.current().state, { rank: 2, rankDates: {}, porStart: '', pace: 'fast' }));
    w.confirm = () => true;
    await X.openLink(zHash);
    w.confirm = oldConfirm;
    const gz = E.current().state;
    check('The chosen pace travels in the link', gz.pace === 'avg', gz.pace);
    { // The goal age travels too: a link made at 16 opens at 16, and the family can still change it
      E.setGoalAge(16); const gHash = (await X.familyMessage()).body.match(/#z[\w-]+/)[0];
      E.setGoalAge(17.2); w.confirm = () => true; await X.openLink(gHash); w.confirm = oldConfirm;
      check('The goal age travels in the link (16 opens as 16)', E.goalAge() === 16 && !('goalAge' in E.current().state), E.goalAge());
      E.setGoalAge(16.5);
      check('After loading, the goal age can still be changed', E.goalAge() === 16.5); }
    check('Compressed #z link opens the scout', gz.rank === 4 && gz.rankDates[4] === sample.rankDates[4] && gz.porStart === sample.porStart && gz.birthday === sample.birthday, JSON.stringify(gz).slice(0, 160));
    check('Scout name is cleaned to plain text, 40 characters', X.clean({ name: '  <b>Alex</b>\n  Smith ' + 'x'.repeat(60) }).name.length <= 40 && !/[<>\n]/.test(X.clean({ name: '<b>Alex</b>\n' }).name), X.clean({ name: '<b>Alex</b>\n' }).name);
    E.replaceState(Object.assign(E.current().state, { name: 'Alex', lastInitial: 'S' }));
    check('Plain links leave out the last-name initial', !/"lix"|lastInitial/.test(await unz((await w.EagleExtras.familyMessage()).body)), '');
    const famBody = (await w.EagleExtras.familyMessage()).body;
    check('Links have no "=" (iMessage cuts a link at it) and are compressed', /#z[\w-]+$/m.test(famBody) && !/#[^\s]*=/.test(famBody), famBody.slice(-80));
    const lk = await unz(famBody);
    check('Plain links hide the birthday (site-wide passcode)', !lk.includes(E.current().state.birthday) && /"bdx"/.test(lk), lk.slice(0, 120));
    check('Plain links carry the name only encrypted', !lk.includes('Alex') && /"nx"/.test(lk) && /otherMB/.test(lk) && /^Alex – /.test(w.document.title), w.document.title);
    E.replaceState(Object.assign(E.current().state, { name: 'Zed', birthday: '' }));
    w.confirm = () => true; await X.openLink(famBody.match(/#z[\w-]+/)[0]); w.confirm = oldConfirm;
    check('Plain link opens with the name and birthday decrypted', E.current().state.name === 'Alex' && !!E.current().state.birthday, E.current().state.name);
    // Passcode links: unreadable without the code, open with it, refuse a wrong one
    E.replaceState(Object.assign(E.current().state, { otherMB: 5, lastInitial: 'S' }));
    const want = 5;
    const lockedMsg = await X.familyMessage('trail-42');
    const enc = lockedMsg.body.match(/#p([\w-]+)/);
    check('Passcode link is encrypted (#e=, no readable data)', enc && !/birthday|rankDates/.test((() => { try { return w.atob(enc[1].replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return ''; } })()) && /passcode/.test(lockedMsg.body) && !lockedMsg.body.includes('trail-42'), lockedMsg.body.slice(0, 120));
    E.replaceState(Object.assign(E.current().state, { otherMB: 1 }));
    w.confirm = () => true; const oldPrompt = w.prompt; let asks = 0;
    w.prompt = () => (++asks === 1 ? 'wrong-code' : 'trail-42');
    await X.openLink('#p' + enc[1]);
    check('Passcode link opens with the right code after a wrong try', E.current().state.otherMB === want && asks === 2, `${E.current().state.otherMB} asks ${asks}`);
    check('Passcode links keep the first name, last initial and birthday', E.current().state.name === 'Alex' && E.current().state.lastInitial === 'S' && !!E.current().state.birthday, E.current().state.name + ' ' + E.current().state.lastInitial);
    w.prompt = () => null; E.replaceState(Object.assign(E.current().state, { otherMB: 1 }));
    await X.openLink('#p' + enc[1]);
    check('Passcode link without the code loads nothing', E.current().state.otherMB === 1);
    w.prompt = oldPrompt; w.confirm = oldConfirm;
    // Target Eagle date before the birthday is dropped
    check('Target Eagle date before the birthday is dropped', X.clean({ birthday: '2011-05-22', targetEagle: '2009-12-01' }).targetEagle === '' && X.clean({ birthday: '2011-05-22', targetEagle: '2028-06-01' }).targetEagle === '2028-06-01');
    const ev = X.events();
    check('Plan ends with the last day before the 18th birthday', ev && ev[ev.length - 1].kind === 'deadline', ev && ev[ev.length - 1].text);

    // ---------- TroopMaster report parsing (fake report) ----------
    const blob = await fetch('fake-individual-progress-report.pdf').then((r) => r.blob());
    await T.read(new w.File([blob], 'fake.pdf', { type: 'application/pdf' }));
    for (let i = 0; i < 50 && !T.scouts().length; i++) await wait(100);
    const S = T.scouts(), by = (n) => S.find((s) => s.name.startsWith(n));
    check('Fake report: 3 scouts read', S.length === 3, S.length);
    { await wait(100); const sum = frame.contentDocument.getElementById('troop-summary'), rows = sum ? [...sum.querySelectorAll('.demand-row')] : [];
      const soon = rows.map((r) => { const m = r.querySelector('strong').textContent.match(/\((\d+) soon\)/); return m ? +m[1] : 0; }), nums = rows.map((r) => parseInt(r.querySelector('strong').textContent, 10));
      const ordered = rows.every((x, i) => !i || soon[i] < soon[i - 1] || (soon[i] === soon[i - 1] && nums[i] <= nums[i - 1]));
      { const D2 = frame.contentDocument, op = w.print; let printed = false; w.print = () => { printed = true; };
        D2.getElementById('t-print-summary').click(); const pr = D2.getElementById('print-roster'), fill = pr.querySelector('.demand-fill');
        check('Print troop summary: the summary is copied to the top level of the page (where printing shows it), bars keep their widths', printed && pr.parentNode === D2.body && D2.body.classList.contains('print-roster') && !!fill && !!fill.style.width && /Troop Summary/.test(pr.textContent) && /^Eagle Scout Calculator - Troop Summary - \d{4}-\d{2}-\d{2}$/.test(D2.title) && !!pr.querySelector(".tr-foot .pp-qr"), `${printed} ${pr.parentNode && pr.parentNode.nodeName} ${fill && fill.style.width}`);
        w.dispatchEvent(new w.Event('afterprint')); w.print = op; }
      check('Troop summary: class planner, Star and Life needs first, then most-needed, and a print button', rows.length > 0 && ordered && !!sum.querySelector('#t-print-summary') && !!sum.querySelector('.demand-fill.soon'), rows.map((x, i) => nums[i] + '/' + soon[i]).join(',')); }
    const z = by('Testwood'), j = by('Sample'), r = by('Example');
    check('Testwood: Life, 16 badges, 11/13 Eagle-required', z && z.state.rank === 6 && z.total === 16 && z.eagleCount === 11, z && `${z.state.rank} ${z.total} ${z.eagleCount}`);
    check('Testwood: 16/21 toward Eagle, no extra electives', z && z.toward === 16 && z.extra === 0, z && `${z.toward} +${z.extra}`);
    check('Testwood: Citizenship in Society read as an elective, 5 other badges', z && !z.state.eagleMB.d && +z.state.otherMB === 5 && z.state.electives.join() === 'Archery,Chess,Citizenship in Society,Fishing,Geology', z && `${z.state.otherMB} ${z.state.electives}`);
    check('Sample: First Class, 3 badges, 2/13', j && j.state.rank === 4 && j.total === 3 && j.eagleCount === 2, j && `${j.state.rank} ${j.total} ${j.eagleCount}`);
    { // the troop list on an iPad: Status in view without sliding sideways, even with long names and the longest status
      const fd = frame.contentDocument, box = fd.querySelector('.roster').parentElement, old = frame.style.width, keep = S.map((s) => [s.name, s.patrol, s.status, s.velVsDl, s.extra]);
      S.forEach((s) => { s.name = 'Longlastname de la Example, Christopher'; s.patrol = 'TroopGuides'; s.status = { ...s.status, label: 'Behind average age, OK for 18' }; s.velVsDl = true; s.extra = 11; });
      const redraw = () => fd.getElementById('t-size').dispatchEvent(new w.Event('input')), hidden = ['troop-view', 'troop-body'].map((id) => [fd.getElementById(id), fd.getElementById(id).hidden]);
      hidden.forEach(([el]) => { el.hidden = false; }); redraw(); const wide = [];
      const table = fd.querySelector('.roster');
      for (const [px, gap] of [600, 744, 768, 820, 1024, 1180, 1366].flatMap((p) => [[p, ''], [p, '.03em']])) { frame.style.width = px + 'px'; table.style.letterSpacing = gap; // also with wider lettering, as on other systems
        await wait(50); const over = box.scrollWidth - box.clientWidth; if (over > 0 || !box.clientWidth) wide.push(`${px}${gap}: ${over}`); }
      table.style.letterSpacing = '';
      check('Troop list fits tablets with Status showing', !wide.length && /Behind average/.test(fd.getElementById('t-body').textContent), wide.join(', '));
      S.forEach((s, i) => { [s.name, s.patrol, s.status, s.velVsDl, s.extra] = keep[i]; }); frame.style.width = old; hidden.forEach(([el, h]) => { el.hidden = h; }); redraw(); }
    { // A new report: changes to a scout are forgotten, the chosen pace is kept, My Scout is untouched
      const me = JSON.stringify(E.current().state), one = () => T.scouts().find((s) => s.name.startsWith('Sample'));
      for (let i = 0; i < 30 && !one().key; i++) await wait(50);
      E.viewScout({ ...one().state, key: one().key }); const was = String(E.current().state.otherMB); E.setField('otherMB', '9'); E.setField('pace', 'avg'); E.exitView();
      E.viewScout({ ...one().state, key: one().key }); const kept = String(E.current().state.otherMB); E.exitView();
      await T.read(new w.File([blob], 'fake.pdf', { type: 'application/pdf' })); for (let i = 0; i < 50 && T.scouts().length !== 3; i++) await wait(100);
      E.viewScout({ ...one().state, key: one().key }); const now = E.current().state, got = [String(now.otherMB), now.pace]; E.exitView();
      check('New report: changes forgotten, pace kept, My Scout untouched', kept === '9' && got[0] === was && got[1] === 'avg' && JSON.stringify(E.current().state) === me, JSON.stringify([was, kept, got])); }
    { // Camp stats, made-up scouts: camp week July 5 to 9, 2026
      const C = w.EagleCamp, fd = frame.contentDocument, mk = (bd, ranks, dated, partial) => ({ dated, partial, state: { birthday: bd, rankDates: ranks, eagleMB: {} } });
      const L = [mk('2014-07-08', { 1: '2026-02-01', 2: '2026-07-09' }, { Swimming: '2026-07-09', 'First Aid': '2026-07-05' }, [{ name: 'Camping', start: '2026-07-06' }, { name: 'Chess', start: '2026-01-06' }]),
        mk('2013-01-01', { 1: '2025-02-01', 4: '2026-01-01' }, { Swimming: '2026-07-09', Cooking: '2026-08-20' }), mk('2010-01-01', { 5: '2026-01-01' }, { Lifesaving: '2026-07-09', Swimming: '2026-07-08', Communication: '2026-03-01' })];
      const a = C.stats(L, { by: 'age', year: '', when: 'camp' }), r = C.stats(L, { by: 'rank', year: '2026', when: 'camp' }), b = C.stats(L, { by: 'both', year: '', when: 'summer' });
      check('Camp stats: finds the camp week and leaves out other dates', a.items.length === 5 && a.weeks[2026].from.getDate() === 5 && a.weeks[2026].to.getDate() === 9 && a.scouts === 3 && a.order[0] === 'Swimming', a.items.length);
      check('Camp stats: age on the day, birthday during camp included', a.rows.Swimming.n[12] === 1 && a.rows['First Aid'].n[11] === 1 && a.rows.Swimming.n[13] === 1 && a.rows.Swimming.n[16] === 1, JSON.stringify(a.rows));
      check('Camp stats: rank going into that day', r.rows.Swimming.n[1] === 1 && r.rows.Swimming.n[4] === 1 && r.rows.Lifesaving.n[5] === 1, JSON.stringify(r.rows));
      check('Camp stats: age and rank together, all summer', b.items.length === 6 && b.rows[13].n[4] === 2 && b.rows[12].n[1] === 1, JSON.stringify(b.rows));
      check('Camp stats: badges started at camp and still open', a.open.Camping === 1 && !a.open.Chess, JSON.stringify(a.open));
      C.render(L); C.show('camp'); const tb = fd.querySelector('.camp-tbl');
      check('Camp stats page shows the table', tb && tb.tBodies[0].rows.length === 3 && fd.getElementById('t-list').hidden && /5 badges/.test(fd.getElementById('camp-body').textContent));
      check('Camp stats cells are shaded, darkest readable', w.getComputedStyle(tb.querySelector('td.p5')).backgroundColor === 'rgb(31, 95, 160)' && w.getComputedStyle(tb.querySelector('td.p5')).color === 'rgb(255, 255, 255)' && !tb.querySelector('[style]'));
      L.forEach((s, i) => { s.display = ['Ann Fake', 'Bo Fake', 'Cy <b>Fake'][i]; }); C.render(L); const cb = fd.getElementById('camp-body'), cell = fd.querySelector('.camp-tbl tbody .tot');
      check('Camp stats: names on the number, not in the text', cell.dataset.names === 'Ann Fake (2026)\nBo Fake (2026)\nCy <b>Fake (2026)' && /Ann Fake/.test(cb.querySelector('.open-mb').dataset.names) && !/Fake/.test(cb.textContent), cell.dataset.names);
      const tipOn = w.bootstrap.Tooltip.getInstance(cell); tipOn.show(); await wait(250); const shown = fd.querySelector('.names-tip');
      check('Names show in the tooltip as plain text', shown && /Bo Fake/.test(shown.textContent) && !shown.querySelector('b'), shown && shown.textContent); C.render(L); await wait(250);
      check('The tooltip goes away when the page changes', !fd.querySelector('.names-tip'));
      C.show('list'); C.render(S);
      { // Troop stats, made-up scouts
        const TS = w.EagleTroopStats, tm = (age, rank, rd, mb, el, partial, patrol) => ({ age, patrol, total: mb.length + el.length, partial, turns18: age >= 18 ? new Date(2020, 0, 1) : new Date(2040, 0, 1), state: { rank, rankDates: rd, birthday: born(age), electives: el, eagleMB: Object.fromEntries(mb.map((n) => [E.BADGES.find((x) => x[1].includes(n))[0], { name: n }])) } });
        const M = [tm(12, 2, { 1: '2025-01-01', 2: '2025-05-01' }, ['Swimming'], ['Archery'], [{ name: 'Cooking*', pct: 80 }], 'Hawks'), tm(13, 2, { 1: '2025-01-01', 2: '2025-07-01' }, [], ['Archery'], [{ name: 'Chess', pct: 10 }], 'Hawks'),
          tm(15, 4, { 1: '2024-01-01', 2: '2024-09-01', 4: '2026-06-01' }, ['Swimming'], [], [], ''), tm(18, 7, { 7: '2026-01-01' }, [], [], [], 'Hawks')];
        const q = TS.stats(M, new Date(2026, 11, 21));
        check('Troop stats: counts, badges and ranks', q.now.length === 3 && q.badges === 4 && q.lastYear === 2 && q.moved === 1 && q.eagles === 1 && q.byRank[2] === 2 && q.variety === 2, JSON.stringify([q.now.length, q.badges, q.lastYear, q.moved, q.eagles]));
        check('Troop stats: middle months between ranks, and none from too few scouts', Math.round(q.pace[0].months) === 6 && q.pace[1].months === null, JSON.stringify(q.pace));
        check('Troop stats: badges needed, almost done, patrols', q.need.length === 12 && !q.need.some(([n]) => /Swimming/.test(n)) && q.close.join() === 'Cooking,1' && q.patrols.map((p) => p[0]).join() === 'Hawks,Unassigned', JSON.stringify([q.need.length, q.close]));
        const tb2 = fd.getElementById('troop-body'), tv = fd.getElementById('troop-view'), was = [tb2.hidden, tv.hidden]; tb2.hidden = tv.hidden = false;
        fd.getElementById('tv-stats').click(); const bad = fd.getElementById('ts-body');
        check('Troop stats page draws its graphs, without names', Object.keys(TS.charts).length >= 4 && fd.querySelectorAll('.ts-step').length === 8 && !S.some((s) => bad.textContent.includes(s.display) || bad.textContent.includes(s.name)) && !/NaN|undefined/.test(bad.textContent) && S.some((s) => [...bad.querySelectorAll('.ts-step')].some((x) => (x.dataset.names || '').includes(s.display))), Object.keys(TS.charts).join());
        fd.getElementById('tv-list').click(); [tb2.hidden, tv.hidden] = was; }
      const el = T.parseLines(['12/18/2026', 'Troop 99 Individual Progress', 'Name:', 'Test, Lee', 'Rank:', 'Star', 'Date:', '02/01/25', 'Date of Birth:', '11/02/11', 'Next Rank: Life', 'Requirements Complete:', 'Swimming*', '07/05/24', 'Kayaking', '07/05/24', 'Advancement Summary', '2 Merit Badges (*Eagle Required)', 'Swimming*, Kayaking 12/18/2026'])[0];
      check('Elective badge dates are read too', el && el.dated.Kayaking === '2024-07-05' && el.dated.Swimming === '2024-07-05', JSON.stringify(el && el.dated));
      check('Report dates reach the camp stats', S.some((s) => Object.keys(s.dated || {}).length > 1), JSON.stringify(S.map((s) => Object.keys(s.dated || {}).length))); }
    const pl = (pos, left) => w.EagleTroop.parseLines(['12/18/2026', 'Troop 99 Individual Progress', 'Name:', 'Test, Pat', 'Rank:', 'First Class', 'Date:', '02/01/25', 'Date of Birth:', '11/02/12', 'Position:', pos, 'Next Rank: Eagle', 'Requirements Remaining:'].concat(left == null ? [] : [`Position of Responsibility (${left} days remaining)`], ['Advancement Summary', '0 Merit Badges (*Eagle Required)']))[0];
    let ps = pl('Scribe', 60);
    check('Position start estimated from days remaining (60 of 120 served: Oct 19, 2026)', ps && ps.state.porStart === '2026-10-19', ps && ps.state.porStart);
    ps = pl('', 60);
    check('No position listed: start left blank', ps && ps.state.porStart === '', ps && ps.state.porStart);
    ps = pl('Scribe', 120);
    check('Full 120 days remaining (none served): start left blank', ps && ps.state.porStart === '', ps && ps.state.porStart);
    const both = w.EagleTroop.parseLines(['12/18/2026', 'Troop 99 Individual Progress', 'Name:', 'Test, Lee', 'Rank:', 'Star', 'Date:', '02/01/25', 'Date of Birth:', '11/02/11', 'Next Rank: Life', 'Requirements Complete:', 'Sustainability*', '05/02/24', 'Advancement Summary', '3 Merit Badges (*Eagle Required)', 'Environmental Science*, Sustainability*, Art'])[0];
    check('Both Environmental Science and Sustainability: the dated one fills the Eagle row, the other is an elective', both && both.state.eagleMB.j && both.state.eagleMB.j.name === 'Sustainability' && both.state.electives.join() === 'Art,Environmental Science' && +both.state.otherMB === 2, both && JSON.stringify([both.state.eagleMB.j, both.state.electives, both.state.otherMB]));
    check('Example: No Rank, no badges', r && r.state.rank === 0 && r.total === 0, r && `${r.state.rank} ${r.total}`);
    check('Report: no emails, phones or BSA IDs kept', !/@|BSA ID|Phone/i.test(JSON.stringify(S)));
    const rows = frame.contentDocument.querySelectorAll('#t-body tr');
    check('Roster shows the 3 scouts', rows.length === 3, rows.length);
    check('Coming up panel is drawn', !!frame.contentDocument.querySelector('.coming-up'));
    { const D = frame.contentDocument; D.getElementById('t-deadline').click(); await wait(50);
      const sp = [...D.querySelectorAll('#t-body tr[data-i]')].map((tr) => { const t = tr.cells[9].textContent; const m = /(\d+) mo before 18/.exec(t); return /after 18/.test(t) ? -1 : m ? +m[1] : /right at 18/.test(t) ? 0 : 1e6; });
      check('Closest to the Eagle deadline first: rows sort by spare months, smallest first', sp.length === 3 && sp.every((v, i) => !i || sp[i - 1] <= v), sp.join());
      D.querySelector('#t-head th[data-k="name"]').click(); await wait(50); }
    // Family link from the troop view: first name only
    const firstRow = frame.contentDocument.querySelector('#t-body tr[data-i]');
    const fullName = firstRow.querySelector('a').textContent;            // "Last, First"
    const [lastN, firstN] = fullName.split(',').map((x) => x.trim());
    firstRow.click(); await wait(300);
    const fam = await w.EagleExtras.familyMessage(), viewName = E.current().state.name;
    check('Troop: first name in the view, no name in the link or message', viewName === firstN.split(/\s+/)[0] && !fam.body.includes(firstN) && !fam.body.includes(lastN) && !fam.subject.includes(lastN) && !(await unz(fam.body)).includes(lastN), `${viewName} | ${fam.subject}`);
    check('Troop view shows Email it and Text it, with the parent reminder', !frame.contentDocument.getElementById('email-link').hidden && /parent or guardian/.test(frame.contentDocument.getElementById('transfer-note').textContent));
    frame.contentDocument.getElementById('tb-back').click(); await wait(200);


    { // Scoutbook (draft): Advancement + roster CSVs, made-up scouts
      const T = w.EagleTroop, adv = await fetch('fake-scoutbook-advancement.csv').then((r) => r.text()), ros = await fetch('fake-scoutbook-roster.csv').then((r) => r.text());
      const only = T.readScoutbook([adv]);
      check('Scoutbook: the Advancement file alone asks for the roster too', only.result === 'scoutbook' && !only.scouts.length && /roster/.test(only.note), only.result);
      const sb = T.readScoutbook([ros, adv]), q = sb.scouts.find((x) => x.name === 'Zebra, Quill'), rb = sb.scouts.find((x) => x.name === 'Yarrow, Rob');
      check('Scoutbook: 2 scouts read; the one with no birthday is reported', sb.scouts.length === 2 && sb.result === 'some scouts not read' && /1 scout has no birthday/.test(sb.note), `${sb.scouts.length} ${sb.result}`);
      check('Scoutbook: Star rank and its date, 4 Eagle-required and 2 electives', q && q.state.rank === 5 && q.state.rankDates[5] === '2025-03-15' && q.eagleCount === 4 && q.state.electives.join() === 'Archery,Chess' && q.total === 6, q && JSON.stringify([q.state.rank, q.state.rankDates[5], q.eagleCount, q.state.electives, q.total]));
      check('Scoutbook: birthday, patrol, nickname, and last activity from a requirement', q && q.state.birthday === '2011-07-15' && q.patrol === 'Fox' && rb && rb.display === 'Rob Yarrow' && q.state.lastActivity === '2025-10-01', q && `${q.state.birthday} ${q.patrol} ${rb && rb.display} ${q.state.lastActivity}`);
      check('Scoutbook: both pick-one badges: the first fills the Eagle row, the other is an elective', rb && rb.state.eagleMB.j && rb.state.eagleMB.j.name === 'Environmental Science' && rb.state.electives.join() === 'Sustainability', rb && JSON.stringify(rb.state.eagleMB));
      check('Scoutbook: no emails or phones kept, and the BSA ID only goes to the hashed key', !/@|555-/.test(JSON.stringify(sb.scouts)) && !/900000/.test(JSON.stringify(sb.scouts.map(({ idRaw, ...x }) => x))));
      const other = T.readScoutbook(['"Name","Birth Date","Patrol"\n"Zebra, Quill","07/15/2011","Fox"', adv]), oq = other.scouts[0];
      check('Other software: a roster with one Name column and no BSA ID still matches the Scoutbook advancement file', other.scouts.length === 1 && oq.state.rank === 5 && oq.state.birthday === '2011-07-15', other.scouts.length + ' ' + (oq && oq.state.rank));
      const big = T.readScoutbook([await fetch('fake-scoutbook-troop-roster.csv').then((r) => r.text()), await fetch('fake-scoutbook-troop-advancement.csv').then((r) => r.text())]);
      const eagles = big.scouts.filter((x) => x.state.rank === 7), bad = big.scouts.filter((x) => x.state.rank === 7 && x.total < 21);
      check('Scoutbook: a made-up 50-scout troop all reads, ranks from new to Eagle', big.result === 'ok' && big.scouts.length === 50 && eagles.length >= 1 && !bad.length && big.scouts.some((x) => !x.state.rank), `${big.result} ${big.scouts.length} ${eagles.length} ${bad.length}`);
      check('Scoutbook: a CSV that is not Scoutbook is not recognized', T.readScoutbook(['a,b\n1,2']).result === 'not a pdf');
    }
    { // Scout keys: keyed with this device's secret, not a plain hash; old settings move to the new key
      const T = w.EagleTroop, hex = (b) => [...new Uint8Array(b).slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join('');
      const plain = hex(await w.crypto.subtle.digest('SHA-256', new w.TextEncoder().encode('eagle-scout-calculator:123456789')));
      const P = 'eagleScoutCalculator.scoutPrefs', before = w.localStorage.getItem(P);
      w.localStorage.setItem(P, JSON.stringify({ [plain]: { t: Date.now(), pace: 'avg' } }));
      const [k1] = await T.addKeys([{ idRaw: '123456789' }]), [k2] = await T.addKeys([{ idRaw: '123456789' }]);
      const moved = JSON.parse(w.localStorage.getItem(P));
      check('Scout key: uses the device secret (not the plain hash), stays the same, and never keeps the ID', k1.key && k1.key !== plain && k1.key === k2.key && !('idRaw' in k1) && /^[0-9a-f]{64}$/.test(w.localStorage.getItem('eagleScoutCalculator.deviceSecret')), `${k1.key} ${plain}`);
      check('Scout key: settings saved under the old key move to the new one', moved[k1.key] && moved[k1.key].pace === 'avg' && !moved[plain]);
      if (before === null) w.localStorage.removeItem(P); else w.localStorage.setItem(P, before);
    }
    { // Life tips and next steps follow the Eagle project stage
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, got = {};
      for (const p of [0, 2, 3]) { E.replaceState(Object.assign(E.current().state, { birthday: born(16.5), rank: 6, rankDates: { 6: iso(new Date(Date.now() - 60 * DAY)) }, project: p })); await wait(50);
        got[p] = D.getElementById('rank-tips').textContent + ' | ' + D.getElementById('next-steps').textContent; }
      check('Project stage: tips and next steps follow it', /Start the Eagle project proposal/.test(got[0]) && !/Start the Eagle project proposal/.test(got[2]) && /Carry out the approved project/.test(got[2]) && /Eagle project report/.test(got[3]), JSON.stringify(got).slice(0, 300));
      E.replaceState(was); await wait(50); }
    { // The footer's "last checked" date matches the requirements data
      const j = JSON.parse(await (await fetch('../data/eagle-requirements.json')).text()).checked;
      const shown = frame.contentDocument.getElementById('rules-checked').textContent;
      check('Footer: rules last-checked date matches data/eagle-requirements.json', E.fmt(E.parse(j)) === shown, `${j} vs ${shown}`); }
    { // Many scout types: no message may contradict the scout's own data
      const was = Object.assign({}, E.current().state), D = frame.contentDocument, bad = [];
      const txt = () => ['next-steps', 'rank-tips', 'plan', 'report', 'ontrack'].map((id) => (D.getElementById(id) || {}).textContent || '').join(' | ');
      for (const age of [12, 14, 15.8, 16.8, 17.5]) for (const rank of [0, 2, 4, 5, 6]) for (const project of (rank >= 5 ? [0, 1, 2, 3, 4] : [0])) for (const allB of (rank >= 5 ? [false, true] : [false])) {
        E.replaceState(Object.assign(E.current().state, { birthday: born(age), rank, rankDates: rank ? { [rank]: iso(new Date(Date.now() - 120 * DAY)) } : {}, project, eagleMB: allB ? all13() : {}, otherMB: allB ? 8 : 0, electives: [], targetEagle: '', pace: 'goal' }));
        await wait(20);
        const t = txt(), who = `age ${age} rank ${rank} project ${project}${allB ? ' all badges' : ''}`;
        const rule = (bad1, why) => { if (bad1.test(t)) bad.push(`${who}: ${why}`); };
        rule(/undefined|NaN|\[object/, 'broken text');
        if (project >= 1) rule(/Choose an Eagle project idea|choose the idea|start looking for an idea/i, 'idea already chosen');
        if (project >= 2) rule(/Start the Eagle project proposal|Get the Eagle project proposal approved|write the proposal/i, 'proposal already approved');
        if (project >= 3) rule(/carry it out|Carry out the approved project/i, 'project already done');
        if (project >= 4) rule(/write the project report|Write the project report/i, 'report already signed');
        if (allB) rule(/Start Personal Management|Earn \d+ more elective/i, 'badges already done');
        for (let k = 1; k <= rank; k++) rule(new RegExp(`${E.RANKS[k]}: Scoutmaster conference`), `${E.RANKS[k]} already held`);
        if (age < 15 && E.current().o && E.current().o.status.key === 'behind') bad.push(`${who}: under 15 told behind the goal age`);
      }
      check('Scout types: no message contradicts the data (' + bad.length + ' found)', !bad.length, bad.slice(0, 6).join(' ; '));
      E.replaceState(was); await wait(50); }
    // ---------- Imports that fail are noticed ----------
    { const got = [], st = () => frame.contentDocument.getElementById('ipr-status'), D = frame.contentDocument; D.addEventListener('eagle:troop-import', (e) => got.push(e.detail));
      const real = w.pdfjsLib, header = ['12/18/2026', 'Troop 99 Individual Progress'];
      const one = (o) => header.concat([o.name || 'Name:', 'Zebra, Quill', 'Rank:', 'Star', 'Date:', '02/01/25', o.dob || 'Date of Birth:', '11/02/11', 'Next Rank: Life', ...(o.sum || ['Advancement Summary', '2 Merit Badges', 'Archery, Chess'])]);
      const load = async (lines) => { // a made-up PDF holding just this text
        w.pdfjsLib = { getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items: lines.map((s, i) => ({ str: s, width: 10, transform: [1, 0, 0, 1, 0, 900 - i * 10] })) }) }) }) }) };
        try { await T.read(new w.File(['%PDF-1.4'], 'x.pdf')); } finally { w.pdfjsLib = real; }
        return got[got.length - 1] + (st().querySelector('.import-problem') ? '+report' : ''); };
      const r = [await load(one({})), await load(one({ dob: 'Birth Date:' })), await load(one({}).concat(one({ dob: 'Birth Date:' }))), await load(one({ sum: ['Advancement Summary', '5 Merit Badges', 'Archery, Chess'] })), await load(one({ sum: [] })), await load(['Troop 99 Scout Progress', 'Name:', 'Zebra, Quill'])];
      const leak = /Zebra|Quill|11\/02\/11/.test(st().innerHTML);
      const r2 = [await load(['Scoutbook Plus', 'Something']), await load([])];
      await T.read(new w.File(['a,b'], 'x.csv')); r2.push(got[got.length - 1]); await T.read(new w.File(['%PDF-1.4 broken'], 'x.pdf')); r2.push(got[got.length - 1]);
      check('A changed TroopMaster report is noticed', r.join() === 'ok,no scouts read+report,some scouts not read+report,badge counts differ+report,parts missing+report,not recognized+report', r.join());
      check('Other files get their own message', r2.join() === 'scoutbook,no text,not a pdf,pdf error', r2.join());
      check('The problem report holds no scout data', !leak);
      await T.read(new w.File([blob], 'fake.pdf', { type: 'application/pdf' }));
      check('The fake TroopMaster report still imports with nothing missing', got[got.length - 1] === 'ok', got[got.length - 1]);
      const tool = await (await fetch('../tools/check-imports.mjs')).text();
      check('The daily check knows every import result', T.results.every((k) => tool.includes(`'${k}':`)), T.results.filter((k) => !tool.includes(`'${k}':`)).join()); }

    // ---------- One set of dates on every screen ----------
    { const X2 = w.EagleExtras, fd = frame.contentDocument, bad = [], ym = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const cases = [];
      [10.9, 11.4, 12.5, 14, 15.6, 16.5, 17.3].forEach((age, i) => [0, 1, 3, 4, 5, 6].forEach((rank, j) => ['goal', 'avg', 'fast'].forEach((pace, q) => {
        if ((i + j + q) % 2) return;
        cases.push({ birthday: born(age), rank, pace, rankDates: rank && j % 2 ? { [rank]: daysAgo(40 + 60 * i) } : {}, otherMB: String((i * j) % 9), eagleMB: Object.fromEntries(E.CORE.slice(0, rank * 2 - (i % 3)).map(([l, ns]) => [l, { name: ns[0], date: '' }])), summer: ['', 'jul', 'julaug'][(i + q) % 3], project: rank === 6 ? i % 4 : 0 });
      })));
      [...fd.querySelectorAll('button')].find((b) => b.textContent.trim() === 'My Scout').click(); await wait(200);
      E.viewScout(scout(cases[0])); [...fd.querySelectorAll('[data-bs-toggle="pill"]')].find((b) => /Path Graph/.test(b.textContent)).click(); await wait(600); // the graphs draw only while shown
      for (const cs of cases) {
        E.viewScout(scout(cs)); await wait(0); const cur = E.current(), id = JSON.stringify([cs.birthday, cs.rank, cs.pace, cs.summer]); if (cur.o.status.key === 'aged') continue;
        const s = X2.schedule(), say = (m) => bad.push(m + ' ' + id), ks = Object.keys(s.ranks).map(Number);
        // rules: in order, time in rank, never before the fastest path, 6 and 11 badges in time
        ks.forEach((k) => { const p = s.ranks[k - 1] || (k - 1 === cs.rank && E.parse(cur.state.rankDates[k - 1])); if (p && s.ranks[k] < E.addMonths(p, E.RULES[k].tenure)) say(`rank ${k} too soon after ${k - 1}`); });
        if (+s.goal < +cur.o.eagle - DAY) say('goal before the fastest possible');
        if (!cs.summer && cs.pace === 'fast' && !(cur.o.late) && Math.abs(s.goal - cur.o.eagle) > 3 * DAY) say(`fast plan is not the fastest date ${ym(s.goal)} ${ym(cur.o.eagle)}`);
        [[5, 6], [6, 11]].forEach(([k, n]) => { if (s.ranks[k] && cur.c.total + s.badges.filter((b) => +b.end <= +s.ranks[k] + 2 * DAY).length < n) say(`fewer than ${n} badges by rank ${k}`); });
        s.badges.forEach((b) => { if ((b.end - b.start) / DAY < b.days * 0.95) say(`${b.name} squeezed to ${Math.round((b.end - b.start) / DAY)} of ${b.days} days`); });
        // screens: rank row in Rank Facts, both graphs, the plan and calendar, the printout, the goal
        const facts = [...fd.querySelectorAll('#facts-table tr')].map((x) => x.textContent), rungs = [...fd.querySelectorAll('#rank-ladder .rung')].map((x) => x.textContent);
        const has = (txt, d) => txt.includes(E.fmt(d)) || txt.includes('around ' + ym(d));
        w.dispatchEvent(new w.Event('beforeprint')); // draws the charts and the printout
        const line = w.Chart.getChart(fd.getElementById('rankChart')).data.datasets.find((x) => /plan/.test(x.label)).data, ev = X2.events();
        const mbl = (w.Chart.getChart(fd.getElementById('mbChart')).data.datasets.find((x) => /plan/.test(x.label)) || { data: [] }).data;
        const paper = [...fd.querySelectorAll('#print-plan .pp-cols tr')].map((x) => x.textContent);
        ks.forEach((k) => { const d = s.ranks[k], nm = E.RANKS[k];
          if (!has(facts[k - 1], d)) say(`Rank Facts ${nm}`); if (!has(rungs[k - 1], d)) say(`ladder ${nm}`);
          if (+(line.find((p) => p.y === k) || {}).x !== +d) say(`graph ${nm}`);
          const e = ev.find((q) => q.text.startsWith(k === 7 ? 'Eagle board' : nm + ':')); if (!e || +e.d !== +d) say(`plan ${nm}`);
          if (!has(paper[k - 1] || '', d)) say(`print ${nm}: ${paper[k - 1]}`); });
        if (mbl.length && +mbl[mbl.length - 1].x !== +s.goal) say('badge graph end');
        w.Chart.getChart(fd.getElementById('mbChart')).data.datasets.forEach((d) => { if (d.data.some((p, i) => i && (p.y < d.data[i - 1].y || p.x < d.data[i - 1].x))) say(`${d.label} goes down or back`); });
        if (+X2.paceInfo().goal !== +s.goal) say('goal');
        // the same scout sent to another device gets the same dates
        const there = X2.clean(JSON.parse(JSON.stringify(cur.state))); E.viewScout(there); const s2 = X2.schedule();
        if (ks.some((k) => +s2.ranks[k] !== +s.ranks[k])) say('different after a link');
      }
      { // Badges with no date follow the rank dates, and none are made up after Eagle
        const at = (d) => +new Date(d + 'T23:59'), mbs = (date) => Object.fromEntries(E.CORE.map(([l, ns]) => [l, { name: ns[0], date }]));
        const show = (o) => { E.viewScout(scout(o)); w.dispatchEvent(new w.Event('beforeprint')); };
        const by = (i, d) => Math.max(0, ...w.Chart.getChart(fd.getElementById('mbChart')).data.datasets[i].data.filter((q) => q.x <= at(d)).map((q) => q.y));
        const rd = { 1: daysAgo(2300), 2: daysAgo(2200), 3: daysAgo(1900), 4: daysAgo(1650), 5: daysAgo(1400), 6: daysAgo(1100), 7: daysAgo(600) }, eagle = { birthday: born(17.9), rank: 7, rankDates: rd, otherMB: '16' };
        show({ ...eagle, eagleMB: mbs('') });
        check('Badge chart, Eagle with no badge dates: at least 6/4 by Star, 11/7 by Life, all 29/13 by Eagle', by(0, rd[5]) >= 6 && by(1, rd[5]) >= 4 && by(0, rd[6]) >= 11 && by(1, rd[6]) >= 7 && by(0, rd[7]) === 29 && by(1, rd[7]) === 13 && by(0, daysAgo(0)) === 29, [5, 6, 7].map((k) => by(0, rd[k]) + '/' + by(1, rd[k])).join());
        const some = mbs(daysAgo(700)), l0 = E.CORE[0][0]; some[l0] = { name: some[l0].name, date: daysAgo(300) }; show({ ...eagle, eagleMB: some });
        check('Badge chart: a badge with a date stays on it, even after Eagle', by(1, rd[7]) === 12 && by(1, daysAgo(299)) === 13, `${by(1, rd[7])} ${by(1, daysAgo(299))}`);
        show({ birthday: born(14.5), rank: 5, rankDates: { 5: daysAgo(200) }, eagleMB: Object.fromEntries(Object.entries(mbs('')).slice(0, 6)), otherMB: '3' });
        check('Badge chart, Star with 9 undated badges: 6 with 4 Eagle-required by Star, 9 by today', by(0, daysAgo(200)) === 6 && by(1, daysAgo(200)) === 4 && by(0, daysAgo(0)) === 9, `${by(0, daysAgo(200))} ${by(1, daysAgo(200))} ${by(0, daysAgo(0))}`); }
      { // 26 badges but only 11 Eagle-required: the plan adds the two that are missing, on both lines
        const some = Object.fromEntries(E.CORE.slice(0, 11).map(([l, ns]) => [l, { name: ns[0], date: '' }]));
        E.viewScout(scout({ birthday: born(16), rank: 6, rankDates: { 6: daysAgo(200) }, eagleMB: some, otherMB: '15' })); w.dispatchEvent(new w.Event('beforeprint'));
        const end = (re) => { const d = w.Chart.getChart(fd.getElementById('mbChart')).data.datasets.find((x) => re.test(x.label)); return d && d.data[d.data.length - 1].y; };
        check('Plan with extra electives goes up to 28 badges and 13 Eagle-required', end(/^Your plan/) === 28 && end(/Eagle-required \(plan/) === 13, `${end(/^Your plan/)} ${end(/Eagle-required \(plan/)}`); }
      { const all = Object.fromEntries(E.CORE.map(([l, ns]) => [l, { name: ns[0], date: '' }])), mb = () => w.Chart.getChart(fd.getElementById('mbChart')), left = () => fd.getElementById('mb-left').textContent;
        E.viewScout(scout({ birthday: born(17), rank: 6, rankDates: { 6: daysAgo(400) }, porStart: daysAgo(390), eagleMB: all, otherMB: '11', project: 0 }));
        const p = w.Chart.getChart(fd.getElementById('progressChart')), txt = p.options.plugins.barText.texts;
        check('Badges done: the graph says so, and says what is left', /Congratulations.*merit badges/.test(mb().options.plugins.title.text) && /the Eagle project;/.test(left()) && !/6 months/.test(left()) && !mb().data.datasets.some((x) => /plan/.test(x.label)), left());
        check('Progress bars say done or not in words', txt[2] === '✓ 21 of 21' && txt[4] === '✓ Done' && txt[5] === 'Not started', [...txt].join());
        E.viewScout(scout({ birthday: born(17), rank: 6, eagleMB: all, otherMB: '7' })); check('20 of 21 badges is not called done', !mb().options.plugins.title.display); }
      E.exitView();
      check(`One set of dates: ${cases.length} scouts agree on every screen and follow the rules`, cases.length > 50 && !bad.length, `${bad.length}: ${bad.slice(0, 12).join(' | ')}`); }

    // ---------- Requirements page ----------
    { const doc = new DOMParser().parseFromString(await (await fetch('../requirements.html')).text(), 'text/html');
      const want = E.BADGES.flatMap(([, ns]) => ns).concat(E.RANKS.slice(1)).map((n) => n.toLowerCase().replace(/[^a-z]+/g, '-'));
      const miss = want.filter((id) => !doc.getElementById(id) || !doc.querySelector(`[id="${id}"] .rq-table tbody tr`));
      check('Every rank and Eagle-required badge has its requirements on the site', want.length === 24 && !miss.length, `${want.length} ${miss}`); }

    { const cmp = (y) => { E.viewScout(scout({ birthday: born(y), rank: 4 })); return frame.contentDocument.getElementById('ot-compare').hidden; };
      const got = [cmp(12), cmp(16.5)]; E.exitView();
      check('Younger scouts are not compared with the average Eagle age', got[0] === true && got[1] === false, got.join()); }
    // ---------- Badges depend on counselors ----------
    { const d = frame.contentDocument, X2 = w.EagleExtras, no = [];
      [[12, 1, 0], [13, 5, 3], [15, 4, 2], [16.5, 4, 1], [17, 6, 4]].forEach(([y, rank, other]) => { E.viewScout(scout({ birthday: born(y), rank, otherMB: String(other) }));
        const steps = d.getElementById('next-steps').textContent, plan = X2.planNote() + X2.planHtml();
        if (!/counselor/i.test(steps)) no.push(`steps ${y}`); if (!/counselor/.test(plan) || !/Sign up and start/.test(plan)) no.push(`plan ${y}`); });
      E.exitView();
      const data = await (await fetch('../data/eagle-requirements.json')).json();
      check('Steps and plan say badges wait on counselors, at every stage', !no.length, no.join());
      check('Every badge in the data says how to find a counselor', data.counselors.whatToDo.length > 3 && data.meritBadges.every((b) => b.findingACounselor)); }

    { // One goal age, 16½: past it the plan is the fastest path; 17.2 is only the national fact, and a button sets it
      const say = (y, rank, mb) => { E.viewScout(scout({ birthday: born(y), rank, rankDates: { [rank]: daysAgo(400) }, eagleMB: Object.fromEntries(E.CORE.slice(0, mb).map(([l, ns]) => [l, { name: ns[0], date: '' }])), otherMB: '8' })); const p = w.EagleExtras.paceInfo(); return p.warn || ''; };
      const lateMsg = say(16.9, 5, 9), young = (say(13, 2, 0), w.EagleExtras.paceInfo().label);
      frame.contentDocument.getElementById('nat-age').click(); await wait(50); const natLabel = (say(13, 2, 0), w.EagleExtras.paceInfo().label), nat = E.NORM();
      const av = frame.contentDocument.getElementById('avg-age'); av.value = '16.5'; av.dispatchEvent(new w.Event('change')); E.exitView();
      check('Past the goal age: fastest path, with the national 17.2 as a fact', /The goal age, 16½, can no longer be met, so this plan is the fastest path\..*Nationally, scouts earn Eagle at about 17\.2/.test(lateMsg), lateMsg);
      check('Young scouts aim for 16½; the button sets the goal age to 17.2', /^the goal age, 16½/.test(young) && nat === '17.2' && /^the goal age, 17\.2/.test(natLabel) && E.NORM() === '16½', [young, natLabel, nat].join(' | ')); }

    { // The 6 months as Life always come with the position
      E.viewScout(scout({ birthday: born(16.9), rank: 5, rankDates: { 5: daysAgo(400) }, eagleMB: {}, otherMB: '8' })); await wait(50);
      const tx = frame.contentDocument.getElementById('indiv-view').textContent, bare = tx.match(/Eagle needs 6 months as Life(?! with a position of responsibility).{0,40}/g); E.exitView();
      check('Eagle needs 6 months as Life with a position of responsibility', /Eagle needs 6 months as Life with a position of responsibility: reach Life by/.test(tx) && !bare && /The time as Star is done \(assuming a position is held/.test(tx), bare); }

    { // Ready for the next rank only when the position is covered too
      const st = (por, rank = 5) => { E.viewScout(scout({ birthday: born(16.9), rank, rankDates: { [rank]: daysAgo(400) }, porStart: por, eagleMB: Object.fromEntries(E.CORE.slice(0, 9).map(([l, ns]) => [l, { name: ns[0], date: '' }])), otherMB: '8' })); return frame.contentDocument.getElementById('next-steps').textContent; };
      const nn = frame.contentDocument.getElementById('next-note'), no = st(''), noteNo = nn.textContent, ok = st(daysAgo(390)), noteOk = nn.hidden, late = st(daysAgo(60)), star = st('', 4); E.exitView();
      check('Life: with no position date, says one is assumed', /Ready for Life:.*Life needs those 6 months with a position of responsibility\.\*/.test(no) && /^\* Assumes you have a position/.test(noteNo) && noteOk && !/Position of responsibility:/.test(no), no);
      check('Life: ready with 6 months as Star and in a position', /Ready for Life: 6 months as Star with a position of responsibility are done/.test(ok), ok);
      check('Life: not ready when the position started late', !/[Rr]eady for Life/.test(late) && /Life needs 6 months as Star with a position of responsibility; done on/.test(late), late);
      { const life = (por) => { E.viewScout(scout({ birthday: born(15.8), rank: 5, rankDates: { 5: daysAgo(90) }, porStart: por, eagleMB: {}, otherMB: '3' })); return +w.EagleExtras.schedule().ranks[6]; };
        const assumed = life(''), since = life(daysAgo(90)), elected = E.computeFor(scout({ birthday: born(15.8), rank: 5, rankDates: { 5: daysAgo(90) }, porStart: daysAgo(5), eagleMB: {}, otherMB: '3' })).o.lifeDate, held = E.computeFor(scout({ birthday: born(15.8), rank: 5, rankDates: { 5: daysAgo(90) }, porStart: '', eagleMB: {}, otherMB: '3' })).o.lifeDate; E.exitView();
        check('Empty position date means one is held; elected later moves Life later', assumed === since && elected - held > 60 * DAY, `${assumed - since} ${(elected - held) / DAY}`); }
      check('Star: the same rule, 4 months', /Ready for Star:.*4 months with a position/.test(star), star); }

    { // Printed goal line: past 16½ it says fastest path, younger scouts keep the cushion
      const line = (age) => { E.viewScout(scout({ birthday: born(age), rank: 5, rankDates: { 5: daysAgo(400) }, eagleMB: {}, otherMB: '3' })); const h = E.printHtml(); E.exitView(); return (h.match(/Plan goal:[^·]*/) || [''])[0]; };
      const old = line(16.9), young = line(13);
      check('Printed goal line: fastest path past 16½, cushion when younger', /fastest path/.test(old) && !/16½/.test(old) && /goal age, 16½/.test(young), old + ' | ' + young); }

    { // Birthday: under 10 is not kept
      const bi = frame.contentDocument.getElementById('birthday'), was = E.current().state.birthday;
      bi.value = daysAgo(365 * 8); bi.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(50);
      const kept = E.current().state.birthday, msg = frame.contentDocument.getElementById('age-text').textContent;
      bi.value = was; bi.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(50);
      check('Birthday under 10 is not kept', kept === '' && /starts at age 11/.test(msg) && E.current().state.birthday === was, kept + ' ' + msg); }

    { // Senior year milestone from the grade
      const at = (grade, age) => { E.viewScout(scout({ birthday: born(age), grade, rank: 2, rankDates: {}, eagleMB: {}, otherMB: '0' })); const tx = frame.contentDocument.getElementById('indiv-view').textContent; E.exitView(); return tx; };
      const young = at('7', 12.8), none = at('', 12.8), senior = at('12', 17.3);
      check('Senior year: shown from the grade, before or during', /Eagle before senior year: the plan finishes .* before senior year starts/.test(young) && !/[Ss]enior year/.test(none) && !/Eagle before senior year/.test(senior), young.match(/Senior year.{0,120}/)); }

    { // Quick target buttons from the grade: none without a grade, none for a year already started
      const d = frame.contentDocument, q = () => [...d.querySelectorAll('#target-quick button')].map((b) => b.textContent);
      E.viewScout(scout({ birthday: born(13.3), grade: '8', rank: 2, rankDates: {}, eagleMB: {}, otherMB: '0' })); await wait(50); const eighth = q();
      d.querySelector('#target-quick button:last-child').click(); await wait(50); const set = E.current().state.targetEagle;
      const both = q().length; const tgEl = d.getElementById('targetEagle'); tgEl.value = '2029-03-15'; tgEl.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(50); const typed = q().length;
      d.getElementById('target-clear').click(); await wait(50); const cleared = q().length, emptied = E.current().state.targetEagle === '';
      E.viewScout(scout({ birthday: born(13.3), grade: '8', summer: 'julaug', rank: 2, rankDates: {}, eagleMB: {}, otherMB: '0' })); await wait(50); const oct = d.querySelector('#target-quick button').dataset.date.endsWith('-09-30');
      E.viewScout(scout({ birthday: born(16.3), grade: '11', rank: 6, rankDates: { 6: daysAgo(200) }, project: 2, eagleMB: Object.fromEntries(E.CORE.map(([l, ns]) => [l, { name: ns[0], date: '' }])), otherMB: '8' })); await wait(50); const junior = q();
      E.viewScout(scout({ birthday: born(17.05), grade: '11', rank: 1, rankDates: {}, eagleMB: {}, otherMB: '0' })); await wait(50); const tooLate = q();
      E.viewScout(scout({ birthday: born(13.3), grade: '', rank: 2, rankDates: {}, eagleMB: {}, otherMB: '0' })); await wait(50); const none = q(); E.exitView();
      check('Target buttons: junior and senior year from the grade', eighth.length === 2 && /^Complete before junior year/.test(eighth[0]) && /-08-31$/.test(set) && oct && junior.length === 1 && /senior/.test(junior[0]) && !none.length && !tooLate.length && both === 2 && typed === 0 && cleared === 2 && emptied, JSON.stringify([eighth, set, junior, none, tooLate])); }

    // ---------- Summer camp ----------
    { const X2 = w.EagleExtras, data = await (await fetch('../data/eagle-requirements.json')).json(), camp = (m, r, dl) => E.campStep(r, dl || new Date(2032, 0, 1), new Date(2027, m, 10)).replace(/<[^>]+>/g, '');
      check('Summer camp badges in the app match the data', data.summerCamp.goodAtCamp.join() === E.CAMP_BADGES.join());
      E.viewScout(scout({ birthday: born(12), rank: 1, eagleMB: {}, otherMB: '0' }));
      const a = [11, 2, 6, 9, 4].map((m) => camp(m, 1));
      check('Summer camp advice follows the season', /2028.*check sign-up now/.test(a[0]) && /2027.*check sign-up now/.test(a[1]) && /2027.*not signed up yet/.test(a[4]) && /fun/.test(a[2]) && /2028.*finish any badge/.test(a[3]), a.join(' | '));
      check('New scouts: first-year program, Swimming and First Aid', /first-year program.*Swimming is a good first badge there.*Also good: First Aid/.test(a[1]) && /Summer camp/.test(frame.contentDocument.getElementById('next-steps').textContent), a[1]);
      const swimSlot = E.BADGES.find((b) => b[1].includes('Swimming'))[0];
      E.viewScout(scout({ birthday: born(12), rank: 1, eagleMB: { [swimSlot]: { name: 'Cycling', date: '' } } }));
      E.viewScout(scout({ birthday: born(15), rank: 4, eagleMB: {} })); check('Swimming at camp is suggested to newer scouts only', !/Swimming/.test(camp(2, 4)), camp(2, 4));
      E.viewScout(scout({ birthday: born(12), rank: 1, eagleMB: { [swimSlot]: { name: 'Cycling', date: '' } } }));
      check('Camp does not push Swimming when Cycling fills its place', !/Swimming/.test(camp(2, 1)) && /First Aid/.test(camp(2, 1)), camp(2, 1));
      E.viewScout(scout({ birthday: born(14), rank: 5, eagleMB: { [E.BADGES.find((b) => b[1].includes('First Aid'))[0]]: { name: 'First Aid', date: '' }, [E.BADGES.find((b) => b[1].includes('Swimming'))[0]]: { name: 'Swimming', date: '' } } }));
      const b = camp(2, 5); check('Badges already earned are not suggested for camp', !/Swimming|First Aid/.test(b) && /Emergency Preparedness/.test(b), b);
      check('No camp advice for a summer after 18', camp(2, 5, new Date(2027, 5, 1)) === '');
      check('Camp sign-up reminders fall in December to March', (() => { const s = X2.events().filter((e) => e.kind === 'camp'); return s.every((e) => [11, 0, 1, 2].includes(e.d.getMonth()) && e.d > E.today()); })());
      check('The plan has summer camp in it', X2.events().some((e) => e.kind === 'campweek') && /Summer camp/.test(X2.planHtml()));
      E.exitView(); }

    // ---------- Our own pages open on top of the calculator ----------
    { const d = frame.contentDocument, view = () => d.getElementById('page-view'), until = async (f) => { for (let i = 0; i < 60 && !f(); i++) await wait(50); return f(); };
      E.viewScout(scout({ birthday: born(13), rank: 5 })); await wait(50);
      const own = [...d.querySelectorAll('a[href]')].filter((a) => /^(requirements|how|como-funciona|privacy)\.html/.test(a.getAttribute('href')));
      check('Links to our own pages never open a new tab', own.length > 5 && own.every((a) => !a.target), own.filter((a) => a.target).map((a) => a.outerHTML)[0]);
      const life = own.find((a) => a.getAttribute('href') === 'requirements.html#life'); life.click();
      const inner = () => view() && view().firstChild.contentDocument;
      const opened = await until(() => { const x = inner() && inner().getElementById('life'); return x && x.open; });
      check('The Life link opens the Life summary inside the calculator', !!opened && w.location.pathname.endsWith('/') | /index/.test(w.location.pathname));
      await until(() => inner().readyState === 'complete'); await wait(200);
      { const y = inner().getElementById('life').getBoundingClientRect().top; check('...and goes straight to it, below the Back bar', y > 30 && y < 140, y); }
      const link = () => { const x = inner(); return x && x.readyState === 'complete' && x.querySelector('.backbar a[href="./"]'); };
      await until(link); await wait(100); if (link()) link().click();
      await until(() => !view()); await wait(200);
      check('Back returns to the same scout, nothing reloaded', !view() && E.current().viewing && +E.current().state.rank === 5);
      life.click(); await until(link); w.history.back();
      check('The browser Back button closes it too', !!(await until(() => !view())) && E.current().viewing);
      E.exitView();
      const pages = await Promise.all(['requirements', 'how', 'como-funciona', 'privacy'].map(async (p) => /<nav class="backbar"[^>]*><div class="container"><a class="back" href="\.\/">/.test(await (await fetch(`../${p}.html`)).text())));
      check('No link in the code opens our own pages in a new tab', !/href="\$\{(mbUrl|MB_ALL_URL)[^>]*_blank/.test(await (await fetch('../js/app.js')).text()));
      const srcs = await Promise.all(['requirements.html', 'how.html', 'como-funciona.html', 'privacy.html', 'index.html', 'js/app.js', 'js/troop.js', 'js/extras.js'].map(async (p) => (await fetch('../' + p)).text()));
      const ext = srcs.flatMap((t) => t.match(/<a [^>]*href="https?:[^>]*>/g) || []), stay = ext.filter((t) => !/target="_blank"/.test(t));
      check('Official and other outside links open in their own tab', ext.length > 24 && !stay.length, `${ext.length} ${stay[0] || ''}`);
      check('Every page has the Back bar at the top', pages.every(Boolean), pages.join()); }

    // ---------- Privacy: nothing loaded from other sites ----------
    const outside = w.performance.getEntriesByType('resource').filter((e) => !e.name.startsWith(w.location.origin));
    check('No requests to other sites', outside.length === 0, outside.map((e) => e.name).join(', '));
  } catch (e) {
    check('Tests ran without errors', false, e && (e.stack || e.message || e));
  } finally {
    try { w.localStorage.clear(); w.indexedDB.deleteDatabase('eagleTroop'); } catch (e) { /* ignore */ }
  }

  const failed = results.filter((x) => !x.ok);
  document.getElementById('results').innerHTML = results.map((x) =>
    `<li class="${x.ok ? 'pass' : 'fail'}">${x.ok ? 'PASS' : 'FAIL'} — ${x.name}${x.detail ? ` <code>(${String(x.detail).replace(/</g, '&lt;')})</code>` : ''}</li>`).join('');
  const sum = document.getElementById('summary');
  sum.dataset.result = failed.length ? 'fail' : 'pass';
  sum.className = failed.length ? 'fail' : 'pass';
  sum.textContent = failed.length ? `FAILED: ${failed.length} of ${results.length} tests` : `ALL ${results.length} TESTS PASSED`;
  document.title = sum.textContent;
})();
