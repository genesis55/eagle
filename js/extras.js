/* Eagle Scout Calculator — extra tools: move a scout to another device, month-by-month plan, calendar file.
   Nothing here talks to a server: files are made and read on this device, and share links keep the data after the #. */
(function () {
  'use strict';
  const E = window.Eagle;
  if (!E) return;
  const $ = (s) => document.querySelector(s);
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DAY = 86400000;

  // ---------- Clean data from a file or link: keep only known fields with sane values ----------
  const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const int = (v, lo, hi) => { const n = parseInt(v, 10); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
  function clean(d) {
    if (!d || typeof d !== 'object') return null;
    d = E.migrate(JSON.parse(JSON.stringify(d)));
    const out = { pace: ['avg', 'fast'].includes(d.pace) ? d.pace : 'goal', name: E.cleanName(d.name), lastInitial: (String(d.lastInitial || '').match(/[A-Za-z]/) || [''])[0].toUpperCase(), birthday: isDate(d.birthday) ? d.birthday : '', grade: /^(5|6|7|8|9|10|11|12)$/.test(String(d.grade)) ? String(d.grade) : '',
      rank: int(d.rank, 0, 7), rankDates: {}, eagleMB: {}, otherMB: int(d.otherMB, 0, 200), targetEagle: isDate(d.targetEagle) ? d.targetEagle : '',
      project: int(d.project, 0, E.PROJECT.length - 1), weights: {}, parallel: int(d.parallel || 2, 1, 6), porStart: isDate(d.porStart) ? d.porStart : '',
      electives: (Array.isArray(d.electives) ? d.electives : []).filter((n) => typeof n === 'string' && /^[A-Za-z][A-Za-z ,.&'()-]{1,58}$/.test(n.trim())).map((n) => n.trim()).slice(0, 150) };
    // A target Eagle date before the birthday (or after 18) makes no sense: drop it
    if (out.targetEagle && out.birthday) { const b = out.birthday, y18 = (+b.slice(0, 4) + 18) + b.slice(4); if (out.targetEagle <= b || out.targetEagle >= y18) out.targetEagle = ''; }
    Object.entries(d.rankDates || {}).forEach(([k, v]) => { if (/^[1-7]$/.test(k) && isDate(v)) out.rankDates[k] = v; });
    E.BADGES.forEach(([slot, names]) => {
      const v = (d.eagleMB || {})[slot];
      if (v && names.includes(v.name)) out.eagleMB[slot] = { name: v.name, date: isDate(v.date) ? v.date : '' };
    });
    Object.entries(d.weights || {}).forEach(([k, v]) => { if (typeof k === 'string' && k.length < 60 && isFinite(+v) && v !== '') out.weights[k] = Math.max(0, Math.min(2000, +v)); });
    const m = E.migrate({ summer: d.summer, mbOrder: d.mbOrder });
    if (m.summer) out.summer = m.summer;
    if (m.mbOrder) out.mbOrder = m.mbOrder;
    if (+d.goalAge >= 14 && +d.goalAge < 18) out.goalAge = Math.round(+d.goalAge * 100) / 100; // not part of the scout: applied to the site's goal age on load
    return out;
  }

  // ---------- Transfer ----------
  const msg = (t, bad) => { const m = $('#transfer-msg'); if (m) { m.textContent = t; m.className = 'small align-self-center ' + (bad ? 'text-danger' : 'text-success'); } };
  // Site-wide passcode for the birthday in plain share links. Not a secret (this file is public on GitHub):
  // it keeps the birthday from being read at a glance in a link, nothing more.
  const LINK_PASSCODE = window.EAGLE_LINK_PASSCODE = 'scouting-is-fun-2027';
  const toB64 = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function load(data, from) {
    const s = clean(data);
    if (!s) { msg(`That ${from} does not hold scout data.`, true); return; }
    if (E.current().viewing) { msg('Leave the troop scout view first (Troop → back to My Scout).', true); return; }
    if (!confirm(`Load the scout from this ${from}? It replaces the scout saved in this browser.`)) return;
    const ga = s.goalAge; delete s.goalAge;
    E.replaceState(s); if (ga) E.setGoalAge(ga);
    msg(`Loaded from the ${from} and saved in this browser.${ga ? ` Goal age: ${E.NORM()}, from the ${from}; you can change it in Estimate settings on On Track.` : ''}`);
  }
  function wireTransfer() {
    $('#export-file')?.addEventListener('click', async () => {
      const data = await protect(Object.assign(clean(E.current().state), { goalAge: E.goalAge() })); // clean() also drops leftover fields
      download('eagle-scout-data.json', JSON.stringify({ app: 'eagle-scout-calculator', version: 1, savedAt: new Date().toISOString(), data }, null, 1), 'application/json');
      msg('Saved. Open the file on the other device with "Open a saved file".');
    });
    $('#import-file')?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 200000) { msg('That file is too big to be scout data.', true); return; }
      try { const j = JSON.parse(await f.text()); load(await unprotect(j.data || j), 'file'); } catch (err) { msg(err.message === 'unprotected' ? OLD_DATA('file') : 'Could not read that file.', true); }
    });
    $('#lock-link')?.addEventListener('change', (e) => { ['#lock-code', '#lock-help'].forEach((id) => { $(id).hidden = !e.target.checked; }); if (e.target.checked) $('#lock-code').focus(); });
    $('#email-link')?.addEventListener('click', async () => {
      const m = await familyMessage(); if (!m) return;
      // A mailto: body can only be plain text, which shows the long link in full. A formatted version
      // (the link as a short "Eagle Scout Calculator Report" hyperlink) also goes on the clipboard, optional.
      let copied = false;
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([m.html], { type: 'text/html' }), 'text/plain': new Blob([m.body], { type: 'text/plain' }) })]); copied = true; } catch (err) { /* older browsers */ }
      // The body is always filled in (plain text, full link) so nothing depends on the clipboard
      location.href = `mailto:?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
      msg('Your email app opened with the message. Add the parent or guardian as the recipient.' + (copied ? ' Optional: for a tidier email with a short link, select all of the message text and paste (Cmd+V or Ctrl+V); a formatted copy is on your clipboard.' : ''));
    });
    $('#text-link')?.addEventListener('click', async () => {
      const m = await familyMessage(); if (!m) return;
      location.href = `sms:?&body=${encodeURIComponent(m.text)}`;
      msg('Your messages app opened with the link. Send it to the parent or guardian.');
    });
    $('#copy-link')?.addEventListener('click', async () => {
      const link = await shareLink(); if (!link) return;
      try { await navigator.clipboard.writeText(link); msg('Link copied. Open it on the other device; the data stays after the # and is never sent to the site.'); }
      catch (err) { prompt('Copy this link:', link); }
    });
    openLink(location.hash);
  }
  // Links never carry the name (they get texted, emailed and forwarded); files keep it.
  // With a passcode the data is encrypted (AES-GCM, key from the passcode via PBKDF2) and the link starts #e= instead of #d=.
  const passcode = () => ($('#lock-link')?.checked ? ($('#lock-code')?.value || '') : null);
  async function shareLink(code) {
    const st = E.current().state;
    const base = location.origin + location.pathname;
    const pc = code !== undefined ? code : passcode();
    // Plain links: the first name and birthday are encrypted with the site-wide passcode (light protection only:
    // the passcode is public in this file). Passcode links encrypt everything with the leader's passcode.
    // Last-name initial (from a troop report) only in saved files and passcode links
    if (pc === null) delete st.lastInitial;
    st.goalAge = E.goalAge();
    await protect(st);
    // Links are compressed and use only letters, digits, - and _ after "#z" / "#p": message apps (iMessage)
    // stop the clickable part at "=", so the older #d= / #e= links broke when texted. Old links still open.
    if (pc !== null && pc.length < 6) { msg('Choose a passcode of at least 6 characters.', true); $('#lock-code')?.focus(); return null; }
    const z = await deflate(JSON.stringify(st));
    if (!z) { msg('This browser is too old to make a link. Update it, or use Save to a file.', true); return null; }
    return pc === null ? base + '#z' + bytesB64(z) : base + '#p' + await encrypt(z, pc);
  }
  // deflate-raw with the browser's built-in CompressionStream (null where it is missing: older browsers)
  async function deflate(text) {
    if (!window.CompressionStream) return null;
    try { return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return null; }
  }
  async function inflate(u8) {
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  const bytesB64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64Bytes = (b) => Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function keyFrom(pc, salt) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pc), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(bytes, pc) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pc, salt), bytes));
    const all = new Uint8Array(28 + ct.length); all.set(salt); all.set(iv, 16); all.set(ct, 28);
    return bytesB64(all);
  }
  async function decrypt(b, pc) {
    const all = b64Bytes(b);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, await keyFrom(pc, all.slice(0, 16)), all.slice(28)));
  }
  async function familyMessage(code) {
    const link = await shareLink(code); if (!link) return null;
    const locked = /#(e=|p)/.test(link);
    const lock = locked ? ' It is protected: you will need the passcode I give you separately.' : '';
    const intro = "Here is your scout's Eagle Scout progress and plan from the Eagle Scout Calculator, based on our latest troop report.";
    const note = `The details travel inside the link, not through a website, so please don't forward it.${lock} It is a snapshot: I will send a new one after the next report.`;
    const hi = 'Dear Scouting Parent or Guardian,';
    return { subject: 'Eagle Scout Calculator Report (progress and plan)',
      // email (plain text): greeting, link on its own line
      body: `${hi}\n\n${intro}\n\nEagle Scout Calculator Report:\n${link}\n\n${note}`,
      // email (formatted, pasted): the link is a short hyperlink
      html: `<p>${hi}</p><p>${intro}</p><p><a href="${link}"><strong>Eagle Scout Calculator Report</strong></a></p><p>${note}</p>`,
      // text message: short, no greeting
      text: `\nDear Scout Parent or Guardian,\n\nHere is your scout's Eagle Scout Calculator Report (progress and plan), from our latest troop report:\n${link}\n\n${note}` };
  }
  // The card speaks to a family on My Scout, and to a leader when a troop scout is open
  function updateTransferCard() {
    const v = E.current().viewing, set = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    set('#transfer-title', v ? "Send this scout's plan to the family" : 'Use this scout on another device');
    const note = $('#transfer-note');
    if (note) note.innerHTML = v
      ? '<strong>Send only to the scout\'s parent or guardian</strong> (Youth Protection: no one-on-one messages with youth). The name and birthday in the link are scrambled, and nothing goes through a server.'
      : 'Save a file or copy a link (the name and birthday are scrambled in both). Nothing goes through a server, but anyone with the file or link can see the dates and badges.';
    set('#copy-link', v ? "Copy link for this scout's family" : 'Copy a link for another device');
    ['#email-link', '#text-link'].forEach((id) => { const el = $(id); if (el) el.hidden = !v; });
    const imp = $('label[for="import-file"]'); if (imp) imp.hidden = v;
    // Passcodes are for leaders sending links to families; keep My Scout simple
    const lr = $('#lock-row'); if (lr) { lr.hidden = !v; if (!v) { const cb = $('#lock-link'); if (cb && cb.checked) { cb.checked = false; ['#lock-code', '#lock-help'].forEach((id) => { $(id).hidden = true; }); } } }
  }
  // Opening a share link (#d=…): load it, then drop it from the address bar
  // Name and birthday travel encrypted (nx, bdx) in plain links and saved files; decrypt them before loading
  const SECRET = { name: 'nx', lastInitial: 'lix', birthday: 'bdx' };
  async function protect(st) {
    for (const [k, x] of Object.entries(SECRET)) { if (st[k]) st[x] = await encrypt(new TextEncoder().encode(st[k]), LINK_PASSCODE); delete st[k]; }
    return st;
  }
  // Only data whose name and birthday are encrypted is accepted (older links and files are refused)
  async function unprotect(o) {
    if (!o || typeof o !== 'object') return o;
    if (o.name || o.birthday) throw new Error('unprotected');
    for (const [k, x] of Object.entries(SECRET)) { if (o[x]) { try { o[k] = new TextDecoder().decode(await decrypt(o[x], LINK_PASSCODE)); } catch (e) { /* leave it out */ } } delete o[x]; }
    return o;
  }
  const unwrap = async (json) => unprotect(JSON.parse(json));
  const OLD_DATA = (what) => `This ${what} has expired.`;
  async function openLink(hash) {
    const m = /^#(d=|e=|z|p)([A-Za-z0-9_-]+)/.exec(hash || ''); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const kind = m[1], data = m[2];
    if (kind === 'd=' || kind === 'e=') { msg(OLD_DATA('link'), true); return; }
    if (kind === 'z') {
      try { load(await unwrap(await inflate(b64Bytes(data))), 'link'); } catch (err) { msg(err.message === 'unprotected' ? OLD_DATA('link') : 'That link is damaged or incomplete.', true); }
      return;
    }
    const open = async (pc) => inflate(await decrypt(data, pc));
    // Passcode link: up to 3 tries
    for (let i = 0; i < 3; i++) {
      const pc = prompt(i ? 'That passcode did not work. Try again:' : 'This link is protected. Enter the passcode you were given:');
      if (pc === null) { msg('Not loaded: the link needs its passcode. Open the link again to retry.', true); return; }
      let json; try { json = await open(pc); } catch (err) { continue; /* wrong passcode */ }
      try { load(await unwrap(json), 'link'); } catch (err) { msg(err.message === 'unprotected' ? OLD_DATA('link') : 'That link is damaged or incomplete.', true); }
      return;
    }
    msg('The passcode did not match. Ask the person who sent the link.', true);
  }

  // ---------- Pace: aim the plan at a goal, not at the minimum ----------
  // Goal = the scout's target Eagle date if set; otherwise the goal age (16½ by default);
  // if that can no longer be reached, the fastest path. "Fastest" keeps the minimum path.
  function rawPace(cur) {
    const o = cur.o, st = cur.state, t = E.today();
    if (!o || o.r >= 7) return null;
    const F = o.eagle, bd = E.parse(st.birthday), tg = E.parse(st.targetEagle);
    const fast = { goal: F, label: 'the fastest path the rules allow, with no breaks', warn: '' };
    const pace = st.pace || 'goal';
    if (pace === 'fast') return Object.assign(fast, { mode: 'fast' });
    let G, label, warn = '';
    if (pace === 'avg') {
      const A = o.bm; // date at the goal age
      if (A && A > F) { G = A; label = `the goal age (${E.fmt(A)})`; }
      else { G = F; label = 'the fastest path (the goal age is too soon)'; warn = `The goal age${A ? ` (${E.fmt(A)})` : ''} is earlier than the fastest possible Eagle (${E.fmt(F)}), so this is the fastest plan.`; }
      return { mode: 'avg', goal: G, label, warn };
    }
    if (tg && tg > t) {
      if (tg >= F) { G = tg; label = `your target Eagle date, ${E.fmt(tg)}`; }
      else { G = F; label = 'the fastest path (your target date is too soon)'; warn = `The target Eagle date (${E.fmt(tg)}) is earlier than the fastest possible Eagle (${E.fmt(F)}), so this is the fastest plan. Talk with your Scoutmaster about a new target.`; }
    } else {
      // No target: the goal age (16½ unless the troop changed it). Too soon? Then the fastest path; a target date changes it
      const g = cur.bm || E.addMonths(bd, 198), later = 'Set a target Eagle date on Your Data to plan for a later date.';
      // Steady pace: when the goal age could only be met with no breaks (under 2 months of slack over the fastest path)
      // and there is real time before 18, plan for about 6 months before 18 instead, with room between badges
      const steady = cur.dl ? E.addMonths(cur.dl, -6) : null;
      if (steady && +g - +F < 60 * DAY && +steady - +F > 60 * DAY && steady > g) {
        G = steady; label = `a steady pace, about 6 months before 18 (${E.fmt(steady)})`;
        warn = (g > F ? `The goal age, ${E.NORM()} (${E.fmt(g)}), is still possible, but only with no breaks between badges.` : `The goal age, ${E.NORM()}, can no longer be met.`)
          + ` This plan uses a steady pace instead: room between badges and Eagle about 6 months before 18 (${E.fmt(steady)}). To aim sooner, pick Fastest possible${g > F ? ' or Goal age' : ''} in the plan menu, or set a target Eagle date.`;
        return { mode: 'goal', goal: G, label, warn, steady: true };
      }
      if (g > F) { G = g; label = `the goal age, ${E.NORM()} (${E.fmt(g)})`; }
      else {
        G = F; label = `the fastest path (the goal age, ${E.NORM()}, can no longer be met)`;
        warn = `The goal age, ${E.NORM()}, can no longer be met, so this plan is the fastest path. There is still time before 18. Nationally, scouts earn Eagle at about 17.2. ${later}`;
        if (cur.dl && F >= cur.dl) warn = warn.replace(' There is still time before 18.', '');
      }
    }
    return { mode: 'goal', goal: G, label, warn };
  }
  // The pace with the Eagle date the plan really reaches (a summer break can move the board of review)
  function paceInfo(cur) {
    cur = cur || E.current();
    const p = rawPace(cur), s = p && cur.o.status.key !== 'aged' ? schedule(cur) : null;
    return s ? Object.assign(p, { goal: s.goal }) : p;
  }

  /* The one schedule. Rank Facts, both graphs, the month-by-month plan, the Report Card, the printout and the calendar
     all read their dates here; no screen works out its own. It is never saved: it follows from what the family entered.
     - Tenderfoot to First Class: about 4 months each.
     - Star, Life and Eagle: typical spacing (9, 12 and 18 months), stretched or squeezed to end on the goal,
       never earlier than the rules allow, and always leaving time for the ranks after.
     - Badges: paced so 6 are done by Star, 11 by Life and all by the paperwork. */
  function schedule(cur) {
    cur = cur || E.current();
    const o = cur.o, st = cur.state, t = E.today();
    if (!o || o.r >= 7 || o.status.key === 'aged') return null;
    const p = rawPace(cur), r = o.r, R = E.RULES, ranks = {}, BOARD = 14 * DAY;
    const brk = st.summer === 'jul' ? [6] : st.summer === 'julaug' ? [6, 7] : [];
    const board = (d) => (brk.includes(d.getMonth()) ? new Date(d.getFullYear(), brk[brk.length - 1] + 1, 7) : d); // no boards of review in the summer break
    const max = (...d) => new Date(Math.max(...d.map(Number))), min = (...d) => new Date(Math.min(...d.map(Number)));
    const first = {}; o.rankParts.forEach((q) => { first[E.RANKS.indexOf(q.rank)] = q.date; });
    for (let k = r + 1; k <= 4; k++) ranks[k] = board(first[k]);
    const from = r < 4 ? ranks[4] : max(E.parse(st.rankDates[r]) || t, E.addMonths(t, -R[r + 1].typical)); // held a long time: count from no further back than typical
    const G = p.goal, lo = Math.max(r, 4) + 1;
    let total = 0; for (let k = lo; k <= 7; k++) total += R[k].typical;
    const latest = {}; // latest date that still leaves time for the ranks (and the project) after it
    if (lo <= 6) { latest[6] = min(E.addMonths(new Date(+G - BOARD), -R[7].tenure), new Date(+G - BOARD - o.projDays * DAY)); latest[5] = E.addMonths(latest[6], -R[6].tenure); }
    let sum = 0, prev = null;
    for (let k = lo; k <= 6; k++) {
      sum += R[k].typical;
      let d = min(max(new Date(+from + (G - from) * sum / total), first[k]), latest[k]);
      d = max(d, first[k], prev ? E.addMonths(prev, R[k].tenure) : first[k]);
      ranks[k] = prev = board(d);
    }
    // Steady pace: the Life board waits until the badges left fit with about a month's break after each one
    // (rank time gets longer), but never so late that the Life tenure and the project no longer fit before the goal
    if (p.steady && r < 6 && o.missing.length) {
      const need = o.missing.reduce((a, m) => a + m.days + 30, 0) / o.par;
      ranks[6] = board(max(ranks[6], min(new Date(+t + need * DAY), latest[6])));
    }
    const life = r >= 6 ? null : ranks[6], lifeEnd = r >= 6 ? o.lifeTenureEnd : E.addMonths(life, R[7].tenure);
    const projStart = life || t, need = max(lifeEnd, new Date(+projStart + o.projDays * DAY));
    const eagle = max(G, new Date(+need + BOARD)), ready = new Date(+eagle - BOARD);
    ranks[7] = board(eagle);
    let projEnd = min(ready, new Date(+projStart + Math.max(o.projDays * DAY, (ready - projStart) * 0.8)));
    if (cur.dl && !(E.parse(st.targetEagle) > t)) projEnd = min(projEnd, max(new Date(+cur.dl - 30 * DAY), new Date(+projStart + o.projDays * DAY))); // no project work planned in the last month before 18
    // Badges: worked on a few at once, then spread so each rank's badges are in by its date
    const core = E.orderedCore(st), rankOf = (m) => { const b = m.name.replace(' (or other)', ''), i = core.findIndex(([, ns]) => ns.includes(b)); return i < 0 ? 99 : i; };
    const gates = []; if (r < 5) gates.push([R[5], ranks[5]]); if (r < 6) gates.push([R[6], ranks[6]]);
    const lay = (list) => {
      const slots = Array(o.par).fill(+t), b = list.map((m) => { const i = slots.indexOf(Math.min(...slots)), start = slots[i]; slots[i] = start + m.days * DAY; return { m, start, end: slots[i] }; });
      const ends = [...b].sort((a, c) => a.end - c.end), at = gates.map(([rule]) => { let n = cur.c.total, e = cur.c.emb; if (n >= rule.mb && e >= rule.emb) return +t; for (const q of ends) { n++; if (q.m.name !== 'Elective') e++; if (n >= rule.mb && e >= rule.emb) return q.end; } return +t; });
      const last = Math.max(+t, ...slots);
      return { b, at, last, over: Math.max(last - ready, ...at.map((d, i) => d - gates[i][1])) };
    };
    const long = [...o.missing].sort((a, b) => b.days - a.days), typical = [...o.missing].sort((a, b) => rankOf(a) - rankOf(b));
    // When time is tight: the quickest badges each rank needs, then the long ones
    const short = [...long].reverse(), quick = []; let n = cur.c.total, e = cur.c.emb;
    gates.forEach(([rule]) => {
      while (e < rule.emb) { const i = short.findIndex((m) => m.name !== 'Elective'); if (i < 0) break; quick.push(...short.splice(i, 1)); n++; e++; }
      while (n < rule.mb && short.length) { const [m] = short.splice(0, 1); quick.push(m); n++; if (m.name !== 'Elective') e++; }
    });
    quick.push(...short.reverse());
    const tries = (p.mode === 'fast' ? [long, typical, quick] : [typical, long, quick]).map(lay);
    const L = tries.find((q) => q.over <= DAY) || tries.sort((a, b) => a.over - b.over)[0];
    // Stretch between the gates; working back from the end, no badge ever gets less time than it needs
    // Badges go first, so the months between Life and Eagle are left for the project: spread them from today to the
    // Life board of review (already Life: as soon as they can be done), never stretched past it
    // Already Life: spread them out too, finishing about 2 months before the paperwork. Summer is a lighter season
    // (family trips, fewer meetings, fewer counselors), so the stretch ends by June 30 rather than in July or August.
    const noSummer = (d) => { const x = new Date(d); return x.getMonth() === 6 || x.getMonth() === 7 ? +new Date(x.getFullYear(), 5, 30) : +x; };
    const winEnd = r < 6 ? +ranks[6] : null, aim = noSummer(winEnd ? Math.min(+ready, winEnd) : +ready - 60 * DAY);
    const end = Math.max(L.last, aim > +t + 30 * DAY ? aim : L.last);
    const pts = [[L.last, end]];
    for (let i = gates.length - 1; i >= 0; i--) pts.unshift([L.at[i], Math.max(L.at[i], Math.min(+gates[i][1], pts[0][1] - (pts[0][0] - L.at[i])))]);
    pts.unshift([+t, +t]);
    const warp = (v) => { for (let i = 1; i < pts.length; i++) { const [a, A] = pts[i - 1], [b, B] = pts[i]; if (v <= b && b > a) return new Date(A + (v - a) * (B - A) / (b - a)); } return new Date(pts[pts.length - 1][1]); };
    let badges = L.b.map((q) => ({ name: q.m.name, days: q.m.days, start: warp(q.start), end: warp(q.end) }));
    // Spare time: space the starts evenly instead of one right after another, the 90-day tracking badges first.
    // Kept only if it never has more than the at-once limit going and every rank still gets its badges in time.
    if (end > L.last + 30 * DAY && badges.length > 1) {
      const list = [...badges].sort((a, b) => b.days - a.days), gap = (end - t) / list.length;
      const even = list.map((m, i) => { const st = +t + i * gap, en = Math.max(st + m.days * DAY, Math.min(st + gap * o.par, end)); return { name: m.name, days: m.days, start: new Date(st), end: new Date(Math.min(en, Math.max(end, st + m.days * DAY))) }; });
      const most = Math.max(...even.map((m) => even.filter((q) => q.start <= m.start && q.end > m.start).length));
      const gatesOk = gates.every(([rule, d]) => { let n = cur.c.total, e = cur.c.emb; even.filter((m) => m.end <= d).forEach((m) => { n++; if (m.name !== 'Elective') e++; }); return n >= rule.mb && e >= rule.emb; });
      if (most <= o.par && gatesOk && even.every((m) => +m.end <= end + DAY)) badges = even;
      else {
        // Otherwise lanes: each of the at-once lanes runs one badge, then a break, then the next, the spare time shared out as breaks
        const lanes = Array.from({ length: o.par }, () => []), load = Array(o.par).fill(0);
        L.b.map((q) => q.m).forEach((m) => { const i = load.indexOf(Math.min(...load)); lanes[i].push(m); load[i] += m.days; });
        const laned = []; lanes.forEach((ln, i) => { const brk = ln.length ? Math.max(0, (end - t - load[i] * DAY) / ln.length) : 0; let at = +t;
          ln.forEach((m) => { laned.push({ name: m.name, days: m.days, start: new Date(at), end: new Date(at + m.days * DAY) }); at += m.days * DAY + brk; }); });
        const ok2 = gates.every(([rule, d]) => { let n = cur.c.total, e = cur.c.emb; laned.filter((m) => m.end <= d).forEach((m) => { n++; if (m.name !== 'Elective') e++; }); return n >= rule.mb && e >= rule.emb; });
        if (ok2 && laned.every((m) => +m.end <= end + DAY)) badges = laned.sort((a, b) => a.start - b.start);
      }
    }
    // No badge starts in July or August (other than at camp) when it can wait for September and still finish in time
    const limit = winEnd ? Math.max(winEnd, end) : +ready;
    badges.forEach((m) => {
      const mo = m.start.getMonth(); if (mo !== 6 && mo !== 7) return;
      const sep = new Date(m.start.getFullYear(), 8, 1), e2 = +sep + (m.end - m.start);
      const busy = badges.filter((q) => q !== m && q.start <= sep && +q.end > +sep).length; // never more than the at-once limit
      if (e2 <= limit && busy < o.par) { m.start = sep; m.end = new Date(e2); }
    });
    // A badge many camps offer goes to the next summer camp when it would otherwise start after it
    const cy = E.campYear(t), camp = new Date(cy, 6, 1), picks = camp > t && camp < ready ? E.campPicks(r) : [];
    badges.forEach((m) => {
      const base = m.name.replace(' (or other)', ''), grp = E.CORE.find(([, ns]) => ns.includes(base)), names = grp ? grp[1] : [base];
      if (m.start > camp && names.some((n) => picks.includes(n))) { m.start = camp; m.end = new Date(+camp + m.days * DAY); m.camp = true; }
    });
    // Badges that still land in the project window (after the Life board of review)
    const overflow = winEnd ? badges.filter((m) => +m.end > winEnd + DAY).map((m) => m.name.replace(' (or other)', '')) : [];
    return { ranks, goal: ranks[7], fastest: o.eagle, ready, lifeEnd, projStart, projEnd, badges, overflow };
  }

  // Pushing into the last month before 18: the paperwork lands in that month, or the target date does.
  // Not for scouts with room to spare, and not when the plan cannot finish before 18 at all (other warnings cover that).
  const tight = (cur, s) => {
    if (!cur.dl || !s) return false;
    const tg = E.parse(cur.state.targetEagle), last = +cur.dl - 30 * DAY, inLast = (d) => +d > last && +d <= +cur.dl;
    return inLast(s.ready) || (!!tg && inLast(tg));
  };
  // ---------- Plan: dated steps toward the goal ----------
  function events() {
    const cur = E.current(), o = cur.o, st = cur.state;
    if (!o || o.r >= 7 || o.status.key === 'aged') return null;
    const t = E.today(), ev = [];
    const at = (d) => new Date(Math.max(+d, +t));
    const add = (d, text, kind) => ev.push({ d: at(d), text, kind: kind || 'step' });
    const s = schedule(cur);
    s.badges.forEach((m) => {
      // Pick-one groups: name every choice, e.g. "Swimming, Hiking or Cycling (pick one)"
      const base = m.name.replace(' (or other)', ''), grp = E.CORE.find(([, ns]) => ns.length > 1 && ns.includes(base));
      const n = m.name === 'Elective' ? 'an elective badge' : grp ? grp[1].slice(0, -1).join(', ') + ' or ' + grp[1][grp[1].length - 1] + ' (pick one)' : base;
      add(m.start, `Start ${n}${m.camp ? ' at summer camp' : ''}${m.days >= 90 ? ' (about 90 days of tracking)' : ''}`, 'badge');
      add(m.end, `Finish ${n}`, 'badge');
    });
    const late = (k) => (st.summer && s.ranks[k].getDate() === 7 && s.ranks[k].getMonth() === (st.summer === 'jul' ? 7 : 8) ? ' (after the summer break)' : '');
    Object.keys(s.ranks).forEach((k) => { if (k < 7) add(s.ranks[k], `${E.RANKS[k]}: Scoutmaster conference and board of review${late(k)}`, k <= 4 ? 'early' : 'rank'); });
    if (o.r >= 4 && !st.porStart) add(t, `Hold a position of responsibility: ${E.RANKS[o.r + 1]} needs ${E.RULES[o.r + 1].tenure} months in one while a ${E.RANKS[o.r]} Scout`, 'rank');
    if (+st.project === 3) add(t, 'Eagle project: write the project report and get it signed by the benefiting organization, your Scoutmaster and the troop committee', 'project');
    if (st.project < 3) {
      if (st.project < 2) add(s.projStart, +st.project === 1 ? 'Eagle project: write the proposal for your idea and get it approved' : E.growing(o) && o.r >= 6 ? 'Eagle project: start looking for an idea you care about' : 'Eagle project: choose the idea and write the proposal for approval', 'project');
      if (+st.project === 2) add(t, 'Eagle project: carry it out with your team, and keep notes and photos for the report', 'project');
      add(s.projEnd, 'Eagle project done; write the project report', 'project');
    }
    if (s.lifeEnd > t) add(s.lifeEnd, '6 months as Life with a position of responsibility done', 'rank');
    add(s.ready, 'All requirements done: Eagle application, references and Scoutmaster conference', 'rank');
    ev[ev.length - 1].after = 'Eagle completion age: ' + E.ageAt(s.ready).replace(/(\d+)y(?:(\d+)m)?/, (x, y, m) => y + ' yr' + (m ? ' ' + m + ' mo' : ''));
    add(s.goal, `Eagle board of review (about 2 weeks after the paperwork)${late(7)}`, 'rank');
    // Summer camp, each summer before the goal: when to sign up (a date for the calendar), and the week itself
    for (let y = E.campYear(t), first = y; new Date(y, 6, 1) < Math.min(s.ready, cur.dl); y++) {
      // Only badges the plan has not already finished before camp
      const done = (n) => s.badges.some((m) => { const b = m.name.replace(' (or other)', ''), g = E.CORE.find(([, ns]) => ns.includes(b)); return (g ? g[1] : [b]).includes(n) && m.end <= new Date(y, 6, 1); });
      const picks = y === first ? E.campPicks(o.r).filter((n) => !done(n)) : [], open = new Date(y - 1, 11, 1), next = new Date(t.getFullYear(), t.getMonth() + 1, 1);
      const sign = open > t ? open : next; // sign-up runs December to March; already open: remind at the next month
      if (sign < new Date(y, 3, 1)) add(sign, `Summer camp ${y}: check sign-up (December to March)`, 'camp');
      if (new Date(y, 6, 1) > t) add(new Date(y, 6, 1), `Summer camp (June to August)${picks.length ? ': good for ' + picks.join(', ') : ''}`, 'campweek');
    }
    // The goal-age line only when the plan aims for it: with a target date set, it would read like a second goal
    const aimsTarget = (cur.state.pace || 'goal') === 'goal' && E.parse(cur.state.targetEagle) > t;
    if (cur.bm && cur.bm > t && !E.growing(cur.o) && !aimsTarget) add(cur.bm, `Goal age (${E.NORM()})`, 'goal');
    // Pushing the limit: aim to be done a month early, and keep the last month free of project work
    if (tight(cur, s)) add(new Date(+cur.dl - 30 * DAY), 'Aim to be done: one month before the 18th birthday. Leave the last month as a cushion, with no project work planned', 'deadline');
    const lastDay = new Date(+cur.dl - DAY);
    add(lastDay, 'Last day to finish everything except the board of review (the day before the 18th birthday)', 'deadline');
    return ev.sort((a, b) => a.d - b.d || (a.kind === 'deadline') - (b.kind === 'deadline'));
  }

  // The plan on paper must fit one page: no sign-up reminders, and camp goes under a summer month that is already listed
  function paperEvents() {
    const ev = (events() || []).filter((e) => e.kind !== 'camp');
    ev.filter((e) => e.kind === 'campweek').forEach((c) => {
      const y = c.d.getFullYear(), m = [6, 5, 7].find((k) => ev.some((e) => e !== c && e.d.getFullYear() === y && e.d.getMonth() === k));
      if (m !== undefined && m !== 6) c.d = new Date(y, m, 1);
    });
    return ev.sort((a, b) => a.d - b.d);
  }
  // Shown above the plan and on the printout
  // Younger than 15½: Fastest is a time check for older scouts, not a goal, so say so when it is picked.
  const young = (cur) => { const b = E.parse(cur.state.birthday); return !!b && cur.state.rank < 7 && E.today() < E.addMonths(b, 186); };
  function planNote() {
    const p = paceInfo(); if (!p) return '';
    const cur = E.current();
    const fastYoung = cur.state.pace === 'fast' && young(cur) ? `<div class="alert alert-warning small py-2 mb-2" id="pace-young"><strong>Fastest is meant for scouts 15½ and up</strong>, to check the time left before 18. At this age, the plan works best at the goal age (${E.NORM()}): time for camping, skills and growing into leadership. <button type="button" class="btn btn-sm btn-warning ms-1" id="pace-goal">Use the goal age</button></div>` : '';
    const some = E.current().c.towardEagle < 21 ? ' <strong>Badge months are a guide:</strong> a badge can start only when a counselor offers it. If one you need is offered sooner, take it.' : '';
    const sc = schedule(cur), ov = sc && sc.overflow ? [...new Set(sc.overflow)] : [];
    const nEl = sc ? sc.overflow.filter((n) => n === 'Elective').length : 0, named = ov.filter((n) => n !== 'Elective').concat(nEl ? [nEl === 1 ? 'an elective' : nEl + ' electives'] : []);
    const ovList = named.length > 1 ? named.slice(0, -1).join(', ') + ' and ' + named[named.length - 1] : named[0];
    const over = ov.length ? `<div class="alert alert-warning small py-2 mb-2" id="badge-overflow"><strong>Badges in the Eagle project months:</strong> ${esc(ovList)} ${sc.overflow.length === 1 ? 'is' : 'are'} planned after the Life board of review (${E.fmt(sc.ranks[6])}). Starting badges sooner, or working on more at once, leaves those months clear for the project.</div>` : '';
    // The target date is the family's choice: the plan follows it, and this only warns
    const tgt = E.parse(cur.state.targetEagle), cutoff = cur.dl ? new Date(+cur.dl - 30 * DAY) : null, lateTarget = !!(tgt && cutoff && tgt > cutoff && tgt > E.today());
    // Missing dates make the timing a guess: end the deadline notes with which dates to add
    const missingDates = [5, 6].filter((k) => k <= cur.o.r && !E.parse(cur.state.rankDates && cur.state.rankDates[k])).map((k) => E.RANKS[k]);
    if (cur.o.r >= 4 && cur.o.r < 7 && !E.parse(cur.state.porStart)) missingDates.push('position of responsibility');
    const addDates = missingDates.length ? ` <em>Add the ${missingDates.length > 1 ? missingDates.slice(0, -1).join(', ') + ' and ' + missingDates.slice(-1) : missingDates[0]} date${missingDates.length > 1 ? 's' : ''} in Your Data for a more accurate assessment.</em>` : '';
    const cush = sc && tight(cur, sc) ? `<div class="alert alert-warning small py-2 mb-2" id="cushion-note"><strong>${lateTarget ? `No month of cushion: the target Eagle date (${E.fmt(tgt)}) is less than a month before the 18th birthday (${E.fmt(cur.dl)}).` : 'Plan for a month of cushion:'}</strong> ${lateTarget ? `Consider moving it up to ${E.fmt(cutoff)} or sooner.` : `Aim to have everything done by ${E.fmt(cutoff)}, a month before the 18th birthday.`} Something always comes up (a late signature, a form, a sick week), so don't plan project work in the last month.${!lateTarget ? ' This plan ends in that last month: talk with your Scoutmaster now about what can happen sooner.' : ''}${addDates}</div>` : '';
    // Cannot finish before 18 even on the fastest path: say so plainly at the top of the plan
    const past = sc && cur.dl && +sc.ready > +cur.dl ? `<div class="alert alert-danger small py-2 mb-2" id="past18-note"><strong>This plan finishes after the 18th birthday.</strong> Even with no breaks, the requirements would be done about ${E.fmt(sc.ready)}, after ${E.fmt(cur.dl)}. Everything except the board of review must be done before 18, so talk with your Scoutmaster now about what can happen sooner (more badges at once, a counselor this month). The dates below show the work left, not a path that meets the deadline.${addDates}</div>` : '';
    return fastYoung + past + cush + over + `<p class="plan-note small mb-2"><strong>Goal: Eagle by ${E.fmt(p.goal)}.</strong>${E.growing(E.current().o) ? ' A guide, not a deadline: update Your Data any time and the plan resets from today.' : " Missed a date? That's normal: update Your Data and the plan resets from today."}${some}</p>`;
  }
  // The menu shows what the plan really uses: a choice that can no longer be met (its date is earlier than
  // the fastest possible Eagle) is greyed out as "too late", and the plan then runs on Fastest.
  function syncPace(sel, cur) {
    const F = cur.o && cur.o.eagle;
    const reachable = (m) => { const p = rawPace(Object.assign({}, cur, { state: Object.assign({}, cur.state, { pace: m }) })); return p && p.goal > F; };
    const names = { goal: `My goal (target date, or goal age ${E.NORM()})`, avg: `Goal age (${E.NORM()})`, fast: 'Fastest possible' + (young(cur) ? ' (for 15½ and up)' : '') };
    let any = false;
    ['goal', 'avg'].forEach((m) => { const opt = sel.querySelector(`option[value=${m}]`), ok = reachable(m); any = any || ok; opt.disabled = !ok; opt.textContent = names[m] + (ok ? '' : ': too late'); });
    sel.querySelector('option[value=fast]').textContent = names.fast;
    const want = cur.state.pace || 'goal';
    sel.value = want === 'fast' || !reachable(want) ? 'fast' : want;
  }
  function renderPlan() {
    const box = $('#plan');
    if (!box) return;
    const ev = events(), cur = E.current();
    $('#ics-btn').hidden = !ev;
    const pn = $('#plan-note'); if (pn) pn.innerHTML = ev ? planNote() : '';
    const sel = $('#plan-pace'); if (sel) { sel.hidden = !ev; if (sel.labels[0]) sel.labels[0].hidden = !ev; syncPace(sel, cur); }
    const su = $('#plan-summer'); if (su) { su.hidden = !ev; if (su.labels[0]) su.labels[0].hidden = !ev; su.value = cur.state.summer || ''; }
    box.innerHTML = ev ? projGuide(cur) + mbHow(ev) + planHtml(ev)
      : `<p class="small mb-0">${!cur.o ? 'Enter a birthday in <strong>Your Data</strong> to see a month-by-month plan.' : cur.o.r >= 7 ? 'Eagle earned: no plan needed. Congratulations!' : 'The 18th birthday has passed.'}</p>`;
  }
  // The Eagle project, step by step: shown from Star (or once a project stage is set), opened at the scout's stage
  const PROJ_STEPS = [
    ['Find an idea', 'A project that helps a religious group, a school or the community (not Scouting itself, and not a business). Ask around: a school, a park, a place of worship, a food bank. Pick something you care about where you lead others, not just do the work yourself. Talk it over with your Scoutmaster and ask about an Eagle coach.'],
    ['Write the proposal', 'Use the official <a href="https://www.scouting.org/programs/scouts-bsa/advancement-and-awards/eagle-scout-workbook/" target="_blank" rel="noopener">Eagle Scout Service Project Workbook</a>. The proposal needs signatures from the benefiting organization, your Scoutmaster, a troop committee member, and the council or district, before any work starts. Raising money from outside your family, troop or the beneficiary? That needs the fundraising application too.'],
    ['Plan and carry it out', 'Finish the plan (materials, tools, safety, who does what). Work starts only after the proposal is approved and you are a Life Scout. Lead your team on the day, and keep a log of everyone\'s hours, the costs, and photos for the report.'],
    ['Write the report', 'Fill in the project report in the workbook: what was done, any changes from the plan, hours, and photos. Have it signed by the benefiting organization, your Scoutmaster and the troop committee.'],
    ['Application and board', 'Turn in the Eagle application with your references and the signed workbook, have your Scoutmaster conference, then the Eagle board of review.'],
  ];
  function projGuide(cur) {
    const o = cur.o, st = +cur.state.project || 0;
    if (!o || o.r >= 7 || (o.r < 5 && !st)) return '';
    const DONE = ['Idea chosen', 'Proposal approved', 'Project carried out', 'Report signed'];
    return `<details class="mb-how proj-guide small mb-3"${st ? ' open' : ''}><summary>The Eagle project, step by step</summary><ol class="mb-0 mt-1">${PROJ_STEPS.map(([h, d], i) =>
      i < st ? `<li class="text-body-secondary proj-done">${DONE[i]} ✓</li>` : `<li class="${i === st ? 'proj-now' : ''}"><strong>${h}</strong>${i === st ? ' <span class="badge text-bg-warning">you are here</span>' : ''}<br>${d}</li>`).join('')}</ol>
      <p class="mb-0 mt-1">Set the project stage on <strong>Your Data</strong> and this list and the plan follow it.</p></details>`;
  }
  // How to start a merit badge: the counselor steps families get stuck on, shown when the plan starts a badge
  function mbHow(ev) {
    if (!ev.some((e) => e.kind === 'badge' && e.text.startsWith('Start '))) return '';
    return `<details class="mb-how small mb-3"><summary>How to start a merit badge (counselor checklist)</summary><ol class="mb-0 mt-1">
      <li><strong>Ask your Scoutmaster</strong> for a counselor for that badge. Counselors are volunteers approved by the council.</li>
      <li><strong>Get approval to start</strong>: the Scoutmaster signs it off in Scoutbook (some troops still use a paper blue card).</li>
      <li><strong>Contact the counselor</strong>, with a parent or another adult copied on every message or call (no one-on-one contact).</li>
      <li><strong>Read the requirements</strong> on the <a href="requirements.html#badges">requirements page</a> or in the badge pamphlet, and start the long ones (90-day tracking) right away.</li>
      <li><strong>Meet with the counselor</strong> to show your work. The counselor signs off each requirement; partials stay valid until 18.</li>
    </ol></details>`;
  }
  function planHtml(ev) {
    ev = ev || events();
    if (!ev) return '';
    // Under 15½: the next 12 months in detail, then only the milestones. A month list years ahead helps nobody.
    let later = '';
    if (E.growing(E.current().o)) {
      const end = E.addMonths(E.today(), 12), far = ev.filter((e) => e.d > end), badges = far.filter((e) => e.text.startsWith('Finish ')).length;
      ev = ev.filter((e) => e.d <= end);
      const my = (d) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const li = far.filter((e) => ['early', 'rank', 'deadline'].includes(e.kind) && /^(Tenderfoot|Second|First|Star|Life|Eagle|Last day)/.test(e.text))
        .map((e) => (e.kind === 'deadline' ? `Everything but the board of review is done before 18 (${my(e.d)})` : `<strong>${esc(e.text.split(/:| board/)[0])}</strong>: around ${my(e.d)}`));
      if (badges) li.unshift(`${badges} more merit badges, a few at a time`);
      if (li.length) later = `<div class="plan-month"><h3>Later, at your own pace</h3><ul class="small">${li.map((t) => `<li>${t}</li>`).join('')}</ul></div>`;
    }
    const months = new Map();
    ev.forEach((e) => {
      const k = e.d.getFullYear() * 12 + e.d.getMonth();
      if (!months.has(k)) months.set(k, { d: e.d, items: [] });
      months.get(k).items.push(e);
    });
    return [...months.values()].map(({ d, items }) => {
      // Many badge starts in one month read better as one line
      const starts = items.filter((e) => e.kind === 'badge' && e.text.startsWith('Start ')), ends = items.filter((e) => e.kind === 'badge' && e.text.startsWith('Finish '));
      const rest = items.filter((e) => e.kind !== 'badge');
      const li = [];
      // "an elective badge" × 3 → "3 elective badges"
      const names = (list, cut) => {
        const el = list.filter((e) => e.text.endsWith('an elective badge')).length;
        const rest = list.filter((e) => !e.text.endsWith('an elective badge')).map((e) => esc(e.text.slice(cut)));
        if (el) rest.push(el === 1 ? 'an elective badge' : `${el} elective badges`);
        return rest.join('; ');
      };
      if (starts.length) li.push(`<strong>Sign up and start:</strong> ${names(starts, 6)}`);
      if (ends.length) li.push(`<strong>Finish:</strong> ${names(ends, 7)}`);
      // A small rank badge where a rank is reached, to spot each rank's date at a glance
      const rankIcon = (t) => { const m = /^(Tenderfoot|Second Class|First Class|Star|Life): Scoutmaster|^(Eagle) board of review/.exec(t); const n = m && (m[1] || m[2]); return n ? `<img class="plan-rank" src="img/ranks/${n.toLowerCase().replace(' ', '-')}.svg" width="18" height="18" alt="">` : ''; };
      rest.forEach((e) => li.push(`${rankIcon(e.text)}${e.kind === 'deadline' ? '<strong class="text-danger">' : (e.kind === 'rank' || e.kind === 'early') ? '<strong>' : ''}${e.kind === 'camp' || e.kind === 'campweek' ? '<span class="plan-camp">⛺ ' + esc(e.text) + '</span>' : esc(e.text)}${e.kind === 'deadline' || e.kind === 'rank' || e.kind === 'early' ? '</strong>' : ''} ${e.kind === 'camp' || e.kind === 'campweek' ? '' : `<span class="text-body-secondary${e.kind === 'deadline' ? ' no-print' : ''}">(${E.fmt(e.d)})</span>`}${e.after ? ` <span class="plan-age"><img class="plan-age-ico" src="img/ranks/eagle.svg" alt="">${esc(e.after)}</span>` : ''}`));
      const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      return `<div class="plan-month${items.some((e) => e.kind === 'deadline') ? ' deadline' : ''}"><h3>${label}</h3><ul class="small">${li.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
    }).join('') + later;
  }

  // ---------- Calendar file (.ics), all-day events ----------
  function ics() {
    const ev = (events() || []).filter((e) => e.kind !== 'campweek'); // the troop knows the real camp dates
    if (!ev.length) return;
    const d8 = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const icsEsc = (s) => s.replace(/[\\;,]/g, (c) => '\\' + c);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eagle Scout Calculator//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Eagle plan'];
    // Say which pace the dates follow (goal date or fastest), as the plan on the page does
    const p = paceInfo();
    const desc = `From the Eagle Scout Calculator plan (an estimate), paced toward ${p ? p.label : 'the fastest path'}.`, ask = ' Merit badges depend on counselors, who are volunteers: ask early when this one is offered, and sign up then.';
    ev.forEach((e, i) => {
      const next = new Date(+e.d + DAY);
      lines.push('BEGIN:VEVENT', `UID:eagle-${stamp}-${i}@eaglescoutcalculator`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${d8(e.d)}`, `DTEND;VALUE=DATE:${d8(next)}`, `SUMMARY:${icsEsc('Eagle: ' + e.text)}`,
        `DESCRIPTION:${icsEsc(desc + (e.kind === 'badge' && e.text.startsWith('Start ') ? ask : ''))}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    download('eagle-plan.ics', lines.join('\r\n'), 'text/calendar');
  }

  document.addEventListener('DOMContentLoaded', () => {
    wireTransfer();
    $('#ics-btn')?.addEventListener('click', ics);
    $('#plan-summer')?.addEventListener('change', (e) => E.setField('summer', ['jul', 'julaug'].includes(e.target.value) ? e.target.value : ''));
    $('#plan-note')?.addEventListener('click', (e) => { if (e.target.id === 'pace-goal') E.setField('pace', 'goal'); });
    $('#plan-pace')?.addEventListener('change', (e) => E.setField('pace', ['avg', 'fast'].includes(e.target.value) ? e.target.value : 'goal'));
    renderPlan();
  });
  document.addEventListener('eagle:render', renderPlan);
  document.addEventListener('eagle:render', updateTransferCard);
  window.EagleExtras = { clean, events, paperEvents, openLink, toB64, planHtml, familyMessage, paceInfo, schedule, planNote, setPace: (m) => E.setField('pace', m) };
})();
