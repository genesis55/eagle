# Eagle Scout Calculator

**A teaching and planning tool for all scouts.** Learning Scout skills, living the Scout Oath and Law, growing as
a leader and having fun outdoors come first; speed is not the goal.

A static, no-build dashboard for a scout's path from joining to Eagle: ranks, merit badges
(with the i/j/l OR groups), a report card, a countdown to 18, and Chart.js graphs of the
path over the years. Inputs are saved in the browser (localStorage, cookie fallback) and
expire after 365 days; "Clear my data" removes them.

Files: `index.html`, `css/style.css`, `js/app.js`, `js/troop.js`, icons in `img/`, and pinned copies of
Bootstrap 5.3.3, Chart.js 4.4.1 (+ date-fns adapter) and pdf.js 3.11.174 in `vendor/` (see `vendor/VERSIONS.md`).
Nothing is loaded from other sites.

## Privacy

- Your data stays only in this browser on this device. It is never uploaded, sent to a
  server, or shared, and nobody else, including the site's owner, can see it.
- Troop PDF data is forgotten when you close the tab, unless you choose
  "Remember this troop on this device".
- Anything remembered is erased automatically after 1 year with no use (each visit
  restarts the year; expired data is purged when the page loads), and you can erase it
  any time with "Clear my data" or "Forget troop data". The page shows the date it expires.
- Clearing your browser's site data also erases it.

### Check it yourself

The page carries a Content-Security-Policy with `connect-src 'none'`, so the browser itself
refuses any attempt to send data anywhere, and every script and style comes from this site.
To see it: open DevTools (F12 or Cmd+Option+I), go to the **Network** tab, reload, then use the
page and import a PDF. Every request goes to this site's own address except one small image
request per page view or tab opened to `eaglescoutcalculator.goatcounter.com`, an anonymous,
cookie-free visit counter (see `js/stats.js`). It carries only the page or tab name, screen
width and referring site, never scout data, and is skipped when Do Not Track is on.

## Troop mode (TroopMaster)

To get the report: in TroopMaster open **Reports → Advancement → Individual Progress**,
click **Select All**, leave every checkbox ticked, click **Generate Report**, then use the PDF
viewer's **Download** button. (The page shows these steps with screenshots.)

Switch to **Troop** in the header and drop in a TroopMaster *Individual Progress Report*
PDF. It is parsed in the browser with pdf.js and never uploaded. Emails, phone numbers,
BSA IDs and counselor names are skipped. The roster is searchable, sortable and paginated;
click a scout to see them in the dashboard (read-only; your own saved scout is untouched).
Troop data stays in memory unless you tick "Remember this troop on this device"
(IndexedDB, 1-year expiry); "Forget troop data" removes it.

Never commit a real report: `.gitignore` excludes PDFs. A fake report for testing is
`test/fake-individual-progress-report.pdf`, made by `python3 tools/make-fake-ipr.py`.

## Run locally

```bash
cd ~/eagle && python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/.

## Check out and check in (git)

```bash
cd ~/eagle
git pull                 # get the latest
git status               # see what changed
git add -A
git commit -m "Describe the change"
git push                 # send it to GitHub
```

## GitHub Pages

All data stays in the visitor's browser, so the site is safe to publish. To publish it:
make the repo public (Settings → General → Danger Zone → Change visibility), then
Settings → Pages → Source: "Deploy from a branch", Branch `main`, folder `/ (root)`.
The site appears at https://genesis55.github.io/eagle/. Never commit a real troop report.

## Tests

`test/index.html` runs the real app in a frame with invented data only (the fake TroopMaster
report) and checks the badge rules, status and Velocity needed math, report parsing, and that
nothing loads from other sites. Open it from a local server, e.g. `python3 -m http.server 8765`,
then http://127.0.0.1:8765/test/.

GitHub Actions runs the same page in headless Chrome on every push
(`.github/workflows/test.yml`, using `test/run-headless.mjs`; Node 22, no packages).
Locally: `node test/run-headless.mjs "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.
