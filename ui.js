/* ============================================================
   OPERATION PASS — interactions, modals, timer engine
   ============================================================ */

let timerHandle = null;
let toastHandle = null;
let modalConfirm = null;
let lastDay = null;

/* ---------- toast ---------- */
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("is-on");
  if (toastHandle) clearTimeout(toastHandle);
  toastHandle = setTimeout(function () { el.classList.remove("is-on"); }, 2600);
}

/* ---------- navigation ---------- */
function setView(view) {
  app.view = view;
  $$(".rail-item").forEach(function (b) {
    const on = b.dataset.view === view;
    b.classList.toggle("is-active", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $$(".view").forEach(function (s) {
    s.classList.toggle("is-active", s.id === "view-" + view);
  });
  try { window.scrollTo(0, 0); } catch (err) { /* jsdom has no scroll */ }
}

/* ---------- modals ---------- */
function openModal(title, bodyHtml, footHtml) {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = bodyHtml;
  $("#modalFoot").innerHTML = footHtml || "";
  $("#modalRoot").hidden = false;
  const first = $("#modalBody input, #modalBody select, #modalFoot button");
  if (first) first.focus();
}

function closeModal() {
  $("#modalRoot").hidden = true;
  $("#modalBody").innerHTML = "";
  $("#modalFoot").innerHTML = "";
  modalConfirm = null;
}

function confirmModal(title, message, confirmLabel, onConfirm) {
  modalConfirm = onConfirm;
  openModal(
    title,
    "<p>" + esc(message) + "</p>",
    '<button class="btn" type="button" data-action="close-modal">Cancel</button>' +
    '<button class="btn btn-danger" type="button" data-action="modal-confirm">' + esc(confirmLabel) + "</button>"
  );
}

function subjectOptions(selected) {
  return SUBJECTS.map(function (s) {
    return '<option value="' + s.id + '"' + (s.id === selected ? " selected" : "") + ">" + esc(s.name) + "</option>";
  }).join("");
}

function openTaskModal(task, presetDate) {
  const isEdit = !!task;
  const t = task || {
    date: presetDate || todayKey(),
    subject: app.subjectTab || "math",
    text: ""
  };
  openModal(
    isEdit ? "Edit task" : "Add a study task",
    '<label class="field">Task<input type="text" id="taskText" maxlength="140" value="' + esc(t.text) +
    '" placeholder="e.g. Matrices: inverse practice"></label>' +
    '<label class="field">Subject<select id="taskSubject">' + subjectOptions(t.subject) + "</select></label>" +
    '<label class="field">Date<input type="date" id="taskDate" value="' + t.date + '"></label>',
    '<button class="btn" type="button" data-action="close-modal">Cancel</button>' +
    '<button class="btn btn-primary" type="button" data-action="save-task" data-id="' + (isEdit ? t.id : "") + '">' +
    (isEdit ? "Save changes" : "Add task") + "</button>"
  );
}

function openChapterModal(subjectId, chapter) {
  const isEdit = !!chapter;
  openModal(
    isEdit ? "Rename chapter" : "Add a chapter",
    '<label class="field">Chapter or topic<input type="text" id="chapterTitle" maxlength="120" value="' +
    esc(isEdit ? chapter.title : "") + '" placeholder="e.g. Three Dimensional Geometry"></label>' +
    '<p class="micro">New chapters start with all three stages unchecked.</p>',
    '<button class="btn" type="button" data-action="close-modal">Cancel</button>' +
    '<button class="btn btn-primary" type="button" data-action="save-chapter" data-subject="' + subjectId +
    '" data-id="' + (isEdit ? chapter.id : "") + '">' + (isEdit ? "Save" : "Add chapter") + "</button>"
  );
}

function openSettings() {
  const o = overallStats();
  openModal(
    "Settings",
    '<div class="setting-row"><div class="s-copy"><strong>Progress stored on this device</strong>' +
    "<span>" + o.done + " of " + o.total + " chapters, " + app.state.tasks.length +
    " tasks, " + app.state.sessions.length + " timer sessions" +
    (app.storageOk ? "" : " · browser storage is blocked, so nothing will survive a reload") +
    "</span></div></div>" +
    '<div id="syncSlot">' + (window.OPSync ? window.OPSync.settingsHtml() : "") + "</div>" +
    '<div class="setting-row"><div class="s-copy"><strong>Export progress</strong>' +
    "<span>Download a JSON backup of everything you have ticked.</span></div>" +
    '<button class="btn" type="button" data-action="export-data">Export</button></div>' +
    '<div class="setting-row"><div class="s-copy"><strong>Reset progress</strong>' +
    "<span>Clears every tick, custom task and timer session. The plan stays.</span></div>" +
    '<button class="btn btn-danger" type="button" data-action="reset-progress">Reset</button></div>' +
    '<div class="setting-row"><div class="s-copy"><strong>T-minus wall display</strong>' +
    "<span>An always-on page for a tablet: countdown, clock, overall stats and today's routine.</span></div>" +
    '<a class="btn" href="tminus.html" target="_blank" rel="noopener">Open</a></div>' +
    '<div class="setting-row"><div class="s-copy"><strong>Session</strong><span>2026–27 · every paper 35 marks, 1 hr 30 min, 10:00 AM – 12:00 Noon</span></div></div>',
    '<button class="btn btn-primary" type="button" data-action="close-modal">Done</button>'
  );
  if (window.OPSync) window.OPSync.paint();
}

function exportData() {
  const blob = new Blob([JSON.stringify(app.state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "operation-pass-" + todayKey() + ".json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  toast("Backup downloaded.");
}

/* ---------- timer engine ---------- */
function stopTick() {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
}

function scheduleTick() {
  stopTick();
  timerHandle = setInterval(tickTimer, 250);
}

function tickTimer() {
  const t = app.state.timer;
  if (!t.running) { stopTick(); return; }
  const left = Math.max(0, Math.round((t.endAt - Date.now()) / 1000));
  t.remaining = left;
  const disp = $("#timerDisplay");
  if (disp) disp.textContent = fmtClock(left);
  if (left <= 0) completeTimer();
}

function startTimer() {
  const t = app.state.timer;
  if (t.running) { pauseTimer(); return; }
  if (t.remaining <= 0) t.remaining = TIMER_MODES[t.mode].seconds;
  t.running = true;
  t.endAt = Date.now() + t.remaining * 1000;
  saveState();
  renderTimer();
  scheduleTick();
  toast(TIMER_MODES[t.mode].session ? "Focus block started." : "Break started.");
}

function pauseTimer() {
  const t = app.state.timer;
  if (!t.running) return;
  t.remaining = Math.max(0, Math.round((t.endAt - Date.now()) / 1000));
  t.running = false;
  t.endAt = null;
  saveState();
  renderTimer();
  stopTick();
}

function resetTimer() {
  const t = app.state.timer;
  t.running = false;
  t.endAt = null;
  t.remaining = TIMER_MODES[t.mode].seconds;
  saveState();
  renderTimer();
  stopTick();
}

function setMode(mode) {
  if (!TIMER_MODES[mode]) return;
  const t = app.state.timer;
  t.mode = mode;
  t.running = false;
  t.endAt = null;
  t.remaining = TIMER_MODES[mode].seconds;
  saveState();
  renderTimer();
  stopTick();
}

function completeTimer() {
  const t = app.state.timer;
  const mode = TIMER_MODES[t.mode];
  stopTick();
  t.running = false;
  t.endAt = null;
  t.remaining = mode.seconds;

  if (mode.session) {
    const day = todayKey();
    const chapter = (app.state.chapters[t.subject] || []).filter(function (c) { return c.id === t.chapter; })[0];
    app.state.focus[day] = (app.state.focus[day] || 0) + mode.seconds;
    app.state.sessions.push({
      date: day,
      subject: t.subject,
      chapterTitle: chapter ? chapter.title : "",
      minutes: Math.round(mode.seconds / 60),
      at: new Date().toISOString()
    });
    toast(Math.round(mode.seconds / 60) + " minutes logged. Take ten.");
  } else {
    toast("Break over. Back to the desk.");
  }
  saveState();
  renderAll();
}

/* Resume a session that was running when the page was closed. */
function resumeTimer() {
  const t = app.state.timer;
  if (!t.running || !t.endAt) return;
  const left = Math.round((t.endAt - Date.now()) / 1000);
  if (left <= 0) {
    t.remaining = 0;
    completeTimer();
  } else {
    t.remaining = left;
    scheduleTick();
  }
}

/* ---------- actions ---------- */
function onClick(e) {
  const viewBtn = e.target.closest("[data-view]");
  if (viewBtn) { setView(viewBtn.dataset.view); return; }

  const filterBtn = e.target.closest("[data-filter]");
  if (filterBtn) {
    app.planFilter = filterBtn.dataset.filter;
    $$("#planFilter button").forEach(function (b) {
      b.classList.toggle("is-active", b === filterBtn);
    });
    renderPlan();
    return;
  }

  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  if (action === "close-modal") { closeModal(); return; }
  if (action === "modal-confirm") {
    const fn = modalConfirm;
    closeModal();
    if (fn) fn();
    return;
  }
  if (action === "settings") { openSettings(); return; }
  if (action === "sync-signin") { if (window.OPSync) window.OPSync.signIn(); return; }
  if (action === "sync-signout") { if (window.OPSync) window.OPSync.signOut(); return; }
  if (action === "sync-now") { if (window.OPSync) window.OPSync.syncNow(); return; }
  if (action === "export-data") { exportData(); return; }
  if (action === "reset-progress") {
    confirmModal("Reset all progress?", "Every tick, custom task and timer session is deleted. The 16–29 December plan is restored unchecked. This cannot be undone.", "Reset everything", function () {
      resetState();
      renderAll();
      toast("Progress reset. Clean slate.");
    });
    return;
  }

  if (action === "toggle-task") {
    const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
    if (task) {
      task.done = !task.done;
      saveState();
      renderAll();
    }
    return;
  }
  if (action === "postpone-task") {
    const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
    if (task) {
      task.date = addDays(task.date, 1);
      task.postponed = true;
      saveState();
      renderAll();
      toast("Moved to " + fmtMedium(task.date) + ".");
    }
    return;
  }
  if (action === "edit-task") {
    const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
    if (task) openTaskModal(task);
    return;
  }
  if (action === "delete-task") {
    const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
    if (!task) return;
    confirmModal("Delete this task?", '"' + task.text + '" is removed from ' + fmtMedium(task.date) + ".", "Delete task", function () {
      app.state.tasks = app.state.tasks.filter(function (t) { return t.id !== id; });
      saveState();
      renderAll();
      toast("Task deleted.");
    });
    return;
  }
  if (action === "save-task") {
    const text = ($("#taskText").value || "").trim();
    const subject = $("#taskSubject").value;
    const date = $("#taskDate").value || todayKey();
    if (!text) { toast("Give the task a name first."); $("#taskText").focus(); return; }
    if (id) {
      const task = app.state.tasks.filter(function (t) { return t.id === id; })[0];
      if (task) { task.text = text; task.subject = subject; task.date = date; }
    } else {
      app.state.tasks.push({ id: uid("t"), date: date, subject: subject, text: text, done: false, postponed: false });
    }
    saveState();
    closeModal();
    renderAll();
    toast(id ? "Task updated." : "Task added to " + fmtMedium(date) + ".");
    return;
  }
  if (action === "add-task") { openTaskModal(null, el.dataset.date); return; }
  if (action === "jump-day") {
    const target = document.getElementById("day-" + el.dataset.date);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (action === "subject-tab") {
    app.subjectTab = el.dataset.subject;
    renderSubjects();
    return;
  }
  if (action === "toggle-stage") {
    const list = app.state.chapters[el.dataset.subject] || [];
    const ch = list.filter(function (c) { return c.id === id; })[0];
    if (ch) {
      ch[el.dataset.stage] = !ch[el.dataset.stage];
      saveState();
      renderAll();
    }
    return;
  }
  if (action === "add-chapter") { openChapterModal(el.dataset.subject, null); return; }
  if (action === "edit-chapter") {
    const list = app.state.chapters[el.dataset.subject] || [];
    const ch = list.filter(function (c) { return c.id === id; })[0];
    if (ch) openChapterModal(el.dataset.subject, ch);
    return;
  }
  if (action === "delete-chapter") {
    const subject = el.dataset.subject;
    const list = app.state.chapters[subject] || [];
    const ch = list.filter(function (c) { return c.id === id; })[0];
    if (!ch) return;
    confirmModal("Delete chapter?", '"' + ch.title + '" and its three stage ticks are removed.', "Delete chapter", function () {
      app.state.chapters[subject] = list.filter(function (c) { return c.id !== id; });
      saveState();
      renderAll();
      toast("Chapter deleted.");
    });
    return;
  }
  if (action === "save-chapter") {
    const subject = el.dataset.subject;
    const title = ($("#chapterTitle").value || "").trim();
    if (!title) { toast("Give the chapter a name first."); $("#chapterTitle").focus(); return; }
    if (!app.state.chapters[subject]) app.state.chapters[subject] = [];
    if (id) {
      const ch = app.state.chapters[subject].filter(function (c) { return c.id === id; })[0];
      if (ch) ch.title = title;
    } else {
      app.state.chapters[subject].push({
        id: uid(subject + "-c"), title: title, learn: false, practice: false, revise: false
      });
    }
    saveState();
    closeModal();
    renderAll();
    toast(id ? "Chapter renamed." : "Chapter added.");
    return;
  }

  if (action === "timer-mode") { setMode(el.dataset.mode); return; }
}

function onChange(e) {
  const t = app.state.timer;
  if (e.target.id === "timerSubject") {
    t.subject = e.target.value;
    t.chapter = "";
    saveState();
    renderTimer();
  }
  if (e.target.id === "timerChapter") {
    t.chapter = e.target.value;
    saveState();
  }
}

function onKeydown(e) {
  if (e.key === "Escape" && !$("#modalRoot").hidden) closeModal();
}

/* ---------- boot ---------- */
function init() {
  app.state = loadState();
  /* a reworked plan that replaced the saved one is written back at once, so a
     reload before the first tick still shows the new week */
  if (app.state.planMigrated) saveState();
  lastDay = todayKey();
  renderAll();
  resumeTimer();
  if (!app.storageOk) toast("Browser storage is blocked, so progress will not persist.");

  /* a tick made on the T-minus page in another tab shows up here too */
  window.addEventListener("storage", function (e) {
    if (e.key !== STORE_KEY) return;
    app.state = loadState();
    renderAll();
  });

  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);
  document.addEventListener("keydown", onKeydown);

  $("#settingsBtn").addEventListener("click", openSettings);
  $("#timerStart").addEventListener("click", startTimer);
  $("#timerReset").addEventListener("click", resetTimer);
  $("#timerModes").addEventListener("click", function (e) {
    const b = e.target.closest("[data-mode]");
    if (b) setMode(b.dataset.mode);
  });

  if (window.OPSync) window.OPSync.init({ onChange: function () { renderAll(); } });

  setInterval(function () {
    tickClock();
    const day = todayKey();
    if (day !== lastDay) {
      lastDay = day;
      renderAll();
    }
  }, 1000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
