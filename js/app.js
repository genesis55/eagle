/* Eagle Scout Calculator — plain JS, no build step. */
(function () {
  'use strict';
  if (window.EagleTheme) EagleTheme.sync(); // chart colors, now that Chart.js is loaded

  // ---------- Constants ----------
  const RANKS = ['No Rank', 'Scout', 'Tenderfoot', 'Second Class', 'First Class', 'Star', 'Life', 'Eagle'];
  // Per rank (index 1..7): total badges, Eagle-required badges, months of tenure in previous rank, typical months after previous rank
  const RULES = {
    1: { mb: 0, emb: 0, tenure: 0, typical: 0 },
    // No time-in-rank rule below Star, but campouts and skills realistically take about 4 months a rank (First Class about a year after joining)
    2: { mb: 0, emb: 0, tenure: 0, typical: 4 },
    3: { mb: 0, emb: 0, tenure: 0, typical: 4 },
    4: { mb: 0, emb: 0, tenure: 0, typical: 4 },
    5: { mb: 6, emb: 4, tenure: 4, typical: 9 },
    6: { mb: 11, emb: 7, tenure: 6, typical: 12 },
    7: { mb: 21, emb: 13, tenure: 6, typical: 18 },
  };
  const RANK_NOTES = {
    1: 'Learn the Scout Oath, Law, motto and slogan, the Scout sign and salute, and basic knots; complete a Scoutmaster conference.',
    2: 'Camping, cooking, first aid, knots, fitness tracking over 30 days, and your first service hours.',
    3: 'More camping, map and compass, swimming ability, first aid, and service.',
    4: 'Plan a menu and cook for your patrol, orienteering, swimming test, first aid, and more outings.',
    5: 'Earn 6 merit badges (4 Eagle-required), 4 months active as First Class, a position of responsibility, and 6 service hours.',
    6: 'Earn 11 merit badges total (7 Eagle-required), 6 months active as Star, a position of responsibility, 6 service hours, and teach a skill.',
    7: 'Earn 21 merit badges (13 Eagle-required); be active for 6 months as Life, serving 6 months in a position of responsibility; show Scout spirit; plan and lead an Eagle service project; and have a Scoutmaster conference, all before the 18th birthday. The board of review can be held up to 24 months after the 18th birthday.',
  };
  // The 13 Eagle-required slots. Citizenship in Society is not one of them: an earned one counts as an elective (see migrate).
  // Grouped slots accept one of several badges.
  const BADGES = [ // in the order most scouts earn them: outdoor and safety badges first, life-skills badges (long tracking) last
    ['l', ['Swimming', 'Hiking', 'Cycling']],
    ['a', ['First Aid']],
    ['m', ['Camping']],
    ['g', ['Cooking']],
    ['j', ['Environmental Science', 'Sustainability']],
    ['i', ['Emergency Preparedness', 'Lifesaving']],
    ['b', ['Citizenship in the Community']],
    ['c', ['Citizenship in the Nation']],
    ['f', ['Communication']],
    ['e', ['Citizenship in the World']],
    ['h', ['Personal Fitness']],
    ['n', ['Family Life']],
    ['k', ['Personal Management']],
  ];
  const CORE = BADGES; // the 13 Eagle-required slots (a slot with several names: any one of them)
  // The Eagle-required badges in this scout's chosen order (or the typical order)
  const orderedCore = (s) => { const o = (s || state).mbOrder; return Array.isArray(o) ? o.map((l) => CORE.find((b) => b[0] === l)).filter(Boolean) : CORE.slice(); };
  // Typical days to finish each badge (tracking requirements make some long). Editable on the On Track tab.
  const DEFAULT_WEIGHTS = {
    'First Aid': 30, 'Citizenship in the Community': 30, 'Citizenship in the Nation': 30,
    'Citizenship in the World': 30, 'Communication': 30,
    'Cooking': 60, 'Personal Fitness': 90, 'Emergency Preparedness': 30, 'Lifesaving': 30,
    'Environmental Science': 45, 'Sustainability': 45, 'Personal Management': 90,
    'Swimming': 30, 'Hiking': 60, 'Cycling': 60, 'Camping': 60, 'Family Life': 90,
    'Elective (each)': 21,
  };
  // Artwork: one map from badge/rank name to image path. Swap a path here to use other images.
  const IMAGES = {
    'First Aid': 'img/badges/first-aid.svg',
    'Citizenship in the Community': 'img/badges/cit-community.svg',
    'Citizenship in the Nation': 'img/badges/cit-nation.svg',
    'Citizenship in the World': 'img/badges/cit-world.svg',
    'Communication': 'img/badges/communication.svg',
    'Cooking': 'img/badges/cooking.svg',
    'Personal Fitness': 'img/badges/personal-fitness.svg',
    'Emergency Preparedness': 'img/badges/emergency-prep.svg',
    'Lifesaving': 'img/badges/lifesaving.svg',
    'Environmental Science': 'img/badges/environmental-science.svg',
    'Sustainability': 'img/badges/sustainability.svg',
    'Personal Management': 'img/badges/personal-management.svg',
    'Swimming': 'img/badges/swimming.svg',
    'Hiking': 'img/badges/hiking.svg',
    'Cycling': 'img/badges/cycling.svg',
    'Camping': 'img/badges/camping.svg',
    'Family Life': 'img/badges/family-life.svg',
    'Elective': 'img/badges/elective.svg',
    'Scout': 'img/ranks/scout.svg',
    'Tenderfoot': 'img/ranks/tenderfoot.svg',
    'Second Class': 'img/ranks/second-class.svg',
    'First Class': 'img/ranks/first-class.svg',
    'Star': 'img/ranks/star.svg',
    'Life': 'img/ranks/life.svg',
    'Eagle': 'img/ranks/eagle.svg',
  };
  const icon = (name, cls) => IMAGES[name] ? `<img src="${IMAGES[name]}" alt="" class="${cls}" width="32" height="32">` : '';
  const PROJECT_DAYS = [180, 150, 120, 45, 0]; // remaining project days by stage
  const EARLY_MONTHS = 4;                        // realistic months per rank Tenderfoot..First Class, also on the fastest path
  const LOWER_RANK_DAYS = EARLY_MONTHS * 30.44;  // days per remaining rank below Star (Scout itself: about a month)
  const BOARD_DAYS = 14;                       // paperwork + board of review
  const PROJECT = ['Not started', 'Idea chosen', 'Proposal approved', 'Project done', 'Report signed off'];
  const STORE_KEY = 'eagleDashboard.v1';
  const YEAR_MS = 365 * 24 * 3600 * 1000;
  const DAY_MS = 24 * 3600 * 1000;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ---------- State ----------
  const blank = () => ({ name: '', lastInitial: '', pace: 'goal', birthday: '', grade: '', rank: 0, rankDates: {}, eagleMB: {}, otherMB: 0, targetEagle: '', project: 0, weights: {}, parallel: 2, porStart: '', electives: [], summer: '', mbOrder: null });
  let state = blank();
  const EXAMPLE_NAME = 'Sam (example)';

  // ---------- Storage (localStorage, 365-day expiry; cookie fallback) ----------
  function storageOK() {
    try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return true; } catch (e) { return false; }
  }
  const useLS = storageOK();

  let viewing = false; // true while a troop scout is shown: their data is kept only for this visit
  /* Troop scouts, by a key made from a hash of the BSA ID (the ID itself is never kept).
     troopLast: the scout's last state while this tab is open. Settings (pace, summer break, badge order)
     also stay on this device, so they survive a new troop report; the year-without-use rule applies. */
  const PREF_KEYS = ['pace', 'summer', 'mbOrder'], PREFS_KEY = 'eagleScoutCalculator.scoutPrefs';
  const troopLast = {};
  const readPrefs = () => { try { const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); return p && typeof p === 'object' ? p : {}; } catch (e) { return {}; } };
  function scoutPrefs(key) {
    const all = readPrefs(), p = all[key]; if (!p) return null;
    if (!p.t || Date.now() - p.t > YEAR_MS) { delete all[key]; try { localStorage.setItem(PREFS_KEY, JSON.stringify(all)); } catch (e) { /* full */ } return null; }
    return p;
  }
  // A scout's key changed (a new way of making keys): carry their remembered settings over
  function movePrefs(from, to) {
    if (!useLS || !from || !to || from === to) return;
    const all = readPrefs(); if (!all[from]) return;
    if (!all[to]) all[to] = all[from];
    delete all[from]; try { localStorage.setItem(PREFS_KEY, JSON.stringify(all)); } catch (e) { /* full */ }
  }
  function keepPrefs(key, s) {
    if (!useLS || !key) return;
    const all = readPrefs(), p = { t: Date.now() }; PREF_KEYS.forEach((k) => { p[k] = s[k]; });
    all[key] = p; try { localStorage.setItem(PREFS_KEY, JSON.stringify(all)); } catch (e) { /* full */ }
  }
  function save() {
    if (viewing) { if (state.key) { troopLast[state.key] = JSON.parse(JSON.stringify(state)); keepPrefs(state.key, state); } return; }
    const rec = JSON.stringify({ savedAt: Date.now(), data: state });
    if (useLS) {
      localStorage.setItem(STORE_KEY, rec);
    } else {
      document.cookie = STORE_KEY + '=' + encodeURIComponent(rec) + '; max-age=' + (365 * 24 * 3600) + '; path=/; SameSite=Lax';
    }
    showSaved(Date.now());
  }
  function load() {
    let raw = null;
    if (useLS) raw = localStorage.getItem(STORE_KEY);
    else {
      const m = document.cookie.match(new RegExp('(?:^|; )' + STORE_KEY.replace('.', '\\.') + '=([^;]*)'));
      if (m) raw = decodeURIComponent(m[1]);
    }
    if (!raw) return null;
    try {
      const rec = JSON.parse(raw);
      if (!rec.savedAt || Date.now() - rec.savedAt > YEAR_MS) { clearStore(); return null; }
      return rec;
    } catch (e) { clearStore(); return null; }
  }
  // The troop's Eagle goal age (years): one number the plans and status use. 16½ by default; the national average
  // (about 17.2) is only a fact to compare with. Kept on this device with the same one-year expiry.
  const esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const NORM_KEY = 'eagleScoutCalculator.avgAge', NORM_DEFAULT = 16.5, NATIONAL_AGE = 17.2;
  let avgAge = NORM_DEFAULT;
  try {
    const rec = useLS && JSON.parse(localStorage.getItem(NORM_KEY) || 'null');
    if (rec && Date.now() - rec.savedAt < 365 * DAY_MS && rec.v >= 14 && rec.v < 18) avgAge = rec.v;
    else if (rec && useLS) localStorage.removeItem(NORM_KEY);
  } catch (e) { /* ignore */ }
  const NORM = () => (Math.abs(avgAge % 1 - 0.5) < 1e-9 ? `${Math.floor(avgAge)}½` : String(+avgAge.toFixed(2))); // 16.5 shows as 16½
  // Velocity explodes as the norm date nears; above 5 the exact number means nothing.
  const velTxt = (v) => (!isFinite(v) ? '∞' : v > 5 ? '5+' : v.toFixed(2));
  function setAvgAge(v) {
    avgAge = v;
    if (!useLS) return;
    if (v === NORM_DEFAULT) localStorage.removeItem(NORM_KEY);
    else localStorage.setItem(NORM_KEY, JSON.stringify({ v, savedAt: Date.now() }));
  }

  function clearStore() {
    if (useLS) localStorage.removeItem(STORE_KEY);
    document.cookie = STORE_KEY + '=; max-age=0; path=/';
  }
  function showSaved(ts) {
    const exp = new Date(ts + YEAR_MS);
    $('#saved-text').textContent = 'Saved on this device until ' + fmt(exp) + (useLS ? '' : ' (cookie)') + '. Each visit extends it; after a year without use it is erased.';
  }

  // ---------- Date helpers ----------
  const parse = (s) => { if (!s) return null; const d = new Date(s + 'T00:00:00'); return isNaN(d) ? null : d; };
  const addMonths = (d, m) => { const r = new Date(d); r.setMonth(r.getMonth() + Math.round(m)); return r; };
  const monthsBetween = (a, b) => (b - a) / (DAY_MS * 30.4375);
  const fmt = (d) => d ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '–';
  const iso = (d) => d.toISOString().slice(0, 10);
  // Today as year-month-day in local time, for file names (sorts in date order)
  const fileDate = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  function age(bd) {
    const t = today();
    let y = t.getFullYear() - bd.getFullYear();
    let m = t.getMonth() - bd.getMonth();
    if (t.getDate() < bd.getDate()) m--;
    if (m < 0) { y--; m += 12; }
    return { y, m };
  }
  // '13 years 6 months', or '13 years' when the months are 0
  const yearsMonths = (a) => `${a.y} year${a.y === 1 ? '' : 's'}${a.m % 12 ? ` ${a.m} month${a.m === 1 ? '' : 's'}` : ''}`;
  function ymText(months) {
    if (months <= 0) return '0 months';
    const y = Math.floor(months / 12), m = Math.floor(months % 12);
    return y && !m ? y + ' yr' : (y ? y + ' yr ' : '') + m + ' mo';
  }

  // ---------- Derived numbers ----------
  function counts() {
    // emb: Eagle-required badges done (of 13). other: every other badge (electives; Citizenship in Society is one since 2024).
    // Eagle needs 21: the 13 required plus 8 others, so electives past 8 count in the total but not toward Eagle.
    const emb = CORE.filter(([letter]) => state.eagleMB[letter]).length;
    const other = Math.max(0, parseInt(state.otherMB, 10) || 0);
    return { emb, other, total: emb + other, towardEagle: emb + Math.min(other, 8) };
  }
  function overallPct() {
    const r = +state.rank;
    const rankPct = r <= 4 ? r * 12.5 : r <= 6 ? 50 + (r - 4) * 15 : 100;
    const mbPct = Math.min(100, counts().towardEagle / 21 * 100);
    return Math.round(rankPct * 0.5 + mbPct * 0.5);
  }
  function deadline() { const bd = parse(state.birthday); if (!bd) return null; const d = new Date(bd); d.setFullYear(d.getFullYear() + 18); return d; }

  /* Only for the chart when no birthday is entered; with one, every screen uses EagleExtras.schedule().
     Projection: from the last earned rank forward, typical gaps (never below tenure), squeezed
     to fit before the 18th birthday (or target date) when needed. */
  function projection() {
    const r = +state.rank;
    const dl = deadline();
    const t = today();
    let lastDate = parse(state.rankDates[r]) || (r > 0 ? t : null);
    if (r === 0) lastDate = t;
    const goal = parse(state.targetEagle) || (dl ? addMonths(dl, -1) : null);
    const pts = [{ x: lastDate, y: r }];
    if (r >= 7) return { pts, eagle: lastDate, fits: true };
    const steps = [];
    // Minimum months per step also covers badges still needed (about 1 a month) and, for Eagle, the project.
    let have = counts().towardEagle;
    const projectMonths = [6, 5, 4, 2, 0][state.project] || 0;
    for (let k = r + 1; k <= 7; k++) {
      if (k === 1) { steps.push({ k, typ: 1, min: 0 }); continue; }
      const needMB = Math.max(0, RULES[k].mb - have);
      have = Math.max(have, RULES[k].mb);
      const work = k === 7 ? Math.max(projectMonths, needMB + 1) : needMB;
      const min = Math.max(RULES[k].tenure, work, k <= 4 ? EARLY_MONTHS : 0);
      steps.push({ k, typ: Math.max(RULES[k].typical, min), min, work });
    }
    const typSum = steps.reduce((s, x) => s + x.typ, 0);
    let scale = 1;
    const start = lastDate < t ? t : lastDate;
    if (goal) {
      const avail = monthsBetween(start, goal);
      if (avail < typSum) scale = Math.max(0, avail / typSum);
    }
    let cur = lastDate;
    steps.forEach((s, i) => {
      let gap = Math.max(s.min, s.typ * scale);
      let next = addMonths(cur, gap);
      if (i === 0) { const w = addMonths(t, Math.max(1, s.work || 0)); if (next < w) next = w; }
      pts.push({ x: next, y: s.k });
      cur = next;
    });
    const eagle = cur;
    return { pts, eagle, fits: true };
  }

  // The few most useful next actions, most urgent first.
  // When to start something that takes `days` (plus the board of review), measured against the same
  // target the velocity uses. Never shows a start date that has already passed.
  function startAdvice(o, days) {
    const t = o.t, before = (d, board) => new Date(+d - (days + (board ? BOARD_DAYS : 1)) * DAY_MS);
    const target = o.vsDl ? o.dl : o.bm, targetTxt = o.vsDl ? 'the 18th birthday' : `the goal age (${NORM()})`;
    const by = before(target, !o.vsDl), byDl = before(o.dl, false), doneIfToday = new Date(+t + days * DAY_MS);
    // Measured against 18: that date is the last safe start, not a goal. Advise starting now.
    if (by > t && o.vsDl) return { level: 'now', when: t, text: `start now. Started today, it is done about <strong>${fmt(doneIfToday)}</strong>. Waiting past ${fmt(by)} leaves no room for delays before 18` };
    if (by > t) return { level: 'ok', when: by, text: `start by <strong>${fmt(by)}</strong> to finish before ${targetTxt}` };
    if (byDl > t) return { level: 'late', when: t, text: `start now. Started today, it is done about <strong>${fmt(doneIfToday)}</strong>. It is too late for the goal age, but it still fits before 18 if started by <strong>${fmt(byDl)}</strong>` };
    return { level: 'urgent', when: t, text: `start now. Started today, it is done about <strong>${fmt(doneIfToday)}</strong>, close to or after the 18th birthday. Talk with your Scoutmaster` };
  }

  // Our own requirements page (made from data/eagle-requirements.json), opened in a new tab so troop data here stays open.
  const MB_ALL_URL = 'requirements.html#badges';
  const mbUrl = (n) => 'requirements.html#' + String(n || '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  const mbLink = (n) => `<a href="${mbUrl(n)}">${n}</a>`;
  // After "N more Eagle-required": which ones, linked. For Eagle the exact badges (up to 5); otherwise the list page.
  function embWhich(next) {
    const left = CORE.filter(([l]) => !state.eagleMB[l]);
    if (next === 7 && left.length <= 5) return ` (${left.map(([, ns]) => ns.map(mbLink).join(' or ')).join(', ')})`;
    return ` (<a href="${MB_ALL_URL}">see the list</a>)`;
  }
  // Badges can only be earned when a merit badge counselor (a volunteer) offers them. Scouts and parents do not control that,
  // so the app says "sign up when it is offered" wherever it suggests badges or shows a fastest date.
  const SIGNUP_HEAD = 'Sign up when a badge is offered:';
  const SIGNUP_TEXT = 'counselors are volunteers, and some badges come around only once a year. Ask what is offered next, and take any you still need.';
  // Summer camp: the most fun week of the year, and the one with the most counselors in one place. The advice follows the calendar.
  const CAMP_BADGES = ['Swimming', 'First Aid', 'Environmental Science', 'Emergency Preparedness', 'Lifesaving']; // same list as summerCamp.goodAtCamp in the data
  const CAMP_LINK = 'requirements.html#summer-camp';
  // The camp still ahead (or going on now): June to August
  const campYear = (t) => t.getFullYear() + (t.getMonth() > 7 ? 1 : 0);
  function campPicks(r) { // badges still needed that many camps offer; Emergency Preparedness needs First Aid first, Lifesaving needs Swimming
    const slot = (n) => BADGES.find(([, ns]) => ns.includes(n))[0], got = (n) => (state.eagleMB[slot(n)] || {}).name === n || (state.electives || []).includes(n);
    const needs = { 'Emergency Preparedness': 'First Aid', Lifesaving: 'Swimming' };
    // Swimming is suggested to newer scouts only, and not when Hiking or Cycling already fills its place
    return CAMP_BADGES.filter((n) => (n !== 'Swimming' || r < 4) && !state.eagleMB[slot(n)] && !got(n) && (!needs[n] || got(needs[n]))).slice(0, r < 4 ? 2 : 3);
  }
  function campStep(r, dl, t = today()) {
    const m = t.getMonth(), y = campYear(t);
    if (dl && dl <= new Date(y, 6, 1)) return ''; // turns 18 before that summer
    const when = m === 11 || m < 3 ? 'check sign-up now. December to March is the time to ask which camp the troop is going to and save a place.' : m < 5 ? 'not signed up yet? Ask the Scoutmaster now. Then pick badge classes and start any work due before camp.'
      : m < 8 ? 'go for the fun, and leave time for the lake and the trail. Bring home the paperwork for any badge partly done.' : 'finish any badge you started at camp, and save the dates for next summer.';
    const picks = m > 7 && m < 11 ? [] : campPicks(r), swim = picks[0] === 'Swimming', or = picks.slice(swim ? 1 : 0).map(mbLink);
    return `<strong><a href="${CAMP_LINK}">Summer camp</a> ${y}:</strong> ${when}${r < 4 && !(m > 7 && m < 11) ? ' Many camps have a first-year program for early rank skills.' : ''}${swim ? ` ${mbLink('Swimming')} is a good first badge there: the pool or lake and the staff are ready to go.` : ''}${or.length ? ` ${swim ? 'Also good:' : `Good badge${or.length > 1 ? 's' : ''} to ask for:`} ${or.length > 1 ? or.slice(0, -1).join(', ') + ' or ' + or[or.length - 1] : or[0]}.` : ''}`;
  }
  // What a scout below First Class can do this month, by current rank.
  const START_STEPS = {
    0: ['<strong>Earn Scout first:</strong> learn the Scout Oath, Law, motto and slogan, and ask a leader to sign off each one.', '<strong>Go on the next campout:</strong> one trip covers many Tenderfoot requirements.'],
    1: ['<strong>Work on Tenderfoot:</strong> start the 30-day fitness log now, since it is the part that takes the longest.', '<strong>Go on the next campout:</strong> bring your handbook and get skills signed off while you are there.'],
    2: ['<strong>Work on Second Class:</strong> sign up for the next campouts and the 5-mile hike. It needs 5 troop activities, 2 of them overnight.', '<strong>Start the 4-week activity log</strong> and ask when the troop does its swim test.'],
    3: ['<strong>Work on First Class:</strong> sign up for the next campouts. It needs 10 troop activities, 3 of them overnight.', '<strong>Ask when the troop does its swimmer test</strong> and its orienteering course.'],
  };
  // Under the steps, and marked * in them: what the dates assume when no position start date is entered
  const posNote = (r) => (r >= 4 && r <= 6 && !parse(state.porStart) ? '* Assumes you have a position of responsibility now.' : '');
  function nextSteps(c, r) {
    const o = onTrack();
    if (!o || r >= 7) return [];
    if (o.status.key === 'aged') return [`<strong>Aged out:</strong> turned 18 on ${fmt(o.dl)}, so Eagle can no longer be earned unless every requirement except the board of review was finished before then. If so, the board of review can still be held, up to 24 months after the 18th birthday.`];
    const t = o.t, rd = (k) => parse(state.rankDates[k]), out = [];
    const add = (pri, html) => out.push({ pri, html });
    const grow = growing(o);
    if (o.late) add(0, '<strong>Talk with your Scoutmaster now:</strong> even at the fastest pace the requirements are not done before the 18th birthday.');
    // Next rank. Star, Life and Eagle each need the months in the current rank WITH a position of responsibility
    let posSaid = false;
    if (r < 4) {
      START_STEPS[r].forEach((h) => add(3, h));
      if (!c.total) add(3, `<strong>Try a first merit badge:</strong> any rank can earn one. Ask which badges the troop's counselors offer this year. Pick something fun, or ${mbLink('First Aid')}, which Eagle needs.`);
      else add(3, `<strong>${SIGNUP_HEAD}</strong> ${SIGNUP_TEXT}`);
      add(4, `<strong>Aim for First Class</strong>${r < 3 ? `, at about ${EARLY_MONTHS} months per rank` : ` in about ${EARLY_MONTHS} months`}. After that come Star, Life and Eagle.`);
    }
    else {
      const next = r + 1, need = RULES[next];
      const mbLeft = Math.max(0, need.mb - Math.min(c.towardEagle, 21)), embLeft = Math.max(0, need.emb - c.emb);
      const since = rd(r), ready = since ? addMonths(since, need.tenure) : null;
      if (!since) add(2, `Add the date you earned <strong>${RANKS[r]}</strong> on Your Data: time in rank for ${RANKS[next]} counts from it.`);
      else if (ready <= t && !mbLeft && !embLeft && !parse(state.porStart)) {
        posSaid = true;
        add(1, `<strong>Ready for ${RANKS[next]}:</strong> the badges and the ${need.tenure} months as ${RANKS[r]} are done. ${RANKS[next]} needs those ${need.tenure} months with a position of responsibility.* Ask for your Scoutmaster conference and board of review.`);
      } else if (ready <= t && !mbLeft && !embLeft && addMonths(new Date(Math.max(+since, +parse(state.porStart))), need.tenure) > t) { /* the position line below gives the date */ }
      else if (ready <= t && !mbLeft && !embLeft) add(1, `<strong>Ready for ${RANKS[next]}:</strong> ${need.tenure} months as ${RANKS[r]} with a position of responsibility are done, and the badges are in. Ask for your Scoutmaster conference and board of review.`);
      else if (ready <= t) add(1, `Time as ${RANKS[r]} is done. For <strong>${RANKS[next]}</strong> you still need ${[mbLeft ? `${mbLeft} more merit badge${mbLeft > 1 ? 's' : ''}` : '', embLeft ? `${embLeft} more Eagle-required${embWhich(next)}` : ''].filter(Boolean).join(', of which ')}.`);
      else if (grow) add(3, `<strong>Work toward ${RANKS[next]}</strong> at your own pace. ${mbLeft ? `It needs ${mbLeft} more merit badge${mbLeft > 1 ? 's' : ''}${embLeft ? `, ${embLeft} of them Eagle-required${embWhich(next)}` : ''}. Any order is fine.` : 'The merit badges for it are done.'}`);
      else { // time in rank and the position in one step; a position date entered gets its own line below
        const star = parse(state.porStart) ? '' : '*'; posSaid = true;
        const left = [mbLeft ? `${mbLeft} more badge${mbLeft > 1 ? 's' : ''}` : '', embLeft ? `${embLeft} Eagle-required${embWhich(next)}` : ''].filter(Boolean).join(' incl. ');
        add(3, `<strong>Stay active as ${RANKS[r]}:</strong> ${RANKS[next]} needs ${need.tenure} months as ${RANKS[r]} with a position of responsibility.${star} The time ends ${fmt(ready)}${next === 7 ? ` (the plan: Eagle around <strong>${fmt(planGoal(o))}</strong>)` : ''}${left ? `; meanwhile earn ${left}` : ''}.${r < 6 ? ' <span class="no-print">Later, Eagle needs 6 months as Life with a position of responsibility.</span>' : ''}`);
      }
    }
    if (r >= 4 && c.towardEagle < 21) add(2, `<strong>${SIGNUP_HEAD}</strong> ${SIGNUP_TEXT}`);
    { const camp = campStep(r, o.dl, t); if (camp) add(r < 4 ? 3.5 : 2, camp); }
    if (grow && r >= 4) add(1, '<strong>Get outdoors and pass it on:</strong> go on the next campout, and teach a newer scout a skill you know well.');
    // Long tracking badges: the one to start first
    const track = ['Personal Management', 'Personal Fitness', 'Family Life']
      .filter((n) => !state.eagleMB[BADGES.find(([, ns]) => ns.includes(n))[0]])
      .map((n) => ({ n, adv: startAdvice(o, W(n)) })).sort((a, b) => a.adv.when - b.adv.when);
    // A start date years away is no help today: new scouts skip this step, others just hear that early is fine.
    const farOff = track.length && (track[0].adv.when > addMonths(t, 12) || (grow && track[0].adv.level === 'ok'));
    if (track.length && !(farOff && r < 4)) {
      const f = track[0], late = f.adv.level !== 'ok';
      add(late ? 1 : farOff ? 4 : f.adv.when < addMonths(t, 6) ? 2 : 4, `Start <strong>${f.n}</strong> ${late ? 'now' : farOff ? 'when you have a steady few months' : `by ${fmt(f.adv.when)}`}: find a counselor first, then about ${W(f.n)} days of tracking${track.length > 1 ? `; ${track.slice(1).map((x) => x.n).join(' and ')} ${track.length > 2 ? 'also take' : 'also takes'} about 90 days and can run at the same time` : ''}.`);
    }
    // Position of responsibility: Star, Life and Eagle each need months in one, served in the current rank
    if (r >= 4 && r <= 6) {
      const need = RULES[r + 1].tenure, ps = parse(state.porStart), since = parse(state.rankDates[r]);
      if (!ps) { if (!posSaid) add(2, `<strong>${grow ? 'Lead' : 'Position of responsibility'}:</strong> ${grow ? 'a position of responsibility is where you learn leadership. ' : ''}${RANKS[r + 1]} needs ${need} months as ${RANKS[r]} with a position of responsibility.* None yet? Ask the Scoutmaster.${r < 6 ? ' <span class="no-print">Later, Eagle needs 6 months as Life with a position of responsibility.</span>' : ''}`); }
      else {
        const from = since && since > ps ? since : ps, end = addMonths(from, need);
        if (end > t) add(3, `<strong>Position of responsibility:</strong> ${RANKS[r + 1]} needs ${need} months as ${RANKS[r]} with a position of responsibility; done on <strong>${fmt(end)}</strong>, if held without a break.`);
      }
    }
    // Either/or choices still open
    const choices = BADGES.filter(([l, ns]) => ns.length > 1 && !state.eagleMB[l]).map(([, ns]) => ns.join(' or '));
    if (choices.length && r >= 4) add(5, `Pick one: ${choices.map((x) => `<strong>${x}</strong>`).join('; ')} (each counts once).`);
    // Eagle project
    if (r >= 5 && state.project < 2) {
      const adv = startAdvice(o, PROJECT_DAYS[state.project]), by = adv.level === 'ok' ? adv.when : t;
      if (grow && +state.project === 0) add(5, '<strong>Eagle project:</strong> keep an eye out for something your community needs and you care about. There is time to grow into leading it.');
      else add(by <= t ? 1 : 3, `${state.project === 0 ? 'Choose an Eagle project idea' : 'Get the Eagle project proposal approved'}${by <= t ? ' now' : by > addMonths(t, 12) ? ' when you are ready; there is plenty of time' : ` by ${fmt(by)}`}.${r === 5 ? ' You can plan it as Star; the project itself is done as Life.' : ''}`);
    }
    else if (r >= 6 && +state.project === 2) add(2, '<strong>Eagle project:</strong> the proposal is approved, so carry it out with your team. Keep notes, photos and hours for the report.');
    else if (r >= 6 && +state.project === 3) add(1, '<strong>Eagle project report:</strong> write it up and get it signed by the benefiting organization, your Scoutmaster and the troop committee.');
    const elec = Math.max(0, 8 - c.other);
    if (elec && r >= 4) add(6, `Earn ${elec} more elective badge${elec > 1 ? 's' : ''} (any badges not on the Eagle-required list).`);
    return out.sort((a, b) => a.pri - b.pri).slice(0, r >= 5 ? 6 : 5).map((x) => x.html);
  }
  // One-page printable plan, built from the same numbers as the dashboard. Printing happens in the browser only.
  // The lines under "16 / 21": what is left, and the electives (shared by the header and the print).
  function mbSubHtml(c) {
    const left = Math.max(0, 21 - Math.min(c.towardEagle, 21)), elec = c.other, extra = Math.max(0, elec - 8);
    return (left ? (elec >= 8 ? `${left} Eagle-required to go` : `${left} more for Eagle`) : '') +
      (elec >= 8 ? `<div class="text-success">✓ Electives met${extra ? ` (+${extra} extra)` : ''}</div>` : `<div>${elec} of 8 electives</div>`);
  }
  // Draws a chart off screen at a fixed size and returns it as an image (for the printed report).
  function chartImage(id, w, h) {
    const cfg = chartCfg[id];
    if (!cfg || !window.Chart) return '';
    const cv = document.createElement('canvas');
    cv.className = 'offscreen-chart'; cv.width = w; cv.height = h;
    document.body.appendChild(cv);
    try {
      const mk = (c) => window.EagleTheme ? EagleTheme.withLight(c) : c();
      const ch = mk(() => new Chart(cv, { type: cfg.type, data: { datasets: cfg.data.datasets.map((d) => Object.assign({}, d)) },
        options: Object.assign({}, cfg.options, { responsive: false, animation: false, devicePixelRatio: 2, maintainAspectRatio: false,
          layout: { padding: { right: 12 } },
          // room above the Eagle line so its icon isn't cut off at this small height
          scales: id === 'rankChart' ? Object.assign({}, cfg.options.scales, { y: Object.assign({}, cfg.options.scales.y, { max: 8.1, ticks: Object.assign({}, cfg.options.scales.y.ticks, { autoSkip: false, font: { size: 10 } }) }) }) : cfg.options.scales,
          plugins: Object.assign({}, cfg.options.plugins, { tooltip: { enabled: false } }) }) }));
      const url = ch.toBase64Image(); ch.destroy(); cv.width = cv.height = 0; return url;
    } catch (e) { return ''; } finally { cv.remove(); }
  }

  let printDirty = true, tooYoung = false; // tooYoung: a birthday under 10 was typed and not kept
  function buildPrintPlan() {
    printDirty = false;
    renderCharts();
    const c = counts(), r = +state.rank, o = onTrack(), t = today(), bd = parse(state.birthday);
    const banner = $('#troop-banner');
    const who = !banner.hidden && banner.querySelector('strong') ? esc(banner.querySelector('strong').textContent) : state.name ? `<strong>${esc(state.name)}</strong>` : '<span class="pp-blank"></span>';
    const rd = (k) => parse(state.rankDates[k]);
    const rankRows = RANKS.slice(1).map((n, i) => {
      const k = i + 1, d = rd(k), held = k <= r;
      let when = d ? fmt(d) : held ? 'earned (no date)' : '';
      if (!held && o && o.status.key !== 'aged') {
        when = k === 7 ? `goal ${fmt(planGoal(o))}` : `plan ${planTxt(o, k)}`;
      }
      return `<tr class="${held ? 'held' : 'left'}"><td>${held ? '☑' : '☐'}</td><td>${n}</td><td>${when}</td></tr>`;
    }).join('');
    const mbRows = orderedCore().map(([l, names, opt]) => {
      const got = state.eagleMB[l];
      const label = got && got.name ? got.name : names.join(' or ') + (names.length > 1 ? ' (pick one)' : '');
      return `<tr class="${got ? 'held' : 'left'}${opt ? ' opt' : ''}"><td>${got ? '☑' : '☐'}</td><td>${esc(label)}${opt ? ' <em>(discontinued; counts if earned)</em>' : ''}</td><td>${got && got.date ? fmt(parse(got.date)) : ''}</td></tr>`;
    }).join('');
    const steps = nextSteps(c, r);
    const ve = o ? (r >= 7 ? 'Done' : velTxt(o.velocity) + (o.vsDl ? ' vs 18' : '')) : '–';
    const hasPlan = !!(window.EagleExtras && o && r < 7 && o.status.key !== 'aged');
    $('#print-plan').innerHTML = `<div class="pp-page1">
      <div class="pp-head"><img class="pp-logo" src="img/logo.svg" width="44" height="44" alt=""><div class="pp-title"><h1>Eagle Scout Calculator Report</h1><div class="pp-tag">A teaching and planning tool for scouts, parents and Scoutmasters</div><div class="pp-name">Scout: ${who}</div></div>
        <div class="pp-meta">Printed ${fmt(t)}<br>${bd ? `Age ${ageAt(t)}` : ''}</div></div>
      <div class="pp-kpis">
        <div><span>Rank</span><strong>${RANKS[r]}</strong></div>
        <div><span>Merit badges</span><strong>${Math.min(c.towardEagle, 21)} / 21</strong><em class="pp-sub">${mbSubHtml(c)}</em></div>
        <div><span>Eagle-required</span><strong>${c.emb} / 13</strong></div>
        ${growing(o) ? `<div><span>Time to 18</span><strong>${moTxt(o.toDl).replace('about ', '')}</strong><em>plenty of time</em></div>` : `<div><span>Velocity needed</span><strong>${ve}</strong><em>lower = more breathing room</em></div>`}
        <div><span>Status</span><strong>${o ? stLabel(o) : '–'}</strong></div>
      </div>
      ${o && r < 7 && o.status.key !== 'aged' ? `<p class="pp-line">${(() => { const p = window.EagleExtras.paceInfo(); const g = p ? p.goal : o.eagle;
          return `Plan goal: <strong>Eagle by ${fmt(g)}</strong> (age ${ageAt(g)}; ${p && p.mode === 'fast' ? 'fastest path' : p && p.mode === 'avg' ? `goal age, ${NORM()}` : p && /fastest/.test(p.label) ? 'fastest path' : p && /target/.test(p.label) ? 'your target date' : `goal age, ${NORM()}`}) · Turns 18: <strong>${o.dl.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</strong>`; })()}<br>
        <span class="pp-small">${growing(o) ? `<strong>${GROW_HEAD}</strong> ${GROW_TEXT}` : `Fastest possible, with no breaks and a counselor ready for every badge: ${fmt(o.eagle)} · goal age (${NORM()}): ${fmt(o.bm)} · national average: 17.2`}</span></p>` : ''}
      ${steps.length ? `<h2>What to do next</h2><ol class="pp-steps">${steps.map((h) => `<li>${h}</li>`).join('')}</ol>${steps.some((h) => h.includes('.*')) ? `<div class="pp-foot-note">${posNote(r)}</div>` : ''}` : ''}
      <div class="pp-cols">
        <div><h2>Ranks</h2><table>${rankRows}</table>
          <h2>Eagle project</h2><p>${PROJECT[state.project] || 'Not started'}</p>
          <h2>Other badges</h2><p>Eagle needs 8 badges beyond the 13 required: ${Math.min(8, c.other)} of 8 done.</p>
          <h2>Notes</h2><div class="pp-notes"></div></div>
        <div><h2>Eagle-required merit badges</h2><table>${mbRows}</table>
</div>
      </div>
      <figure class="pp-qrbox pp-qr-corner"><img class="pp-qr" src="img/qr-eaglescoutcalculator.png" width="64" height="64" alt="QR code for tinyurl.com/EagleScoutCalculator"><figcaption>Scan to open the free calculator. It does not hold this scout's data.</figcaption></figure><div class="pp-pagefoot pp-foot-right"><span>Eagle Scout Calculator · tinyurl.com/EagleScoutCalculator</span></div>
      </div>
      ${hasPlan ? '' : `<div class="pp-foot"><p><strong>How to read this.</strong> Velocity needed compares the work left (badges, time in each rank, the project) with the time left before ${o && o.vsDl ? 'the 18th birthday' : `the goal age (${NORM()})`}: under 1.0 leaves room to spare; lower = more breathing room. The plan goal is the target Eagle date, or age 16½ if none is set; the fastest date assumes no breaks and a counselor ready for every badge.</p>
        <p><strong>Disclaimer.</strong> An estimate from the information entered, made with the free Eagle Scout Calculator (tinyurl.com/EagleScoutCalculator), an independent tool not affiliated with or endorsed by Scouting America. Not an official advancement record: requirements, dates and approvals are decided by the unit and council. Check the current Scouts BSA Requirements and talk with your Scoutmaster.</p></div>`}
      ${hasPlan ? `<section class="pp-plan"><div class="pp-head"><img class="pp-logo" src="img/logo.svg" width="44" height="44" alt=""><div class="pp-title"><h1>Path to Eagle</h1><div class="pp-name">Scout: ${who}</div></div>
        <div class="pp-meta"><strong>Plan goal ${fmt(planGoal(o))}</strong>${showFast(o) && fasterThanPlan(o) ? `<br>Fastest possible ${fmt(o.eagle)}` : ''}${state.summer ? `<br>Summer break: ${state.summer === 'jul' ? 'July' : 'July and August'} (no boards then)` : ''}</div></div>
        ${(() => { const img = chartImage('rankChart', 960, 165); return img ? `<h2>Ranks over time</h2><img class="pp-chart" width="960" height="165" src="${img}" alt="Chart of ranks over time">${targetWarning() ? `<p class="pp-chart-note text-danger"><strong>${esc(targetWarning())}</strong></p>` : ''}<p class="pp-chart-note">Solid: ranks earned · grey dotted: a typical scout · dashed: this plan (green if before the 18th birthday, red if after).</p>` : ''; })()}
        <h2>Month-by-month plan</h2>${window.EagleExtras.planNote()}${(() => { const h = window.EagleExtras.planHtml(window.EagleExtras.paperEvents()); return `<div class="pp-plan-months${h.split('class="plan-month').length > 13 ? ' long' : ''}">${h}</div>`; })()}
        <p class="pp-goal">My target Eagle date: <span class="pp-blank sm"></span> &nbsp; Checked with my Scoutmaster on: <span class="pp-blank sm"></span></p>
        <div class="pp-pagefoot pp-foot-one"><span><strong>Eagle Scout Calculator · tinyurl.com/EagleScoutCalculator.</strong> An estimate, not an official advancement record. Counselors, camps and board dates will move these dates; the unit and council decide. Independent tool, not affiliated with Scouting America.</span></div></section>` : ''}`;
  }

  function renderSteps(c, r) {
    const bd = parse(state.birthday);
    const set = (n, done, label, sum) => {
      const el = $(`#step${n}-status`); if (!el) return;
      el.className = 'step-status ' + (done ? 'done' : 'todo');
      el.textContent = done ? '✓ ' + (label || 'Filled in') : label || 'To do';
      $(`#step${n}-sum`).textContent = sum;
      el.closest('.accordion-item').classList.toggle('step-done', done);
    };
    set(1, !!bd, bd ? '' : 'Add birthday', bd ? `${state.name ? state.name + ' · ' : ''}${RANKS[r]} · age ${ageAt(today())}${state.project ? ' · project: ' + PROJECT[state.project].toLowerCase() : ''}` : '');
    const datesNeeded = r >= 4 && r <= 6, datesHave = Object.keys(state.rankDates).filter((k) => +k <= r && state.rankDates[k]).length;
    set(2, r > 0 && (!datesNeeded || !!state.rankDates[r]), !r ? 'Optional' : datesNeeded && !state.rankDates[r] ? `Add ${RANKS[r]} date` : '', r ? `${datesHave} of ${r} dates` : 'no ranks yet');
    const anyBadges = c.total > 0, eagleReady = c.emb >= 13 && c.towardEagle >= 21;
    set(3, anyBadges, eagleReady ? 'All done for Eagle' : anyBadges ? '' : 'To do', `${c.emb}/13 required · ${c.other} others · ${c.total} total`);
  }
  // Open the first step still to do; fold the finished ones. Only on load or when switching scouts.
  function openSteps() {
    let opened = false;
    $$('#steps .accordion-item').forEach((it) => {
      const want = !opened && !it.classList.contains('step-done');
      if (want) opened = true;
      bootstrap.Collapse.getOrCreateInstance(it.querySelector('.accordion-collapse'), { toggle: false })[want ? 'show' : 'hide']();
    });
    if (!opened) bootstrap.Collapse.getOrCreateInstance($('#step3'), { toggle: false }).show();
  }

  // Two remembered choices: one for My Scout, one for troop scouts (leaders start in the full view)
  const VIEW_KEY = 'eagleScoutCalculator.view', TROOP_VIEW_KEY = 'eagleScoutCalculator.viewTroop';
  const viewKey = () => (viewing ? TROOP_VIEW_KEY : VIEW_KEY);
  const viewPref = () => { try { return useLS ? localStorage.getItem(viewKey()) || '' : ''; } catch (e) { return ''; } };
  function isSimple(bd, r) {
    if (!bd || r >= 7) return false;
    const p = viewPref(); if (p) return p === 'simple';
    if (!viewing && state.name === EXAMPLE_NAME) return false; // the example scout shows everything: it is a tour
    return !viewing && today() < addMonths(bd, GROW_AGE);
  }
  function setView(v) { try { if (useLS) localStorage.setItem(viewKey(), v); } catch (e) { /* ignore */ } render(); }
  function renderNextSteps(c, r) {
    const steps = nextSteps(c, r);
    $('#next-card').hidden = !steps.length;
    $('#next-steps').innerHTML = steps.map((h) => `<li>${h}</li>`).join('');
    const simple = document.body.classList.contains('simple-view');
    $('#next-title').textContent = simple ? `Your next ${Math.min(3, steps.length)} thing${steps.length === 1 ? '' : 's'}` : 'What to do next';
    $('#view-toggle').textContent = simple ? 'See the numbers, graphs and full plan' : 'Simple view';
    { const n = steps.some((h) => h.includes('.*')) ? posNote(r) : ''; $('#next-note').textContent = n; $('#next-note').hidden = !n; }
  }

  // Header pills: which rank's requirement is met, and the on-track velocity.
  function renderKpiPills(c, r) {
    const pill = (id, html, cls) => { const el = $('#' + id); el.innerHTML = html ? `<span class="badge rounded-pill text-bg-${cls}">${html}</span>` : ''; };
    const metFor = (n, key) => [7, 6, 5].find((k) => n >= RULES[k][key]);
    const box = (id, on) => $('#' + id).classList.toggle('kpi-met', on);
    box('kpi-rank-box', r >= 7);
    pill('kpi-rank-pill', r >= 7 ? '✓ Eagle earned' : `Next: ${RANKS[r + 1]}`, r >= 7 ? 'success' : 'light');
    const mbStarLife = metFor(c.total, 'mb'), mb = c.towardEagle >= 21 ? 7 : mbStarLife === 7 ? 6 : mbStarLife, emb = c.emb >= RULES[7].emb ? 7 : metFor(c.emb, 'emb') === 7 ? 6 : metFor(c.emb, 'emb');
    box('kpi-mb-box', mb === 7); box('kpi-emb-box', emb === 7);
    pill('kpi-mb-pill', mb ? `✓ Met for ${RANKS[mb]}` : `${6 - Math.min(c.total, 6)} more for Star`, mb === 7 ? 'success' : mb ? 'primary' : 'light');
    pill('kpi-emb-pill', emb ? `✓ Met for ${RANKS[emb]}` : `${4 - c.emb} more for Star`, emb === 7 ? 'success' : emb ? 'primary' : 'light');
    $('#kpi-mb-rate').innerHTML = mbSubHtml(c);
    const o = onTrack();
    if (!o) { $('#kpi-vel-name').textContent = 'Velocity needed'; $('#kpi-vel-hint').hidden = false; $('#kpi-vel').textContent = '–'; $('#kpi-vel-pill').innerHTML = '<a href="#birthday" class="badge rounded-pill text-bg-light bd-link" id="add-bd">Add a birthday</a>'; box('kpi-vel-box', false); return; }
    const grow = growing(o);
    $('#kpi-vel-name').textContent = grow ? 'Time to 18' : 'Velocity needed'; $('#kpi-vel-hint').hidden = grow;
    if (grow) { $('#kpi-vel').textContent = moTxt(o.toDl).replace('about ', ''); pill('kpi-vel-pill', stLabel(o), 'success'); box('kpi-vel-box', false); return; }
    $('#kpi-vel').textContent = o.r >= 7 ? 'Done' : o.status.key === 'aged' ? '–' : velTxt(o.velocity) + (o.vsDl ? ' vs 18' : '');
    pill('kpi-vel-pill', o.status.label, o.status.cls);
    box('kpi-vel-box', o.status.key === 'done' || o.status.key === 'ahead' || o.status.key === 'on');
  }

  // ---------- On-track model ----------
  const W = (name) => { const v = state.weights[name]; return v === undefined || v === '' ? DEFAULT_WEIGHTS[name] : Math.max(0, +v); };
  function benchmark() { const bd = parse(state.birthday); if (!bd) return null; return addMonths(bd, avgAge * 12); }
  const daysBetween = (a, b) => Math.round((b - a) / DAY_MS);

  /* Remaining work, in days, along the critical path:
       rank chain  = days until Life (time-in-rank still to pass, from each earned date)
                     + max(Life tenure left, Eagle project days left)
       badge chain = days to finish the badges still needed, longest first, a set number at once
       work = max(rank chain, badge chain) + board of review
     Ranks and badges run at the same time, so the longer chain sets the date, not the sum. */
  // Typical pace: from the Scout date (or age 11) to Eagle at the goal age, split in RULES[k].typical proportions.
  function typicalLine(bd) {
    const start = parse(state.rankDates[1]) || new Date(bd.getFullYear() + 11, bd.getMonth(), bd.getDate());
    const end = benchmark();
    const span = Math.max(12, monthsBetween(start, end > start ? end : addMonths(start, 54)));
    const total = [2, 3, 4, 5, 6, 7].reduce((a, k) => a + RULES[k].typical, 0);
    const pts = [{ x: +start, y: 1 }]; let m = 0;
    for (let k = 2; k <= 7; k++) { m += RULES[k].typical; pts.push({ x: +addMonths(start, span * m / total), y: k }); }
    return pts;
  }

  function onTrack(bpm) {
    const bd = parse(state.birthday);
    if (!bd) return null;
    const t = today(), r = +state.rank, bm = benchmark(), dl = deadline();
    const rd = (k) => parse(state.rankDates[k]);
    const por = parse(state.porStart);
    // Badges still needed
    const missing = [];
    CORE.forEach(([l, names]) => {
      if (state.eagleMB[l]) return;
      const best = names.reduce((a, n) => (W(n) < W(a) ? n : a), names[0]);
      missing.push({ name: best + (names.length > 1 ? ' (or other)' : ''), days: W(best) });
    });
    const elecNeed = Math.max(0, 8 - (parseInt(state.otherMB, 10) || 0));
    for (let i = 0; i < elecNeed; i++) missing.push({ name: 'Elective', days: W('Elective (each)') });
    const par = Math.max(1, +state.parallel || 1);
    // Fewest days to have the badges a rank asks for (Star 6 with 4 Eagle-required, Life 11 with 7), quickest ones first
    const have = counts();
    const quickBadges = (k) => {
      const req = Math.max(0, RULES[k].emb - have.emb), need = Math.max(req, RULES[k].mb - have.total); if (!need) return 0;
      const core = missing.filter((m) => m.name !== 'Elective').map((m) => m.days).sort((a, b) => a - b);
      const pick = core.slice(0, req).concat(core.slice(req).concat(missing.filter((m) => m.name === 'Elective').map((m) => m.days)).sort((a, b) => a - b).slice(0, need - req));
      return Math.max(0, ...pick, bpm ? pick.length / bpm * 30.44 : pick.reduce((a, d) => a + d, 0) / par);
    };
    // Rank chain to Life
    let cursor = t, rankParts = [];
    for (let k = r + 1; k <= 6; k++) {
      let earliest;
      if (k <= 4) earliest = new Date(+cursor + (k === 1 ? 30.44 : LOWER_RANK_DAYS) * DAY_MS);
      else {
        const prev = k - 1 === r ? (rd(r) || t) : cursor;
        // Star and Life also need the same months in a position of responsibility; a position started later pushes the date.
        const porFrom = k - 1 === r && por && por > prev ? por : prev;
        earliest = new Date(Math.max(+cursor, +addMonths(porFrom, RULES[k].tenure), +t + quickBadges(k) * DAY_MS));
      }
      rankParts.push({ rank: RANKS[k], date: earliest });
      cursor = earliest;
    }
    const lifeDate = r >= 6 ? (rd(6) || t) : cursor;
    const lifeTenureEnd = addMonths(r >= 6 && por && por > lifeDate ? por : lifeDate, RULES[7].tenure);
    const projDays = PROJECT_DAYS[state.project] || 0;
    const projectEnd = new Date(Math.max(+t, +(r >= 6 ? t : lifeDate)) + projDays * DAY_MS);
    const rankEnd = r >= 7 ? t : new Date(Math.max(+t, +lifeTenureEnd, +projectEnd));
    const rankDays = Math.max(0, daysBetween(t, rankEnd));
    const sum = missing.reduce((a, m) => a + m.days, 0);
    const longest = missing.reduce((a, m) => Math.max(a, m.days), 0);
    // Real calendar time: the longest badges first, a new one starting when a place opens (three 90-day badges, two at once, take 180 days, not 135)
    const places = Array(par).fill(0);
    missing.map((m) => m.days).sort((a, b) => b - a).forEach((d) => { places[places.indexOf(Math.min(...places))] += d; });
    const badgeDays = r >= 7 ? 0 : Math.round(Math.max(longest, bpm ? missing.length / bpm * 30.44 : Math.max(...places)));
    // Everything but the board of review must be done before the 18th birthday; the board can follow (up to 24 months).
    const work = r >= 7 ? 0 : Math.max(rankDays, badgeDays);
    const critical = r >= 7 ? 0 : work + BOARD_DAYS;
    const eagle = r >= 7 ? (rd(7) || t) : new Date(+t + critical * DAY_MS);
    const ready = r >= 7 ? eagle : new Date(+t + work * DAY_MS);
    const late = r < 7 && ready >= dl;
    const toBench = daysBetween(t, bm), toDl = daysBetween(t, dl);
    // Within 6 months of the goal age (or past it) that date stops being a useful target: measure against the 18th birthday.
    const vsDl = toBench < 183;
    const velDays = vsDl ? toDl : toBench, velTo = vsDl ? '18th birthday' : 'age ' + NORM();
    // Against 18, only the requirements must fit; against the goal age, the Eagle date (board included).
    const velWork = vsDl ? work : critical;
    const velocity = r >= 7 ? 0 : (velDays > 0 ? velWork / velDays : Infinity);
    let status;
    // At risk is judged against the 18th birthday; the other labels against the average-age norm.
    const fill18 = r >= 7 ? 0 : (toDl > 0 ? work / toDl : Infinity);
    // Progress check: rank a typical scout holds by now (from the Scout date, or age 11), per the Path Graph's typical line.
    let expected = 0;
    typicalLine(bd).forEach((p) => { if (p.x <= +t) expected = p.y; });
    const lastAct = parse(state.lastActivity);
    const idle = lastAct ? daysBetween(lastAct, t) : 0;
    if (r >= 7) status = { key: 'done', label: 'Eagle earned', cls: 'success' };
    else if (toDl <= 0) status = { key: 'aged', label: 'Aged out', cls: 'secondary' };
    else if (idle >= 365 && missing.length) status = { key: 'inactive', label: 'No recent activity', cls: 'secondary' };
    else if (late || fill18 > 0.8) status = { key: 'risk', label: 'At risk', cls: 'danger' };
    // Typical pace only means something while the goal age is still ahead; after that the 18th birthday decides.
    // Behind the rank a typical scout holds at this age: a late joiner (no rank or Scout) is "just getting started"
    else if (r < expected && !vsDl) status = r <= 1 ? { key: 'slow', label: 'Just getting started', cls: 'warning' } : { key: 'slow', label: 'Behind typical pace', cls: 'warning' };
    else if (vsDl) status = eagle <= bm ? { key: 'on', label: 'On track', cls: 'primary' } : { key: 'behind', label: 'Behind the goal age, OK for 18', cls: 'warning' };
    else if (velocity < 0.8) status = { key: 'ahead', label: 'Ahead', cls: 'success' };
    else if (velocity <= 1.0) status = { key: 'on', label: 'On track', cls: 'primary' };
    else status = { key: 'behind', label: 'Behind the goal age, OK for 18', cls: 'warning' };
    // Why: one line shown under every status badge
    if (r < 7) {
      const embLeft = CORE.filter(([l]) => !state.eagleMB[l]).length;
      const long = missing.filter((m) => m.days >= 90).length;
      const chain = badgeDays >= rankDays
        ? `badges set the pace: ${embLeft} Eagle-required${long ? ` incl. ${long} × 90-day tracking` : ''}${elecNeed ? ` + ${elecNeed} elective${elecNeed > 1 ? 's' : ''}` : ''}`
        : `rank chain sets the pace: ${o_lifeTxt(r, lifeTenureEnd, projDays, t)}`;
      const vt = velTxt(velocity);
      status.reason = late ? `Even with no breaks the requirements are done ${fmt(ready)} at the earliest, not before the 18th birthday; ${chain}.`
        : `Velocity needed ${vt} vs the ${velTo} (${velWork} days of work ÷ ${velDays} days)${vsDl ? ` — measured against 18 because the goal age (${NORM()}) is ${toBench > 0 ? 'under 6 months away' : 'past'}` : ''}; work fills ${isFinite(fill18) ? Math.round(fill18 * 100) : '∞'}% of the ${toDl} days to 18 (at risk above 80%); ${chain}. Finishes ${daysBetween(eagle, dl)} days before 18.`;
      if (status.key === 'aged') status.reason = `Turned 18 on ${fmt(dl)}. Scouts BSA advancement ends at 18, so Eagle can no longer be earned. Only exception: if every requirement except the board of review was finished before the 18th birthday, the board of review can still be held, up to 24 months after the 18th birthday. Scouts with disabilities may apply for an extension.`;
      if (status.key === 'slow') status.reason = (r <= 1 ? `Joined recently, or taking it slowly: a typical scout this age holds ${RANKS[expected]}. Steady work from now (a campout a month, a badge at a time) still fits before 18. ` : `A typical scout this age holds ${RANKS[expected]}; this scout holds ${RANKS[r]}. `) + status.reason;
      if (status.key === 'inactive') status.reason = `No dated activity in the report for ${Math.floor(idle / 30.44)} months (last ${fmt(lastAct)}); the scout may still be active if TroopMaster is not up to date. The projection below assumes steady work starting today. ` + status.reason;
    } else status.reason = '';
    return { vsDl, velDays, velTo, t, bm, dl, toBench, toDl, rankParts, lifeDate, lifeTenureEnd, projectEnd, projDays, rankDays, rankEnd,
      missing, par, sum, longest, badgeDays, work, critical, eagle, ready, late, velWork, velocity, status, r };
  }

  function o_lifeTxt(r, lifeEnd, projDays, t) {
    const parts = [];
    if (lifeEnd > t) parts.push(`6 months as Life until ${fmt(lifeEnd)}`);
    if (projDays) parts.push(`Eagle project ${projDays} days`);
    if (r < 6) parts.push('time-in-rank to reach Life');
    return parts.join(', ') || 'board of review';
  }
  function statusHeadline(o) {
    const k = o.status.key;
    if (growing(o)) return `${GROW_HEAD} ${GROW_TEXT}`;
    return {
      risk: o.late ? 'Even working with no breaks, the requirements would not be done before the 18th birthday. Talk with your Scoutmaster now.' : 'The work left only just fits before the 18th birthday: there is little room for breaks.',
      slow: `Most scouts this age already hold ${RANKS[Math.min(7, o.r + 1)]}${o.r + 1 < 7 ? ' or higher' : ''}.`,
      inactive: 'Nothing dated in the troop report for a year; it may just be out of date.',
      ahead: `Plenty of time to reach Eagle by the goal age (${NORM()}), with room for breaks.`,
      on: `Eagle by the goal age (${NORM()}) is possible, with little time to spare.`,
      behind: `There is time to finish before the 18th birthday, but not by the goal age (${NORM()}).`,
    }[k] || o.status.label;
  }
  const reasonHtml = (st) => st.reason ? `<div class="small text-body-secondary status-reason">${st.reason}</div>` : '';

  const agedHtml = (o) => `<div class="alert alert-secondary mb-0"><strong>Aged out.</strong> ${o.status.reason}</div>`;
  // Senior year starts about Aug 1, from the grade entered (school years run August to June). Null if no grade or already a senior.
  function seniorStart() {
    if (!state.grade) return null;
    const t = today(), y0 = t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1, d = new Date(y0 + 12 - +state.grade, 7, 1);
    return d > t ? d : null;
  }
  const monthYear = (d) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  // Done before senior year means no Eagle project worries then
  function seniorHtml(o) {
    const sy = seniorStart(), g = planGoal(o);
    if (!sy || !g) return null;
    return g < sy ? { cls: 'info', html: `<strong>Eagle before senior year:</strong> the plan finishes ${fmt(g)}, before senior year starts (about ${monthYear(sy)}). That leaves senior year for scouting without an Eagle deadline: campouts, leading, and helping younger scouts on their way.` }
      : { cls: 'warning', html: `<strong>Senior year:</strong> the plan finishes ${fmt(g)}, during senior year. Done by <strong>${monthYear(sy)}</strong> leaves senior year free for the fun parts: campouts, leading, and helping younger scouts.` };
  }
  function warnings(o) {
    const W2 = [], r = o.r, t = o.t, rd = (k) => parse(state.rankDates[k]);
    const push = (cls, html, keep) => W2.push({ cls, html, keep });
    const pushSummary = (cls, html) => W2.push({ cls, html, summary: true }); // repeated by the On Track summary
    if (r >= 7) return W2;
    if (o.status.key === 'aged') return W2;
    if (r >= 4 && r <= 6 && !rd(r)) push('warning', `No ${RANKS[r]} date entered, so the app assumes ${RANKS[r]} was earned today and counts the full ${RULES[r + 1].tenure} months from now. Add the date on Your Data for a better estimate.`, true);
    if (r === 4) { const d = addMonths(rd(4) || t, 4); push('info', d <= t ? `Star needs 4 months as First Class with a position of responsibility. The time as First Class is done${state.porStart ? '' : ' (assuming a position is held)'}.` : `Star needs 4 months as First Class with a position of responsibility; the time ends <strong>${fmt(d)}</strong>.`); }
    if (r === 5) { const d = addMonths(rd(5) || t, 6); push('info', d <= t ? `Life needs 6 months as Star with a position of responsibility. The time as Star is done${state.porStart ? '' : ' (assuming a position is held)'}.` : `Life needs 6 months as Star with a position of responsibility; the time ends <strong>${fmt(d)}</strong>.`); }
    if (r === 6) { const d = addMonths(rd(6) || t, 6); pushSummary('info', d <= t ? `6 months as Life with a position of responsibility: done. Eagle now waits on the badges and project (fastest possible <strong>${fmt(o.eagle)}</strong>).` : `Eagle needs 6 months as Life with a position of responsibility, done <strong>${fmt(d)}</strong>; with the badges and project, the fastest possible Eagle is <strong>${fmt(o.eagle)}</strong>.`); }
    if (r < 6) {
      const mustLife = addMonths(o.dl, -6), normLife = addMonths(o.bm, -6);
      if (o.lifeDate > mustLife) push('danger', `Eagle needs 6 months as Life with a position of responsibility, so Life is needed by <strong>${fmt(mustLife)}</strong> to finish by 18, but the earliest possible Life is ${fmt(o.lifeDate)}. Talk with your Scoutmaster.`);
      else if (normLife > t && o.lifeDate <= normLife) push('warning', `Eagle needs 6 months as Life with a position of responsibility: reach Life by <strong>${fmt(normLife)}</strong> to make Eagle by the goal age (earliest possible: ${fmt(o.lifeDate)}).`);
      else push('warning', `Eagle needs 6 months as Life with a position of responsibility: reach Life by <strong>${fmt(mustLife)}</strong> at the latest to finish by 18 (earliest possible: ${fmt(o.lifeDate)}).`);
    }
    { const h = seniorHtml(o); if (h) push(h.cls, h.html); }
    const tracking = new Map(); // same advice → one line
    ['Personal Management', 'Personal Fitness', 'Family Life'].forEach((n) => {
      const slot = BADGES.find(([, ns]) => ns.includes(n))[0];
      if (state.eagleMB[slot]) return;
      const adv = startAdvice(o, W(n)), key = adv.text + W(n);
      if (!tracking.has(key)) tracking.set(key, { adv, days: W(n), names: [] });
      tracking.get(key).names.push(n);
    });
    tracking.forEach(({ adv, days, names }) => {
      const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
      push(adv.level === 'urgent' ? 'danger' : 'warning', `<strong>${list}</strong> (about ${days} days of tracking${names.length > 1 ? ' each; they can overlap' : ''}): ${names.length > 1 ? adv.text.replace('it is done', 'they are done') : adv.text}.`);
    });
    if (state.project < 2) {
      const adv = startAdvice(o, PROJECT_DAYS[state.project]);
      push(adv.level === 'urgent' ? 'danger' : 'warning', `<strong>Eagle project</strong> (${PROJECT[state.project].toLowerCase()}, about ${moTxt(PROJECT_DAYS[state.project]).replace('about ', '')} of work left): ${adv.text}.`);
    }
    if (o.late) pushSummary('danger', `Even with no breaks the requirements are done ${fmt(o.ready)} at the earliest: <strong>not before the 18th birthday</strong> (${fmt(o.dl)}). Talk with your Scoutmaster now.`);
    else if (o.eagle > o.bm) pushSummary('warning', `The fastest possible Eagle (${fmt(o.eagle)}) is after the goal age (${fmt(o.bm)}), but before 18: still fine, with less room for breaks.`);
    return W2;
  }

  // The CSP forbids style="" attributes in markup; sizes are set from script instead.
  function applyDataStyles(root) {
    root.querySelectorAll('[data-w]').forEach((e) => { e.style.width = e.dataset.w + '%'; });
    root.querySelectorAll('[data-left]').forEach((e) => { e.style.left = e.dataset.left + '%'; });
  }
  // Months, in words a parent reads easily: "about 6½ months", "about 2 years".
  function moTxt(days) {
    if (days <= 0) return 'none';
    const m = days / 30.44;
    if (m < 1) return `${Math.max(1, Math.round(days / 7))} week${Math.round(days / 7) > 1 ? 's' : ''}`;
    if (m >= 24) return `about ${Math.round(m / 12 * 2) / 2} years`.replace('.5', '½');
    const h = Math.round(m * 2) / 2;
    return `about ${String(h).replace('.5', '½')} month${h > 1 ? 's' : ''}`;
  }
  function renderOnTrack() {
    const box = $('#ontrack');
    const o = onTrack();
    $('#ot-compare').hidden = !o || o.r >= 7 || o.status.key === 'aged' || growing(o); // no comparing while there is time to grow
    if (!o) { box.innerHTML = '<p>Enter a birthday in <strong>Your Data</strong> to see whether the scout is on track for Eagle.</p>'; return; }
    if (o.status.key === 'aged') { box.innerHTML = agedHtml(o); return; }
    const v = o.velocity, vTxt = velTxt(v), k = o.status.key;
    const pos = Math.min(100, (isFinite(v) ? v : 2) / 2 * 100);
    const card = (label, val, sub) => `<div class="col-6 col-md-3"><div class="kpi"><div class="kpi-label">${label}</div><div class="kpi-value">${val}</div><div class="small text-body-secondary">${sub}</div></div></div>`;
    const grow = growing(o), w = warnings(o).filter((x) => !x.summary && (!grow || x.keep));
    if (o.r >= 7) {
      box.innerHTML = `<p class="lead mb-0"><strong>Eagle Scout earned${parse(state.rankDates[7]) ? ' on ' + fmt(parse(state.rankDates[7])) : ''}.</strong> Congratulations!</p>`;
      return;
    }
    // One plain sentence on where things stand, then one on the earliest Eagle.
    const headline = statusHeadline(o);
    const share = isFinite(v) ? Math.round(v * 100) : null;
    const shareTxt = share === null ? '' : share > 100
      ? `The work left needs more time than is left before ${o.vsDl ? 'the 18th birthday' : `age ${NORM()}`}.`
      : `The work left uses about <strong>${share}%</strong> of the time left before ${o.vsDl ? 'the 18th birthday' : `age ${NORM()}`}.`;
    const legend = [['success', 'Ahead', 'under 0.8: room to spare'], ['primary', 'On track', '0.8 to 1.0: no time to waste'],
      ['warning-emphasis', 'Behind the goal age', 'over 1.0: can still make it by 18'], ['danger', 'At risk', 'the work left fills most of the time to 18, or more'],
      ['warning-emphasis', 'Behind typical pace', 'rank is lower than most scouts this age'], ['body-secondary', 'No recent activity', 'nothing dated in the troop report for a year']];
    const math = `
      <p class="small mb-1">This is the <strong>fastest path</strong> the rules allow, used to see if there is enough time. It assumes a counselor is available for each badge when the scout is ready; waiting for one makes it later. The plan's own dates are on Rank Facts. Time in rank and merit badges happen at the same time, so the slower of the two sets the date.</p>
      <ol class="small mb-2">
        <li><strong>Ranks and project: ${o.rankDays} days.</strong> ${o.rankParts.map((p) => `${p.rank} ${fmt(p.date)}`).join(' → ') || 'Life earned ' + fmt(o.lifeDate)};
          then the longer of 6 months as Life with a position of responsibility (ends ${fmt(o.lifeTenureEnd)}) and the Eagle project (${o.projDays} days, ends ${fmt(o.projectEnd)}).</li>
        <li><strong>Merit badges: ${o.badgeDays} days.</strong> ${o.missing.length} badges still needed, ${o.sum} days of work in all (see Badge time estimates), ${o.par} worked on at once
          = ${o.badgeDays} days: the longest badges first, and a new one starts when one is finished.</li>
        <li><strong>Work left = the slower of the two = ${o.work} days</strong> → requirements done ${fmt(o.ready)}. Add about ${BOARD_DAYS} days for paperwork and the board of review → fastest possible Eagle ${fmt(o.eagle)}. The board does not have to be before 18 (it can be up to 24 months after).</li>
        <li><strong>Velocity needed = ${o.velWork} ÷ ${o.velDays} days to the ${o.velTo} = ${vTxt}.</strong>${o.vsDl ? ' Once the goal age is less than 6 months away (or past), the 18th birthday is used instead.' : ''}
          At 0.5 there is twice the time needed; at 1.0 the scout must work at the fastest pace the rules allow. "At risk" is checked against the 18th birthday: work left above 80% of the days left, or requirements not done before it.</li>
      </ol>
      <p class="small mb-0 text-body-secondary">Days to age ${NORM()}: ${o.toBench > 0 ? o.toBench : 'passed'} · days to 18: ${o.toDl} · work left: ${o.work} days (${o.critical} with the board).</p>`;
    box.innerHTML = `
      <p class="ot-headline mb-1"><span class="badge text-bg-${o.status.cls} me-1" id="ot-status">${o.status.label}</span> <strong>${headline}</strong></p>
      <p class="mb-3">${showFast(o) ? `Plan: Eagle around <strong>${fmt(planGoal(o))}</strong> (age ${ageAt(planGoal(o))})${fasterThanPlan(o) ? `. Fastest possible, with no breaks and a counselor ready for every badge: ${fmt(o.eagle)} (age ${ageAt(o.eagle)})` : ', the fastest path the rules allow'}.`
        : ''}
        ${k === 'inactive' ? esc(o.status.reason || '') : ''}</p>
      <div class="row g-2 mb-3">
        ${card('Time to 18', moTxt(o.toDl), 'finish before ' + fmt(o.dl))}
        ${card('Work left', moTxt(o.work), 'fastest pace, plus about 2 weeks for the board')}
        ${card('Eagle goal', fmt(planGoal(o)), 'age ' + ageAt(planGoal(o)) + (fasterThanPlan(o) ? ', the plan' : ', the fastest path'))}
        ${card(`Goal age (${NORM()})`, fmt(o.bm), o.toBench <= 0 ? 'passed' : o.eagle > o.bm ? 'will be missed' : 'can be met')}
      </div>
      <div class="d-flex align-items-baseline gap-2 mb-1"><h3 class="h6 mb-0">Velocity needed: ${vTxt}</h3><span class="small text-body-secondary">lower = more breathing room</span></div>
      <p class="small mb-1">${shareTxt}</p>
      <div class="gauge" role="img" aria-label="Velocity needed ${vTxt}"><div class="gauge-mark" data-left="${pos}"></div></div>
      <div class="gauge-scale small text-body-secondary"><span data-left="0">0</span><span data-left="40">0.8</span><span data-left="50">1.0</span><span data-left="100">2+</span></div>
      <details class="small mb-3"><summary>What the colors mean</summary>
        <ul class="mb-0 mt-1">${legend.map(([c, n, d]) => `<li><span class="text-${c} fw-semibold">${n}</span> — ${d}</li>`).join('')}</ul></details>
      <h3 class="h6">What needs attention</h3>
      ${w.length ? '<ul class="list-unstyled">' + w.map((x) => `<li class="alert alert-${x.cls} py-2 small mb-2">${x.html}</li>`).join('') + '</ul>' : '<p class="small">Nothing right now.</p>'}
      <details class="mt-2"><summary class="small fw-semibold">Show the math</summary><div class="mt-2">${math}</div></details>`;
    if (grow) box.innerHTML = `
      <p class="ot-headline mb-1"><span class="badge text-bg-success me-1" id="ot-status">${stLabel(o)}</span> <strong>${GROW_HEAD}</strong></p>
      <p class="mb-2">${GROW_TEXT}</p>
      <ul class="mb-3">${GROW_LIST.map(([a, b]) => `<li><strong>${a}:</strong> ${b}</li>`).join('')}</ul>
      <div class="row g-2 mb-3">
        ${card('Time to 18', moTxt(o.toDl), 'plenty of time')}
        ${card('Eagle goal', fmt(planGoal(o)), 'age ' + ageAt(planGoal(o)) + ', a guide, not a deadline')}
      </div>
      ${(() => { const h = seniorHtml(o); return h ? `<p class="small mb-3">${h.html}</p>` : ''; })()}
      ${w.map((x) => `<p class="alert alert-${x.cls} py-2 small mb-2">${x.html}</p>`).join('')}
      <details class="mt-2"><summary class="small fw-semibold">For parents and leaders: show the math</summary><div class="mt-2">${math}</div></details>`;
    applyDataStyles(box);
  }

  function ageAt(d) { const bd = parse(state.birthday); let m = (d.getFullYear() - bd.getFullYear()) * 12 + d.getMonth() - bd.getMonth(); if (d.getDate() < bd.getDate()) m--; return Math.floor(m / 12) + 'y' + (m % 12 ? (m % 12) + 'm' : ''); }

  function buildWeights() {
    const rows = Object.keys(DEFAULT_WEIGHTS).map((n) => `<tr><td>${n}</td><td><input type="number" min="0" max="365" class="form-control form-control-sm w-input" data-name="${n}" value="${W(n)}"></td></tr>`).join('');
    $('#weights').innerHTML = `<table class="table table-sm small mb-2"><thead><tr><th>Badge</th><th>Days</th></tr></thead><tbody>${rows}</tbody></table>`;
    $('#parallel').value = state.parallel;
  }
  function earliestEagle() {
    const life = parse(state.rankDates[6]);
    if (+state.rank >= 6 && life) { const e = addMonths(life, 6); return e < today() ? today() : e; }
    return null;
  }

  // ---------- Build UI ----------
  function buildForm() {
    const gg = $('#grade-group');
    for (let g = 5; g <= 12; g++) {
      gg.insertAdjacentHTML('beforeend',
        `<input type="radio" class="btn-check" name="grade" id="grade${g}" value="${g}">` +
        `<label class="btn btn-outline-primary btn-sm" for="grade${g}">${g}th</label>`);
    }
    $('#rank').innerHTML = RANKS.map((n, i) => `<option value="${i}">${n}${i >= 5 && i <= 6 ? ' Scout' : i === 7 ? ' Scout' : ''}</option>`).join('');
    $('#rank-dates').innerHTML = RANKS.slice(1).map((n, i) =>
      `<div class="col-6 col-md-4 col-xl-3 rank-date-wrap" data-rank="${i + 1}"><label class="form-label small mb-0" for="rd${i + 1}">${icon(n, 'rank-icon')}${n}<span class="rec-tag">recommended</span><span class="rd-tag"></span></label>` +
      `<input type="date" class="form-control form-control-sm rank-date w-date" id="rd${i + 1}" data-rank="${i + 1}"><button type="button" class="btn btn-link btn-sm p-0 rd-clear" data-rank="${i + 1}" hidden>Clear date</button><div class="rd-hint form-text" hidden></div></div>`).join('');
    $('#badge-list').innerHTML = BADGES.map(([letter, names]) => {
      const opts = names.map((n, j) =>
        `<div class="form-check"><input class="form-check-input mb-check" type="checkbox" id="mb-${letter}-${j}" data-slot="${letter}" value="${n}">` +
        `<label class="form-check-label" for="mb-${letter}-${j}">${icon(n, 'mb-icon')}<a class="mb-req" href="${mbUrl(n)}" tabindex="-1">${n}</a></label></div>`).join(names.length > 1 ? '<span class="text-body-secondary small">or</span>' : '');
      return `<li data-slot="${letter}"><span class="letter">${'abcdefghijklm'[CORE.findIndex((b) => b[0] === letter)]}.</span><div class="opts">${opts}${names.length > 1 ? '<span class="badge rounded-pill text-bg-light border ms-1">pick one</span>' : ''}<span class="todo-tag">still needed</span></div>` +
        `<span class="mb-move"><button type="button" class="btn btn-link btn-sm p-0 mb-up" data-slot="${letter}" aria-label="Move up" title="Earlier in the plan">↑</button><button type="button" class="btn btn-link btn-sm p-0 mb-down" data-slot="${letter}" aria-label="Move down" title="Later in the plan">↓</button></span>` +
        `<input type="date" class="form-control form-control-sm mb-date" data-slot="${letter}" aria-label="Date earned" title="Date earned (optional)"></li>`;
    }).join('');
  }

  // Elective names come only from a troop report (or a file or link made from one). Shown read only.
  function showElectives() {
    const box = $('#elective-names'); if (!box) return;
    const list = Array.isArray(state.electives) ? state.electives : [];
    box.hidden = !list.length;
    box.textContent = list.length ? 'From the troop report: ' + list.join(', ') + '.' : '';
  }
  function fillForm() {
    $('#scoutName').value = state.name || '';
    $('#birthday').value = state.birthday || '';
    $$('input[name=grade]').forEach((el) => { el.checked = el.value === String(state.grade); });
    $('#rank').value = state.rank;
    $('#otherMB').value = state.otherMB;
    showElectives();
    $('#targetEagle').value = state.targetEagle || '';
    $('#targetEagle').min = state.birthday || '';
    $('#project').value = state.project;
    $('#porStart').value = state.porStart || '';
    $$('.rank-date').forEach((el) => { el.value = state.rankDates[el.dataset.rank] || ''; });
    $$('.mb-check').forEach((el) => { el.checked = state.eagleMB[el.dataset.slot] && state.eagleMB[el.dataset.slot].name === el.value; });
    $$('.mb-date').forEach((el) => { const v = state.eagleMB[el.dataset.slot]; el.value = v ? (v.date || '') : ''; el.disabled = !v; });
    orderBadgeList();
  }
  function orderBadgeList() {
    const ul = $('#badge-list');
    orderedCore().forEach(([l], i) => { const li = ul.querySelector(`li[data-slot="${l}"]`); if (!li) return; ul.appendChild(li); li.querySelector('.letter').textContent = 'abcdefghijklm'[i] + '.'; });
    const rs = $('#mb-order-reset'); if (rs) rs.hidden = !state.mbOrder;
  }

  function wire() {
    $('#data-form').addEventListener('submit', (e) => e.preventDefault());
    // iPad/iPhone Safari date pickers have no reliable way to empty a date: a Clear button does it
    $('#rank-dates').addEventListener('click', (e) => {
      const b = e.target.closest('.rd-clear'); if (!b) return;
      const el = $('#rd' + b.dataset.rank); el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    $('#target-clear')?.addEventListener('click', () => { const el = $('#targetEagle'); el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true })); });
    $('#target-quick')?.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-date]'); if (!b) return;
      const el = $('#targetEagle'); el.value = b.dataset.date; el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // No birthday: a bouncing arrow under the field; the "Add a birthday" tile link opens step 1 and points there
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#add-bd')) return;
      e.preventDefault(); goBirthday();
    });
    $('#data-form').addEventListener('input', onFormChange);
    $('#data-form').addEventListener('change', onFormChange);
    $('#badge-list').addEventListener('click', (e) => {
      const b = e.target.closest('.mb-up, .mb-down'); if (!b) return;
      const o = orderedCore().map((x) => x[0]), i = o.indexOf(b.dataset.slot), j = i + (b.classList.contains('mb-up') ? -1 : 1);
      if (i < 0 || j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]]; state.mbOrder = o; orderBadgeList(); save(); render();
      b.focus();
    });
    $('#mb-order-reset')?.addEventListener('click', (e) => { e.preventDefault(); state.mbOrder = null; orderBadgeList(); save(); render(); });
    $('#badge-list').addEventListener('change', (e) => {
      const el = e.target, slot = el.dataset.slot;
      if (el.classList.contains('mb-check')) {
        // OR groups: only one badge per slot
        $$(`.mb-check[data-slot="${slot}"]`).forEach((o) => { if (o !== el) o.checked = false; });
        if (el.checked) state.eagleMB[slot] = { name: el.value, date: (state.eagleMB[slot] || {}).date || iso(today()) };
        else delete state.eagleMB[slot];
      } else if (el.classList.contains('mb-date') && state.eagleMB[slot]) {
        state.eagleMB[slot].date = el.value;
      }
      fillForm(); save(); render();
    });
    $('#weights-card').addEventListener('change', (e) => {
      const el = e.target;
      if (el.classList.contains('w-input')) state.weights[el.dataset.name] = el.value === '' ? '' : Math.max(0, +el.value);
      else if (el.id === 'parallel') state.parallel = Math.max(1, +el.value || 1);
      else return;
      save(); render();
    });
    $('#weights-reset').addEventListener('click', () => { state.weights = {}; state.parallel = 2; buildWeights(); save(); render(); });
    // "change it" links: bring the setting to the middle of the screen (clear of the sticky tabs) and select it
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href="#avg-age"]'); if (!a) return;
      e.preventDefault();
      const el = $('#avg-age'); const dt = el.closest('details'); if (dt) dt.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true }); el.select();
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    });
    $('#view-toggle')?.addEventListener('click', () => setView(document.body.classList.contains('simple-view') ? 'full' : 'simple'));
    $('#nat-age')?.addEventListener('click', () => { setAvgAge(NATIONAL_AGE); syncNorm(); render(); document.dispatchEvent(new Event('eagle:norm')); });
    $('#avg-age').addEventListener('change', (e) => {
      const v = Math.round(parseFloat(e.target.value) * 10) / 10;
      setAvgAge(v >= 14 && v < 18 ? v : NORM_DEFAULT); syncNorm(); render();
      document.dispatchEvent(new Event('eagle:norm'));
    });
    $$('[data-bs-toggle="tooltip"]').forEach((el) => new bootstrap.Tooltip(el, { trigger: 'hover focus' }));
    // One tip at a time; close on scroll, Esc or a tap elsewhere.
    const hideTips = (except) => $$('[data-bs-toggle="tooltip"]').forEach((el) => { if (el !== except) bootstrap.Tooltip.getInstance(el)?.hide(); });
    document.addEventListener('show.bs.tooltip', (e) => hideTips(e.target));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { hideTips(); document.activeElement?.blur(); } });
    window.addEventListener('scroll', () => hideTips(), { passive: true });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.info-tip')) { hideTips(); if (document.activeElement?.classList.contains('info-tip')) document.activeElement.blur(); } });
    // The chart is an image: some browsers (Safari) print before a fresh image is decoded, leaving a blank space.
    // So build the report ahead of time after each change, and wait for the image before printing.
    const printReady = () => Promise.all([...document.querySelectorAll('#print-plan img')].map((img) => (img.decode ? img.decode().catch(() => {}) : null)));
    // Save as PDF names the file after the page title: "Eagle Scout Calculator - Sam.pdf" while printing
    // The saved PDF takes the page title as its name; the date (year-month-day, so files sort in order) keeps each save
    const pdfTitle = () => { const d = fileDate(); if (document.body.classList.contains('print-roster')) { document.title = `Eagle Scout Calculator - Troop Summary - ${d}`; return; } const n = String(state.name || '').replace(/[\\/:*?"|]/g, '').trim(); document.title = n ? `Eagle Scout Calculator - ${n} - ${d}` : `Eagle Scout Calculator Report - ${d}`; };
    $('#print-plan-btn').addEventListener('click', async () => { if (printDirty) buildPrintPlan(); await printReady(); pdfTitle(); window.print(); });
    window.addEventListener('beforeprint', () => { if (printDirty) buildPrintPlan(); pdfTitle(); });
    window.addEventListener('afterprint', () => setTitle());
    let pt = 0;
    window.addEventListener('eagle-theme', () => { try { render(); } catch (e) { /* next change redraws */ } });
    document.addEventListener('eagle:render', () => { printDirty = true; clearTimeout(pt); pt = setTimeout(() => { try { buildPrintPlan(); } catch (e) { /* drawn again at print time */ } }, 800); });
    $('#whatif').addEventListener('input', (e) => { whatIf = +e.target.value; renderWhatIf(); });
    // Example scout: a made-up Star Scout, 14, so a first-time visitor sees everything working before typing
    $('#example-btn').addEventListener('click', () => {
      const t = today(), ago = (m) => iso(addMonths(t, -m)), mb = (n, m) => ({ name: n, date: ago(m) });
      state = Object.assign(blank(), { name: EXAMPLE_NAME, birthday: ago(14 * 12 + 3), rank: 5, rankDates: { 1: ago(32), 2: ago(26), 3: ago(21), 4: ago(15), 5: ago(4) },
        eagleMB: { l: mb('Swimming', 18), a: mb('First Aid', 17), m: mb('Camping', 16), g: mb('Cooking', 10), b: mb('Citizenship in the Community', 6) }, otherMB: 3, electives: ['Archery', 'Kayaking', 'Chess'] });
      fillForm(); save(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    // The example bar sticks just under the sticky tabs, whose height changes with screen width
    // (at the very top until the tabs reach the top of the screen, then slides down beneath them)
    const tabsH = () => { const n = document.querySelector('.nav-wrap'); if (!n || $('#example-bar').hidden) return; const t = Math.max(0, n.offsetHeight - Math.max(0, n.getBoundingClientRect().top)); document.documentElement.style.setProperty('--tabs-h', t + 'px'); };
    tabsH(); ['resize', 'scroll'].forEach((ev) => window.addEventListener(ev, tabsH, { passive: true }));
    $('#example-clear').addEventListener('click', () => {
      clearStore(); state = blank(); fillForm(); buildWeights(); render(); goBirthday(); // start entering their own scout at the first field
    });
    $('#clear-btn').addEventListener('click', () => {
      if (!confirm('Clear all saved data for this scout from this browser?')) return;
      clearStore(); state = blank(); fillForm(); buildWeights(); setAvgAge(NORM_DEFAULT); syncNorm();
      $('#saved-text').textContent = 'Cleared. Nothing saved yet.';
      render();
    });
    $$('button[data-bs-toggle="pill"]').forEach((b) => b.addEventListener('shown.bs.tab', () => renderCharts()));
  }

  // rank → the rank before a date on it raised it; saved on this device (not in links), so clearing the date undoes it later too
  const autoRank = () => (state.autoRank && typeof state.autoRank === 'object' ? state.autoRank : (state.autoRank = {}));
  function goBirthday() {
    const dataTab = document.querySelector('[data-bs-target="#tab-data"]'); if (dataTab) bootstrap.Tab.getOrCreateInstance(dataTab).show();
    const c = $('#step1'); if (c && !c.classList.contains('show')) bootstrap.Collapse.getOrCreateInstance(c, { toggle: false }).show();
    setTimeout(() => {
      const f = $('#birthday'); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); f.focus({ preventScroll: true });
      f.classList.remove('bd-flash'); void f.offsetWidth; f.classList.add('bd-flash');
      bdHint(true);
    }, 350);
  }
  function bdHint(replay) {
    const h = $('#bd-hint'); if (!h) return;
    h.hidden = !!state.birthday || viewing;
    if (replay && !h.hidden) { h.classList.remove('bounce'); void h.offsetWidth; h.classList.add('bounce'); }
  }
  function onFormChange(e) {
    const el = e.target;
    if (el.id === 'scoutName') { state.name = cleanName(el.value); if (e.type === 'input') { save(); setTitle(); return; } }
    else if (el.id === 'birthday') { const d = parse(el.value); tooYoung = !!(d && d > addMonths(today(), -120)); state.birthday = tooYoung ? '' : el.value; }
    else if (el.name === 'grade') state.grade = el.value;
    else if (el.id === 'rank') { state.rank = +el.value; state.autoRank = {}; } // chosen by hand: nothing to undo
    else if (el.id === 'otherMB') { state.otherMB = Math.max(0, parseInt(el.value, 10) || 0); state.electives = []; showElectives(); } // names no longer match a hand-edited count
    else if (el.id === 'targetEagle') {
      // A target has to fall between today's birthday math: after the birthday, before 18
      const bdv = state.birthday, d = parse(el.value), dl = deadline();
      const ee = earliestEagle(), floor = ee ? addMonths(ee, -TARGET_SLACK) : null;
      const why = !el.value || !d ? '' : (bdv && el.value <= bdv) ? 'The target Eagle date must be after the birthday.'
        : (dl && d >= dl) ? 'The target Eagle date must be before the 18th birthday.'
        : (floor && d < floor) ? `The earliest possible Eagle is ${fmt(ee)}: pick that date or later. ${earliestWhy()}` : '';
      const bad = !!why;
      el.setCustomValidity(why);
      // While the year is still being typed (e.g. 0002), wait: never clear the field mid-entry
      if (el.value && +el.value.slice(0, 4) < 1990) return;
      el.classList.toggle('is-invalid', bad); showTargetError(why);
      state.targetEagle = bad ? '' : el.value; // keep what was typed on screen, but save only a valid target
    }
    else if (el.id === 'project') state.project = +el.value;
    else if (el.id === 'porStart') state.porStart = el.value;
    else if (el.classList.contains('rank-date')) {
      if (el.value) state.rankDates[el.dataset.rank] = el.value; else delete state.rankDates[el.dataset.rank];
      // A date on a higher rank means that rank is earned: move the current rank up (not while a year is half typed)
      const k = +el.dataset.rank;
      if (el.value && +el.value.slice(0, 4) >= 1990 && k > +state.rank) { if (!(k in autoRank())) autoRank()[k] = +state.rank; state.rank = k; $('#rank').value = k; }
      // Cleared again (e.g. a date picked by mistake on an iPad): undo the rank that date had raised
      if (!el.value && +state.rank === k) {
        // The current rank's date cleared: step down past the lower ranks with no date, stopping at the first dated one
        let j = k - 1; while (j > 0 && !state.rankDates[j]) j--;
        const prev = k in autoRank() ? +autoRank()[k] : -1;
        const to = j > 0 ? j : prev >= 0 && prev < k ? prev : 0;
        state.rank = to; $('#rank').value = to;
      }
      if (!el.value) delete autoRank()[k];
    } else return;
    save(); render();
  }

  // Scout's name: plain text, one line, at most 40 characters
  const cleanName = (v) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const BASE_TITLE = document.title;
  function setTitle() { document.title = !viewing && state.name ? `${state.name} – Eagle Scout Calculator` : BASE_TITLE; }

  // ---------- Render ----------
  // The goal age travels with a shared link or saved file, so the plan looks the same wherever it is opened
  function setGoalAge(v) { if (!(v >= 14 && v < 18) || v === avgAge) return; setAvgAge(v); syncNorm(); render(); document.dispatchEvent(new Event('eagle:norm')); }
  function syncNorm() {
    $('#avg-age').value = String(+avgAge.toFixed(2));
    { const b = $('#nat-age'); if (b) b.disabled = avgAge === NATIONAL_AGE; }
    $$('.norm-age').forEach((el) => { el.textContent = NORM(); });
  }

  function render() {
    queueMicrotask(() => document.dispatchEvent(new Event('eagle:render')));
    setTitle();
    updateTarget();
    const c = counts();
    const bd = parse(state.birthday);
    const dl = deadline();
    const t = today();
    const r = +state.rank;
    // Simple view: just the next 3 things; the numbers and the result tabs are one click away.
    // On by default for scouts under 15½, never for a troop scout a leader is looking at; the choice is remembered.
    bdHint(false);
    const simple = isSimple(bd, r);
    document.body.classList.toggle('simple-view', simple);
    // No birthday yet (or simple view): only Your Data shows among the tabs
    ['report', 'ontrack', 'graph', 'facts'].forEach((k) => { const b = document.querySelector(`[data-bs-target="#tab-${k}"]`); if (!b) return; const hide = !bd || (simple && k !== 'ontrack'); b.parentElement.hidden = hide;
      if (hide && b.classList.contains('active')) bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#tab-data"]')).show(); });

    $('#kpi-rank').textContent = RANKS[r];
    $('#kpi-mb').textContent = Math.min(c.towardEagle, 21) + ' / 21';
    $('#kpi-mb').title = `${c.total} badges earned; ${Math.min(c.towardEagle, 21)} count toward Eagle's 21 (13 Eagle-required + 8 others)`;
    $('#kpi-emb').textContent = c.emb + ' / 13';
    $('#kpi-overall').textContent = overallPct() + '%';
    renderKpiPills(c, r);
    renderNextSteps(c, r);
    renderSteps(c, r);
    $('#welcome').hidden = !!(state.birthday || c.total || r);
    $('#example-bar').hidden = viewing || state.name !== EXAMPLE_NAME;

    // header countdown
    const hc = $('#hdr-countdown');
    if (dl && dl > t) { hc.hidden = false; hc.textContent = Math.ceil((dl - t) / DAY_MS) + ' days until 18'; }
    else hc.hidden = true;

    // age & grade
    let ageTxt = '', gradeWarn = '';
    if (bd) {
      const a = age(bd);
      ageTxt = a.y < 0 || bd > t ? 'That date is in the future.' : `Age ${yearsMonths(a)}. 18th birthday: ${fmt(dl)}.`;
      if (state.grade) {
        const diff = a.y - +state.grade;
        if (diff >= 8) gradeWarn = 'That grade looks low for this age — double-check it.';
        else if (diff <= 3) gradeWarn = 'That grade looks high for this age — double-check it.';
      }
    }
    if (tooYoung) ageTxt = 'Scouts BSA starts at age 11, or at 10 for a scout who has finished 5th grade or earned the Arrow of Light. Check the birthday: one under age 10 is not kept.';
    $('#age-text').textContent = ageTxt; $('#age-text').classList.toggle('text-danger', tooYoung);
    $('#grade-warn').textContent = gradeWarn;

    // badges tab
    const pct = Math.round(c.emb / 13 * 100);
    $('#emb-pct').textContent = pct + '%';
    $('#emb-bar').style.width = pct + '%';
    $$('#badge-list > li').forEach((li) => li.classList.toggle('done', !!state.eagleMB[li.dataset.slot]));
    $$('.mb-check').forEach((el) => { const im = el.parentElement.querySelector('img'); if (im) im.classList.toggle('off', !el.checked); });
    // Rows still to do stand out, so a pick-one row with an unticked option doesn't look unfinished
    $$('#badge-list li[data-slot]').forEach((li) => { { const slot = li.dataset.slot, row = BADGES.find((b) => b[0] === slot), el = Array.isArray(state.electives) ? state.electives : [];
      const also = row && state.eagleMB[slot] ? row[1].filter((n) => n !== state.eagleMB[slot].name && el.includes(n)) : [];
      // The other badge of a pick-one row, also earned: tagged on that option
      li.querySelectorAll('.elec-tag').forEach((t) => t.remove());
      also.forEach((n) => { const fc = [...li.querySelectorAll('.mb-check')].find((x) => x.value === n)?.closest('.form-check'); if (!fc) return;
        const t = document.createElement('span'); t.className = 'elec-tag'; t.textContent = 'elective ✓'; t.title = `${n} also earned: it counts as one of the 8 electives`; fc.appendChild(t); }); }
      { const todo = c.emb > 0 && !state.eagleMB[li.dataset.slot]; li.classList.toggle('todo', todo); li.querySelectorAll('.mb-req').forEach((a) => { a.tabIndex = todo ? 0 : -1; }); } }); // not on a blank form
    $$('#rank-dates img').forEach((im, i) => im.classList.toggle('off', (i % 7) + 1 > r));
    $$('.rank-date-wrap').forEach((w) => w.classList.toggle('recommended', +w.dataset.rank === r && r >= 4 && r <= 6 && !state.rankDates[r]));
    // Three states: earned with a date, earned without one (any rank below the current one), not earned yet
    $$('.rank-date-wrap').forEach((w) => {
      const k = +w.dataset.rank, earned = k <= r, dated = !!state.rankDates[k];
      w.classList.toggle('rd-future', !earned); w.classList.toggle('rd-undated', earned && !dated && !w.classList.contains('recommended'));
      w.querySelector('.rd-clear').hidden = !dated;
      w.querySelector('.rd-tag').textContent = !earned ? 'not yet' : !dated && !w.classList.contains('recommended') ? '✓ earned' : '';
      // Under the current rank's date: when its time in rank (and the position) is done
      const hint = w.querySelector('.rd-hint'), since = k === r && r >= 4 && r <= 6 ? parse(state.rankDates[k]) : null;
      hint.hidden = !since;
      if (since) {
        const months = RULES[r + 1].tenure, ps = parse(state.porStart), done = addMonths(since, months);
        hint.innerHTML = !ps
          ? `${months} months as ${RANKS[r]}: <strong>${fmt(done)}</strong>, if a position of responsibility is held the whole time.`
          : ps > since
            ? `Position: <strong>${fmt(addMonths(ps, months))}</strong>, ${months} months from the position start (${fmt(ps)}), not from the ${RANKS[r]} date. Time as ${RANKS[r]}: ${fmt(done)}.`
            : `${months} months as ${RANKS[r]} and in the position: <strong>${fmt(done)}</strong>.`;
      }
    });
    const msg = $('#badge-msg');
    let m = '', cls = '';
    if (c.emb >= 13) { m = 'All 13 Eagle-required badges done — congratulations!'; cls = 'alert-success'; }
    else if (c.emb >= 7) { m = `Life requirement met (7 Eagle-required). ${13 - c.emb} to go for Eagle.`; cls = 'alert-primary'; }
    else if (c.emb >= 4) { m = `Star requirement met (4 Eagle-required). ${7 - c.emb} more for Life.`; cls = 'alert-secondary'; }
    msg.hidden = !m; msg.className = 'alert py-2 small ' + cls; msg.textContent = m;

    renderReport(c, bd, dl, t, r);
    renderFacts(r, c);
    renderOnTrack();
    renderCharts();
  }

  /* Speed is not the goal. Until age 15½ the app leads with skills, the Scout Law, leadership and fun, and leaves out
     velocity, "behind" labels and earliest dates. Exceptions: time is really short, the family chose the Fastest pace, or the scout is 13+ and not ahead of pace. */
  const GROW_AGE = 186; // months: 15½
  const growing = (o) => !!o && o.r < 7 && !o.late && !['risk', 'aged', 'done'].includes(o.status.key) && !(o.status.key !== 'ahead' && o.t >= addMonths(parse(state.birthday), 156)) && state.pace !== 'fast' && !!parse(state.birthday) && o.t < addMonths(parse(state.birthday), GROW_AGE);
  const showFast = (o) => !!o && !growing(o);
  const stLabel = (o) => (growing(o) ? 'Time to grow' : o.status.label);
  const stCls = (o) => (growing(o) ? 'success' : o.status.cls);
  // Short advice for each person, by where the scout is: new (below First Class), growing (Star and up, under 15½), or planning.
  const HELP = {
    early: {
      Scout: ['Go on every campout you can, and go to summer camp. Bring a friend.', 'Practice a skill until you could teach it, then ask for the sign-off.', 'Ask your patrol leader for help first; that is how patrols work.'],
      Parents: ['Ask "What was fun?" before "What did you get signed off?"', 'Get your scout to the campouts and to summer camp. If cost is a worry, ask about help with camp fees.', 'Let your scout pack the bag, talk to leaders and keep the handbook.'],
      Cubmaster: ['Take your older Cub Scouts to visit a troop meeting and a campout before they cross over.', 'Introduce each family to the Scoutmaster and a scout they will know.', 'Tell families about the troop\'s summer camp early, so a new scout can go the first summer.'],
      Scoutmaster: ['Pair each new scout with an older scout for the first few campouts.', 'Get every new scout to summer camp, in the first-year program if there is one.', 'Hold an early conference to ask what the scout enjoys and wants to try.'],
    },
    growing: {
      Scout: ['Teach a newer scout something you do well.', 'Choose merit badges that interest you, and sign up when they are offered.', 'Take a position that stretches you, and do it well.'],
      Parents: ['Praise effort, kindness and leadership, not only badges.', 'Let your scout make the calls and set the dates with counselors, with you copied in.', 'Watch for badge sign-ups: some are offered only once a year. If one is missed, another will come.'],
      Scoutmaster: ['Give the scout a real job, and coach instead of stepping in.', 'Use the conference to talk about the Scout Oath and Law in daily life.', 'Tell families early which badges and which summer camp are planned, and when sign-up opens.'],
    },
    planning: {
      Scout: ['Make a plan with dates you choose, and share it with your Scoutmaster.', 'Find counselors for the 90-day badges early, and take any badge you need when it is offered.', 'Keep camping and leading; that is what Eagle is about.'],
      Parents: ['Ask "What is your next step?" once a week, and let your scout own the answer.', 'Put badge classes and sign-up dates on the calendar; some are offered only once a year.', 'Remember the deadline: everything but the board of review is done before 18.'],
      Scoutmaster: ['Go over the plan together every month or two.', 'Match the badges still needed with counselors, and look outside the troop for any that are missing.', 'If time is short, tell the family plainly and soon.'],
    },
  };
  function helpHtml(o, r) {
    const stage = growing(o) || !o ? (r < 4 ? 'early' : 'growing') : r < 4 && o.status.key !== 'risk' && !o.late ? 'early' : 'planning';
    const h = Object.entries(HELP[stage]).filter(([who]) => who !== 'Cubmaster' || r === 0);
    return `<div class="row g-3">${h.map(([who, li]) => `<div class="col-12 col-md-6"><h3 class="h6 mb-1">${who === 'Cubmaster' ? 'Cubmaster and den leaders' : who}</h3><ul class="small mb-0 ps-3">${li.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>`;
  }
  // The one set of rank dates (EagleExtras.schedule). Under 15½ they read as month and year: a guide, not a deadline.
  const planDate = (k) => { const x = window.EagleExtras && window.EagleExtras.schedule(); return x ? x.ranks[k] || null : null; };
  const monYr = (d) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const planTxt = (o, k) => { const d = planDate(k); return d ? (growing(o) ? 'around ' + monYr(d) : fmt(d)) : '–'; };
  const fasterThanPlan = (o) => fmt(o.eagle) !== fmt(planGoal(o));
  const planGoal = (o) => { const p = window.EagleExtras && o && o.r < 7 ? window.EagleExtras.paceInfo() : null; return p && p.goal ? p.goal : (o ? o.eagle : null); };
  const GROW_HEAD = 'Enjoy the adventure.';
  const GROW_TEXT = 'The goal now is to learn Scout skills, live the Scout Oath and Law, grow as a leader and have fun outdoors. There is plenty of time for Eagle.';
  const GROW_LIST = [
    ['Have fun outdoors', 'camp, hike, go to summer camp and try new things with your patrol.'],
    ['Learn the skills well', 'practice each one until you could teach it, not just until it is signed off.'],
    ['Live the Scout Oath and Law', 'at home, at school and in the troop; do a Good Turn daily.'],
    ['Grow as a leader', 'help newer scouts, take a job in your patrol, and lead when it is your turn.'],
  ];

  /* Report Card: the family's summary. The top tiles already show the counts, so this card says
     what they mean (verdict), what comes next (from the plan), and what is done and still to do. */
  function renderReport(c, bd, dl, t, r) {
    const out = [];
    const o = bd ? onTrack() : null;
    { const box = $('#help-card'); box.hidden = r >= 7 || !!(o && o.status.key === 'aged'); if (!box.hidden) $('#help-roles').innerHTML = helpHtml(o, r); }
    const X = window.EagleExtras;
    const pace = X && o && r < 7 && o.status.key !== 'aged' ? X.paceInfo() : null;
    if (!bd) out.push('<p>Enter a birthday in <strong>Your Data</strong> to get started.</p>');
    else {
      const a = age(bd);
      if (a.y < 10) out.push('<p>Scouts BSA starts at age 10 (or 11, or after 5th grade). Younger scouts can join Cub Scouts — find a pack at <a href="https://beascout.scouting.org/" target="_blank" rel="noopener">beascout.scouting.org</a>.</p>');
      else if (r >= 7) out.push(`<p class="lead mb-2"><strong>Eagle Scout earned${parse(state.rankDates[7]) ? ' on ' + fmt(parse(state.rankDates[7])) : ''}.</strong> Congratulations!</p>`);
      else if (dl <= t) out.push('<p>The 18th birthday has passed, so Eagle can no longer be earned (except under special disability provisions).</p>');
    }
    if (o && r < 7 && o.status.key !== 'aged') {
      // 1. Verdict: one sentence joining "fits before 18" and the status
      const fits = !o.late;
      const why = o.status.key === 'slow' ? 'but behind the typical pace for this age'
        : o.status.key === 'behind' ? 'but later than the goal age'
        : o.status.key === 'inactive' ? 'but nothing new has been recorded for a year'
        : o.status.key === 'risk' ? 'with very little room to spare'
        : o.status.key === 'ahead' ? 'with room to spare' : 'and on track';
      if (growing(o)) out.push(`<div class="rc-verdict"><span class="badge text-bg-success">${stLabel(o)}</span> <strong>${GROW_HEAD}</strong> ${GROW_TEXT} <span class="small text-body-secondary">Age ${yearsMonths(age(bd))} · Eagle goal ${fmt(planGoal(o))}.</span></div>`);
      else out.push(`<div class="rc-verdict ${!fits || o.status.cls === 'danger' ? 'bad' : o.status.cls === 'warning' || o.status.cls === 'secondary' ? 'warn' : ''}"><span class="badge text-bg-${o.status.cls}">${o.status.label}</span> ` +
        (fits ? `<strong>On course to finish before the 18th birthday</strong>, ${why}.` : '<strong>Not on course to finish before the 18th birthday.</strong> Talk with your Scoutmaster now.') +
        ` <span class="small text-body-secondary">Age ${yearsMonths(age(bd))} · Eagle goal ${fmt(planGoal(o))}${fasterThanPlan(o) ? ` (fastest possible ${fmt(o.eagle)})` : ''}.</span></div>`);
      // 2. Next milestone, from the plan
      try {
        const ev = (X && X.events()) || [], mk = (d) => d.getFullYear() * 12 + d.getMonth();
        const nextRank = ev.find((e) => (e.kind === 'rank' || e.kind === 'early') && /board of review/.test(e.text));
        const now = ev.filter((e) => e.kind === 'badge' && e.text.startsWith('Start ') && mk(e.d) <= mk(t)).map((e) => esc(e.text.slice(6)));
        const nx = [];
        if (nextRank) nx.push(`<li><strong>${esc(nextRank.text.replace(/(: Scoutmaster conference and| board of review).*/, ''))}</strong>: Scoutmaster conference and board of review around <strong>${growing(o) ? monYr(nextRank.d) : fmt(nextRank.d)}</strong>.</li>`);
        if (now.length) nx.push(`<li>${growing(o) ? "Next badges, when a counselor offers them" : "Sign up now, or as soon as a counselor offers them"}: ${now.join('; ')}.</li>`);
        if (nx.length) out.push(`<h3 class="h6 mt-3 mb-1">Coming up</h3><ul class="mb-0">${nx.join('')}</ul>`);
      } catch (e) { /* the plan is optional here */ }
    }
    // 3. Done and still to do
    if (bd && (r >= 7 || dl > t)) {
      const core = orderedCore(), doneB = core.filter(([l]) => state.eagleMB[l]), leftB = core.filter(([l]) => !state.eagleMB[l]);
      const bname = ([l, ns]) => state.eagleMB[l] ? mbLink(state.eagleMB[l].name) : ns.map(mbLink).join(' or ');
      const elecLeft = Math.max(0, 8 - c.other);
      const rlink = (k) => k >= 1 ? `<a href="${mbUrl(RANKS[k])}" title="${RANKS[k]} requirements">${RANKS[k]}</a>` : RANKS[k];
      const done = [`Rank: <strong>${rlink(r)}</strong>`];
      done.push(doneB.length ? `Eagle-required (${doneB.length} of 13): ${doneB.map(bname).join(', ')}` : 'Eagle-required: none yet');
      done.push(`Other badges: ${c.other}${c.other > 8 ? ' (8 count toward Eagle)' : ''}`);
      if (state.project >= 1) done.push(`Eagle project: ${PROJECT[state.project]}`);
      const left = [];
      if (r < 7) left.push(`Ranks: ${RANKS.slice(r + 1).map((_, i) => rlink(r + 1 + i)).join(', ')} <span class="text-muted small">(tap for requirements)</span>`);
      if (leftB.length) left.push(`Eagle-required (${leftB.length}): ${leftB.map(bname).join(', ')}`);
      if (elecLeft) left.push(`${elecLeft} more elective badge${elecLeft > 1 ? 's' : ''}`);
      if (r < 7 && state.project < 3) left.push(`Eagle project${state.project ? ' (' + PROJECT[state.project].toLowerCase() + ')' : ''}`);
      if (r >= 4 && r < 7 && !state.porStart) left.push(`${RULES[r + 1].tenure} months as ${RANKS[r]} with a position of responsibility`);
      if (r === 6) { const ee = earliestEagle(); if (ee && +ee > +t) left.push(`6 months as Life with a position of responsibility: done ${fmt(ee)}`); }
      out.push(`<div class="row g-3 mt-1"><div class="col-sm-6"><h3 class="h6 mb-1 text-success">Done</h3><ul class="rc-list mb-0">${done.map((x) => `<li>${x}</li>`).join('')}</ul></div>` +
        `<div class="col-sm-6"><h3 class="h6 mb-1">Still to do</h3><ul class="rc-list mb-0">${left.length ? left.map((x) => `<li>${x}</li>`).join('') : '<li>Nothing left.</li>'}</ul></div></div>`);
    }
    $('#report').innerHTML = out.join('');

    // 4. Countdown: to the plan's goal (the pace chosen), with the 18th birthday as the deadline
    const cv = [];
    const joined = parse(state.rankDates[1]) || (bd ? new Date(bd.getFullYear() + 11, bd.getMonth(), bd.getDate()) : t);
    const bar = (label, pct, cls) => `<div class="small">${label}</div><div class="progress mb-3"><div class="progress-bar ${cls}" data-w="${pct}">${Math.round(pct)}%</div></div>`;
    if (pace && pace.goal > t) {
      const G = pace.goal, days = Math.ceil((G - t) / DAY_MS);
      const used = Math.min(100, Math.max(0, (t - joined) / Math.max(1, G - joined) * 100));
      const name = pace.mode === 'fast' ? 'Fastest' : pace.mode === 'avg' ? `Goal age (${NORM()})` : 'My goal';
      cv.push(`<div class="big-num">${days.toLocaleString()}</div><div class="small text-body-secondary mb-2">days to the Eagle goal, <strong>${fmt(G)}</strong> (age ${ageAt(G)}) · pace: ${name}</div>`);
      cv.push(whyDate(o, G, name));
      cv.push(bar(`Time used, from joining${parse(state.rankDates[1]) ? '' : ' (age 11)'} to the goal`, used, 'bg-warning'));
      cv.push(bar('Eagle work done (ranks, badges, project)', overallPct(), 'bg-success'));
      if (pace.warn) cv.push(`<p class="small ${/still time before 18/.test(pace.warn) ? 'text-body-secondary' : 'text-danger'} mb-2">${esc(pace.warn)}</p>`);
      cv.push(`<div class="stat"><span>18th birthday (the deadline)</span><strong>${fmt(dl)} · ${moTxt(Math.ceil((dl - t) / DAY_MS))}</strong></div>`);
      cv.push('<p class="small text-body-secondary mt-2 mb-0">Change the pace or the summer break on On Track, or the target Eagle date on Your Data.</p>');
    } else if (dl && dl > t && r < 7) {
      const days = Math.ceil((dl - t) / DAY_MS), used = Math.min(100, Math.max(0, (t - joined) / (dl - joined) * 100));
      cv.push(`<div class="big-num">${days.toLocaleString()}</div><div class="small text-body-secondary mb-2">days until the 18th birthday (${fmt(dl)}), ${moTxt(days)}</div>`);
      cv.push(bar(`Time used, from joining${parse(state.rankDates[1]) ? '' : ' (age 11)'} to 18`, used, 'bg-warning'));
      cv.push(bar('Eagle work done (ranks, badges, project)', overallPct(), 'bg-success'));
    } else if (r >= 7) cv.push('<p class="mb-0">Eagle earned. Merit badges can still be earned until 18, and every 5 beyond the 21 for Eagle count toward an Eagle Palm.</p>');
    else if (dl) cv.push(`<p class="text-body-secondary">Turned 18 on ${fmt(dl)}.</p>`);
    else cv.push('<p class="text-body-secondary">Add a birthday to start the countdown.</p>');
    $('#countdown-view').innerHTML = cv.join('');
    applyDataStyles($('#countdown-view'));
  }
  const rd6 = () => parse(state.rankDates[6]);


  let whatIf = null; // badges per month for the What-if slider; never saved
  const TIPS = {
    0: ['Join a troop and earn Scout: learn the Oath, Law, motto and slogan.', 'Go on the first campout; it covers many Tenderfoot requirements.'],
    1: ['Start the 30-day fitness log for Tenderfoot now.', 'Go to summer camp the first year; many camps have a program for new scouts.', 'Camp with the troop and get skills signed off as you go.'],
    2: ['Second Class needs more camping and a swimming check; plan outings.', 'Sign up for a first Eagle-required badge when one is offered, such as First Aid or a Citizenship badge.'],
    3: ['First Class needs orienteering and more outings; keep your book signed.', 'Sign up for Eagle-required badges as they are offered; 4 are needed for Star.'],
    4: ['Star needs 4 months as First Class with a position of responsibility; ask for one now.', 'Star needs 4 Eagle-required badges: take the next ones a counselor offers.'],
    5: ['Life needs 6 months as Star with a position of responsibility, and 11 badges (7 Eagle-required).', 'Find a counselor early for Personal Management and Personal Fitness: each has about 90 days of tracking.'],
    6: ['Start the Eagle project proposal now; it needs approval before work begins.', 'Personal Management, Personal Fitness and Family Life each need a counselor and about 90 days of tracking.', 'Line up Eagle references and keep 6 months in a position of responsibility.'],
    7: ['Congratulations, Eagle Scout! Eagle Palms reward extra badges and time after Eagle.'],
  };

  // Life tips follow the Eagle project stage, so a scout with an approved proposal is not told to start one
  const PROJECT_TIP = [
    'Start the Eagle project proposal now; it needs approval before work begins.',
    'Write up the proposal for your project idea and get it approved; work starts only after approval.',
    'Carry out the approved project with your team; keep notes, photos and hours for the report.',
    'Write the project report and get it signed by the benefiting organization, your Scoutmaster and the troop committee.',
    'Project report signed off: next, the Eagle application, references and the Scoutmaster conference.',
  ];
  function lifeTips(r, o) {
    if (r !== 6) return TIPS[r];
    if (growing(o) && +state.project === 0) return ['Teach the skills you know to newer scouts.', 'Lead well in your position; that is what Life is for.', 'Watch for a project your community needs and you care about.'];
    return [PROJECT_TIP[+state.project] || PROJECT_TIP[0]].concat(TIPS[6].slice(1));
  }
  // "Why this date?": the three things that must all be finished, which one is last, then paperwork and the board
  function whyDate(o, G, paceName) {
    if (!o || o.r >= 7 || o.late) return '';
    const t = o.t, badgesEnd = new Date(+t + o.badgeDays * DAY_MS);
    const parts = [
      [o.r >= 6 ? `${RULES[7].tenure} months as Life with a position of responsibility` : 'Ranks up to Life, then 6 months as Life', o.lifeTenureEnd],
      [`Merit badges still needed (${o.missing.length})`, o.missing.length ? badgesEnd : t],
      [`Eagle project (${PROJECT[state.project].toLowerCase()})`, o.projectEnd],
    ];
    const last = parts.reduce((a, p) => (+p[1] > +a[1] ? p : a));
    const li = parts.map(([n, d]) => `<li>${n}: ${+d <= +t ? 'done' : `<strong>${fmt(d)}</strong>`}${n === last[0] && +d > +t ? ' <span class="badge text-bg-warning">sets the date</span>' : ''}</li>`).join('');
    const spread = G && fmt(G) !== fmt(o.eagle) ? `<p class="mb-0">${+G > +o.eagle ? `The fastest possible is ${fmt(o.eagle)}. The plan (pace: ${esc(paceName)}) spreads the work out to <strong>${fmt(G)}</strong>, leaving room for school, sports and breaks.` : `The plan's date is ${fmt(G)}.`}</p>` : '';
    return `<details class="why-date small mb-2"><summary>Why this date?</summary><p class="mb-1 mt-1">Eagle needs all three of these finished:</p><ul class="mb-1">${li}</ul>
      <p class="mb-1">The last one sets the pace. Then the requirements are done (Eagle application, references, Scoutmaster conference) on <strong>${fmt(o.ready)}</strong>, and the board of review follows about 2 weeks later, on <strong>${fmt(o.eagle)}</strong>.</p>${spread}</details>`;
  }
  function renderFacts(r, c) {
    const t = today(), bd = parse(state.birthday), rd = (k) => parse(state.rankDates[k]);
    const o = onTrack();
    const aged = o && o.status.key === 'aged';
    // Fastest possible date, shown small beside the plan's date and only when it differs
    const fastest = (k) => { if (!o || aged) return null; if (k === 7) return o.eagle; const p = o.rankParts.find((x) => x.rank === RANKS[k]); return p ? p.date : null; };
    const fastTxt = (k) => { const f = fastest(k), d = planDate(k); return showFast(o) && f && d && fmt(f) !== fmt(d) ? `fastest possible ${fmt(f)}` : ''; };

    // Ladder
    $('#rank-ladder').innerHTML = RANKS.slice(1).map((n, i) => {
      const k = i + 1, d = rd(k);
      const cls = k < r ? 'earned' : k === r ? 'earned current' : '';
      const sub = k <= r ? (d ? fmt(d) : 'earned') : (o && !aged && planDate(k) ? planTxt(o, k) : '');
      return `<div class="rung ${cls}">${icon(n, 'rank-icon big' + (k <= r ? '' : ' off'))}<div class="rung-name">${n}</div><div class="rung-date">${sub}</div></div>`;
    }).join('');

    // Next-rank checklist
    const n = Math.min(7, r + 1), rule = RULES[n];
    const item = (ok, html) => `<li class="${ok ? 'ok' : ''}"><span class="tick">${ok ? '✔' : '○'}</span><span>${html}</span></li>`;
    let card;
    if (aged) card = agedHtml(o);
    else if (r >= 7) {
      card = `<div class="text-center my-3">${icon('Eagle', 'rank-icon huge')}<h2 class="h4 mt-2">Eagle Scout</h2><p>Earned ${fmt(rd(7))}${bd && rd(7) ? ' at age ' + ageAt(rd(7)) : ''}.</p></div>`;
    } else {
      const since = rd(r);
      let head = `<div class="small text-uppercase text-body-secondary">Next rank</div>
        <div class="d-flex align-items-center gap-3 mb-2">${icon(RANKS[n], 'rank-icon huge')}<div><h2 class="h4 mb-0">${RANKS[n]}</h2>
        <div class="small text-body-secondary">${growing(o) ? 'In the plan, when the skills are learned' : 'In the plan'}</div><div class="big-num">${o ? planTxt(o, n) : '–'}</div>${o && fastTxt(n) ? `<div class="small text-body-secondary">${fastTxt(n)}</div>` : ''}</div></div>`;
      if (n < 7 && o) head += `<div class="small mb-2"><span class="badge text-bg-${stCls(o)}">${stLabel(o)}</span> ${statusHeadline(o)} Eagle goal: <strong>${fmt(planGoal(o))}</strong>.</div>`;
      if (n === 7 && o) {
        head += `<div class="small mb-2">${growing(o) ? '' : `Goal age (${NORM()}): <strong>${fmt(o.bm)}</strong> · `}18th birthday: <strong>${fmt(o.dl)}</strong>
          <div class="mt-1"><span class="badge text-bg-${stCls(o)}">${stLabel(o)}</span> ${statusHeadline(o)}</div></div>`;
      }
      const li = [];
      li.push(item(r > 0 && !!since, r > 0 ? (since ? `Held ${RANKS[r]} since ${fmt(since)}` : `${RANKS[r]} earned (add the date in Your Data for exact dates)`) : 'Join a troop'));
      if (rule.tenure) {
        const end = addMonths(since || t, rule.tenure), left = daysBetween(t, end);  // calendar months, as in the plan
        li.push(item(since && left <= 0, `${rule.tenure} months as ${RANKS[r]}: ${since ? (left > 0 ? `${left} days left, eligible ${fmt(end)}` : 'met') : 'starts when the date is entered'}`));
      }
      if (rule.mb) {
        const isEagle = rule === RULES[7];
        const total = isEagle ? Math.min(c.towardEagle, 21) : c.total, emb = isEagle ? c.emb : c.emb;
        const missing = CORE.filter(([l]) => !state.eagleMB[l]).map(([, ns]) => ns.join(' or '));
        li.push(item(total >= rule.mb, `Merit badges: ${total} of ${rule.mb}` + (isEagle && c.total > total ? `<div class="small text-body-secondary">${c.total} earned, but only ${total} count until the Eagle-required ones are done: extra electives beyond 8 don't count toward the 21.</div>` : '')));
        li.push(item(emb >= rule.emb, `Eagle-required: ${emb} of ${rule.emb}` + (emb < rule.emb ? `<div class="small text-body-secondary">${isEagle ? 'Still to earn' : `${rule.emb - emb} more of these for ${RANKS[n]}`}: ${missing.join(', ')}</div>` : '')));
      } else {
        li.push(item(false, RANK_NOTES[n]));
      }
      if (n === 7) li.push(item(state.project >= 4, `Eagle project: ${PROJECT[state.project]}`));
      if (n >= 5) li.push(item(false, `Position of responsibility for ${rule.tenure} months`));
      li.push(item(false, 'Scoutmaster conference'));
      li.push(item(false, 'Board of review'));
      card = head + `<ul class="checklist list-unstyled mb-0">${li.join('')}</ul>`;
    }
    $('#next-rank-card').innerHTML = card;

    // Personal timeline table
    $('#facts-table').innerHTML = RANKS.slice(1).map((nm, i) => {
      const k = i + 1, d = rd(k), prev = rd(k - 1);
      const typ = RULES[k].typical;
      if (k <= r) {
        const taken = d && prev ? monthsBetween(prev, d) : null;
        const diff = taken !== null && typ ? typ - taken : null;
        const dm = diff === null ? null : Math.round(diff);
        const vs = dm === null || growing(o) ? '–' : dm === 0 ? '<span class="text-primary">on pace</span>' : `<span class="${dm > 0 ? 'text-success' : 'text-danger'}">${Math.abs(dm)} mo ${dm > 0 ? 'ahead' : 'behind'}</span>`;
        return `<tr class="${k === r ? 'table-primary' : ''}"><td class="text-nowrap">✔ ${icon(nm, 'rank-icon')}${nm}</td><td>${d ? fmt(d) : '–'}</td><td>${d && bd ? ageAt(d) : '–'}</td>
          <td>${taken !== null ? Math.round(taken) + ' mo' : '–'}</td><td>${typ ? typ + ' mo' : '–'}</td><td>${vs}</td></tr>`;
      }
      const e = o && !aged ? planDate(k) : null, f = e ? fastTxt(k) : '';
      return `<tr class="text-body-secondary"><td class="text-nowrap">${icon(nm, 'rank-icon off')}${nm}</td>
        <td>${e ? planTxt(o, k) : '–'}${f ? `<br><span class="fast-note">${f}</span>` : ''}</td><td>${e && bd ? ageAt(e) : '–'}</td><td>–</td><td>${typ ? typ + ' mo' : '–'}</td><td>–</td></tr>`;
    }).join('');

    // Tips
    $('#rank-tips').innerHTML = (lifeTips(r, o) || []).map((x) => `<li>${x}</li>`).join('');

    renderWhatIf();
  }

  function renderWhatIf() {
    const out = $('#whatif-out'), sl = $('#whatif');
    const base = onTrack();
    $('#whatif-card').hidden = growing(base);
    if (base && base.status.key === 'aged') { sl.disabled = true; $('#whatif-val').textContent = ''; out.innerHTML = 'Aged out: Eagle can no longer be earned.'; return; }
    if (!base || base.r >= 7) { sl.disabled = true; $('#whatif-val').textContent = ''; out.innerHTML = base ? 'Eagle earned.' : 'Enter a birthday in Your Data to try this.'; return; }
    sl.disabled = false;
    if (whatIf === null) {
      const cur = base.missing.length ? base.missing.length / (base.badgeDays / 30.44) : 1;
      whatIf = Math.min(4, Math.max(0.25, Math.round(cur * 4) / 4));
    }
    sl.value = whatIf;
    $('#whatif-val').textContent = whatIf;
    const o = onTrack(whatIf);
    const slower = o.badgeDays > o.rankDays;
    out.innerHTML = `At ${whatIf} badge${whatIf === 1 ? '' : 's'} a month, the ${o.missing.length} badge${o.missing.length === 1 ? '' : 's'} left take ${moTxt(o.badgeDays)}; the ranks and project take ${moTxt(o.rankDays)}.
      ${o.missing.length ? (slower ? 'The badges are the slower part, so earning them faster moves Eagle sooner.' : 'The ranks and project are the slower part, so earning badges faster does not move Eagle sooner.') : ''}
      <div class="mt-1">At that pace, Eagle could come by <strong>${fmt(o.eagle)}</strong> (age ${ageAt(o.eagle)}) · velocity needed ${velTxt(o.velocity)}
      <span class="badge text-bg-${o.status.cls}" id="whatif-status">${o.status.label}</span></div>`;
  }

  // ---------- Charts ----------
  const charts = {};
  // Draws thin labeled goal lines (Star 6, Life 11, Eagle 21) without adding them to the legend.
  const hlinePlugin = {
    id: 'hlines',
    beforeDatasetsDraw(chart, _args, opts) {
      const lines = (opts && opts.lines) || [];
      const { ctx, chartArea: a, scales: { y } } = chart;
      lines.forEach((l) => {
        const py = y.getPixelForValue(l.y);
        if (py < a.top || py > a.bottom) return;
        ctx.save();
        ctx.strokeStyle = l.strong ? '#495057' : '#ced4da'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = l.strong ? '#212529' : '#6c757d';
        ctx.font = (l.strong ? '600 ' : '') + '11px system-ui, sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(l.label, a.left + 4, py - 4);
        ctx.restore();
      });
    },
  };
  // Draws labeled vertical lines (today, 18th birthday, target) on time-axis charts.
  const vlinePlugin = {
    id: 'vlines',
    afterDatasetsDraw(chart, _args, opts) {
      const lines = (opts && opts.lines) || [];
      const { ctx, chartArea: a, scales: { x } } = chart;
      lines.forEach((l) => {
        const px = x.getPixelForValue(+l.x);
        if (px < a.left || px > a.right) return;
        ctx.save();
        ctx.strokeStyle = l.color; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = l.color; ctx.font = '11px system-ui, sans-serif';
        ctx.textAlign = px > a.right - 60 ? 'right' : 'left';
        ctx.fillText(l.label, px + (ctx.textAlign === 'right' ? -4 : 4), a.bottom - 6 - (l.row || 0) * 13);
        ctx.restore();
      });
    },
  };
  // Numbers written next to the Today line (e.g. "17 badges"), in each line's color, kept apart if close
  const nowLabelPlugin = {
    id: 'nowLabels',
    afterDatasetsDraw(chart, _args, opts) {
      const pts = (opts && opts.points) || [];
      const { ctx, chartArea: a, scales: { x, y } } = chart;
      let lastY = null;
      pts.slice().sort((p, q) => q.y - p.y).forEach((p) => {
        const px = x.getPixelForValue(p.x); let py = y.getPixelForValue(p.y);
        if (px < a.left || px > a.right) return;
        if (lastY !== null && py - lastY < 16) py = lastY + 16;
        lastY = py;
        ctx.save();
        ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        // sits just above its line, with a white halo so grid lines don't cross it
        ctx.lineWidth = 4; ctx.strokeStyle = isDark() ? '#1c222b' : '#fff'; ctx.lineJoin = 'round'; ctx.strokeText(p.text, px - 6, py - 10);
        ctx.fillStyle = p.color; ctx.fillText(p.text, px - 6, py - 10);
        ctx.restore();
      });
    },
  };
  // Progress bars: a pale track to 100%, and the amount in words (inside a long bar, beside a short one)
  const barTextPlugin = {
    id: 'barText',
    beforeDatasetsDraw(chart, _a, o) { if (!o || !o.texts || o.plain) return; const { ctx, chartArea: a } = chart;
      ctx.save(); ctx.fillStyle = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? '#2a313b' : '#e9ecef'; chart.getDatasetMeta(0).data.forEach((b) => ctx.fillRect(a.left, b.y - b.height / 2, a.right - a.left, b.height)); ctx.restore(); },
    afterDatasetsDraw(chart, _a, o) { if (!o || !o.texts) return; const { ctx, chartArea: a } = chart;
      ctx.save(); ctx.font = '600 12px system-ui, sans-serif'; ctx.textBaseline = 'middle';
      chart.getDatasetMeta(0).data.forEach((b, i) => { const t = o.texts[i], inside = b.x - a.left > ctx.measureText(t).width + 20;
        ctx.textAlign = inside ? 'right' : 'left'; ctx.fillStyle = inside ? '#fff' : document.documentElement.getAttribute('data-bs-theme') === 'dark' ? '#e9ecef' : '#212529'; ctx.fillText(t, inside ? b.x - 8 : b.x + 8, b.y); });
      ctx.restore(); },
  };
  const isDark = () => document.documentElement.getAttribute('data-bs-theme') === 'dark';
  const NAVY = () => isDark() ? '#8fb8e8' : '#12355b';
  if (window.Chart) { Chart.register(vlinePlugin, hlinePlugin, nowLabelPlugin, barTextPlugin); Object.assign(Chart.defaults.plugins.legend.labels, { boxWidth: 30, boxHeight: 0 }); }

  const pointImgs = {};
  function rankPoint(k, size) {
    const key = k + ':' + size;
    if (!pointImgs[key]) { const im = new Image(size, size); im.src = IMAGES[RANKS[k]]; im.onload = () => renderCharts(); pointImgs[key] = im; }
    return pointImgs[key];
  }
  function vlines() {
    const L = [{ x: today(), label: 'Today', color: '#6c757d' }];
    const dl = deadline();
    if (dl) L.push({ x: dl, label: '18th birthday', color: '#dc3545', row: 1 });
    const tg = parse(state.targetEagle);
    if (tg) L.push({ x: tg, label: 'Target', color: '#d4a017', row: 3 });
    const bm = benchmark();
    if (bm) L.push({ x: bm, label: 'Goal age ' + NORM(), color: '#0d6efd', row: 2 });
    const sy = seniorStart();
    if (sy) L.push({ x: sy, label: 'Senior year', color: '#6f42c1', row: 4 });
    return L;
  }

  const chartCfg = {}; // last config per chart, so the print can redraw one off screen
  function upsert(id, config) {
    chartCfg[id] = config;
    const canvas = document.getElementById(id);
    if (!canvas || canvas.offsetParent === null) return; // hidden tab: draw when shown
    if (charts[id]) charts[id].destroy();
    // No animation: the chart appears at its final size, and the iPad does less work on every change.
    config.options = Object.assign({}, config.options, { animation: false });
    charts[id] = new Chart(canvas, config);
  }

  // Year ticks with the scout's age on Jan 1 of that year underneath.
  function timeScale(min, max) {
    const bd = parse(state.birthday);
    return {
      type: 'time', min: +min, max: +max, time: { unit: 'year', tooltipFormat: 'MMM d, yyyy' }, grid: { color: document.documentElement.getAttribute('data-bs-theme') === 'dark' ? '#2e3642' : '#eee' },
      ticks: { callback: (v) => { const d = new Date(v); const y = d.getFullYear(); if (!bd) return String(y);
        let a = y - bd.getFullYear(); if (bd.getMonth() > 0 || bd.getDate() > 1) a--; return a >= 0 ? [String(y), 'age ' + a] : String(y); } },
    };
  }

  // Earliest possible Eagle (no breaks); a target may be at most 2 months earlier than this estimate
  // What sets the earliest Eagle date, in a sentence, with a tip when a position of responsibility is the cause
  function earliestWhy() {
    const o = onTrack(); if (!o || o.r >= 7) return '';
    if (o.badgeDays > o.rankDays) return 'It is set by the merit badges still needed.';
    if (+o.projectEnd > +o.lifeTenureEnd) return 'It is set by the Eagle project.';
    const por = parse(state.porStart), r = o.r;
    if (r >= 6) return por && por > o.lifeDate
      ? (por > today()
        ? `It is set by the 6 months as Life with a position of responsibility: the position starts ${fmt(por)}, so the 6 months count from then. Starting a position sooner would move Eagle earlier.`
        : `It is set by the 6 months as Life with a position of responsibility, counted from the position start (${fmt(por)}), not from the Life date.`)
      : 'It is set by the 6 months as Life with a position of responsibility, assuming one is held from the Life date; a position started later moves Eagle later.';
    return 'It is set by time in rank: Star and Life each need months in a position of responsibility, and Eagle 6 months as Life in one. Taking a position as soon as each rank allows saves time.';
  }
  const TARGET_SLACK = 0; // a target before the earliest possible Eagle is refused (one rule, one message)
  function earliestEagle() { const o = state.birthday ? onTrack() : null; return o && o.r < 7 && o.status.key !== 'aged' ? o.eagle : null; }
  function targetWarning() {
    const e = earliestEagle(), tg = parse(state.targetEagle);
    return e && tg && tg < e ? `The target Eagle date (${fmt(tg)}) is before the earliest possible Eagle (${fmt(e)}), so the plan follows the fastest path. Talk with your Scoutmaster about a later target.` : '';
  }
  function showTargetError(t) {
    let box = $('#target-error');
    if (!box) { box = document.createElement('div'); box.id = 'target-error'; box.className = 'invalid-feedback d-block'; box.setAttribute('role', 'alert'); $('#target-help').before(box); }
    box.textContent = t; box.hidden = !t;
  }
  // Quick targets from the grade: done before junior or senior year: Aug 31 before it starts, or Sep 30
  // when the troop holds no boards in July and August (the board then comes in the fall)
  function quickTargets() {
    const box = $('#target-quick'); if (!box) return;
    const sy = seniorStart(), dl = deadline(), t = today(), fast = sy ? earliestEagle() : null;
    const opts = sy ? [['Complete before junior year', addMonths(sy, -12)], ['Complete before senior year', sy]]
      .map(([l, d]) => [l, state.summer === 'julaug' ? new Date(d.getFullYear(), 8, 30) : new Date(d.getFullYear(), 7, 31)]).filter(([, d]) => d > t && (!dl || d < dl) && !(fast && fast > d)) : []; // no button the fastest path can't meet
    // A date typed by hand: no buttons (one tap would overwrite it); a date from a button keeps both, to switch
    const tg = state.targetEagle, own = tg && !opts.some(([, d]) => iso(d) === tg);
    { const c = $('#target-clear'); if (c) c.hidden = !tg; }
    if (own) { box.innerHTML = ''; box.hidden = true; return; }
    box.innerHTML = opts.map(([l, d]) => `<button type="button" class="btn btn-sm ${state.targetEagle === iso(d) ? 'btn-primary' : 'btn-outline-primary'}" data-date="${iso(d)}">${l} <span class="small">(${fmt(d)})</span></button>`).join('');
    box.hidden = !opts.length;
  }
  function updateTarget() {
    quickTargets();
    const e = earliestEagle(), inp = $('#targetEagle'), help = $('#target-help'), warn = $('#target-warn');
    const floor = e ? addMonths(e, -TARGET_SLACK) : null;
    if (inp) inp.removeAttribute('min'); // a min makes some browsers refuse typing; the check above explains instead
    // One place for the warning: under the field (the printout repeats it for the Scoutmaster)
    const w = targetWarning();
    if (help) { help.textContent = w || (e && !growing(onTrack()) ? `The plan (pace: My goal) aims for this date; leave it empty to aim for the goal age, ${NORM()}. Earliest possible Eagle, working with no breaks: ${fmt(e)}.` : `The plan (pace: My goal) aims for this date; leave it empty to aim for the goal age, ${NORM()}.`); help.classList.toggle('text-danger', !!w); }
  }

  // All 21 badges in, 13 of them Eagle-required: say so on the graph, and say what is still left, because badges are not the whole of Eagle
  function badgesDone(c, r, t) {
    if (r >= 7) return { title: '✓ Congratulations, Eagle Scout!', left: 'Every requirement for Eagle is met.' };
    if (c.emb < 13 || c.towardEagle < 21) return null;
    const life = parse(state.rankDates[6]), por = parse(state.porStart), from = life && por && por > life ? por : life, left = [];
    if (r < 6) left.push(`the ${r < 5 ? 'Star and Life ranks' : 'Life rank'}`);
    if (r < 6 || !from || addMonths(from, 6) > t || !por) left.push('6 months as Life with a position of responsibility');
    if (state.project < 4) left.push(state.project === 3 ? 'the Eagle project report' : 'the Eagle project');
    left.push('the Scoutmaster conference and board of review');
    return { title: '✓ Congratulations! All merit badges for Eagle are done', left: `Still to do for Eagle: ${left.join('; ')}.` };
  }
  function renderCharts() {
    if (!window.Chart) return;
    const t = today();
    const bd = parse(state.birthday);
    const dl = deadline() || addMonths(t, 60);
    const r = +state.rank;

    // Earned points
    const earned = [];
    for (let k = 1; k <= 7; k++) { const d = parse(state.rankDates[k]); if (d && k <= r) earned.push({ x: +d, y: k }); }
    earned.sort((a, b) => a.x - b.x);
    // Ranks held but not dated: estimate along the typical pace, kept between the dated ranks around them.
    const estimated = [];
    if (bd) {
      const typ = typicalLine(bd);
      for (let k = 1; k <= Math.min(r, 6); k++) {
        if (parse(state.rankDates[k])) continue;
        let lo = -Infinity, hi = +t;
        for (let j = 1; j < k; j++) { const d = parse(state.rankDates[j]); if (d) lo = Math.max(lo, +d); }
        for (let j = k + 1; j <= r; j++) { const d = parse(state.rankDates[j]); if (d) { hi = Math.min(hi, +d); break; } }
        estimated.forEach((p) => { lo = Math.max(lo, p.x); });
        estimated.push({ x: Math.min(hi, Math.max(lo + DAY_MS, typ[k - 1].x)), y: k });
      }
    }
    const pathAll = earned.concat(estimated).sort((a, b) => a.x - b.x);
    if (estimated.length && r < 7 && pathAll[pathAll.length - 1].x < +t) pathAll.push({ x: +t, y: r }); // carry on to today
    // Typical pace from Scout date (or age 11)
    const scoutDate = parse(state.rankDates[1]) || (bd ? new Date(bd.getFullYear() + 11, bd.getMonth(), bd.getDate()) : (earned[0] ? new Date(earned[0].x) : addMonths(t, -12)));
    const typical = bd ? typicalLine(bd) : [{ x: +scoutDate, y: 1 }];
    const cur = new Date(typical[typical.length - 1].x);
    // The plan line: the one set of dates every screen uses. Without a birthday, a rough projection.
    const sched = window.EagleExtras && window.EagleExtras.schedule ? window.EagleExtras.schedule() : null, ot = onTrack(), rough = bd ? null : projection();
    const projPts = sched ? [{ x: +(parse(state.rankDates[r]) || t), y: r }].concat(Object.keys(sched.ranks).map((k) => ({ x: +sched.ranks[k], y: +k }))) : rough ? rough.pts.map((p) => ({ x: +p.x, y: p.y })) : [];
    const planEagle = projPts.length > 1 ? projPts[projPts.length - 1].x : +t;
    const fits = !ot || !ot.late, planCol = fits ? '#198754' : '#dc3545';
    const planLabel = !sched || +sched.goal > +sched.fastest ? 'Your plan (toward the goal)' : 'Your plan (fastest path)';
    const xmin = addMonths(scoutDate, -3);
    const xmax = new Date(Math.max(+dl, planEagle, +cur, +t) + 90 * DAY_MS);

    upsert('rankChart', {
      type: 'line',
      data: {
        datasets: [
          { label: 'Your ranks', data: earned, borderColor: NAVY(), backgroundColor: NAVY(), pointStyle: earned.map((p) => rankPoint(p.y, 40)), pointRadius: 20, tension: 0 , clip: false },
          ...(estimated.length ? [{ label: 'Estimated (no date entered)', data: pathAll, borderColor: '#8a929a', backgroundColor: '#fff', borderDash: [3, 3], borderWidth: 1.5,
            pointRadius: pathAll.map((p) => (estimated.includes(p) ? 9 : 0)), pointBorderWidth: 2, pointBorderColor: '#8a929a', tension: 0 }] : []),
          { label: 'Typical scout', data: typical, borderColor: '#9aa5b1', backgroundColor: '#9aa5b1', borderDash: [2, 3], pointRadius: 2 },
          { label: planLabel, data: projPts, borderColor: planCol, backgroundColor: planCol, borderDash: [6, 4], pointStyle: projPts.map((p, i) => (i ? rankPoint(p.y, 32) : false)), pointRadius: 16 },
        ],
      },
      options: {
        maintainAspectRatio: false, parsing: false, layout: { padding: { top: 14 } },
        interaction: { mode: 'nearest', intersect: false },
        scales: {
          x: timeScale(xmin, xmax),
          y: { min: 0.5, max: 7.5, afterBuildTicks: (ax) => { ax.ticks = [1, 2, 3, 4, 5, 6, 7].map((v) => ({ value: v })); }, ticks: { callback: (v) => RANKS[v] || '' } },
        },
        plugins: {
          vlines: { lines: vlines() },
          tooltip: { callbacks: { label: (ctx) => ctx.dataset.label + ': ' + RANKS[ctx.parsed.y] } },
        },
      },
    });

    // Merit badges over time
    const c = counts();
    const n = c.other, start = scoutDate < t ? scoutDate : addMonths(t, -12);
    // Badges with no date are estimated from the rank dates the charts show: 6 (4 Eagle-required) by Star, 11 (7) by Life
    // and 21 (all 13) by Eagle. Extra ones fall between the last rank and today; for an Eagle Scout, before Eagle, so the
    // chart never makes up badges after Eagle. Badges with a date stay on it.
    const embAll = BADGES.map(([l]) => state.eagleMB[l]).filter(Boolean);
    const embDates = embAll.map((v) => parse(v.date)).filter(Boolean), otherDates = [];
    let embLeft = embAll.length - embDates.length, otherLeft = n;
    const undated = embLeft + otherLeft > 0;
    const between = (from, to, count) => Array.from({ length: count }, (_, i) => new Date(+from + (Math.max(+to, +from) - from) * (i + 1) / (count + 1)));
    const rankAt = (k) => { const q = earned.concat(estimated).find((x) => x.y === k); return q ? new Date(Math.min(q.x, +t)) : null; };
    const eagleAt = r >= 7 ? rankAt(7) : null, extra = eagleAt ? Math.max(0, Math.min(otherLeft, embAll.length + n - RULES[7].mb)) : 0;
    if (extra) { otherDates.push(...between(start, eagleAt, extra)); otherLeft -= extra; } // more than 21: spread over the whole climb
    let from = start;
    for (const k of [5, 6, 7]) {
      const d = k <= r ? rankAt(k) : null; if (!d) continue;
      const by = (arr) => arr.filter((x) => x <= d).length;
      const e = Math.min(embLeft, k === 7 ? embLeft : Math.max(0, RULES[k].emb - by(embDates)));
      const o = Math.min(otherLeft, k === 7 ? otherLeft : Math.max(0, RULES[k].mb - by(embDates) - by(otherDates) - e));
      embDates.push(...between(from, d, e)); otherDates.push(...between(from, d, o));
      embLeft -= e; otherLeft -= o; if (d > from) from = d;
    }
    embDates.push(...between(from, t, embLeft)); otherDates.push(...between(from, t, otherLeft));
    embDates.sort((x, y) => x - y);
    const all = embDates.concat(otherDates).sort((a, b) => a - b);
    const step = (arr) => [{ x: +xmin, y: 0 }].concat(arr.map((d, i) => ({ x: Math.max(+xmin, +d), y: i + 1 }))).concat(arr.length ? [{ x: +t, y: arr.length }] : []);
    const hline = (y) => [{ x: +xmin, y }, { x: +xmax, y }];
    // The same badges, in the same months, as the month-by-month plan
    // Badges are only ever added. Extra electives don't stand in for Eagle-required ones, so the end is today's total plus what Eagle still needs.
    const planUp = (from, to, ends) => [{ x: +t, y: from }].concat(ends.map((b) => +b.end).sort((a, b) => a - b).map((x, k) => ({ x, y: from + k + 1 })), [{ x: +planEagle, y: Math.max(to, from + ends.length) }]);
    const needMB = c.towardEagle < 21 && r < 7, planBadges = sched ? sched.badges : [];
    const projMB = needMB ? planUp(c.total, c.total + 21 - c.towardEagle, planBadges) : [];
    const projEmb = needMB && c.emb < 13 ? planUp(c.emb, 13, planBadges.filter((b) => b.name !== 'Elective')) : [];

    const mbDone = badgesDone(c, r, t);
    $('#mb-left').textContent = mbDone ? mbDone.left + (undated ? ' Badges with no date are estimated from the rank dates.' : '') : c.total >= 21 && needMB ? `${c.total} badges earned. Eagle still needs ${21 - c.towardEagle} more${c.emb < 13 ? `: all 13 Eagle-required ones count, and ${c.emb} are done` : ''}. The dashed lines show the plan.`
      : 'Badges so far (undated ones are estimated) and, dashed, the plan to 21: 13 Eagle-required plus 8 more.';
    upsert('mbChart', {
      type: 'line',
      data: {
        datasets: [
          { label: 'All badges earned', data: step(all), stepped: true, borderColor: NAVY(), backgroundColor: NAVY(), borderWidth: 2.5, pointRadius: 0 },
          { label: 'Eagle-required', data: step(embDates), stepped: true, borderColor: '#d4a017', backgroundColor: '#d4a017', borderWidth: 2, pointRadius: 0 },
          ...(projMB.length ? [{ label: planLabel, data: projMB, stepped: !!sched, borderColor: planCol, backgroundColor: planCol, borderDash: [6, 4], pointRadius: 2 }] : []), // no plan line once the badges are done
          ...(projEmb.length ? [{ label: 'Eagle-required (plan)', data: projEmb, stepped: !!sched, borderColor: '#d4a017', backgroundColor: '#d4a017', borderWidth: 2, borderDash: [6, 4], pointRadius: 2 }] : []),
        ],
      },
      options: {
        maintainAspectRatio: false, parsing: false,
        interaction: { mode: 'nearest', intersect: false },
        scales: { x: timeScale(xmin, xmax), y: { min: 0, suggestedMax: 24, title: { display: true, text: 'Badges' } } },
        plugins: {
          vlines: { lines: vlines() },
          title: { display: !!mbDone, text: mbDone ? mbDone.title : '', color: '#146c43', font: { size: 16, weight: 'bold' }, padding: { top: 2, bottom: 6 } },
          hlines: { lines: [{ y: 6, label: 'Star: 6' }, { y: 11, label: 'Life: 11' }, { y: 21, label: 'Eagle: 21', strong: true }] },
          legend: { labels: { filter: (l) => l.text !== 'Eagle-required (plan)' } }, // same gold as Eagle-required; dashed says plan
          // today's counts, written at the Today line
          nowLabels: { points: [
            { x: +t, y: all.length, text: `${all.length} badges`, color: NAVY() },
            { x: +t, y: embDates.length, text: `${embDates.length} Eagle-required`, color: '#9a7300' },
            ...[[projMB, '#146c43'], [projEmb, '#9a7300']].filter(([p]) => p.length).map(([p, color]) => ({ x: p[p.length - 1].x, y: p[p.length - 1].y, text: String(p[p.length - 1].y), color })), // where the plan ends
          ] },
          // one line per series (the step lines have two points at today)
          tooltip: { filter: (it, i, arr) => arr.findIndex((o) => o.datasetIndex === it.datasetIndex) === i },
        },
      },
    });

    // Time left vs work left (percent bars)
    const joined = scoutDate;
    const timeUsed = bd ? Math.min(100, Math.max(0, (t - joined) / (deadline() - joined) * 100)) : 0;
    // Color says one thing only: grey = time gone, blue = still working on it, green = done (always with a ✓ in words too)
    const lifeSince = parse(state.rankDates[6]), lifeMo = r >= 7 ? 6 : r === 6 && lifeSince ? Math.max(0, Math.min(6, monthsBetween(lifeSince, t))) : 0;
    const work = (pct, text) => ({ pct: Math.round(Math.min(100, pct)), color: pct >= 100 ? '#198754' : '#1f5fa0', text: pct >= 100 ? '✓ ' + text : pct > 0 ? text : text === '' ? '' : text });
    const proj4 = r >= 7 ? 4 : state.project;
    const bars = [
      { pct: Math.round(timeUsed), color: '#6c757d', text: bd ? `${Math.round(timeUsed)}% gone` : 'enter a birthday' },
      work(r / 7 * 100, r >= 7 ? 'Eagle' : `${r} of 7`),
      work(Math.min(21, c.towardEagle) / 21 * 100, `${Math.min(21, c.towardEagle)} of 21`),
      work(c.emb / 13 * 100, `${c.emb} of 13`),
      work(lifeMo / 6 * 100, lifeMo >= 6 ? 'Done' : r < 6 ? 'Starts at Life' : lifeSince ? `${Math.floor(lifeMo)} of 6 months` : 'Add the Life date'),
      work(proj4 * 25, proj4 >= 4 ? 'Done' : PROJECT[proj4] || 'Not started'),
    ];
    upsert('progressChart', {
      type: 'bar',
      data: {
        labels: ['Time gone', 'Ranks', 'Merit badges', 'Eagle-required', '6 months as Life', 'Eagle project'],
        datasets: [{ label: 'Done', data: bars.map((b) => b.pct), backgroundColor: bars.map((b) => b.color), borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24 }],
      },
      options: {
        indexAxis: 'y', maintainAspectRatio: false,
        scales: { x: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } } },
        plugins: { legend: { display: false }, barText: { texts: bars.map((b) => b.text) }, tooltip: { callbacks: { label: (it) => bars[it.dataIndex].text } } },
      },
    });
  }

  // ---------- Hooks for troop mode (js/troop.js) ----------
  function migrate(s) {
    if (s && typeof s === 'object') {
      if (!['jul', 'julaug'].includes(s.summer)) s.summer = '';
      const letters = CORE.map((b) => b[0]);
      if (Array.isArray(s.mbOrder)) { const o = [...new Set(s.mbOrder.filter((l) => letters.includes(l)))]; s.mbOrder = o.length ? o.concat(letters.filter((l) => !o.includes(l))) : null; } else s.mbOrder = null;
    }
    // Citizenship in Society saved as a 14th Eagle badge (older saves, files and links) becomes one more elective.
    if (s && s.eagleMB && s.eagleMB.d) {
      delete s.eagleMB.d;
      s.otherMB = (parseInt(s.otherMB, 10) || 0) + 1;
      if (Array.isArray(s.electives) && s.electives.length && !s.electives.includes('Citizenship in Society')) s.electives = s.electives.concat('Citizenship in Society').sort();
    }
    // A saved target Eagle date before the birthday (or after 18) is dropped.
    if (s && s.targetEagle && s.birthday) {
      const b = s.birthday, y18 = (+b.slice(0, 4) + 18) + b.slice(4);
      if (s.targetEagle <= b || s.targetEagle >= y18) s.targetEagle = '';
    }
    return s;
  }
  function scoutState(s) { return Object.assign(blank(), s, { weights: state.weights, parallel: state.parallel }); }
  window.Eagle = {
    goalAge: () => avgAge, setGoalAge, movePrefs, ageAt,
    RANKS, IMAGES, BADGES, CORE, RULES, migrate, fmt, iso, fileDate, parse, addMonths, monthsBetween, today, PROJECT, NORM, velTxt, growing, campYear, campPicks, CAMP_BADGES, campStep,
    computeFor(s) {
      const own = state;
      state = Object.assign(blank(), migrate(JSON.parse(JSON.stringify(s))), { weights: own.weights, parallel: own.parallel });
      try { const c = counts(); const o = onTrack(); return { c, o, overall: overallPct() }; } finally { state = own; }
    },
    viewScout(s) {
      if (!viewing) $('#clear-btn').hidden = true;
      viewing = true; whatIf = null;
      const k = s && s.key;
      if (k && troopLast[k]) state = JSON.parse(JSON.stringify(troopLast[k])); // back to this scout: as left
      else { state = scoutState(migrate(JSON.parse(JSON.stringify(s)))); const p = k && scoutPrefs(k); if (p) PREF_KEYS.forEach((f) => { if (p[f] !== undefined) state[f] = p[f]; }); state = migrate(state); }
      fillForm(); render(); openSteps();
      $('#saved-text').textContent = 'Viewing troop data. Changes stay with this scout until the tab is closed; pace, summer break and badge order are remembered on this device.';
    },
    exitView() {
      if (!viewing) return;
      viewing = false; $('#clear-btn').hidden = false;
      const rec = load(); state = rec ? Object.assign(blank(), migrate(rec.data)) : blank(); whatIf = null;
      fillForm(); render(); openSteps();
      if (rec) showSaved(rec.savedAt); else $('#saved-text').textContent = 'Nothing saved yet.';
    },
    rerender() { renderCharts(); },
    // For the plan, calendar and data-transfer tools (js/extras.js)
    current() { const bd = parse(state.birthday); return { state: JSON.parse(JSON.stringify(state)), c: counts(), o: bd ? onTrack() : null, dl: deadline(), bm: benchmark(), viewing }; },
    // One field changed from another module (e.g. the plan's pace); saved unless viewing a troop scout
    setField(k, v) { state[k] = v; save(); render(); },
    printHtml() { buildPrintPlan(); return $('#print-plan').innerHTML; },
    replaceState(s) {
      if (viewing) return false;
      state = Object.assign(blank(), migrate(s)); whatIf = null;
      fillForm(); buildWeights(); save(); render(); openSteps();
      return true;
    },
    W, BOARD_DAYS, cleanName,
    // A new troop report: start each scout from the report again (settings are kept)
    troopReloaded() { Object.keys(troopLast).forEach((k) => delete troopLast[k]); },
    forgetScoutPrefs() { Object.keys(troopLast).forEach((k) => delete troopLast[k]); try { localStorage.removeItem(PREFS_KEY); } catch (e) { /* ignore */ } },
    orderedCore,
  };

  // ---------- Init ----------
  document.addEventListener('DOMContentLoaded', () => {
    buildForm();
    const rec = load();
    // load() purges anything older than a year; a visit counts as use, so restart the year.
    if (rec) { state = Object.assign(blank(), migrate(rec.data)); save(); }
    fillForm(); syncNorm();
    buildWeights();
    $('#birthday').max = iso(addMonths(today(), -120)); // Scouts BSA: 10 at the youngest
    wire();
    render(); openSteps();
  });
})();
