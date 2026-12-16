# OPERATION PASS

A personal exam preparation dashboard for H.S. 2nd Year (session 2026–27), built for the
Revisionary / Pre-Board test window of 16–29 December 2026.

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

## Notes

- No login, no backend, no tracking. All progress is stored in this browser's `localStorage`
  under the key `operation-pass:v1`, so it survives reloads on the same device and browser.
- Clearing site data, using a different browser or a private window starts from zero.
- Settings (gear icon) can export a JSON backup or reset all progress.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell and section markup |
| `styles.css` | Design system, layout, responsive rules |
| `data.js` | Exam schedule, subjects, chapters, initial plan |
| `app.js` | State, storage, derived figures |
| `render.js` | View rendering |
| `ui.js` | Events, modals, timer engine |
