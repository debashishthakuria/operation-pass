/* ============================================================
   OPERATION PASS — rendering
   ============================================================ */

function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

function renderAll() {
  renderHeader();
  renderDashboard();
  renderPlan();
  renderSubjects();
  renderTimer();
  renderAnalytics();
}

/* ---------- header ---------- */
function renderHeader() {
  const day = todayKey();
  $("#topDate").textContent = fmtLong(day) + (isNightSession() ? " · night" : "");
  tickClock();
}

function tickClock() {
  const el = $("#topClock");
  if (!el) return;
  /* a phone's header has no room for seconds, so it shows hours and minutes */
  el.textContent = fmtTime12(new Date(), window.innerWidth >= 520);
}

/* ---------- dashboard ---------- */
function statTile(value, label, note) {
  return '<div class="stat"><span class="stat-value">' + value + "</span>" +
    '<span class="stat-label">' + label + "</span>" +
    (note ? '<span class="stat-note">' + note + "</span>" : "") + "</div>";
}

function renderDashboard() {
  const o = overallStats();
  const next = nextExam();
  const today = todayKey();

  $("#motivation").textContent = motivationLine();

  const daysLeft = $("#daysLeft");
  const tag = $("#nextExamTag");
  if (next) {
    daysLeft.textContent = String(next.diff);
    $("#daysUnit").textContent = next.diff === 1 ? "day" : "days";
    $("#nextExamName").textContent = next.subject;
    $("#nextExamDate").textContent = fmtLong(next.date);
    tag.textContent = next.diff === 0 ? "Today" : "T-minus";
    tag.className = "tag " + (next.diff <= 1 ? "tag-warn" : "tag-accent");
  } else {
    daysLeft.textContent = "0";
    $("#daysUnit").textContent = "exams left";
    $("#nextExamName").textContent = "All papers written";
    $("#nextExamDate").textContent = "Session complete";
    tag.textContent = "Complete";
    tag.className = "tag tag-accent";
  }

  const timeCell = document.getElementById("nextExamTime");
  if (timeCell) timeCell.textContent = EXAM_TIME;
  const paperCell = document.getElementById("nextExamPaper");
  if (paperCell) paperCell.textContent = EXAM_PAPER;

  $("#syllabusPct").textContent = o.pct + "%";
  $("#syllabusBar").style.width = o.pct + "%";
  $("#syllabusMicro").textContent = o.done + " of " + o.total + " chapters fully completed";

  const t = taskStats(today);
  $("#missionDate").textContent = fmtMedium(today);
  $("#missionDone").textContent = t.done;
  $("#missionLeft").textContent = t.left;
  $("#missionPct").textContent = t.pct + "%";
  $("#missionBar").style.width = t.pct + "%";
  const missionOpt = document.getElementById("missionOptional");
  if (missionOpt) {
    missionOpt.textContent = t.optTotal ? t.optDone + " of " + t.optTotal + " optional" : "";
    missionOpt.hidden = !t.optTotal;
  }

  const list = $("#missionList");
  if (!t.total) {
    list.innerHTML = "";
    $("#missionEmpty").hidden = false;
  } else {
    $("#missionEmpty").hidden = true;
    list.innerHTML = t.list.map(function (task) {
      const s = SUBJECT_BY_ID[task.subject];
      return '<li class="mission-item' + (task.done ? " is-done" : "") + '">' +
        '<button class="check' + (task.done ? " is-on" : "") + '" type="button" ' +
        'data-action="toggle-task" data-id="' + task.id + '" aria-pressed="' + task.done + '" ' +
        'aria-label="' + (task.done ? "Mark not done: " : "Mark done: ") + esc(task.text) + '"></button>' +
        '<span class="mi-subject">' + esc(s ? s.code : "—") + "</span>" +
        '<span class="mi-text">' + esc(task.text) + taskFlags(task) + "</span></li>";
    }).join("");
  }

  const focusMin = Math.round(focusToday() / 60);
  $("#statRow").innerHTML =
    statTile(next ? String(next.diff) : "—", "Days to next exam", next ? next.subject : "All done") +
    statTile(o.done + "/" + o.total, "Chapters complete", o.pending + " pending") +
    statTile(o.learn + "/" + o.practice + "/" + o.revise, "Stage ticks", "learn · practise · revise") +
    statTile(focusMin + "m", "Focus today", t.done + " of " + t.total + " tasks");

  const rows = examRows();
  $("#scheduleBody").innerHTML = rows.map(function (r) {
    let cls = "", status = "";
    if (r.status === "done") { cls = "is-done"; status = '<span class="tag">Completed</span>'; }
    else if (r.status === "today") { cls = "is-next"; status = '<span class="tag tag-warn">Today</span>'; }
    else {
      const isNext = next && next.date === r.date;
      if (isNext) { cls = "is-next"; status = '<span class="tag tag-accent">Next</span>'; }
      else status = '<span class="micro">in ' + r.diff + " days</span>";
    }
    return '<tr class="' + cls + '">' +
      '<td class="cell-date">' + fmtMedium(r.date) + "</td>" +
      '<td class="cell-subject">' + esc(r.subject) + "</td>" +
      '<td class="cell-marks mono">' + (r.marks || "—") + "</td>" +
      '<td class="cell-status">' + status + "</td></tr>";
  }).join("");
}

/* ---------- daily plan ---------- */
function planDates() {
  const dates = {};
  app.state.tasks.forEach(function (t) { dates[t.date] = true; });
  const keys = Object.keys(dates).sort();
  const first = keys.length ? keys[0] : "2026-12-16";
  const last = keys.length ? keys[keys.length - 1] : "2026-12-29";
  const out = [];
  let cur = first;
  let guard = 0;
  while (cur <= last && guard < 120) {
    out.push(cur);
    cur = addDays(cur, 1);
    guard++;
  }
  return out;
}

function examFor(dateKey) {
  for (let i = 0; i < EXAMS.length; i++) if (EXAMS[i].date === dateKey) return EXAMS[i];
  return null;
}

function renderPlan() {
  const today = todayKey();
  let dates = planDates();

  if (app.planFilter === "today") dates = dates.filter(function (d) { return d === today; });
  if (app.planFilter === "pending") {
    dates = dates.filter(function (d) {
      return taskStats(d).list.some(function (t) { return !t.done; });
    });
  }

  renderDayRail();

  const wrap = $("#planDays");
  if (!dates.length) {
    wrap.innerHTML = '<div class="card"><p class="empty-note" style="padding:0">' +
      (app.planFilter === "today"
        ? "No plan for today (" + fmtMedium(today) + "). Add a task to get started."
        : "Nothing pending. Every task is ticked.") +
      "</p></div>";
    return;
  }

  wrap.innerHTML = dates.map(function (date) {
    const st = taskStats(date);
    const exam = examFor(date);
    const isToday = date === today;
    const past = dayDiff(today, date) < 0;

    const head = '<div class="day-head">' +
      '<span class="day-date">' + fmtMedium(date) + "</span>" +

      (isToday ? '<span class="tag tag-accent">Today</span>' : "") +
      (exam ? '<span class="tag tag-warn">Exam · ' + esc(exam.subject) + "</span>" : "") +
      (past && st.total && st.left === 0 ? '<span class="tag">Cleared</span>' : "") +
      '<span class="day-meta"><span class="day-count">' + st.done + " / " + st.total + "</span>" +
      '<span class="day-count">' + st.pct + "%</span></span>" +
      "</div>";

    let body = "";
    if (DAY_NOTES[date]) body += '<p class="micro" style="padding:10px 0 2px">' + esc(DAY_NOTES[date]) + "</p>";

    if (!st.total) {
      body += '<p class="empty-note">No tasks for this day.</p>';
    } else {
      const groups = [];
      const index = {};
      st.list.forEach(function (task) {
        const key = task.subject;
        if (!index[key]) { index[key] = { subject: key, items: [] }; groups.push(index[key]); }
        index[key].items.push(task);
      });
      body += groups.map(function (g) {
        const s = SUBJECT_BY_ID[g.subject];
        return '<p class="group-label">' + esc(s ? s.name : "General") + "</p>" +
          g.items.map(taskRow).join("");
      }).join("");
    }

    body += '<div style="padding:10px 0 2px"><button class="link-btn" type="button" ' +
      'data-action="add-task" data-date="' + date + '">+ Add task to this day</button></div>';

    return '<article class="day' + (isToday ? " is-today" : "") + '" id="day-' + date + '">' + head +
      '<div class="day-body">' + body + "</div></article>";
  }).join("");
}


function renderDayRail() {
  const today = todayKey();
  const dates = planDates();
  $("#dayRail").innerHTML = dates.map(function (date) {
    const st = taskStats(date);
    const exam = examFor(date);
    const isToday = date === today;
    const cls = "rail-day" + (isToday ? " is-today" : "") + (exam ? " is-exam" : "") +
      (st.total && st.left === 0 ? " is-cleared" : "");
    return '<button class="' + cls + '" type="button" data-action="jump-day" data-date="' + date + '" ' +
      'title="' + fmtLong(date) + (exam ? " · " + exam.subject + " exam" : "") + ": " + st.done + " of " +
      st.total + ' done">' +
      '<span class="rd-dow">' + DOW_SHORT[fromKey(date).getDay()] + "</span>" +
      '<span class="rd-num mono">' + fromKey(date).getDate() + "</span>" +
      '<span class="rd-bar"><i style="width:' + st.pct + '%"></i></span>' +
      (exam ? '<span class="rd-dot"></span>' : "") + "</button>";
  }).join("");
}

/* "from 16 Dec" on work the fever day pushed forward, "optional" on the
   night reading, which does not count towards the day's percentage. */
function taskFlags(task) {
  let out = "";
  if (task.carried) out += ' <span class="chip chip-carried">from ' + esc(fmtShort(task.carried)) + "</span>";
  if (task.optional) out += ' <span class="chip chip-opt">optional</span>';
  return out;
}

function taskRow(task) {
  return '<div class="task' + (task.done ? " is-done" : "") + '">' +
    '<button class="check' + (task.done ? " is-on" : "") + '" type="button" data-action="toggle-task" ' +
    'data-id="' + task.id + '" aria-pressed="' + task.done + '" aria-label="' +
    (task.done ? "Mark not done: " : "Mark done: ") + esc(task.text) + '"></button>' +
    '<span class="task-text">' + esc(task.text) +
    (task.postponed ? ' <span class="chip chip-post">postponed</span>' : "") + taskFlags(task) + "</span>" +
    '<span class="task-tools">' +
    '<button class="mini-btn" type="button" data-action="postpone-task" data-id="' + task.id + '" title="Move to next day" aria-label="Postpone to next day">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>' +
    '<button class="mini-btn" type="button" data-action="edit-task" data-id="' + task.id + '" title="Edit" aria-label="Edit task">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L20 8l-4-4L4 16z"/></svg></button>' +
    '<button class="mini-btn danger" type="button" data-action="delete-task" data-id="' + task.id + '" title="Delete" aria-label="Delete task">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg></button>' +
    "</span></div>";
}

/* ---------- subjects ---------- */
function renderSubjects() {
  const tabs = $("#subjectTabs");
  tabs.innerHTML = SUBJECTS.map(function (s) {
    const st = subjectStats(s.id);
    const active = app.subjectTab === s.id;
    return '<button class="subject-tab' + (active ? " is-active" : "") + '" type="button" role="tab" ' +
      'aria-selected="' + active + '" data-action="subject-tab" data-subject="' + s.id + '">' +
      "<span>" + esc(s.name) + "</span>" +
      '<span class="st-pct">' + st.done + "/" + st.total + " · " + st.pct + "%</span></button>";
  }).join("");

  const s = SUBJECT_BY_ID[app.subjectTab] || SUBJECTS[0];
  const st = subjectStats(s.id);
  const exam = EXAMS.filter(function (e) { return e.subject === s.name; })[0];
  const days = exam ? dayDiff(todayKey(), exam.date) : null;

  let html = '<article class="card">' +
    '<div class="subject-head"><div>' +
    '<h3 class="subject-title">' + esc(s.name) + "</h3>" +
    '<div class="subject-meta">' +
    '<span class="smeta"><span class="mono">' + st.total + '</span><span class="smeta-label">Chapters</span></span>' +
    '<span class="smeta"><span class="mono accent">' + st.done + '</span><span class="smeta-label">Completed</span></span>' +
    '<span class="smeta"><span class="mono">' + st.pending + '</span><span class="smeta-label">Pending</span></span>' +
    (days !== null ? '<span class="smeta"><span class="mono">' + (days < 0 ? "—" : days) + '</span><span class="smeta-label">Days to exam</span></span>' : "") +
    "</div></div>" +
    '<div><span class="tag ' + (s.priority === "Critical" ? "tag-danger" : "tag-warn") + '">' + esc(s.priority) + " priority</span></div>" +
    "</div>" +
    '<div class="progress" style="margin-top:4px"><div class="progress-head"><span>Chapter completion</span>' +
    '<span class="mono">' + st.pct + '%</span></div><div class="bar bar-thick"><i style="width:' + st.pct + '%"></i></div></div>' +
    (s.note ? '<p class="micro" style="margin-top:14px">' + esc(s.note) + "</p>" : "") +
    '<div class="chapter-list" style="margin-top:18px">' +
    (app.state.chapters[s.id] || []).map(function (c) { return chapterRow(s, c); }).join("") +
    "</div>" +
    '<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">' +
    '<button class="btn" type="button" data-action="add-chapter" data-subject="' + s.id + '">+ Add chapter</button>' +
    "</div></article>";

  $("#subjectPanel").innerHTML = html;
}

function chapterRow(s, c) {
  const complete = chapterComplete(c);
  return '<div class="chapter' + (complete ? " is-complete" : "") + '">' +
    '<span class="chapter-name">' + esc(c.title) +
    (complete ? ' <span class="chip">complete</span>' : "") + "</span>" +
    '<span class="chapter-tools">' +
    '<button class="mini-btn" type="button" data-action="edit-chapter" data-subject="' + s.id + '" data-id="' + c.id + '" title="Rename" aria-label="Rename chapter">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L20 8l-4-4L4 16z"/></svg></button>' +
    '<button class="mini-btn danger" type="button" data-action="delete-chapter" data-subject="' + s.id + '" data-id="' + c.id + '" title="Delete" aria-label="Delete chapter">' +
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg></button>' +
    "</span>" +
    '<span class="stage-row">' + STAGES.map(function (stage) {
      const on = !!c[stage.key];
      return '<button class="stage' + (on ? " is-on" : "") + '" type="button" data-action="toggle-stage" ' +
        'data-subject="' + s.id + '" data-id="' + c.id + '" data-stage="' + stage.key + '" ' +
        'aria-pressed="' + on + '"><span class="box"></span>' + stage.label + "</button>";
    }).join("") + "</span></div>";
}

/* ---------- analytics ---------- */
function renderAnalytics() {
  const o = overallStats();
  const hours = totalFocusMinutes() / 60;
  const cons = consistency();
  const sessionCount = app.state.sessions.length;

  $("#analyticsStats").innerHTML =
    statTile(o.pct + "%", "Overall preparation", o.done + " of " + o.total + " chapters") +
    statTile(String(o.done), "Chapters completed", "all three stages") +
    statTile(String(o.pending), "Chapters pending", "still open") +
    statTile(hours.toFixed(1) + "h", "Total study hours", sessionCount + " sessions");

  $("#analyticsSubjects").innerHTML = SUBJECTS.map(function (s) {
    const st = subjectStats(s.id);
    return '<div class="bar-row"><div class="bar-top"><span>' + esc(s.name) + "</span>" +
      '<span class="mono">' + st.done + "/" + st.total + " · " + st.pct + '%</span></div>' +
      '<div class="bar' + (st.pct === 0 ? "" : "") + '"><i style="width:' + st.pct + '%"></i></div></div>';
  }).join("");

  const maxDone = Math.max(1, Math.max.apply(null, cons.days.map(function (d) { return d.total; })));
  const cols = cons.days.map(function (d) {
    const h = d.total ? Math.max(6, Math.round((d.done / maxDone) * 100)) : 0;
    const isToday = d.date === todayKey();
    return '<div class="col' + (isToday ? " is-today" : "") + '" title="' + fmtMedium(d.date) + ": " +
      d.done + " of " + d.total + ' done">' +
      '<i class="' + (d.done ? "has" : "") + '" style="height:' + h + '%"></i></div>';
  }).join("");
  const labels = cons.days.map(function (d) {
    return "<span>" + fromKey(d.date).getDate() + "</span>";
  }).join("");
  $("#consistencyChart").innerHTML = '<div class="chart">' + cols + "</div>" +
    '<div class="chart-labels">' + labels + "</div>";

  $("#consistencyMicro").textContent = cons.activeHit + " of " + cons.activeDays +
    " planned days had at least one task finished (" + cons.pct + "% consistency).";
  const st = streak();
  $("#streakRow").innerHTML =
    '<div><span class="mono">' + st.current + '</span><span class="stat-label">Current streak</span></div>' +
    '<div><span class="mono">' + st.best + '</span><span class="stat-label">Best run</span></div>';

  const stageDefs = [
    { key: "learn", label: "Learn the basics", value: o.learn },
    { key: "practice", label: "Practise questions", value: o.practice },
    { key: "revise", label: "Revise", value: o.revise }
  ];
  $("#stageBars").innerHTML = stageDefs.map(function (s) {
    const p = pct(s.value, o.total);
    return '<div class="bar-row"><div class="bar-top"><span>' + s.label + "</span>" +
      '<span class="mono">' + s.value + "/" + o.total + " · " + p + '%</span></div>' +
      '<div class="bar"><i style="width:' + p + '%"></i></div></div>';
  }).join("");

  const pending = [];
  SUBJECTS.forEach(function (s) {
    (app.state.chapters[s.id] || []).forEach(function (c) {
      if (!chapterComplete(c)) pending.push({ subject: s, chapter: c });
    });
  });
  $("#pendingGrid").innerHTML = pending.length
    ? pending.map(function (p) {
      const shortNames = { learn: "learn", practice: "practise", revise: "revise" };
      const missing = STAGES.filter(function (st) { return !p.chapter[st.key]; })
        .map(function (st) { return shortNames[st.key]; }).join(", ");
      return '<div class="pending-item"><span class="p-sub">' + esc(p.subject.code) + "</span>" +
        "<span>" + esc(p.chapter.title) + ' <span class="micro">needs ' + missing + "</span></span></div>";
    }).join("")
    : '<p class="empty-note" style="padding:0">Nothing pending. Every chapter is fully complete.</p>';
}

/* ---------- timer ---------- */
function fmtClock(sec) {
  const m = Math.floor(Math.abs(sec) / 60);
  const s = Math.abs(sec) % 60;
  return pad(m) + ":" + pad(s);
}

function renderTimer() {
  const t = app.state.timer;
  const modes = $("#timerModes");
  $$("#timerModes button").forEach(function (b) {
    b.classList.toggle("is-active", b.dataset.mode === t.mode);
  });
  if (modes) modes.dataset.running = t.running ? "1" : "0";

  $("#timerDisplay").textContent = fmtClock(t.remaining);
  $("#timerDisplay").classList.toggle("is-running", !!t.running);
  $("#timerStart").textContent = t.running ? "Pause" : "Start";
  $("#timerStatus").textContent = t.running
    ? (TIMER_MODES[t.mode].session ? "Focus session running" : "Break running")
    : (t.remaining === TIMER_MODES[t.mode].seconds ? "Ready" : "Paused");

  const subjSel = $("#timerSubject");
  subjSel.innerHTML = SUBJECTS.map(function (s) {
    return '<option value="' + s.id + '"' + (s.id === t.subject ? " selected" : "") + ">" + esc(s.name) + "</option>";
  }).join("");

  const chapters = app.state.chapters[t.subject] || [];
  const chapSel = $("#timerChapter");
  chapSel.innerHTML = '<option value="">Whole subject</option>' + chapters.map(function (c) {
    return '<option value="' + c.id + '"' + (c.id === t.chapter ? " selected" : "") + ">" + esc(c.title) + "</option>";
  }).join("");

  const focusMin = Math.round(focusToday() / 60);
  $("#focusToday").textContent = focusMin + "m";
  $("#focusBar").style.width = Math.min(100, (focusMin / 240) * 100) + "%";
  $("#focusMicro").textContent = focusMin + " of 240 minutes logged today";

  const sessions = app.state.sessions.slice().reverse().slice(0, 8);
  $("#sessionList").innerHTML = sessions.map(function (s) {
    const label = SUBJECT_BY_ID[s.subject] ? SUBJECT_BY_ID[s.subject].name : "Study";
    const chap = s.chapterTitle ? " · " + esc(s.chapterTitle) : "";
    const when = s.at ? " · " + fmtTime12(new Date(s.at), false) : "";
    return '<li class="session"><span class="s-what">' + esc(label) + chap +
      ' <span class="micro">' + fmtMedium(s.date) + when + "</span></span>" +
      '<span class="s-min">' + s.minutes + "m</span></li>";
  }).join("");
  $("#sessionEmpty").hidden = sessions.length > 0;
}

/* used by the sync layer to repaint after a change arrives from another device */
window.renderAll = renderAll;
