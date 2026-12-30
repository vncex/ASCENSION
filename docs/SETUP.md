# ASCENSION

A mobile-first web app for personal discipline. Win the day with three tasks in the morning, three in the afternoon and three at night. Works offline, installs to the iPhone Home Screen, and needs no account, subscription or paid API.

## Dependencies

None at run time and no build step. The files in this folder are the app.

- To run it locally: any static file server (Python 3 or Node 18+).
- To run the tests: Node 18+ for the logic tests, Python with Playwright for the browser tests.

## Run it locally

```
python3 -m http.server 5173
```

Open http://localhost:5173. Opening `index.html` directly from disk does not work, because browsers block modules on `file://`.

## Put it online

Installing on iPhone and working offline both need an `https://` address. Any static host works.

**Netlify Drop (quickest)**
1. Unzip the project. `index.html` must sit at the top of the folder.
2. Go to https://app.netlify.com/drop and drop the `ascension` folder.
3. Sign up and claim the site. Sites nobody claims are deleted within about an hour.

**GitHub Pages**
1. Create a repository and upload the contents of the `ascension` folder.
2. In Settings > Pages, deploy from the `main` branch, root folder.

Keep the same address for good. Browser storage belongs to the address, so moving hosts means exporting a backup first and restoring it at the new one.

To ship an update, change the files, raise `VERSION` in `sw.js`, and upload again. The app offers a reload when the new version is ready.

## Install on iPhone

1. Open the address in Safari.
2. Tap Share, then **Add to Home Screen**, then **Add**.
3. Open ASCENSION from the new icon once while online. From then on it opens offline.

Start tracking in the installed app, not in the Safari tab. iPhone keeps their data separate.

## Back up and restore

- **Settings > Export backup (JSON)** saves everything: tasks, history, streaks, goals and settings. On iPhone, choose Save to Files.
- **Settings > Restore from backup** checks the file, asks, then replaces all current data. Undo is offered for a few seconds.
- The two CSV exports (daily statistics, task history) open in Numbers or Excel. They cannot be restored.

Back up weekly. On your own host the data exists only on the phone.

## Tests

```
npm test                                             # rules, time zone, streaks, analytics, backup
node tests/make-history.mjs 2026-08-20 2026-12-30 > history.json   # simulated history
python3 -m http.server 8123 &
python3 tests/e2e.py history.json                    # browser acceptance tests
python3 tests/sync.py                                # two-device sync, stand-in database
```

More in this folder: architecture and decisions, the verification report, and a master prompt for ChatGPT.

## Credits

The display font is a subset of TeX Gyre Adventor, used under the GUST Font License. Everything else was written for this project.
