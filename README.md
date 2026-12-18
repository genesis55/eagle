# Eagle Merit Badge Calculator

A static, no-build dashboard for planning a scout's path to Eagle: ranks, merit badges
(with the i/j/l OR groups), a report card, a countdown to 18, and Chart.js graphs of the
path over the years. Inputs are saved in the browser (localStorage, cookie fallback) and
expire after 365 days; "Clear my data" removes them.

Files: `index.html`, `css/style.css`, `js/app.js`. Bootstrap 5.3 and Chart.js 4 load from jsDelivr.

## Privacy

- Your data stays only in this browser on this device. It is never uploaded, sent to a
  server, or shared, and nobody else, including the site's owner, can see it.
- Troop PDF data is forgotten when you close the tab, unless you choose
  "Remember this troop on this device".
- Anything remembered is erased automatically after 1 year with no use (each visit
  restarts the year; expired data is purged when the page loads), and you can erase it
  any time with "Clear my data" or "Forget troop data". The page shows the date it expires.
- Clearing your browser's site data also erases it.

## Troop mode (TroopMaster)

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

Settings → Pages → Source: "Deploy from a branch", Branch `main`, folder `/ (root)`.
The site appears at https://genesis55.github.io/eagle/. Pages on a private repo needs a
paid GitHub plan; otherwise make the repo public first (Settings → General → Danger Zone).
