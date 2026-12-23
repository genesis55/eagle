// Writes requirements.html from data/eagle-requirements.json. Run after editing the JSON: node tools/build-requirements.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('data/eagle-requirements.json', root), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-');
const BADGE_IMG = Object.fromEntries([...readFileSync(new URL('js/app.js', root), 'utf8').matchAll(/'([A-Z][A-Za-z ]+)': '(img\/badges\/[a-z-]+\.svg)'/g)].map((m) => [m[1], m[2]]));
const checked = new Date(data.checked + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

function table(reqs) {
  let last = null, sec = null, row = 0;
  const body = reqs.map((r) => {
    const group = parseInt(r.n, 10), first = last !== null && group !== last, newSec = r.section && r.section !== sec;
    last = group; sec = r.section || sec;
    return (newSec ? `<tr class="rq-sec"><th colspan="4" scope="colgroup">${esc(r.section)}</th></tr>` : '') +
      `<tr class="${row++ % 2 ? '' : 'alt'}${first && !newSec ? ' grp' : ''}"><td class="rq-box"></td><th scope="row">${esc(r.n)}.</th><td>${esc(r.summary)}</td><td class="rq-date"></td></tr>`;
  }).join('\n');
  return `<table class="rq-table"><thead><tr><th class="rq-check" aria-label="Done">✓</th><th colspan="2"><span class="visually-hidden">Requirement</span></th><th class="rq-when">My notes<br>&amp; date</th></tr></thead><tbody>\n${body}\n</tbody></table>`;
}
const section = (id, title, img, intro, reqs, url) => `
<details class="rq" id="${id}"><summary><span class="rq-bar">${esc(title)}</span>${img ? `<img src="${img}" width="56" height="56" alt="">` : ''}</summary>
<div class="rq-body">${intro}
${table(reqs)}
<p class="rq-src">In our own words, checked ${checked}. For sign-off, use your handbook or the <a href="${esc(url)}" target="_blank" rel="noopener">official text</a>.</p></div></details>`;
const list = (label, items) => (items.length ? `<p class="mb-1"><strong>${label}:</strong> ${items.map(esc).join('; ')}.</p>` : '');
const link = (n) => `<a href="#${slug(n)}">${esc(n)}</a>`;

const ranks = data.ranks.map((r) => section(slug(r.rank), `${r.rank} rank`, `img/ranks/${slug(r.rank)}.svg`,
  `<p class="mb-1"><strong>To do this month:</strong> ${r.doThisMonth.map(esc).join('. ')}.</p>` +
  (r.meritBadges ? `<p class="mb-1"><strong>Merit badges:</strong> ${r.meritBadges.total} in all, ${r.meritBadges.eagleRequired} of them <a href="#badges">Eagle-required</a>.</p>` : '') +
  (r.suggestedBadges.some((b) => BADGE_IMG[b]) ? `<p class="mb-1"><strong>Good badges to work on:</strong> ${r.suggestedBadges.map(link).join(', ')}.</p>` : ''),
  r.requirements, r.url)).join('');
const badges = data.meritBadges.map((b) => section(slug(b.name), b.name, BADGE_IMG[b.name],
  `<p class="mb-1">${esc(b.whyThisOne)}</p>
<p class="mb-1"><strong>Good time:</strong> ${esc(b.goodTime)}.</p>
<p class="mb-1"><strong>Finding a counselor:</strong> ${esc(b.findingACounselor)}</p>
<p class="mb-1"><strong>Start today:</strong> ${esc(b.startToday)}</p>
<p class="mb-1"><strong>Watch out for:</strong> ${esc(b.watchOutFor)}</p>` +
  (b.earnFirst.length ? `<p class="mb-1"><strong>Also needs:</strong> ${b.earnFirst.map(link).join(', ')}.</p>` : '') +
  (b.pickOneWith.length ? `<p class="mb-1"><strong>Pick one:</strong> this or ${b.pickOneWith.map(link).join(' or ')} fills the same Eagle-required spot.</p>` : ''),
  b.requirements, b.url)).join('');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; manifest-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Rank and Eagle Merit Badge Requirements (Summaries) – Eagle Scout Calculator</title>
  <meta name="description" content="What each Scouts BSA rank and Eagle-required merit badge asks for, in plain words, with tips on when to start. 2026 rules: 13 required badges.">
  <link rel="canonical" href="https://genesis55.github.io/eagle/requirements.html">
  <link rel="icon" href="img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="img/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="img/apple-touch-icon.png">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="theme-color" content="#12355b">
  <script src="js/theme.js?v=297"></script>
  <link href="vendor/bootstrap.min.css" rel="stylesheet">
  <link href="css/style.css?v=297" rel="stylesheet">
  <link href="css/requirements.css?v=4" rel="stylesheet">
  <script src="js/requirements.js?v=2" defer></script>
</head>
<body>
  <nav class="backbar" aria-label="Page"><div class="container"><a class="back" href="./">← Back to the calculator</a><span class="ms-auto"><a href="#summer-camp">Camp</a> · <a href="#ranks">Ranks</a> · <a href="#badges">Badges</a></span></div></nav>
<!-- Made by tools/build-requirements.mjs from data/eagle-requirements.json. Edit the JSON, not this file. -->
  <header class="hero text-white">
    <div class="container py-3 py-md-4">
      <h1 class="h3 mb-1 d-flex align-items-center gap-2"><img src="img/logo.svg" class="site-logo sm" width="40" height="40" alt="">Rank and Eagle Merit Badge Requirements (Summaries)</h1>
      <p class="mb-0 small opacity-75">What each one asks for, in our own plain words, not the official text. Tap one to open it.</p>
    </div>
  </header>
  <main class="container my-4 rq-main">
    <details class="rq rq-camp" id="summer-camp"><summary><span class="rq-bar">Summer camp: fun first, badges too</span></summary>
<div class="rq-body"><p>${esc(data.summerCamp.why)}</p>
<ul>${data.summerCamp.season.map((x) => `<li><strong>${esc(x.when)}:</strong> ${esc(x.do)}</li>`).join('')}</ul>
<p class="mb-1"><strong>Good to know</strong></p><ul>${data.summerCamp.facts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<p class="mb-1"><strong>Eagle-required badges many camps offer:</strong> ${data.summerCamp.goodAtCamp.map(link).join(', ')}.</p>
<p class="mb-1"><strong>These need work outside camp:</strong> ${Object.entries(data.summerCamp.needsWorkOutsideCamp).map(([n, w]) => `${link(n)} (${esc(w)})`).join('; ')}.</p>
<p class="mb-1"><strong>Plan these for the school year:</strong> ${data.summerCamp.notAtCamp.map(link).join(', ')}. Each has about 90 days of tracking.</p>
<p class="rq-src">Every camp is different. Check your camp's own guide for its badges, prerequisites and fees.</p></div></details>
    <h2 class="h4" id="ranks">Ranks</h2>
    <p class="small">Work on Scout, Tenderfoot, Second Class and First Class in any mix; they are earned in order.</p>
${ranks}
    <h2 class="h4 mt-4" id="badges">Eagle-required merit badges</h2>
    <p class="small">Eagle needs 13 of these plus 8 more of your choice. A scout of any rank can start one.</p>
    <div class="rq-counselor small"><p class="mb-1"><strong>Badges depend on counselors.</strong> ${esc(data.counselors.why)}</p><ul class="mb-0">${data.counselors.whatToDo.map((x) => `<li>${esc(x)}.</li>`).join('')}</ul></div>
${badges}
    <p class="small text-body-secondary mt-4">Eagle Scout Calculator is an independent tool, not affiliated with or endorsed by Scouting America. These are short summaries, not the official text; your counselor and Scoutmaster go by the current official requirements.</p>
  </main>
</body>
</html>
`;
writeFileSync(new URL('requirements.html', root), html);
console.log(`requirements.html: ${data.ranks.length} ranks, ${data.meritBadges.length} badges`);
// Keep the calculator footer's "last checked" date in step with the data
{
  const short = new Date(data.checked + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const idx = new URL('index.html', root), page = readFileSync(idx, 'utf8');
  writeFileSync(idx, page.replace(/(<span id="rules-checked">)[^<]*(<\/span>)/, `$1${short}$2`));
  console.log(`index.html footer: rules last checked ${short}`);
}
