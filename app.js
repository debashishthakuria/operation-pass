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
    const flags = t[3] || {};
    return {
      id: "p" + PLAN_VERSION + "t" + (i + 1),
      date: t[0], subject: t[1], text: t[2],
      done: false, postponed: false,
      carried: flags.carried || "", optional: !!flags.optional
    };
  });
  return {
    version: 1,
    planVersion: PLAN_VERSION,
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
      postponed: !!t.postponed,
      carried: typeof t.carried === "string" ? t.carried : "",
      optional: !!t.optional
    };
  });

  if (!TIMER_MODES[state.timer.mode]) state.timer.mode = "focus";
  if (typeof state.timer.remaining !== "number") state.timer.remaining = TIMER_MODES[state.timer.mode].seconds;
  if (!SUBJECT_BY_ID[state.timer.subject]) state.timer.subject = "math";
  state.planVersion = Number(raw.planVersion) || 1;
  return migratePlan(state);
}

/* ---------- persistence ---------- */
/* The plan as it shipped before the 16 December fever day. If his saved copy
   is still exactly this, untouched, it is safe to swap in the reworked week. */
const OLD_PLAN_SIG = "2026-12-16|chem|Biomolecules\n2026-12-16|chem|d- and f-Block Elements\n2026-12-16|math|Matrices: types, operations, multiplication and transpose\n2026-12-16|phys|Ray Optics: mirror formula and refraction\n2026-12-17|chem|Chemical Kinetics\n2026-12-17|chem|Coordination Compounds\n2026-12-17|math|Determinants\n2026-12-17|math|Minors, cofactors and inverse of matrices\n2026-12-17|phys|Ray Optics: lenses and optical instruments\n2026-12-18|chem|Solutions\n2026-12-18|math|Application of Derivatives\n2026-12-18|math|Continuity and Differentiability\n2026-12-18|phys|Semiconductor Electronics\n2026-12-19|chem|Basic organic chemistry\n2026-12-19|chem|Chemical Kinetics revision\n2026-12-19|chem|Electrochemistry\n2026-12-19|math|Application of Derivatives practice\n2026-12-19|math|Vectors and 3D Geometry\n2026-12-19|phys|Atoms and Nuclei\n2026-12-19|phys|Dual Nature\n2026-12-20|chem|Coordination Compounds revision\n2026-12-20|chem|Organic chemistry: important reactions\n2026-12-20|chem|d- and f-Block revision\n2026-12-20|math|Integrals: basic formulas\n2026-12-20|math|Linear Programming\n2026-12-20|math|Probability\n2026-12-20|phys|Current Electricity\n2026-12-20|phys|Electromagnetic Waves\n2026-12-21|eng|Grammar\n2026-12-21|eng|One practice paper\n2026-12-21|eng|Prescribed poetry\n2026-12-21|eng|Prescribed prose chapters\n2026-12-21|eng|Reading comprehension\n2026-12-21|eng|Writing section\n2026-12-22|math|Application of Integrals\n2026-12-22|math|Differential Equations\n2026-12-22|math|Integrals\n2026-12-23|chem|Chemical Kinetics numericals\n2026-12-23|chem|Electrochemistry\n2026-12-23|chem|Solutions revision\n2026-12-24|alteng|Read all prescribed prose chapters\n2026-12-25|alteng|Conversational comprehension\n2026-12-25|alteng|Essay writing\n2026-12-25|alteng|Grammar: Common Errors\n2026-12-25|alteng|Grammar: Question Tags\n2026-12-25|alteng|Poetry: Because I Could Not Stop for Death\n2026-12-25|alteng|Poetry: Night of the Scorpion\n2026-12-25|alteng|Poetry: Ozymandias of Egypt\n2026-12-25|alteng|Poetry: Strange Meeting\n2026-12-25|alteng|Poetry: The Lake Isle of Innisfree\n2026-12-25|alteng|Poetry: The Solitude of Alexander Selkirk\n2026-12-25|alteng|Prose: A Cup of Tea\n2026-12-25|alteng|Prose: Bina Kutir\n2026-12-25|alteng|Prose: The Martyr's Corner\n2026-12-25|alteng|Prose: The Verger\n2026-12-25|alteng|Prose: The Voyage\n2026-12-26|cs|Start Computer Science preparation\n2026-12-27|cs|Complete CS syllabus\n2026-12-27|cs|Definitions and theory\n2026-12-27|cs|One practice paper\n2026-12-27|cs|Output-based questions\n2026-12-27|cs|Programming\n2026-12-27|cs|SQL / programming exercises\n2026-12-28|phys|Current Electricity\n2026-12-28|phys|Electrostatics\n2026-12-28|phys|Important formulas\n2026-12-29|phys|Atoms and Nuclei\n2026-12-29|phys|Current Electricity\n2026-12-29|phys|Dual Nature\n2026-12-29|phys|EMI and AC\n2026-12-29|phys|Electromagnetic Waves\n2026-12-29|phys|Electrostatics\n2026-12-29|phys|Magnetism\n2026-12-29|phys|Ray Optics\n2026-12-29|phys|Semiconductor Electronics\n2026-12-29|phys|Wave Optics";

function planSignature(tasks) {
  return tasks.map(function (t) { return t.date + "|" + t.subject + "|" + t.text; }).sort().join("\n");
}

function migratePlan(state) {
  if (state.planVersion === PLAN_VERSION) return state;
  const untouched = state.tasks.every(function (t) { return !t.done && !t.postponed; });
  if (untouched && planSignature(state.tasks) === OLD_PLAN_SIG) {
    state.tasks = defaultState().tasks;
    state.planMigrated = true;
  }
  state.planVersion = PLAN_VERSION;
  return state;
}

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

/* Optional items (the night reading) are listed and tickable but kept out
   of the day's percentage, so they never drag the day down. */
function taskStats(dateKey) {
  const list = tasksOn(dateKey);
  const core = list.filter(function (t) { return !t.optional; });
  const done = core.filter(function (t) { return t.done; }).length;
  const optTotal = list.length - core.length;
  const optDone = list.filter(function (t) { return t.optional && t.done; }).length;
  return {
    total: core.length, done: done, left: core.length - done,
    pct: pct(done, core.length), list: list,
    optTotal: optTotal, optDone: optDone
  };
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
