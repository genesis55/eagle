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
    const out = { name: E.cleanName(d.name), birthday: isDate(d.birthday) ? d.birthday : '', grade: /^(5|6|7|8|9|10|11|12)$/.test(String(d.grade)) ? String(d.grade) : '',
      rank: int(d.rank, 0, 7), rankDates: {}, eagleMB: {}, otherMB: int(d.otherMB, 0, 200), targetEagle: isDate(d.targetEagle) ? d.targetEagle : '',
      project: int(d.project, 0, E.PROJECT.length - 1), weights: {}, parallel: int(d.parallel || 2, 1, 6), porStart: isDate(d.porStart) ? d.porStart : '' };
    Object.entries(d.rankDates || {}).forEach(([k, v]) => { if (/^[1-7]$/.test(k) && isDate(v)) out.rankDates[k] = v; });
    E.BADGES.forEach(([slot, names]) => {
      const v = (d.eagleMB || {})[slot];
      if (v && names.includes(v.name)) out.eagleMB[slot] = { name: v.name, date: isDate(v.date) ? v.date : '' };
    });
    Object.entries(d.weights || {}).forEach(([k, v]) => { if (typeof k === 'string' && k.length < 60 && isFinite(+v) && v !== '') out.weights[k] = Math.max(0, Math.min(2000, +v)); });
    return out;
  }

  // ---------- Transfer ----------
  const msg = (t, bad) => { const m = $('#transfer-msg'); if (m) { m.textContent = t; m.className = 'small align-self-center ' + (bad ? 'text-danger' : 'text-success'); } };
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
    $('#export-file')?.addEventListener('click', () => {
      const cur = E.current();
      download('eagle-scout-data.json', JSON.stringify({ app: 'eagle-scout-calculator', version: 1, savedAt: new Date().toISOString(), data: cur.state }, null, 1), 'application/json');
      msg('Saved. Open the file on the other device with "Open a saved file".');
    });
    $('#import-file')?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 200000) { msg('That file is too big to be scout data.', true); return; }
      try { const j = JSON.parse(await f.text()); load(j.data || j, 'file'); } catch (err) { msg('Could not read that file.', true); }
    });
    $('#email-link')?.addEventListener('click', () => {
      const { subject, body } = familyMessage();
      location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      msg('Your email app opened with the message. Add the parent or guardian as the recipient.');
    });
    $('#text-link')?.addEventListener('click', () => {
      location.href = `sms:?&body=${encodeURIComponent(familyMessage().body)}`;
      msg('Your messages app opened with the link. Send it to the parent or guardian.');
    });
    $('#copy-link')?.addEventListener('click', async () => {
      const link = shareLink();
      try { await navigator.clipboard.writeText(link); msg('Link copied. Open it on the other device; the data stays after the # and is never sent to the site.'); }
      catch (err) { prompt('Copy this link:', link); }
    });
    openLink(location.hash);
  }
  // Links never carry the name (they get texted, emailed and forwarded); files keep it.
  const shareLink = () => { const st = E.current().state; delete st.name; return location.origin + location.pathname + '#d=' + toB64(JSON.stringify(st)); };
  function familyMessage() {
    return { subject: 'Eagle Scout progress and plan',
      body: `Here is your scout's Eagle Scout progress and plan from the Eagle Scout Calculator, from our latest troop report. Open the link to see it in your browser; the details travel inside the link, not through a website, so please don't forward it.\n\n${shareLink()}\n\nIt is a snapshot: I will send a new link after the next report.` };
  }
  // The card speaks to a family on My Scout, and to a leader when a troop scout is open
  function updateTransferCard() {
    const v = E.current().viewing, set = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    set('#transfer-title', v ? "Send this scout's plan to the family" : 'Use this scout on another device');
    const note = $('#transfer-note');
    if (note) note.innerHTML = v
      ? '<strong>Send this to the scout\'s parent or guardian</strong>, not to the scout alone (Youth Protection: no one-on-one messages with youth). The link holds the birthday, rank dates and badges from the troop report, but no name; nothing goes through a server, and anyone with the link can see them. Email it and Text it open your own app; you choose the recipient.'
      : 'Nothing goes through a server. A file you save (it keeps the name), or a link whose data sits after the <code>#</code> (browsers never send that part to the website; links leave the name out). Anyone with the link or file can see the scout\'s dates and badges, so share it only with family.';
    set('#copy-link', v ? "Copy link for this scout's family" : 'Copy a link for another device');
    ['#email-link', '#text-link'].forEach((id) => { const el = $(id); if (el) el.hidden = !v; });
    const imp = $('label[for="import-file"]'); if (imp) imp.hidden = v;
  }
  // Opening a share link (#d=…): load it, then drop it from the address bar
  function openLink(hash) {
    if (!hash || !hash.startsWith('#d=')) return;
    history.replaceState(null, '', location.pathname + location.search);
    try { load(JSON.parse(fromB64(hash.slice(3))), 'link'); } catch (err) { msg('That link is damaged or incomplete.', true); }
  }

  // ---------- Plan: dated steps on the fastest path ----------
  function events() {
    const cur = E.current(), o = cur.o, st = cur.state;
    if (!o || o.r >= 7 || o.status.key === 'aged') return null;
    const t = E.today(), ev = [];
    const at = (d) => new Date(Math.max(+d, +t));
    const add = (d, text, kind) => ev.push({ d: at(d), text, kind: kind || 'step' });
    // Badges: longest first, a fixed number at once (Badges worked on at once)
    const slots = Array(o.par).fill(+t);
    [...o.missing].sort((a, b) => b.days - a.days).forEach((m) => {
      const i = slots.indexOf(Math.min(...slots)), start = slots[i], end = start + m.days * DAY;
      slots[i] = end;
      // Pick-one groups: name every choice, e.g. "Swimming, Hiking or Cycling (pick one)"
      const base = m.name.replace(' (or other)', ''), grp = E.CORE.find(([, ns]) => ns.length > 1 && ns.includes(base));
      const n = m.name === 'Elective' ? 'an elective badge' : grp ? grp[1].slice(0, -1).join(', ') + ' or ' + grp[1][grp[1].length - 1] + ' (pick one)' : base;
      add(new Date(start), `Start ${n}${m.days >= 90 ? ' (about 90 days of tracking)' : ''}`, 'badge');
      add(new Date(end), `Finish ${n}`, 'badge');
    });
    o.rankParts.forEach((p) => add(p.date, `Earliest ${p.rank} (Scoutmaster conference and board of review)`, 'rank'));
    if (o.r >= 4 && !st.porStart) add(t, `Ask for a position of responsibility: ${E.RANKS[o.r + 1]} needs ${E.RULES[o.r + 1].tenure} months in one`, 'rank');
    if (st.project < 3) {
      const ps = o.r >= 6 ? t : o.lifeDate;
      if (st.project < 2) add(ps, 'Eagle project: choose the idea and write the proposal for approval', 'project');
      add(o.projectEnd, 'Eagle project done; write the project report', 'project');
    }
    if (o.lifeTenureEnd > t) add(o.lifeTenureEnd, '6 months as Life done', 'rank');
    add(o.ready, 'All requirements done: Eagle application, references and Scoutmaster conference', 'rank');
    add(o.eagle, 'Eagle board of review (about 2 weeks after the paperwork)', 'rank');
    if (cur.bm && cur.bm > t) add(cur.bm, `Average Eagle age (${E.NORM()})`, 'goal');
    const lastDay = new Date(+cur.dl - DAY);
    add(lastDay, 'Last day to finish everything except the board of review (the day before the 18th birthday)', 'deadline');
    return ev.sort((a, b) => a.d - b.d || (a.kind === 'deadline') - (b.kind === 'deadline'));
  }

  function renderPlan() {
    const box = $('#plan');
    if (!box) return;
    const ev = events(), cur = E.current();
    $('#ics-btn').hidden = !ev;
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
      rest.forEach((e) => li.push(`${e.kind === 'deadline' ? '<strong class="text-danger">' : e.kind === 'rank' ? '<strong>' : ''}${esc(e.text)}${e.kind === 'deadline' || e.kind === 'rank' ? '</strong>' : ''} <span class="text-body-secondary">(${E.fmt(e.d)})</span>`));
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
    ev.forEach((e, i) => {
      const next = new Date(+e.d + DAY);
      lines.push('BEGIN:VEVENT', `UID:eagle-${stamp}-${i}@eaglescoutcalculator`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${d8(e.d)}`, `DTEND;VALUE=DATE:${d8(next)}`, `SUMMARY:${icsEsc('Eagle: ' + e.text)}`,
        'DESCRIPTION:From the Eagle Scout Calculator plan (estimate\\, fastest path with no breaks).', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    download('eagle-plan.ics', lines.join('\r\n'), 'text/calendar');
  }

  document.addEventListener('DOMContentLoaded', () => {
    wireTransfer();
    $('#ics-btn')?.addEventListener('click', ics);
    renderPlan();
  });
  document.addEventListener('eagle:render', renderPlan);
  document.addEventListener('eagle:render', updateTransferCard);
  window.EagleExtras = { clean, events, openLink, toB64, planHtml, familyMessage };
})();
