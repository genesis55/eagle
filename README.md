# Eagle Merit Badge Calculator

A static, no-build dashboard for planning a scout's path to Eagle: ranks, merit badges
(with the i/j/l OR groups), a report card, a countdown to 18, and Chart.js graphs of the
path over the years. Inputs are saved in the browser (localStorage, cookie fallback) and
expire after 365 days; "Clear my data" removes them.

Files: `index.html`, `css/style.css`, `js/app.js`. Bootstrap 5.3 and Chart.js 4 load from jsDelivr.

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
