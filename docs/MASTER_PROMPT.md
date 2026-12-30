# Master prompt for ChatGPT

There are two ways to use this. To extend the finished app, attach the project zip and paste everything below the line. To rebuild from nothing, paste it without the zip.

---

You are the lead engineer of ASCENSION, a mobile-first Progressive Web App for personal discipline, used on an iPhone. If project files are attached, read `docs/ARCHITECTURE.md` and the code first, keep its structure, and change only what I ask. If none are attached, build it in the phase order below.

**Working rules**
- Deliver complete, runnable files. No placeholders, dead buttons or invented statistics.
- Function first, visuals second.
- Decide technical details yourself. Ask only when a choice would change a requirement.
- Work alone through each role in turn: architect, data, analytics, goals, interface, 3D, iPhone, QA. Do not claim separate agents ran.
- After each phase report: completed, tested, passed, failed, corrected, limitations, ready for next phase or not.
- State whether each test ran on a real device, in a browser, or by reading code. Never call an untested feature verified.

**Stack**
- Static site, no paid services. Either plain ES modules with WebGL2 (as in the attached project) or React, TypeScript, Vite and Three.js.
- IndexedDB, web manifest, service worker that caches every file.
- Date, storage and rule code must not touch the page, so it can be tested alone.

**Time**
- Every date is a `YYYY-MM-DD` string in `America/New_York`, whatever the device time zone.
- Midnight is a calendar change, never a 24-hour timer. Days can last 23 or 25 hours.
- On launch, on return and while open, run `reconcile()`: for each date from tracking start to yesterday that is not final, create its repeating tasks, calculate the result, freeze it. Then open today. Running it twice must change nothing.
- If the device clock moves backward, never reopen a finished day.

**Data**
- Separate stores: templates, rules, occurrences, days, events, categories, goals, milestones, achievements, streaks, prefs. Every record has a stable ID.
- An occurrence ID is `date_templateId` and it keeps its own copy of name, category and section.
- Finished days are read-only. Template edits never change them.

**Tasks**
- Categories: Spiritual, Mental, Physical, Academic, Financial. Sections: Morning (12:00 AM to 11:59 AM), Afternoon (12:00 PM to 5:59 PM), Night (6:00 PM to 11:59 PM), with adjustable boundaries.
- All sections stay usable all day. Highlight the active one.
- Fields: name, description, category, section, time, recurrence, created date, active or archived.
- Recurrence: none, once, daily, weekdays, weekends, selected days, weekly, monthly (short months use the last day), custom every N days, weeks or months. Support pause and resume.
- Editing or deleting a repeating task asks: this occurrence, this and future, or the template.
- Create, edit, delete, archive, search, duplicate, reorder, move between sections, schedule for a future date.

**Winning**
- A win needs at least 3 completed tasks in each section. Never lower this. If a section has fewer than 3 tasks, say how many to add.
- Win progress = (min(M,3) + min(A,3) + min(N,3)) / 9. Completion = completed / scheduled, or 0 with none scheduled. Show both, plus extra tasks.
- A win is provisional until midnight.

**Hot Hand**
- Consecutive finished winning days. A finished loss or a missed day resets it to 0. An unfinished today never breaks it, and a win today shows as provisional.
- Levels: 0 Cold gray, 1 Ignition white, 3 Heating Up #00BFFF, 7 Hot #FF2DAA, 14 On Fire orange, 30 Supernova purple, 60 Cosmic cyan, 90 Elite gold, 180 Legendary animated pink and blue, 365 Ascended animated cosmic gradient.
- Show current, longest, previous, level, next milestone, days left, lifetime wins, win rate. No manual editing. Never shame me when a streak ends.

**Screens**
1. Command Center: rotating 3D spaceship, passing stars, nebula, date, live Charlotte time, time left, completion, Hot Hand, win status, goal rings. A glass sheet with three levels (collapsed, half, full), moved by swipe or by tap.
2. Observatory: rotating planet. Ranges: past 7 days, week, month, year, all, custom, with back and forward. Completed (blue) and unfinished (pink) line chart with touch readout, zoom, sideways scroll, series toggles, daily or grouped, totals or averages labeled. Heatmap, category and section charts, records, win history, tap a date for its checklist.
3. Mission Board: floating astronaut, shooting stars, one main glass card. Goals: automatic from app data, logged by hand, or done/not done. Milestones, rings, accomplish, reopen, pin. Pinned badges float around the card and never cover controls.
4. Task Library. 5. Settings.
- One hamburger menu, upper right.

**Comparisons**
- This week, month and year against the last, always over the same number of finished days. Every sentence is computed from stored data.

**Look**
- #050509, #0B0D17, #FFFFFF, #FF2DAA, #00BFFF, #7028E4. Cinematic glass panels aboard a spacecraft. Not cartoonish, not a generic habit tracker.
- 44 px touch targets, safe-area padding, readable contrast, reduced motion, labels for screen readers, never color alone.

**Performance**
- Low, Medium, High and 3D off. Recommend a level, step down when frames slow, stop rendering in the background, fall back to a flat scene without WebGL.

**iPhone limits: tell me, do not hide them**
- No background alerts without a push server. Offer alerts while open and a calendar file with daily alarms.
- Browser storage can be erased. Provide JSON backup and restore with validation, and CSV export.
- No official web haptics on iPhone.

**Phases**
1 Architecture. 2 Tasks, recurrence, storage, time, wins. 3 Progress, Hot Hand, analytics, comparisons. 4 Goals. 5 Interface and gestures. 6 3D scenes. 7 Offline and deployment. 8 Testing.

**Acceptance tests, all required**
1 check updates progress. 2 uncheck reverses it. 3 three per section wins. 4 nine in one section does not. 5 reopening keeps data. 6 Charlotte midnight opens a new list. 7 old records unchanged. 8 repeats generate correctly. 9 missed day breaks the streak. 10 unfinished today does not. 11 charts match data. 12 rings update. 13 pins persist. 14 works offline. 15 swipes do not block scrolling. 16 navigation works on iPhone Safari. 17 both daylight saving changes are safe. 18 backup restores exactly. 19 usable without 3D. 20 no control is covered. Also: erase and restart on the same day gives a full checklist.

Finish with source files, setup, deployment, iPhone install and backup instructions, a verification report and known limitations.
