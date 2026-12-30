# Architecture

## Files

| File | Job |
|---|---|
| `js/time.js` | Charlotte calendar (America/New_York), midnight, daylight saving |
| `js/store.js` | Records, IndexedDB, backup and restore, optional sync |
| `js/logic.js` | Recurrence, daily win, midnight closing, Hot Hand, goals |
| `js/analytics.js` | Statistics, equal-period comparisons, CSV |
| `js/charts.js` | Line chart, calendar heatmap, bars |
| `js/geometry.js` | Generates the ship, astronaut and planet meshes |
| `js/shaders.js`, `js/gfx.js` | WebGL2 materials and renderer |
| `js/ui.js`, `js/app.js` | Interface toolkit, screens, gestures |
| `sw.js`, `manifest.json` | Offline cache, Home Screen install |

Dependencies point one way: `time > store > logic > analytics > app`. The first four never touch the page, so the tests run the same code the app does.

## Technology decisions

| Evaluated | Decision |
|---|---|
| React, TypeScript, Vite | Plain ES modules. No build step, so the project can be deployed from any device and will still run years from now. A small DOM patcher keeps transitions, focus and scroll position. |
| Three.js, React Three Fiber | A direct WebGL2 renderer. The build environment had no package access, and three fixed scenes need little of a general engine. All code and styles total under 200 KB before compression. |
| Framer Motion | CSS transitions and native touch events |
| Recharts, Chart.js | Hand-built SVG charts, scrollable through years of daily points |
| IndexedDB, service worker, WebGL | Used |

## Data model

One IndexedDB store per entity, and every record has a stable `id`.

| Store | Contents |
|---|---|
| `templates` | Saved tasks |
| `rules` | Recurrence, one per template |
| `occurrences` | A task on a date. ID is `date_templateId`, so it can never be created twice. Keeps its own copy of name, category and section. |
| `days` | Frozen record of each finished day |
| `events` | Every check and uncheck, with a timestamp |
| `categories`, `goals`, `milestones`, `achievements`, `streaks`, `prefs` | As named |

## Rules worth knowing

- **Midnight is not a timer.** The app compares today's Charlotte date with the last closed day, on launch, on return and every second. Each missed date gets its repeating tasks, is closed as a win or loss, and is frozen. Running this repeatedly changes nothing.
- **Statistics count current state, not taps.** Checking a task 20 times still counts once.
- **Finished days cannot be edited.** Template changes affect open days only.
- **This and future** ends the old schedule and starts a new one, so the past stays accurate.
- **Goals reached today are provisional.** They reopen if you uncheck the task before midnight.
- **Comparisons** use the same number of finished days on both sides.
- **Device clock set backward:** history stays closed and the app says so.

## Graphics quality

| | Low | Medium | High |
|---|---|---|---|
| Resolution scale, up to | 1x | 1.5x | 2x |
| Stars | 260 | 620 | 1200 |
| Shadows | Off | 1024 | 2048 |
| Panel blur | Off | On | On |

Auto picks a level from the hardware, measures frame time and steps down if it falls below about 37 fps. Rendering stops in the background and drops to 30 fps when a panel covers the scene. Without WebGL2, a flat background is used and everything else works.

## Known limitations

1. **Not tested on a physical iPhone or in Safari.** See the verification report.
2. **No background alerts.** iPhone does not run web apps in the background, and web push needs a paid or self-run server. Instead: alerts while the app is open, plus a calendar file whose daily alarms work on a locked phone.
3. **Local data can be lost.** Clearing website data, deleting the app or losing the phone erases it. A plain Safari tab may also be cleared after seven days of Safari use without a visit. Home Screen apps have their own counter. Export backups.
4. **Haptics** have no official iPhone web API. The app tries a workaround that may do nothing.
5. **The clock comes from the device.** Setting it forward closes days early.
6. **Workouts, savings and reading** cannot be verified. The app counts what you check or enter.
7. **The version hosted in Claude** needs a connection to open and cannot send system notifications. It syncs through your Claude account.
