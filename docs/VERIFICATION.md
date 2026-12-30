# Feature verification report

Run on December 30, 2026.

## How each test was run

- **Browser:** Playwright Chromium, 390 x 844 touch viewport, software graphics, simulated clock. Real IndexedDB, service worker and touch events.
- **Logic:** Node, running the app's own modules with simulated dates.
- **Not run:** physical iPhone, Safari or WebKit, VoiceOver, battery, real-device frame rate.

| # | Acceptance test | Method | Result |
|---|---|---|---|
| 1 | Checking updates progress immediately | Browser, logic | Pass |
| 2 | Unchecking reverses it | Browser, logic | Pass |
| 3 | Three per section wins | Browser, logic | Pass |
| 4 | Nine in one section does not win | Logic; uneven 4/3/2 day in browser | Pass |
| 5 | Closing and reopening keeps data | Browser, page reload | Pass |
| 6 | Charlotte midnight opens a new list | Browser, simulated clock, device set to Tokyo | Pass |
| 7 | Earlier records unchanged | Logic; read-only view in browser | Pass |
| 8 | Repeating tasks generate correctly | Browser, logic | Pass |
| 9 | A missed day breaks the streak | Browser, logic | Pass |
| 10 | Unfinished today does not | Browser, logic | Pass |
| 11 | Charts match the data | Browser and logic, against an independent count over 132 simulated days | Pass |
| 12 | Goal rings update | Browser, logic | Pass |
| 13 | Pins persist | Browser, logic | Pass |
| 14 | Works offline after first load | Browser, network off | Pass |
| 15 | Swipes do not block scrolling | Browser, synthetic touch | Pass |
| 16 | Navigation works on iPhone Safari | Chromium at iPhone size only | **Not verified on iPhone** |
| 17 | Daylight saving does not corrupt records | Logic, both 2026 changes; spring change in browser | Pass |
| 18 | Export and restore | Browser, logic | Pass |
| 19 | Usable with 3D off | Browser | Pass |
| 20 | Controls never obstructed | Browser: 320, 390 and 768 px, target size, sideways overflow. Overlap reviewed in screenshots. | Pass |

Sync between two devices passed against a stand-in database, not the live service.

## Fixed during testing

- Erasing and restarting on the same day left the checklist empty.
- Sync would have rewritten every past day at each launch.
- The ship was cropped, and the home screen showed through the open checklist on low quality.

## Check on your iPhone

1. Install it, close it, turn on Airplane Mode, and open it from the icon.
2. Swipe the checklist up twice, scroll it, then pull down from the top.
3. Check a task, force-quit, reopen, and confirm it is still checked.
4. Look at the edges near the Dynamic Island and the home bar.
5. If motion stutters, choose Medium or Low in Settings.
