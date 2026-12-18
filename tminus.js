/* ============================================================
   OPERATION PASS — T-minus wall display
   Read-only: this page never writes study progress. It reads the
   same saved state the dashboard uses and follows it live.
   ============================================================ */

const PREF_KEY = "operation-pass:tminus-prefs";
/* the slot hours come from data.js: 10:00 AM to 12:00 Noon */

let lastDay = null;
let wakeLock = null;
let fitTimer = null;
let driftStep = 0;

const $ = (sel) => document.querySelector(sel);

/* ---------- prefs (separate key, never the progress key) ---------- */
function readPrefs() {
  try {
    return JSON.parse(window.localStorage.getItem(PREF_KEY) || "{}") || {};
  } catch (err) {
    return {};
  }
}

function writePrefs(patch) {
  try {
    const next = Object.assign(readPrefs(), patch);
    window.localStorage.setItem(PREF_KEY, JSON.stringify(next));
  } catch (err) { /* private mode: nothing to remember */ }
}

/* ---------- exam timing ---------- */
/* The paper sits in the college's 10:00 AM to 12:00 Noon slot; the paper itself
   is 1 hour 30 minutes, but the countdown follows the slot. */
function paperWindow(exam) {
  const p = String(exam.date).split("-").map(Number);
  return {
    start: new Date(p[0], p[1] - 1, p[2], EXAM_START_H, EXAM_START_M, 0, 0),
    end: new Date(p[0], p[1] - 1, p[2], EXAM_END_H, 0, 0, 0)
  };
}

/* noon reads as "12:00 Noon" everywhere else on the site */
function slotEndLabel(d) {
  return d.getHours() === 12 && d.getMinutes() === 0 ? "12:00 Noon" : fmtTime12(d);
}

/* The paper to count down to: the next one starting, or the one being
   written right now (then the countdown runs to the end of that paper). */
function countdownTarget() {
  const now = Date.now();
  const exams = EXAMS.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  for (let i = 0; i < exams.length; i++) {
    const w = paperWindow(exams[i]);
    if (now < w.start.getTime()) return { exam: exams[i], target: w.start, live: false, start: w.start, end: w.end };
    if (now < w.end.getTime()) return { exam: exams[i], target: w.end, live: true, start: w.start, end: w.end };
  }
  return null;
}

function splitDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins: Math.floor((total % 3600) / 60),
    secs: total % 60
  };
}

/* ---------- rendering ---------- */
function renderAll() {
  lastDay = todayKey();
  renderClock();
  renderCountdown();
  renderStats();
  renderRoutine();
  fit();
}

function renderClock() {
  const d = new Date();
  $("#tmClock").textContent = fmtTime12(d, true);
  $("#tmDate").textContent = fmtLong(todayKey()) + (isNightSession(d) ? " · night" : "");
}

function renderCountdown() {
  const box = $(".tm-countdown");
  const target = countdownTarget();
  const eyebrow = $("#cdEyebrow");
  const paper = $("#cdPaper");
  const when = $("#cdWhen");

  if (!target) {
    box.classList.remove("is-live");
    eyebrow.textContent = "Session complete";
    paper.textContent = "Every paper written";
    when.textContent = "";
    ["cdDays", "cdHours", "cdMins", "cdSecs"].forEach(function (id) { $("#" + id).textContent = "0"; });
    return;
  }

  box.classList.toggle("is-live", target.live);
  const left = splitDuration(target.target.getTime() - Date.now());
  $("#cdDays").textContent = String(left.days);
  $("#cdHours").textContent = pad(left.hours);
  $("#cdMins").textContent = pad(left.mins);
  $("#cdSecs").textContent = pad(left.secs);

  if (target.live) {
    eyebrow.textContent = "Paper in progress";
    paper.textContent = target.exam.subject;
    when.textContent = "ends " + slotEndLabel(target.end);
  } else {
    eyebrow.textContent = left.days === 0 ? "Paper today" : "Next paper";
    paper.textContent = target.exam.subject;
    when.textContent = fmtMedium(target.exam.date) + " · " + fmtTime12(target.start);
  }
}

function renderStats() {
  const o = overallStats();
  const t = taskStats(todayKey());
  const focusSeconds = app.state.focus[todayKey()] || 0;
  const focusMin = Math.round(focusSeconds / 60);
  const sessionsToday = app.state.sessions.filter(function (s) { return s.date === todayKey(); }).length;

  $("#stSyllabus").textContent = o.pct + "%";
  $("#stSyllabusSub").textContent = o.done + " of " + o.total + " chapters done";

  $("#stChapters").innerHTML = o.done + "<i>/</i>" + o.total;
  $("#stChaptersSub").textContent = o.done + " done, " + o.pending + " pending";

  $("#stStages").innerHTML = o.learn + "<i>/</i>" + o.practice + "<i>/</i>" + o.revise;

  $("#stFocus").textContent = focusMin >= 60
    ? (Math.round((focusMin / 60) * 10) / 10) + "h"
    : focusMin + "m";
  $("#stFocusSub").textContent = sessionsToday + (sessionsToday === 1 ? " session" : " sessions") + " today";

  $("#stTasks").innerHTML = t.done + "<i>/</i>" + t.total;
  $("#stTasksSub").textContent = t.left + (t.left === 1 ? " task left" : " tasks left");
}

function renderWeek() {
  const strip = $("#weekStrip");
  const today = todayKey();
  let html = "";
  for (let i = 0; i < 7; i++) {
    const key = addDays(today, i);
    const d = fromKey(key);
    const exam = EXAMS.filter(function (e) { return e.date === key; })[0];
    const cls = "week-cell" + (i === 0 ? " is-today" : "") + (exam ? " is-exam" : "");
    html += '<div class="' + cls + '"><span>' + DOW_SHORT[d.getDay()] + '</span>' +
      '<span class="wk-num">' + d.getDate() + "</span></div>";
  }
  strip.innerHTML = html;
}

function renderRoutine() {
  const today = todayKey();
  const t = taskStats(today);
  $("#routineDate").textContent = fmtMedium(today);
  renderWeek();

  const blocks = $("#routineBlocks");
  const empty = $("#routineEmpty");

  if (!t.total) {
    blocks.innerHTML = "";
    blocks.hidden = true;
    const nextDay = planDays().filter(function (d) { return d > today; })[0];
    empty.hidden = false;
    empty.textContent = nextDay
      ? "Nothing scheduled today. Next plan day is " + fmtMedium(nextDay) + " with " + taskStats(nextDay).total + " tasks."
      : "Nothing scheduled today.";
    return;
  }

  blocks.hidden = false;
  empty.hidden = true;

  const groups = [];
  const index = {};
  t.list.forEach(function (task) {
    if (!index[task.subject]) { index[task.subject] = { subject: task.subject, items: [] }; groups.push(index[task.subject]); }
    index[task.subject].items.push(task);
  });

  /* up to four subject cards sit on one row; more wrap onto a second */
  blocks.style.setProperty("--cols", String(groups.length <= 4 ? groups.length : 3));

  blocks.innerHTML = groups.map(function (g) {
    const s = SUBJECT_BY_ID[g.subject];
    const done = g.items.filter(function (x) { return x.done; }).length;
    const cls = "blk" + (done === g.items.length ? " is-done" : done > 0 ? " is-part" : "");
    const many = g.items.length > 6 ? " many" : "";
    return '<article class="' + cls + '">' +
      '<button class="blk-head" type="button" data-subject="' + esc(g.subject) + '" ' +
        'aria-label="Tick chapter stages for ' + esc(s ? s.name : "this subject") + '">' +
        '<span class="blk-code">' + esc(s ? s.code : "GEN") + "</span>" +
        '<span class="blk-name">' + esc(s ? s.name : "General") + "</span>" +
        '<span class="blk-count">' + done + "/" + g.items.length + "</span>" +
        '<span class="blk-more">stages</span>' +
      "</button>" +
      '<ul class="blk-tasks' + many + '">' + g.items.map(function (task) {
        return '<li><button class="blk-task' + (task.done ? " is-done" : "") + '" type="button" ' +
          'data-task="' + esc(task.id) + '" aria-pressed="' + (task.done ? "true" : "false") + '">' +
          '<span class="tick"></span><span>' + esc(task.text) + "</span></button></li>";
      }).join("") + "</ul></article>";
  }).join("");
}

/* ---------- chapter stage sheet ---------- */
function openSheet(subjectId) {
  const sheet = $("#tmSheet");
  const body = $("#tmSheetBody");
  const s = SUBJECT_BY_ID[subjectId];
  const list = (app.state.chapters[subjectId] || []);
  $("#tmSheetTitle").textContent = s ? s.name : "Chapters";
  body.innerHTML = list.length ? list.map(function (c) {
    const chips = ["learn", "practice", "revise"].map(function (st) {
      return '<button class="chip' + (c[st] ? " is-on" : "") + '" type="button" ' +
        'data-chapter="' + esc(c.id) + '" data-stage="' + st + '" aria-pressed="' + (c[st] ? "true" : "false") + '">' +
        (st === "practice" ? "practise" : st) + "</button>";
    }).join("");
    return '<div class="sheet-row"><span class="sheet-title">' + esc(c.title) + "</span>" +
      '<span class="sheet-chips">' + chips + "</span></div>";
  }).join("") : '<p class="routine-empty">No chapters in this subject yet.</p>';
  sheet.dataset.subject = subjectId;
  sheet.hidden = false;
}

function closeSheet() {
  const sheet = $("#tmSheet");
  if (sheet) sheet.hidden = true;
}

/* ---------- writing progress from the wall display ---------- */
function toggleTask(id) {
  const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
  if (!task) return;
  task.done = !task.done;
  saveState();
  renderAll();
}

function toggleStage(subjectId, chapterId, stage) {
  const list = app.state.chapters[subjectId] || [];
  const ch = list.filter(function (c) { return c.id === chapterId; })[0];
  if (!ch || ["learn", "practice", "revise"].indexOf(stage) === -1) return;
  ch[stage] = !ch[stage];
  saveState();
  renderAll();
  if (!$("#tmSheet").hidden) openSheet(subjectId);
}

function onBlockClick(e) {
  const taskBtn = e.target.closest("[data-task]");
  if (taskBtn) { toggleTask(taskBtn.dataset.task); return; }
  const head = e.target.closest("[data-subject]");
  if (head) { openSheet(head.dataset.subject); return; }
}

function onSheetClick(e) {
  if (e.target.closest("[data-close-sheet]")) { closeSheet(); return; }
  const chip = e.target.closest("[data-chapter]");
  if (chip) {
    const sheet = $("#tmSheet");
    toggleStage(sheet.dataset.subject, chip.dataset.chapter, chip.dataset.stage);
  }
}

/* ---------- fit to screen, no scrolling ---------- */
function fit() {
  const root = document.documentElement;
  const blocks = $("#routineBlocks");
  if (!blocks) return;
  root.style.setProperty("--fit", "1");
  let f = 1;
  let guard = 0;
  const overflows = function () {
    const doc = document.documentElement;
    const blocksOver = !blocks.hidden && blocks.scrollHeight > blocks.clientHeight + 1;
    const pageOver = doc.scrollHeight > window.innerHeight + 1;
    return blocksOver || pageOver;
  };
  while (overflows() && f > 0.6 && guard < 24) {
    f = Math.round((f - 0.04) * 100) / 100;
    root.style.setProperty("--fit", String(f));
    guard++;
  }
}

function queueFit() {
  if (fitTimer) clearTimeout(fitTimer);
  fitTimer = setTimeout(function () { fitTimer = null; fit(); }, 120);
}

/* ---------- tick: one timer for the whole page ---------- */
function tick() {
  const day = todayKey();
  if (day !== lastDay) {
    renderAll();
    return;
  }
  renderClock();
  renderCountdown();
}

/* ---------- wake lock ---------- */
function setWakeUI(state) {
  const btn = $("#wakeBtn");
  const label = $("#wakeLabel");
  if (state === "on") {
    btn.setAttribute("aria-pressed", "true");
    label.textContent = "Screen awake";
  } else if (state === "unsupported") {
    btn.setAttribute("aria-pressed", "false");
    btn.disabled = true;
    label.textContent = "Keep-awake unavailable";
  } else {
    btn.setAttribute("aria-pressed", "false");
    label.textContent = "Tap to keep awake";
  }
}

async function acquireWakeLock(remember) {
  if (!("wakeLock" in navigator)) {
    setWakeUI("unsupported");
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    setWakeUI("on");
    if (remember) writePrefs({ wake: "on" });
    wakeLock.addEventListener("release", function () {
      wakeLock = null;
      setWakeUI(readPrefs().wake === "on" ? "idle" : "idle");
    });
  } catch (err) {
    setWakeUI("idle");
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    try { wakeLock.release(); } catch (err) { /* already gone */ }
    wakeLock = null;
  }
  setWakeUI("idle");
  writePrefs({ wake: "off" });
}

function toggleWake() {
  if (wakeLock) { releaseWakeLock(); return; }
  writePrefs({ wake: "on" });
  acquireWakeLock(true);
}

/* ---------- full screen ---------- */
function toggleFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(function () {});
  } else if (el.requestFullscreen) {
    el.requestFullscreen().catch(function () {});
  }
}

/* ---------- anti burn-in: imperceptible drift every few minutes ---------- */
function startDrift() {
  const offsets = [
    [0, 0], [1, 1], [2, 1], [2, 0], [1, -1], [0, -2], [-1, -1], [-1, 0]
  ];
  setInterval(function () {
    driftStep = (driftStep + 1) % offsets.length;
    const o = offsets[driftStep];
    $("#screen").style.transform = "translate(" + o[0] + "px, " + o[1] + "px)";
  }, 5 * 60 * 1000);
}

/* ---------- boot ---------- */
function init() {
  app.state = loadState();
  renderAll();

  setInterval(tick, 1000);

  $("#wakeBtn").addEventListener("click", toggleWake);
  $("#fsBtn").addEventListener("click", toggleFullscreen);

  $("#routineBlocks").addEventListener("click", onBlockClick);
  const sheet = $("#tmSheet");
  if (sheet) {
    sheet.addEventListener("click", onSheetClick);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
  }

  window.addEventListener("resize", queueFit);
  window.addEventListener("orientationchange", function () { setTimeout(queueFit, 250); });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;
    tick();
    queueFit();
    if (readPrefs().wake === "on" && !wakeLock) acquireWakeLock(false);
  });

  /* Another tab ticked a chapter or a task: follow it without a reload. */
  window.addEventListener("storage", function (e) {
    if (e.key !== STORE_KEY) return;
    app.state = loadState();
    renderAll();
  });

  if (!("wakeLock" in navigator)) setWakeUI("unsupported");
  else if (readPrefs().wake === "on") acquireWakeLock(false);
  else setWakeUI("idle");

  startDrift();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/* the sync layer repaints through this after a change arrives from another device */
window.renderAll = renderAll;
