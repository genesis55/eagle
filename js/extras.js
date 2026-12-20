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
    E.replaceState(s); msg(`Loaded from the ${from} and saved in this browser.`);
  }
  function wireTransfer() {
    $('#export-file')?.addEventListener('click', async () => {
      const data = await protect(clean(E.current().state)); // clean() also drops leftover fields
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
  // Goal = the scout's target Eagle date if set; otherwise age 16½ (a cushion before 18);
  // if 16½ can no longer be reached, about 4 months before the 18th birthday. "Fastest" keeps the minimum path.
  function paceInfo(cur) {
    cur = cur || E.current();
    const o = cur.o, st = cur.state, t = E.today();
    if (!o || o.r >= 7) return null;
    const F = o.eagle, bd = E.parse(st.birthday), tg = E.parse(st.targetEagle);
    const fast = { factor: 1, goal: F, label: 'the fastest path the rules allow, with no breaks', warn: '' };
    const pace = st.pace || 'goal';
    if (pace === 'fast') return Object.assign(fast, { mode: 'fast' });
    let G, label, warn = '';
    if (pace === 'avg') {
      const A = o.bm; // date at the average Eagle age
      if (A && A > F) { G = A; label = `the average Eagle age (${E.fmt(A)})`; }
      else { G = F; label = 'the fastest path (the average Eagle age is too soon)'; warn = `The average Eagle age${A ? ` (${E.fmt(A)})` : ''} is earlier than the fastest possible Eagle (${E.fmt(F)}), so this is the fastest plan.`; }
      return { mode: 'avg', factor: Math.max(1, (G - t) / Math.max(DAY, F - t)), goal: G, label, warn };
    }
    if (tg && tg > t) {
      if (tg >= F) { G = tg; label = `your target Eagle date, ${E.fmt(tg)}`; }
      else { G = F; label = 'the fastest path (your target date is too soon)'; warn = `The target Eagle date (${E.fmt(tg)}) is earlier than the fastest possible Eagle (${E.fmt(F)}), so this is the fastest plan. Talk with your Scoutmaster about a new target.`; }
    } else {
      // No target: age 16½. If that is too soon, the plan uses the fastest path; a new target date changes it
      const g16 = E.addMonths(bd, 198);
      if (g16 > F) { G = g16; label = `age 16½ (${E.fmt(g16)}), which leaves a cushion before 18`; }
      else { G = F; label = 'the fastest path (age 16½ is too soon)'; warn = 'Age 16½ can no longer be met, so this is the fastest plan. Set a target Eagle date on Your Data to plan for a later date.'; }
    }
    const factor = Math.max(1, (G - t) / Math.max(DAY, F - t));
    return { mode: 'goal', factor, goal: G, label, warn };
  }

  // ---------- Plan: dated steps toward the goal ----------
  function events() {
    const cur = E.current(), o = cur.o, st = cur.state;
    if (!o || o.r >= 7 || o.status.key === 'aged') return null;
    const t = E.today(), ev = [];
    const at = (d) => new Date(Math.max(+d, +t));
    const add = (d, text, kind) => ev.push({ d: at(d), text, kind: kind || 'step' });
    // Badges: longest first, a fixed number at once (Badges worked on at once)
    const slots = Array(o.par).fill(+t);
    // Typical order (as listed), unless that would finish the badges too late for the goal: then the longest go first
    const p0 = paceInfo(cur);
    const core = E.orderedCore(st), rankOf = (m) => { const b = m.name.replace(' (or other)', ''), i = core.findIndex(([, ns]) => ns.includes(b)); return i < 0 ? 99 : i; };
    const span = (list) => { const sl = Array(o.par).fill(0); list.forEach((m) => { const k = sl.indexOf(Math.min(...sl)); sl[k] += m.days; }); return Math.max(0, ...sl); };
    const longest = [...o.missing].sort((a, b) => b.days - a.days), typical = [...o.missing].sort((a, b) => rankOf(a) - rankOf(b));
    const roomDays = p0 ? (p0.goal - t) / DAY / Math.max(1, p0.factor) : 0; // badge days that still fit before the goal, before stretching
    const order = p0 && p0.mode !== 'fast' && span(typical) <= Math.max(span(longest), roomDays * 0.8) ? typical : longest;
    order.forEach((m) => {
      const i = slots.indexOf(Math.min(...slots)), start = slots[i], end = start + m.days * DAY;
      slots[i] = end;
      // Pick-one groups: name every choice, e.g. "Swimming, Hiking or Cycling (pick one)"
      const base = m.name.replace(' (or other)', ''), grp = E.CORE.find(([, ns]) => ns.length > 1 && ns.includes(base));
      const n = m.name === 'Elective' ? 'an elective badge' : grp ? grp[1].slice(0, -1).join(', ') + ' or ' + grp[1][grp[1].length - 1] + ' (pick one)' : base;
      add(new Date(start), `Start ${n}${m.days >= 90 ? ' (about 90 days of tracking)' : ''}`, 'badge');
      add(new Date(end), `Finish ${n}`, 'badge');
    });
    // Tenderfoot to First Class: kept at the quick pace (most troops aim for First Class in the first year); only later steps stretch to the goal
    o.rankParts.forEach((p) => add(p.date, `${p.rank}: Scoutmaster conference and board of review`, ['Tenderfoot', 'Second Class', 'First Class'].includes(p.rank) ? 'early' : 'rank'));
    if (o.r >= 4 && !st.porStart) add(t, `Ask for a position of responsibility: ${E.RANKS[o.r + 1]} needs ${E.RULES[o.r + 1].tenure} months in one`, 'rank');
    if (st.project < 3) {
      const ps = o.r >= 6 ? t : o.lifeDate;
      if (st.project < 2) add(ps, 'Eagle project: choose the idea and write the proposal for approval', 'project');
      add(o.projectEnd, 'Eagle project done; write the project report', 'project');
    }
    if (o.lifeTenureEnd > t) add(o.lifeTenureEnd, '6 months as Life done', 'rank');
    add(o.ready, 'All requirements done: Eagle application, references and Scoutmaster conference', 'rank');
    add(o.eagle, 'Eagle board of review (about 2 weeks after the paperwork)', 'rank');
    // Spread the work evenly out to the goal: every step moves later by the same proportion, never earlier
    const p = paceInfo(cur);
    if (p && p.factor > 1) ev.forEach((e) => { if (['badge', 'rank', 'project'].includes(e.kind) && !e.text.startsWith('Ask for')) e.d = new Date(+t + (e.d - t) * p.factor); });
    // Summer break (this scout's troop): no Scoutmaster conferences or boards of review then; they move to the first weeks after
    const brk = st.summer === 'jul' ? [6] : st.summer === 'julaug' ? [6, 7] : [];
    if (brk.length) ev.forEach((e) => {
      if (!/board of review/.test(e.text) || !brk.includes(e.d.getMonth())) return;
      e.d = new Date(e.d.getFullYear(), brk[brk.length - 1] + 1, 7); e.text += ' (after the summer break)';
    });
    if (cur.bm && cur.bm > t) add(cur.bm, `Average Eagle age (${E.NORM()})`, 'goal');
    const lastDay = new Date(+cur.dl - DAY);
    add(lastDay, 'Last day to finish everything except the board of review (the day before the 18th birthday)', 'deadline');
    return ev.sort((a, b) => a.d - b.d || (a.kind === 'deadline') - (b.kind === 'deadline'));
  }

  // Shown above the plan and on the printout
  function planNote() {
    const p = paceInfo(); if (!p) return '';
    return `<p class="plan-note small mb-2"><strong>Goal: Eagle by ${E.fmt(p.goal)}.</strong> Missed a date? That's normal: update Your Data and the plan resets from today.</p>`;
  }
  // The menu shows what the plan really uses: a choice that can no longer be met (its date is earlier than
  // the fastest possible Eagle) is greyed out as "too late", and the plan then runs on Fastest.
  function syncPace(sel, cur) {
    const F = cur.o && cur.o.eagle;
    const reachable = (m) => { const p = paceInfo(Object.assign({}, cur, { state: Object.assign({}, cur.state, { pace: m }) })); return p && p.goal > F; };
    const names = { goal: 'My goal (target date, or age 16½)', avg: `Average Eagle age (${E.NORM ? E.NORM() : '17.2'})`, fast: 'Fastest possible' };
    let any = false;
    ['goal', 'avg'].forEach((m) => { const opt = sel.querySelector(`option[value=${m}]`), ok = reachable(m); any = any || ok; opt.disabled = !ok; opt.textContent = names[m] + (ok ? '' : ': too late'); });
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
    box.innerHTML = ev ? planHtml(ev)
      : `<p class="small mb-0">${!cur.o ? 'Enter a birthday in <strong>Your Data</strong> to see a month-by-month plan.' : cur.o.r >= 7 ? 'Eagle earned: no plan needed. Congratulations!' : 'The 18th birthday has passed.'}</p>`;
  }
  function planHtml(ev) {
    ev = ev || events();
    if (!ev) return '';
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
      if (starts.length) li.push(`<strong>Start:</strong> ${names(starts, 6)}`);
      if (ends.length) li.push(`<strong>Finish:</strong> ${names(ends, 7)}`);
      // A small rank badge where a rank is reached, to spot each rank's date at a glance
      const rankIcon = (t) => { const m = /^(Tenderfoot|Second Class|First Class|Star|Life): Scoutmaster|^(Eagle) board of review/.exec(t); const n = m && (m[1] || m[2]); return n ? `<img class="plan-rank" src="img/ranks/${n.toLowerCase().replace(' ', '-')}.svg" width="18" height="18" alt="">` : ''; };
      rest.forEach((e) => li.push(`${rankIcon(e.text)}${e.kind === 'deadline' ? '<strong class="text-danger">' : (e.kind === 'rank' || e.kind === 'early') ? '<strong>' : ''}${esc(e.text)}${e.kind === 'deadline' || e.kind === 'rank' || e.kind === 'early' ? '</strong>' : ''} <span class="text-body-secondary${e.kind === 'deadline' ? ' no-print' : ''}">(${E.fmt(e.d)})</span>`));
      const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      return `<div class="plan-month${items.some((e) => e.kind === 'deadline') ? ' deadline' : ''}"><h3>${label}</h3><ul class="small">${li.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
    }).join('');
  }

  // ---------- Calendar file (.ics), all-day events ----------
  function ics() {
    const ev = events();
    if (!ev) return;
    const d8 = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const icsEsc = (s) => s.replace(/[\\;,]/g, (c) => '\\' + c);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eagle Scout Calculator//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Eagle plan'];
    // Say which pace the dates follow (goal date or fastest), as the plan on the page does
    const p = paceInfo();
    const desc = `From the Eagle Scout Calculator plan (an estimate), paced toward ${p ? p.label : 'the fastest path'}.`;
    ev.forEach((e, i) => {
      const next = new Date(+e.d + DAY);
      lines.push('BEGIN:VEVENT', `UID:eagle-${stamp}-${i}@eaglescoutcalculator`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${d8(e.d)}`, `DTEND;VALUE=DATE:${d8(next)}`, `SUMMARY:${icsEsc('Eagle: ' + e.text)}`,
        `DESCRIPTION:${icsEsc(desc)}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    download('eagle-plan.ics', lines.join('\r\n'), 'text/calendar');
  }

  document.addEventListener('DOMContentLoaded', () => {
    wireTransfer();
    $('#ics-btn')?.addEventListener('click', ics);
    $('#plan-summer')?.addEventListener('change', (e) => E.setField('summer', ['jul', 'julaug'].includes(e.target.value) ? e.target.value : ''));
    $('#plan-pace')?.addEventListener('change', (e) => E.setField('pace', ['avg', 'fast'].includes(e.target.value) ? e.target.value : 'goal'));
    renderPlan();
  });
  document.addEventListener('eagle:render', renderPlan);
  document.addEventListener('eagle:render', updateTransferCard);
  window.EagleExtras = { clean, events, openLink, toB64, planHtml, familyMessage, paceInfo, planNote, setPace: (m) => E.setField('pace', m) };
})();
