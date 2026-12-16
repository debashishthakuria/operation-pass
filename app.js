/* ============================================================
   OPERATION PASS — state, storage, derived figures
   ============================================================ */

const STORE_KEY = "operation-pass:v1";

const app = {
  state: null,
  view: "dashboard",
  planFilter: "all",
  subjectTab: "math",
  storageOk: true
};

/* ---------- small helpers ---------- */
function pad(n) { return String(n).padStart(2, "0"); }

function toKey(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

/* The routine day runs 5 AM to 5 AM: study after midnight still counts
   as the day that just ended. The exam countdown uses real dates. */
const DAY_START_HOUR = 5;

function routineKey(date) {
  const d = date || new Date();
  const shifted = new Date(d.getTime());
  if (d.getHours() < DAY_START_HOUR) shifted.setDate(shifted.getDate() - 1);
  return toKey(shifted);
}

function todayKey() { return routineKey(new Date()); }

/* True between midnight and 5 AM, when the routine day is the one before. */
function isNightSession(date) {
  const d = date || new Date();
  return d.getHours() < DAY_START_HOUR;
}

/* Clock time in 12-hour form: 4:44 PM, or 4:44:09 PM with seconds. */
function fmtTime12(date, withSeconds) {
  const d = date || new Date();
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return h + ":" + pad(d.getMinutes()) + (withSeconds ? ":" + pad(d.getSeconds()) : "") + " " + ampm;
}

/* "10:00 AM" for an hour of the day, used for exam windows. */
function fmtHour12(h) {
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return hh + ":00 " + ampm;
}

function fromKey(key) {
  const p = String(key).split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

/* Calendar-day difference in whole days, immune to DST shifts. */
function dayDiff(aKey, bKey) {
  const aParts = String(aKey).split("-").map(Number);
  const bParts = String(bKey).split("-").map(Number);
  const aUTC = Date.UTC(aParts[0], aParts[1] - 1, aParts[2]);
  const bUTC = Date.UTC(bParts[0], bParts[1] - 1, bParts[2]);
  return Math.round((bUTC - aUTC) / 86400000);
}

function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];
const MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function fmtLong(key) {
  const d = fromKey(key);
  return DOW[d.getDay()] + ", " + d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear();
}
function fmtShort(key) {
  const d = fromKey(key);
  return d.getDate() + " " + MON_SHORT[d.getMonth()];
}
function fmtMedium(key) {
  const d = fromKey(key);
  return DOW_SHORT[d.getDay()] + " " + d.getDate() + " " + MON_SHORT[d.getMonth()];
}

function uid(prefix) {
  return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pct(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/* ---------- default state ---------- */
function defaultState() {
  const chapters = {};
  SUBJECTS.forEach(function (s) {
    chapters[s.id] = s.chapters.map(function (title, i) {
      return { id: s.id + "-c" + (i + 1), title: title, learn: false, practice: false, revise: false };
    });
  });
  const tasks = PLAN_TASKS.map(function (t, i) {
    return { id: "t" + (i + 1), date: t[0], subject: t[1], text: t[2], done: false, postponed: false };
  });
  return {
    version: 1,
    chapters: chapters,
    tasks: tasks,
    focus: {},
    sessions: [],
    timer: { mode: "focus", remaining: 50 * 60, running: false, endAt: null, subject: "math", chapter: "" }
  };
}

/* Keep older or hand-edited saves usable: fill in anything missing. */
function normalize(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;

  const state = {
    version: 1,
    chapters: {},
    tasks: Array.isArray(raw.tasks) ? raw.tasks : base.tasks,
    focus: raw.focus && typeof raw.focus === "object" ? raw.focus : {},
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    timer: Object.assign({}, base.timer, raw.timer || {})
  };

  SUBJECTS.forEach(function (s) {
    const saved = raw.chapters && Array.isArray(raw.chapters[s.id]) ? raw.chapters[s.id] : null;
    if (saved && saved.length) {
      state.chapters[s.id] = saved.map(function (c, i) {
        return {
          id: c.id || s.id + "-c" + (i + 1),
          title: typeof c.title === "string" && c.title.trim() ? c.title : "Untitled chapter",
          learn: !!c.learn,
          practice: !!c.practice,
          revise: !!c.revise
        };
      });
    } else {
      state.chapters[s.id] = base.chapters[s.id];
    }
  });

  state.tasks = state.tasks.map(function (t, i) {
    return {
      id: t.id || "t" + (i + 1),
      date: t.date || base.tasks[0].date,
      subject: SUBJECT_BY_ID[t.subject] ? t.subject : "math",
      text: typeof t.text === "string" ? t.text : "Untitled task",
      done: !!t.done,
      postponed: !!t.postponed
    };
  });

  if (!TIMER_MODES[state.timer.mode]) state.timer.mode = "focus";
  if (typeof state.timer.remaining !== "number") state.timer.remaining = TIMER_MODES[state.timer.mode].seconds;
  if (!SUBJECT_BY_ID[state.timer.subject]) state.timer.subject = "math";
  return state;
}

/* ---------- persistence ---------- */
function loadState() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(STORE_KEY);
  } catch (err) {
    app.storageOk = false;
    return defaultState();
  }
  if (!raw) return defaultState();
  try {
    return normalize(JSON.parse(raw));
  } catch (err) {
    return defaultState();
  }
}

function saveState() {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(app.state));
    app.storageOk = true;
  } catch (err) {
    app.storageOk = false;
  }
  /* cloud sync (sync.js) picks the change up from here */
  if (window.OPSync) window.OPSync.localChanged();
}

function resetState() {
  app.state = defaultState();
  saveState();
}

/* ---------- derived figures ---------- */
function chapterComplete(c) { return !!(c.learn && c.practice && c.revise); }

function subjectStats(id) {
  const list = app.state.chapters[id] || [];
  const total = list.length;
  let done = 0, learn = 0, practice = 0, revise = 0;
  list.forEach(function (c) {
    if (c.learn) learn++;
    if (c.practice) practice++;
    if (c.revise) revise++;
    if (chapterComplete(c)) done++;
  });
  return {
    total: total, done: done, pending: total - done,
    learn: learn, practice: practice, revise: revise,
    pct: pct(done, total)
  };
}

function overallStats() {
  const out = { total: 0, done: 0, pending: 0, learn: 0, practice: 0, revise: 0, pct: 0 };
  SUBJECTS.forEach(function (s) {
    const st = subjectStats(s.id);
    out.total += st.total;
    out.done += st.done;
    out.pending += st.pending;
    out.learn += st.learn;
    out.practice += st.practice;
    out.revise += st.revise;
  });
  out.pct = pct(out.done, out.total);
  return out;
}

function tasksOn(dateKey) {
  return app.state.tasks.filter(function (t) { return t.date === dateKey; });
}

function taskStats(dateKey) {
  const list = tasksOn(dateKey);
  const done = list.filter(function (t) { return t.done; }).length;
  return { total: list.length, done: done, left: list.length - done, pct: pct(done, list.length), list: list };
}

/* Sorted exams with status relative to the real local date. */
function examRows() {
  const today = toKey(new Date());
  return EXAMS.slice()
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .map(function (e) {
      const diff = dayDiff(today, e.date);
      return {
        date: e.date,
        subject: e.subject,
        diff: diff,
        status: diff < 0 ? "done" : diff === 0 ? "today" : "upcoming"
      };
    });
}

function nextExam() {
  const rows = examRows();
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].status !== "done") return rows[i];
  }
  return null;
}

function focusToday() {
  return app.state.focus[todayKey()] || 0;
}

function totalFocusMinutes() {
  return Object.keys(app.state.focus).reduce(function (sum, k) { return sum + (app.state.focus[k] || 0); }, 0) / 60;
}

/* Days since the plan began, capped to the plan window. */
function planDays() {
  const seen = {};
  app.state.tasks.forEach(function (t) { seen[t.date] = true; });
  return Object.keys(seen).sort();
}

function consistency() {
  const today = todayKey();
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const key = addDays(today, -i);
    const st = taskStats(key);
    days.push({ date: key, total: st.total, done: st.done, pct: st.pct });
  }
  const active = days.filter(function (d) { return d.total > 0; });
  const hit = active.filter(function (d) { return d.done > 0; });
  return {
    days: days,
    activeDays: active.length,
    activeHit: hit.length,
    pct: pct(hit.length, active.length)
  };
}

function streak() {
  const today = todayKey();
  const past = planDays().filter(function (d) { return d <= today; });
  let run = 0, best = 0;
  past.forEach(function (d) {
    if (taskStats(d).done > 0) { run++; if (run > best) best = run; } else run = 0;
  });
  let current = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    if (taskStats(past[i]).done > 0) current++; else break;
  }
  return { current: current, best: best };
}

function motivationLine() {
  const o = overallStats();
  for (let i = 0; i < MOTIVATION.length; i++) {
    if (o.pct >= MOTIVATION[i].min) return MOTIVATION[i].line;
  }
  return MOTIVATION[MOTIVATION.length - 1].line;
}

/* ---------- names the sync layer uses (sync.js runs as a module) ---------- */
window.app = app;
window.saveState = saveState;
window.todayKey = todayKey;
window.routineKey = routineKey;
window.fmtTime12 = fmtTime12;
window.isNightSession = isNightSession;
