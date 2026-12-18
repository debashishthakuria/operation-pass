# OPERATION PASS

A personal exam preparation dashboard for H.S. 2nd Year (session 2026–27), built for the
Revisionary / Pre-Board test window of 16–29 December 2026.

Every paper sits in the college's **10:00 AM to 12:00 Noon** slot and is **35 marks in 1 hour 30
minutes**. That is not a board
paper, so from 18 December the plan is a triage: formulas, definitions, standard questions and
the topics that always turn up, not full-syllabus grinding. 16 and 17 December were lost to
fever and stay on the plan unticked rather than being erased.

Prepare. Execute. Pass.

## What it does

- **Dashboard** — countdown to the next paper, syllabus completion, today's mission, full exam schedule.
- **Daily plan** — 16–29 December, every day editable: tick, add, postpone or delete tasks.
- **Subjects** — Mathematics, Chemistry, Physics, English, Alternative English, Computer Science.
  Each chapter has three independent stages (learn, practise, revise) and counts as complete only
  when all three are ticked. Chapters can be added, renamed or deleted.
- **Timer** — 50-minute focus block, 10-minute break, 25-minute short session, with subject and
  chapter selection and a session history.
- **Analytics** — overall preparation, subject-wise completion, stage completion, daily consistency
  and the remaining syllabus. Everything derives from real ticks; nothing is inflated.
- **T-minus** (`tminus.html`) — a full-screen wall display for a tablet left on: countdown to the next
  paper, live clock, the headline figures and today's routine on one screen, no scrolling. You can tick
  a task straight on it, and tap a subject's header to open its chapters and tick learn, practise or
  revise. The dashboard follows those ticks, and so does the other device once sync is on.

## Syncing between devices

Progress saves in the browser first, so the app works with no network at all. Sign in with Google once
on each device (Settings → Sync your phone and tablet) and they share one record through Cloud Firestore.

- The browser copy stays the working copy. Every change is stamped and pushed as a small patch, so
  two devices ticking different things both keep their ticks.
- Offline, changes stay on the device and go up when the connection is back. Nothing is lost or counted
  twice: timer sessions are keyed by their start time, and a day's focus minutes are never summed twice.
- Deleting a task or chapter on one device deletes it on the other; it does not come back.
- Signing out leaves everything on that device; the cloud copy stays for the other device.

## The routine day runs 5 AM to 5 AM

Studying after midnight belongs to the day that just ended: between 00:00 and 05:00 the dashboard and
the T-minus page still show the previous day's tasks, focus total and percentage, marked "night". At
5 AM the day rolls over. The exam countdown always uses the real date and the 10:00 AM paper time, and
every clock time on the site is 12-hour with AM and PM.

## Builds and caching

Every asset URL carries the build id (`app.js?v=20261216-175320`), the page itself records it in
`data-build`, and a service worker fetches from the network first. So a normal reload always picks up
the current build, even straight after an update, and the app still opens with no connection from the
service worker's cache. Before deploying, run `python3 stamp.py` to stamp the new build id.

## Notes

- No login, no backend, no tracking. All progress is stored in this browser's `localStorage`
  under the key `operation-pass:v1`, so it survives reloads on the same device and browser.
- Clearing site data, using a different browser or a private window starts from zero.
- Settings (gear icon) can export a JSON backup or reset all progress.
- The T-minus page reads the same `localStorage`, so a tablet shows the progress saved in that
  tablet's browser. Open the dashboard in another tab of the same browser and it updates live.
- T-minus remembers one thing of its own, the keep-awake preference, under
  `operation-pass:tminus-prefs`. Nothing else on that page is stored.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell and section markup |
| `styles.css` | Design system, layout, responsive rules |
| `data.js` | Exam schedule, subjects, chapters, initial plan |
| `app.js` | State, storage, derived figures |
| `render.js` | View rendering |
| `ui.js` | Events, modals, timer engine |
| `tminus.html` | Wall-display shell (countdown, clock, stats, routine) |
| `tminus.css` | Wall-display layout, landscape and portrait |
| `tminus.js` | Wall-display rendering, ticking, keep-awake, anti-burn-in drift |
| `sync-core.js` | Pure sync logic: flatten, diff, stamp, merge, tombstones |
| `sync.js` | Google sign-in and Cloud Firestore push/pull |
| `sw.js` | Service worker: network-first, so a reload always gets the current build |
| `build.json` | The deployed build id |
| `stamp.py` | Stamps the build id into the HTML and the service worker before a deploy |
