/* ============================================================
   OPERATION PASS — cloud sync
   Google sign-in on the Firebase project his fitness tracker
   already uses, and one Firestore document per account. The
   browser copy stays the working copy: every change is stamped,
   pushed as a patch, and merged field by field, so the phone and
   the tablet end up with the same record without losing a tick.
   ============================================================ */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, setDoc, getDoc, getDocFromServer, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAVkKFjBZBDKPmD1gB-xsXgWCnMOMLAgGg",
  authDomain: "fitness-tracker-51846.firebaseapp.com",
  projectId: "fitness-tracker-51846",
  storageBucket: "fitness-tracker-51846.firebasestorage.app",
  messagingSenderId: "457469591592",
  appId: "1:457469591592:web:2b346a16dc88a3b28d751d"
};

const STAMP_KEY = "operation-pass:sync-stamps";
const LINKED_KEY = "operation-pass:sync-linked";
const PUSH_DELAY = 900;

const core = window.OPSyncCore;
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = initializeFirestore(fbApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

let user = null;
let unsubDoc = null;
let leaves = {};
let stamps = {};
let timer = null;
let pushing = false;
let applying = false;
let status = { kind: "off", text: "Not synced", at: null };
let pendingSince = null;
let lastServerAt = null;
let lastPushAt = 0;
let watchdog = null;
let onChange = function () {};
let started = false;
let retryTimer = null;
let pendingKeys = {};

/* ---------- small helpers ---------- */
function nowMs() { return Date.now(); }

function readStamps() {
  try {
    const raw = window.localStorage.getItem(STAMP_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (err) { return null; }
}

function writeStamps() {
  try { window.localStorage.setItem(STAMP_KEY, JSON.stringify(stamps)); } catch (err) { /* private mode */ }
}

function linkedBefore() {
  try { return window.localStorage.getItem(LINKED_KEY) === "1"; } catch (err) { return false; }
}

function markLinked() {
  try { window.localStorage.setItem(LINKED_KEY, "1"); } catch (err) { /* private mode */ }
}

function stateRef() {
  return doc(db, "users", user.uid, "data", "operationPass");
}

function setStatus(kind, text) {
  status = { kind: kind, text: text, at: nowMs() };
  paint();
}

/* A write is only real once the server acknowledges it. Until then the badge
   says so, however long it takes. */
function notePending() {
  if (!pendingSince) pendingSince = nowMs();
  const offline = navigator.onLine === false;
  setStatus(offline ? "offline" : "pending", offline ? "Offline, saving here" : "Saving");
}

function confirmServer() {
  pendingSince = null;
  lastServerAt = nowMs();
  setStatus("ok", "Synced");
}

/* Ask the server itself whether it has the write we just sent. Every push
   stamps the document with the moment it was made, so a server copy that is
   at least that new proves the write landed. */
async function confirmWithServer(sentAt) {
  if (!user || !sentAt) return false;
  try {
    const snap = await getDocFromServer(stateRef());
    const data = snap.exists() ? snap.data() : null;
    if (data && Number(data.updated) >= sentAt) { confirmServer(); return true; }
  } catch (err) { /* offline or unreachable: stay honest and keep waiting */ }
  return false;
}

function pendingSeconds() {
  return pendingSince ? Math.round((nowMs() - pendingSince) / 1000) : 0;
}

function statusLine() {
  if (!user) return "Local only";
  if (status.kind === "pending" || status.kind === "offline") {
    if (status.kind === "offline") return "Offline, saving here";
    const secs = pendingSeconds();
    if (secs >= 120) return "Not reaching the server, " + Math.round(secs / 60) + " min";
    if (secs >= 20) return "Not reaching the server, " + secs + "s";
    return "Saving";
  }
  if (status.kind === "ok") return "Synced " + whenText(lastServerAt || status.at);
  return status.text;
}

/* ---------- the page hooks ---------- */
function snapshotLocal() {
  leaves = core.flatten(window.app.state);
}

/* write merged state back into the app without triggering a push */
function applyToApp() {
  const next = core.reconcileFocus(core.unflatten(leaves, window.app.state));
  applying = true;
  try {
    window.app.state = next;
    if (typeof window.saveState === "function") window.saveState();
    snapshotLocal();
  } finally {
    applying = false;
  }
  onChange();
}

/* ---------- push ---------- */
function patchFor(keys) {
  /* a key this device holds but has never stamped (a plan migration, a task
     added before linking) gets stamped now, so the other device takes it */
  const at = nowMs();
  keys.forEach(function (k) { if (!stamps[k]) stamps[k] = at; });
  writeStamps();
  return core.patchFrom(leaves, stamps, keys);
}

function queueRetry() {
  if (retryTimer || !user) return;
  retryTimer = setTimeout(function () {
    retryTimer = null;
    if (!user) return;
    const keys = Object.keys(pendingKeys);
    pendingKeys = {};
    if (keys.length) push(keys);
  }, 6000);
}

async function push(keys) {
  if (!user || !keys.length) return;
  const patch = patchFor(keys);
  if (!Object.keys(patch).length) return;
  pushing = true;
  try {
    const sentAt = nowMs();
    await setDoc(stateRef(), { v: 1, s: patch, updated: sentAt }, { merge: true });
    /* the SDK resolves once the write is in the local queue, not when the
       server has it: confirm against the server before saying Synced */
    lastPushAt = sentAt;
    notePending();
    confirmWithServer(sentAt);
  } catch (err) {
    keys.forEach(function (k) { pendingKeys[k] = true; });
    setStatus(navigator.onLine === false ? "offline" : "error", navigator.onLine === false ? "Offline, saving here" : "Sync error");
    console.error("sync push failed", err);
    queueRetry();
  } finally {
    pushing = false;
  }
}

/* called by saveState() for every change made in this browser */
function localChanged() {
  if (applying || !started) return;
  if (!user) { snapshotLocal(); return; }
  /* saved here already; the badge says so until the server confirms */
  notePending();
  clearTimeout(timer);
  timer = setTimeout(function () {
    timer = null;
    if (applying || !user) return;
    const next = core.flatten(window.app.state);
    const d = core.diff(leaves, next);
    const dead = core.tombstonePatch(d.removed, nowMs());
    const changed = Object.keys(d.set).concat(Object.keys(dead));
    if (!changed.length) { snapshotLocal(); return; }
    const at = nowMs();
    changed.forEach(function (k) {
      leaves[k] = k in dead ? dead[k] : d.set[k];
      stamps[k] = at;
    });
    d.removed.forEach(function (k) { delete leaves[k]; delete stamps[k]; });
    writeStamps();
    push(changed);
  }, PUSH_DELAY);
}

/* ---------- pull ---------- */
function docPayload(data) {
  return (data && data.s && typeof data.s === "object") ? data.s : {};
}

function mergeRemote(payload, firstLink) {
  if (!payload || !Object.keys(payload).length) return { changed: false, heal: [] };

  if (firstLink) {
    /* This browser has never synced. Keep every tick from both sides:
       a stage or task that is ticked here stays ticked, sessions and
       days of focus are combined, and the cloud copy wins for text. */
    const out = {};
    const st = {};
    const at = nowMs();
    Object.keys(payload).forEach(function (k) {
      try { out[k] = JSON.parse(payload[k].v); } catch (err) { /* skip */ }
      st[k] = Number(payload[k].t) || at;
    });
    Object.keys(leaves).forEach(function (k) {
      const mine = leaves[k];
      if (!(k in out)) { out[k] = mine; st[k] = at; return; }
      const theirs = out[k];
      if (typeof mine === "boolean" || typeof theirs === "boolean") {
        if (mine === true && theirs !== true) { out[k] = true; st[k] = at; }
      } else if (typeof mine === "number" && typeof theirs === "number") {
        if (mine > theirs) { out[k] = mine; st[k] = at; }
      } else if (Array.isArray(mine) && Array.isArray(theirs)) {
        const merged = theirs.slice();
        mine.forEach(function (id) { if (merged.indexOf(id) === -1) merged.push(id); });
        if (JSON.stringify(merged) !== JSON.stringify(theirs)) { out[k] = merged; st[k] = at; }
      }
    });
    leaves = out;
    stamps = st;
    writeStamps();
    const extra = Object.keys(leaves).filter(function (k) { return !(k in payload); });
    return { changed: true, heal: [], pushAll: Object.keys(leaves) };
  }

  const m = core.merge(leaves, stamps, payload);
  leaves = m.leaves;
  stamps = m.stamps;
  writeStamps();
  return { changed: m.changed, heal: Object.keys(m.heal || {}) };
}

async function attach() {
  detach();
  const migrating = !!(window.app.state && window.app.state.planMigrated);
  setStatus("syncing", "Connecting");
  snapshotLocal();
  if (!readStamps()) {
    stamps = core.stampAll(leaves, nowMs());
    writeStamps();
  }
  const firstLink = !linkedBefore();

  if (firstLink) {
    try {
      const snap = await getDoc(stateRef());
      const payload = docPayload(snap.exists() ? snap.data() : null);
      const res = mergeRemote(payload, true);
      applyToApp();
      markLinked();
      await push(Object.keys(leaves));
      notePending();
    } catch (err) {
      setStatus(navigator.onLine === false ? "offline" : "error", navigator.onLine === false ? "Offline, saving here" : "Could not reach the cloud");
      console.error("sync first link failed", err);
    }
  } else {
    markLinked();
  }

  unsubDoc = onSnapshot(stateRef(), function (snap) {
    const stillLocal = !!(snap.metadata && snap.metadata.hasPendingWrites);
    if (stillLocal) notePending();
    else confirmServer();
    if (pushing) return;
    const payload = docPayload(snap.exists() ? snap.data() : null);
    const res = mergeRemote(payload, false);
    if (res.changed) applyToApp();
    if (res.heal && res.heal.length) push(res.heal);
  }, function (err) {
    console.error("sync listener failed", err);
    setStatus(navigator.onLine === false ? "offline" : "error", navigator.onLine === false ? "Offline, saving here" : "Sync error");
  });

  /* A plan migration replaced the whole task list on this device. Push it as
     the current truth once, so the cloud copy and the other device follow. */
  await reconcilePush(migrating);
  if (migrating && user) {
    applying = true;
    try {
      window.app.state.planMigrated = false;
      if (typeof window.saveState === "function") window.saveState();
    } finally { applying = false; }
  }
}

/* After a merge, anything this device holds that the cloud does not is
   pushed up, and anything the cloud still has that this device no longer
   has is tombstoned. This is what carries a locally migrated plan across. */
async function reconcilePush(force) {
  if (!user) return;
  try {
    const snap = await getDoc(stateRef());
    const payload = docPayload(snap.exists() ? snap.data() : null);
    /* a migrating device is the authority on its own plan: do not let the
       cloud's older copy merge back in */
    if (!force) {
      const res = mergeRemote(payload, false);
      if (res.changed) applyToApp();
    }
    /* If the two sides hold different sets of task ids, this device's plan was
       replaced locally (a migration). Local wins, and the old ids are tombstoned. */
    if (!force) {
      const localIds = {}, remoteIds = {};
      Object.keys(leaves).forEach(function (k) { const id = core.itemId(k); if (id && id.indexOf("task:") === 0) localIds[id] = true; });
      Object.keys(payload).forEach(function (k) { const id = core.itemId(k); if (id && id.indexOf("task:") === 0) remoteIds[id] = true; });
      const localOnly = Object.keys(localIds).filter(function (id) { return !remoteIds[id]; }).length;
      const remoteOnly = Object.keys(remoteIds).filter(function (id) { return !localIds[id]; }).length;
      if (localOnly > 2 && remoteOnly > 2) force = true;
    }

    const at = nowMs();
    const keys = [];
    /* stamps for keys this device no longer holds would block a clean merge */
    Object.keys(stamps).forEach(function (k) {
      if (k.indexOf("del:") === 0) return;
      if (!(k in leaves)) delete stamps[k];
    });
    Object.keys(leaves).forEach(function (k) {
      const remote = payload[k];
      if (!force && remote && remote.v === JSON.stringify(leaves[k])) return;
      stamps[k] = at;
      keys.push(k);
    });
    Object.keys(payload).forEach(function (k) {
      if (k in leaves || k.indexOf("del:") === 0) return;
      const id = core.itemId(k);
      if (!id) return;
      const tomb = "del:" + id;
      if (tomb in leaves) return;
      leaves[tomb] = true;
      stamps[tomb] = at;
      keys.push(tomb);
    });
    if (keys.length) {
      writeStamps();
      await push(keys);
    }
  } catch (err) {
    console.error("sync reconcile failed", err);
  }
}

function detach() {
  if (unsubDoc) { try { unsubDoc(); } catch (err) { /* gone */ } unsubDoc = null; }
}

/* ---------- sign in / out ---------- */
async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    setStatus("syncing", "Opening Google");
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err && (err.code === "auth/popup-blocked" || err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request")) {
      if (err.code === "auth/popup-blocked") { await signInWithRedirect(auth, provider); return; }
      setStatus("off", "Sign-in cancelled");
      return;
    }
    if (err && err.code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, provider);
      return;
    }
    console.error("sign-in failed", err);
    setStatus("error", "Sign-in failed");
  }
}

async function signOutNow() {
  detach();
  try { await signOut(auth); } catch (err) { console.error(err); }
  user = null;
  setStatus("off", "Signed out");
  paint();
}

/* ---------- settings row ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

function whenText(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function settingsHtml() {
  if (user) {
    const line = statusLine();
    return '<div class="setting-row"><div class="s-copy"><strong>Synced across your devices</strong>' +
      "<span>" + esc(user.email || "Signed in") + " · " + esc(line) + "</span></div>" +
      '<button class="btn" type="button" data-action="sync-now">Sync now</button></div>' +
      '<div class="setting-row"><div class="s-copy"><strong>Stop syncing this device</strong>' +
      "<span>Your progress stays on this device. The other device keeps the cloud copy.</span></div>" +
      '<button class="btn btn-danger" type="button" data-action="sync-signout">Sign out</button></div>';
  }
  return '<div class="setting-row"><div class="s-copy"><strong>Sync your phone and tablet</strong>' +
    "<span>Sign in with Google on both, and they share one record. Free, no password to make up, and it keeps working offline.</span></div>" +
    '<button class="btn btn-primary" type="button" data-action="sync-signin">Sign in with Google</button></div>';
}

function paint() {
  const slot = document.getElementById("syncSlot");
  if (slot) slot.innerHTML = settingsHtml();
  const badge = document.getElementById("syncBadge");
  if (badge) {
    const on = !!user;
    badge.textContent = on ? statusLine() : "Local only";
    badge.dataset.state = on ? status.kind : "off";
    badge.hidden = false;
  }
}

async function syncNow() {
  if (!user) { signIn(); return; }
  setStatus("syncing", "Syncing");
  try {
    const snap = await getDoc(stateRef());
    const res = mergeRemote(docPayload(snap.exists() ? snap.data() : null), false);
    if (res.changed) applyToApp();
    await push(Object.keys(leaves));
    notePending();
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine === false ? "offline" : "error", navigator.onLine === false ? "Offline, saving here" : "Sync error");
  }
}

/* ---------- boot ---------- */
function init(opts) {
  if (started) return;
  started = true;
  onChange = (opts && opts.onChange) || function () { if (window.renderAll) window.renderAll(); };
  snapshotLocal();
  const stored = readStamps();
  stamps = stored || core.stampAll(leaves, nowMs());
  /* stamps for keys this device no longer holds would block a clean merge */
  Object.keys(stamps).forEach(function (k) {
    if (k.indexOf("del:") !== 0 && !(k in leaves)) delete stamps[k];
  });
  writeStamps();

  onAuthStateChanged(auth, function (u) {
    user = u;
    if (u) { attach(); } else { detach(); setStatus("off", "Not synced"); }
    paint();
  });

  getRedirectResult(auth).catch(function () { /* no redirect pending */ });

  window.addEventListener("online", function () { if (user) syncNow(); });
  /* a tab left open all day can stop pushing; re-check when it comes forward */
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && user) syncNow();
  });
  window.addEventListener("offline", function () { if (user) notePending(); });
  watchdog = setInterval(function () {
    if (!user || (status.kind !== "pending" && status.kind !== "offline")) return;
    paint();
    if (navigator.onLine !== false) confirmWithServer(lastPushAt);
  }, 5000);

  paint();
}

window.OPSync = {
  init: init,
  localChanged: localChanged,
  signIn: signIn,
  signOut: signOutNow,
  syncNow: syncNow,
  settingsHtml: settingsHtml,
  paint: paint,
  info: function () { return { signedIn: !!user, email: user && user.email, status: status }; },
  debugToken: async function () { return user ? await user.getIdToken() : null; }
};
