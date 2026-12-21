// Has Scouting America changed a requirement? Compares today's official pages with fingerprints from the last check.
// Only fingerprints are stored, never the official text. It changes nothing on the site: a person updates the summaries.
//   node tools/check-requirements.mjs          report changes (exit 1 changed, 2 could not check)
//   node tools/check-requirements.mjs --save   accept what is there now
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url), file = new URL('data/official-fingerprints.json', root), save = process.argv.includes('--save');
const data = JSON.parse(readFileSync(new URL('data/eagle-requirements.json', root), 'utf8'));
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const hash = (x) => createHash('sha256').update(x).digest('hex').slice(0, 16);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (h) => h.replace(/<i>\s*Resources?:[\s\S]*?(?=<\/div>)/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i) throw e; await wait(15000); }
  }
}
function badge(html) {
  // One fingerprint per numbered requirement, so the report can say which one changed
  const parts = html.split(/<div class="mb-requirement-item">/).slice(1), out = {};
  parts.forEach((p, i) => { const t = text(i === parts.length - 1 ? p.split(/<(?:section|footer|script)\b/)[0].split(/Show More/)[0] : p), n = (/^(\d+)/.exec(t) || [])[1] || String(i + 1); out[n] = hash((out[n] || '') + t); });
  if (!Object.keys(out).length) throw new Error('no requirements found on the page');
  return out;
}
const jobs = [
  { name: 'Rank requirement documents (list of links)', url: data.ranksPage, read: (b) => ({ links: hash([...new Set([...b.toString().matchAll(/href="([^"]*rank[^"]*\.pdf)"/gi)].map((m) => m[1]))].sort().join('\n')) }) },
  ...[...new Set(data.ranks.map((r) => r.url))].map((url) => ({ name: data.ranks.filter((r) => r.url === url).map((r) => r.rank).join(', ') + ' rank document', url, read: (b) => { if (b.subarray(0, 4).toString() !== '%PDF') throw new Error('not a PDF'); return { file: hash(b) }; } })),
  ...data.meritBadges.map((m) => ({ name: m.name + ' merit badge', url: m.url, read: (b) => badge(b.toString()) })),
];
const now = {}, changed = [], failed = [];
for (const j of jobs) {
  if (Object.keys(now).length + failed.length) await wait(15000); // scouting.org's robots.txt asks for 15 seconds between pages
  try {
    const f = j.read(await get(j.url)), was = old[j.name];
    now[j.name] = f;
    if (was) { const d = [...new Set([...Object.keys(was), ...Object.keys(f)])].filter((k) => was[k] !== f[k]); if (d.length) changed.push(`- [${j.name}](${j.url}): ${d.every((k) => /^\d+$/.test(k)) ? 'requirement ' + d.join(', ') : 'changed'}`); }
    else if (!save) changed.push(`- [${j.name}](${j.url}): no earlier fingerprint`);
  } catch (e) { failed.push(`- [${j.name}](${j.url}): ${e.message}`); if (old[j.name]) now[j.name] = old[j.name]; }
}
if (save) writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
const report = [changed.length ? `Changed since the last check:\n${changed.join('\n')}` : `No changes in ${jobs.length - failed.length} official pages.`, failed.length ? `Could not check:\n${failed.join('\n')}` : ''].filter(Boolean).join('\n\n');
console.log(report);
if (process.env.REPORT_FILE) writeFileSync(process.env.REPORT_FILE, `${report}\n\nNext: compare the official page with \`data/eagle-requirements.json\`, update the summary and \`checked\` date, then run \`node tools/build-requirements.mjs\` and \`node tools/check-requirements.mjs --save\`.\n`);
process.exit(save ? (failed.length ? 2 : 0) : changed.length ? 1 : failed.length ? 2 : 0);
