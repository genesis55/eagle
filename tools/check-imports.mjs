// Are troop reports failing to import? Reads the site's anonymous counts from GoatCounter ("troop import: ...") and
// says so when any failed. That is the sign that TroopMaster changed its report. Run daily by .github/workflows/imports.yml.
//   GOATCOUNTER_TOKEN=... node tools/check-imports.mjs     exit 0 = fine, 1 = failures found, 2 = could not check
import { writeFileSync } from 'node:fs';
const HOUR = 3600e3, api = process.env.GOATCOUNTER_URL || 'https://eaglescoutcalculator.goatcounter.com/api/v0';
const token = process.env.GOATCOUNTER_TOKEN;
if (!token) { console.log('::warning::GOATCOUNTER_TOKEN is not set, so failed imports are not being watched.'); process.exit(0); }
// What each result means. Same words as RESULTS in js/troop.js (a test compares them).
const MEANS = {
  'ok': '', 'no scouts read': 'the title is there but no scout could be read: **the report has probably changed**',
  'some scouts not read': 'some scouts could not be read', 'badge counts differ': 'the badge lists do not match the printed totals: the badge section may have changed',
  'parts missing': 'no advancement summary: a checkbox left off, or the report has changed',
  'not recognized': 'not recognized as this report: the wrong file, or **a new title**', 'scoutbook': 'a Scoutbook file, but not the Advancement + roster CSV pair (often the roster is missing)',
  'no text': 'a scan or photo', 'not a pdf': 'not a PDF', 'pdf error': 'the PDF would not open',
};
const hour = (d) => new Date(Math.floor(d / HOUR) * HOUR).toISOString();
const last = Date.parse(process.env.SINCE || ''), from = isNaN(last) ? Date.now() - 7 * 24 * HOUR : last; // since the last check, or the last week
const q = new URLSearchParams({ start: hour(from), end: hour(Date.now()), limit: '100' });
if (q.get('start') === q.get('end')) { console.log('Checked less than an hour ago.'); process.exit(0); }
// GoatCounter answers 404 to the first call in 24 hours with a key (a bug on its side; the next call works), so a 404 gets one more try
const get = async (path, retry = true) => {
  const r = await fetch(`${api}${path}`, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (r.status === 404 && retry) { await new Promise((ok) => setTimeout(ok, 2000)); return get(path, false); }
  if (!r.ok) throw new Error(`HTTP ${r.status} on ${path.split('?')[0]}${r.status === 401 || r.status === 403 ? ' (is the GOATCOUNTER_TOKEN right, and allowed to read statistics?)' : ''}`);
  return r.json();
};
let hits = [];
try {
  // Only ask for import results GoatCounter has seen: asking by a name it never recorded is an error (HTTP 404)
  const ids = []; let after = 0, more = true;
  while (more) { const p = await get(`/paths?Limit=200${after ? '&After=' + after : ''}`); (p.paths || []).forEach((x) => { after = Math.max(after, x.id); if (String(x.path).startsWith('troop import: ')) ids.push(String(x.id)); }); more = !!p.more && (p.paths || []).length > 0; }
  if (ids.length) { ids.forEach((id) => q.append('include_paths', id)); hits = (await get(`/stats/hits?${q}`)).hits; }
  if (!Array.isArray(hits)) throw new Error('unexpected answer');
} catch (e) { console.log('::error::Could not read the counts from GoatCounter: ' + e.message); process.exit(2); }
const n = {}; hits.forEach((h) => { const k = String(h.path).replace(/^troop import: /, ''); if (k in MEANS && h.path !== k) n[k] = (n[k] || 0) + h.count; });
const bad = Object.keys(MEANS).filter((k) => k !== 'ok' && n[k]);
const report = `Since ${q.get('start').slice(0, 16).replace('T', ' ')} UTC: ${n.ok || 0} troop report import${n.ok === 1 ? '' : 's'} worked, ${bad.reduce((a, k) => a + n[k], 0)} did not.\n\n${bad.map((k) => `- **${n[k]}** × "${k}": ${MEANS[k]}`).join('\n')}`.trim();
console.log(report);
if (process.env.REPORT_FILE) writeFileSync(process.env.REPORT_FILE, `${report}\n\nNext: make a new Individual Progress Report in TroopMaster and load it on the site. If it fails for you too, the format has changed and \`js/troop.js\` needs an update. **Never attach a real report here: this page is public.**\n`);
process.exit(bad.length ? 1 : 0);
