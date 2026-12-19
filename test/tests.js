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
    check('Citizenship in Society no longer counts as Eagle-required for Star', c.embRank === 3 && c.emb === 3 && c.other === 3, JSON.stringify(c));
    const cl = w.EagleExtras.clean({ birthday: '2012-01-01', rank: 3, eagleMB: { d: { name: 'Citizenship in Society', date: '' } }, otherMB: 2, electives: ['Art', 'Chess'] });
    check('A link or file with Citizenship in Society ticked adds it to the electives', cl && cl.otherMB === 3 && !cl.eagleMB.d && cl.electives.includes('Citizenship in Society'), cl && JSON.stringify(cl));
    check('Default average Eagle age is 17.2', E.NORM() === '17.2', E.NORM());
    check('Velocity text caps at 5+', E.velTxt(97) === '5+' && E.velTxt(0.456) === '0.46', `${E.velTxt(97)} ${E.velTxt(0.456)}`);

    // ---------- Status and velocity ----------
    let o = run({ birthday: born(16), rank: 7, rankDates: { 7: daysAgo(30) } });
    check('Eagle earned: status done', o.status.key === 'done', o.status.key);

    o = run({ birthday: born(13.6), rank: 0 });
    check('13½ with no rank: Behind typical pace, not Ahead', o.status.key === 'slow', o.status.key);

    o = run({ birthday: born(11.3), rank: 1, rankDates: { 1: daysAgo(30) } });
    check('New 11-year-old Scout: Ahead or On track', ['ahead', 'on'].includes(o.status.key), o.status.key);
    check('Velocity needed is low with lots of time left', o.velocity < 0.8, o.velocity);

    o = run({ birthday: born(15), rank: 6, rankDates: { 1: daysAgo(1500), 6: daysAgo(250) }, eagleMB: all13(), otherMB: '8', project: 3 });
    check('Life with every badge and project done: Ahead', o.status.key === 'ahead', o.status.key);

    o = run({ birthday: born(16.9), rank: 6, rankDates: { 1: daysAgo(1800), 6: daysAgo(100) }, eagleMB: all13(), otherMB: '8', project: 1 });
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
    check('Report Card: 6 electives leaves 2 more (Eagle needs 8)', /12 Eagle-required and 2 more electives/.test(rep), rep.slice(0, 300));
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
    await X.openLink('#d=' + X.toB64(JSON.stringify(sample)));
    w.confirm = oldConfirm;
    const got = E.current().state;
    check('Share link loads the scout', got.rank === 4 && got.rankDates[4] === sample.rankDates[4] && got.porStart === sample.porStart && got.otherMB === 3, JSON.stringify(got).slice(0, 200));
    check('Share link is removed from the address bar', !w.location.hash.includes('d='), w.location.hash);
    // New-style link (#z, compressed) round trip
    const zHash = (await X.familyMessage()).body.match(/#z[\w-]+/)[0];
    E.replaceState(Object.assign(E.current().state, { rank: 2, rankDates: {}, porStart: '' }));
    w.confirm = () => true;
    await X.openLink(zHash);
    w.confirm = oldConfirm;
    const gz = E.current().state;
    check('Compressed #z link opens the scout', gz.rank === 4 && gz.rankDates[4] === sample.rankDates[4] && gz.porStart === sample.porStart && gz.birthday === sample.birthday, JSON.stringify(gz).slice(0, 160));
    check('Scout name is cleaned to plain text, 40 characters', X.clean({ name: '  <b>Alex</b>\n  Smith ' + 'x'.repeat(60) }).name.length <= 40 && !/[<>\n]/.test(X.clean({ name: '<b>Alex</b>\n' }).name), X.clean({ name: '<b>Alex</b>\n' }).name);
    w.confirm = () => true;
    await X.openLink('#d=' + X.toB64(JSON.stringify(Object.assign({}, sample, { name: 'Alex' }))));
    w.confirm = oldConfirm;
    check('Opening a link that holds a name still cleans it (old links)', E.current().state.name === 'Alex', E.current().state.name);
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
    const z = by('Testwood'), j = by('Sample'), r = by('Example');
    check('Testwood: Life, 16 badges, 11/13 Eagle-required', z && z.state.rank === 6 && z.total === 16 && z.eagleCount === 11, z && `${z.state.rank} ${z.total} ${z.eagleCount}`);
    check('Testwood: 16/21 toward Eagle, no extra electives', z && z.toward === 16 && z.extra === 0, z && `${z.toward} +${z.extra}`);
    check('Testwood: Citizenship in Society read as an elective, 5 other badges', z && !z.state.eagleMB.d && +z.state.otherMB === 5 && z.state.electives.join() === 'Archery,Chess,Citizenship in Society,Fishing,Geology', z && `${z.state.otherMB} ${z.state.electives}`);
    check('Sample: First Class, 3 badges, 2/13', j && j.state.rank === 4 && j.total === 3 && j.eagleCount === 2, j && `${j.state.rank} ${j.total} ${j.eagleCount}`);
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
    // Family link from the troop view: first name only
    const firstRow = frame.contentDocument.querySelector('#t-body tr[data-i]');
    const fullName = firstRow.querySelector('a').textContent;            // "Last, First"
    const [lastN, firstN] = fullName.split(',').map((x) => x.trim());
    firstRow.click(); await wait(300);
    const fam = await w.EagleExtras.familyMessage(), viewName = E.current().state.name;
    check('Troop: first name in the view, no name in the link or message', viewName === firstN.split(/\s+/)[0] && !fam.body.includes(firstN) && !fam.body.includes(lastN) && !fam.subject.includes(lastN) && !(await unz(fam.body)).includes(lastN), `${viewName} | ${fam.subject}`);
    check('Troop view shows Email it and Text it, with the parent reminder', !frame.contentDocument.getElementById('email-link').hidden && /parent or guardian/.test(frame.contentDocument.getElementById('transfer-note').textContent));
    frame.contentDocument.getElementById('tb-back').click(); await wait(200);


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
