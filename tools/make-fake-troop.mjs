// Makes a made-up 50-scout troop as Scoutbook CSV exports, for tests and demos. No real people.
// node tools/make-fake-troop.mjs  ->  test/fake-scoutbook-troop-roster.csv, test/fake-scoutbook-troop-advancement.csv
import { writeFileSync } from 'node:fs';
let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const FIRST = ['Ash', 'Birch', 'Cedar', 'Dune', 'Elm', 'Fern', 'Glen', 'Heath', 'Iris', 'Juniper', 'Kestrel', 'Larch', 'Moss', 'North', 'Oak', 'Pine', 'Quill', 'Reed', 'Sage', 'Thorn', 'Umber', 'Vale', 'Wren', 'Yew', 'Zephyr'];
const LAST = ['Acorn', 'Bramble', 'Clover', 'Dapple', 'Ember', 'Flint', 'Gale', 'Hollow', 'Ivy', 'Jasper', 'Knoll', 'Lichen', 'Marsh', 'Nettle', 'Otter', 'Pebble', 'Quarry', 'Ridge', 'Sorrel', 'Thistle'];
const PATROLS = ['Fox', 'Hawk', 'Bear', 'Wolf', 'Eagle'];
const RANKS = ['Scout', 'Tenderfoot', 'Second Class', 'First Class', 'Star Scout', 'Life Scout', 'Eagle Scout'];
const REQ = ['Camping', 'First Aid', 'Swimming', 'Cooking', 'Citizenship in the Community', 'Environmental Science', 'Emergency Preparedness', 'Citizenship in the Nation', 'Communication', 'Citizenship in the World', 'Personal Fitness', 'Family Life', 'Personal Management'];
const ELEC = ['Archery', 'Chess', 'Kayaking', 'Wilderness Survival', 'Fishing', 'Geocaching', 'Rifle Shooting', 'Climbing', 'Leatherwork', 'Astronomy', 'Space Exploration', 'Woodwork', 'Pioneering', 'Canoeing', 'Photography'];
const TODAY = new Date(2026, 11, 1), DAY = 864e5;
const f = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
const q = (a) => a.map((x) => `"${x}"`).join(',');
const roster = [q(['BSA Member ID', 'First Name', 'Middle Name', 'Last Name', 'Nickname', 'DOB', 'Patrol Name', 'Email', 'Phone'])];
const adv = [q(['BSA Member ID', 'First Name', 'Middle Name', 'Last Name', 'Advancement Type', 'Advancement', 'Version', 'Date Completed', 'Approved', 'Awarded'])];
const used = new Set();
for (let i = 0; i < 50; i++) {
  let fn, ln; do { fn = pick(FIRST); ln = pick(LAST); } while (used.has(fn + ln)); used.add(fn + ln);
  const id = String(910000001 + i), age = 11 + rnd() * 6.8, dob = new Date(+TODAY - age * 365.25 * DAY);
  roster.push(q([id, fn, '', ln, '', f(dob), pick(PATROLS), '', '']));
  const joined = new Date(+dob + (10.6 + rnd() * 1.5) * 365.25 * DAY), span = (TODAY - joined) / DAY;
  if (span < 30) continue; // just joined: on the roster, nothing earned yet
  const nMb = Math.min(28, Math.floor(span / 365.25 * (1.5 + rnd() * 3.5))), eagleOk = nMb >= 21 && rnd() < 0.6;
  const pace = 0.7 + rnd() * 1.1; // months per rank vary by scout
  let d = new Date(+joined + 20 * DAY), k = 0;
  const gaps = [0, 120, 120, 150, 240, 300, 480].map((g) => g * pace);
  while (k < (eagleOk ? 7 : 6) && +d <= +TODAY) { adv.push(q([id, fn, '', ln, 'Rank', RANKS[k], '2022', f(d), '1', '1'])); k++; d = new Date(+d + Math.max(gaps[k] || 9e9, k >= 5 ? (k === 5 ? 120 : 180) : 30) * DAY); }
  const req = REQ.slice(), el = ELEC.slice();
  for (let m = 0; m < nMb; m++) {
    const isReq = req.length && (rnd() < 0.62 || !el.length); const name = isReq ? req.splice(Math.floor(rnd() * Math.min(5, req.length)), 1)[0] : el.splice(Math.floor(rnd() * el.length), 1)[0];
    if (!name) break;
    adv.push(q([id, fn, '', ln, 'Merit Badge', name, '2023', f(new Date(+joined + (60 + rnd() * (span - 60)) * DAY)), '1', '1']));
  }
  if (req.length && rnd() < 0.5) adv.push(q([id, fn, '', ln, 'Merit Badge Requirement', req[0], '2023', f(new Date(+TODAY - rnd() * 200 * DAY)), '', '']));
}
writeFileSync(new URL('../test/fake-scoutbook-troop-roster.csv', import.meta.url), roster.join('\n') + '\n');
writeFileSync(new URL('../test/fake-scoutbook-troop-advancement.csv', import.meta.url), adv.join('\n') + '\n');
console.log(`${roster.length - 1} scouts, ${adv.length - 1} advancement rows`);
