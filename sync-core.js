/* ============================================================
   OPERATION PASS — sync core
   Pure functions that turn the saved state into a flat set of
   stamped keys, diff two states, and merge a remote copy in.
   No network, no DOM: sync.js does the Firebase side, and this
   file is unit-tested on its own.
   ============================================================ */
(function (root) {
  "use strict";

  const CH_FIELDS = ["title", "learn", "practice", "revise"];
  const TASK_FIELDS = ["date", "subject", "text", "done", "postponed", "carried", "optional"];

  function clone(v) {
    return v === undefined ? v : JSON.parse(JSON.stringify(v));
  }

  /* ---------- state -> flat leaves ---------- */
  function flatten(state) {
    const out = {};
    const chapters = (state && state.chapters) || {};
    Object.keys(chapters).forEach(function (sid) {
      const list = Array.isArray(chapters[sid]) ? chapters[sid] : [];
      out["chorder:" + sid] = list.map(function (c) { return c.id; });
      list.forEach(function (c) {
        out["ch:" + sid + ":" + c.id + ":title"] = String(c.title == null ? "" : c.title);
        out["ch:" + sid + ":" + c.id + ":learn"] = !!c.learn;
        out["ch:" + sid + ":" + c.id + ":practice"] = !!c.practice;
        out["ch:" + sid + ":" + c.id + ":revise"] = !!c.revise;
      });
    });

    const tasks = Array.isArray(state && state.tasks) ? state.tasks : [];
    out["taskorder"] = tasks.map(function (t) { return t.id; });
    tasks.forEach(function (t) {
      out["task:" + t.id + ":date"] = String(t.date || "");
      out["task:" + t.id + ":subject"] = String(t.subject || "");
      out["task:" + t.id + ":text"] = String(t.text || "");
      out["task:" + t.id + ":done"] = !!t.done;
      out["task:" + t.id + ":postponed"] = !!t.postponed;
      out["task:" + t.id + ":carried"] = String(t.carried || "");
      out["task:" + t.id + ":optional"] = !!t.optional;
    });

    const focus = (state && state.focus) || {};
    Object.keys(focus).forEach(function (d) {
      out["focus:" + d] = Number(focus[d]) || 0;
    });

    const sessions = Array.isArray(state && state.sessions) ? state.sessions : [];
    sessions.forEach(function (s) {
      if (!s || !s.at) return;
      out["session:" + s.at] = {
        date: s.date, subject: s.subject, chapterTitle: s.chapterTitle || "",
        minutes: s.minutes, at: s.at
      };
    });
    return out;
  }

  /* ---------- flat leaves -> state ---------- */
  function itemId(key) {
    // "ch:math:math-c1:learn" -> "ch:math:math-c1"
    const parts = key.split(":");
    if (parts[0] === "ch" && parts.length >= 4) return parts[0] + ":" + parts[1] + ":" + parts[2];
    if (parts[0] === "task" && parts.length >= 3) return parts[0] + ":" + parts[1];
    return null;
  }

  function tombstones(leaves) {
    const dead = {};
    Object.keys(leaves).forEach(function (k) {
      if (k.indexOf("del:") === 0 && leaves[k]) dead[k.slice(4)] = true;
    });
    return dead;
  }

  function unflatten(leaves, previous) {
    const dead = tombstones(leaves);
    const state = {
      version: 1,
      chapters: {},
      tasks: [],
      focus: {},
      sessions: [],
      timer: (previous && previous.timer) || { mode: "focus", remaining: 50 * 60, running: false, endAt: null, subject: "math", chapter: "" }
    };

    // chapters, subject by subject, in the saved order
    const subjectOrder = [];
    Object.keys(leaves).forEach(function (k) {
      if (k.indexOf("chorder:") !== 0) return;
      const sid = k.slice(8);
      if (subjectOrder.indexOf(sid) === -1) subjectOrder.push(sid);
    });
    // keep the app's own subject order when it knows one
    const known = (previous && previous.chapters) ? Object.keys(previous.chapters) : [];
    const ordered = known.filter(function (s) { return subjectOrder.indexOf(s) !== -1; })
      .concat(subjectOrder.filter(function (s) { return known.indexOf(s) === -1; }));

    ordered.forEach(function (sid) {
      const ids = Array.isArray(leaves["chorder:" + sid]) ? leaves["chorder:" + sid] : [];
      const list = [];
      ids.forEach(function (cid) {
        const base = "ch:" + sid + ":" + cid;
        if (dead[base]) return;
        const row = { id: cid, title: "", learn: false, practice: false, revise: false };
        let any = false;
        CH_FIELDS.forEach(function (f) {
          const k = base + ":" + f;
          if (k in leaves) {
            any = true;
            if (f === "title") row.title = String(leaves[k] == null ? "" : leaves[k]);
            else row[f] = !!leaves[k];
          }
        });
        if (any || ids.indexOf(cid) !== -1) list.push(row);
      });
      state.chapters[sid] = list;
    });

    // tasks
    const taskIds = Array.isArray(leaves["taskorder"]) ? leaves["taskorder"] : [];
    taskIds.forEach(function (id) {
      const base = "task:" + id;
      if (dead[base]) return;
      const row = { id: id, date: "", subject: "math", text: "", done: false, postponed: false, carried: "", optional: false };
      let any = false;
      TASK_FIELDS.forEach(function (f) {
        const k = base + ":" + f;
        if (k in leaves) {
          any = true;
          if (f === "done" || f === "postponed" || f === "optional") row[f] = !!leaves[k];
          else row[f] = String(leaves[k] == null ? "" : leaves[k]);
        }
      });
      if (any) state.tasks.push(row);
    });

    // focus per day
    Object.keys(leaves).forEach(function (k) {
      if (k.indexOf("focus:") !== 0) return;
      state.focus[k.slice(6)] = Number(leaves[k]) || 0;
    });

    // device-local bookkeeping that must survive a merge
    if (previous && previous.planVersion) state.planVersion = previous.planVersion;
    if (previous && previous.planMigrated) state.planMigrated = true;

    // timer sessions, oldest first
    Object.keys(leaves).forEach(function (k) {
      if (k.indexOf("session:") !== 0) return;
      const s = leaves[k];
      if (!s || typeof s !== "object") return;
      state.sessions.push({
        date: s.date, subject: s.subject, chapterTitle: s.chapterTitle || "",
        minutes: Number(s.minutes) || 0, at: s.at
      });
    });
    state.sessions.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });

    return state;
  }

  /* Focus minutes can be written by both devices for the same day.
     Taking the larger of the stored total and the sum of the day's
     sessions means a merged day never undercounts, and never adds
     the same session twice. */
  function reconcileFocus(state) {
    const sums = {};
    (state.sessions || []).forEach(function (s) {
      if (!s || !s.date) return;
      sums[s.date] = (sums[s.date] || 0) + Math.round((Number(s.minutes) || 0) * 60);
    });
    Object.keys(sums).forEach(function (d) {
      state.focus[d] = Math.max(Number(state.focus[d]) || 0, sums[d]);
    });
    return state;
  }

  /* ---------- diff two flat maps ---------- */
  function diff(prev, next) {
    const set = {};
    const removed = [];
    Object.keys(next).forEach(function (k) {
      if (k in prev && JSON.stringify(prev[k]) === JSON.stringify(next[k])) return;
      set[k] = next[k];
    });
    Object.keys(prev).forEach(function (k) {
      if (!(k in next)) removed.push(k);
    });
    return { set: set, removed: removed };
  }

  /* Turn removals into tombstones: a deleted task or chapter must not
     come back from the other device. */
  function tombstonePatch(removed, now) {
    const patch = {};
    const dead = {};
    removed.forEach(function (k) {
      const id = itemId(k);
      if (id && !dead[id]) { dead[id] = true; patch["del:" + id] = true; }
    });
    return patch;
  }

  /* ---------- merge a remote stamped map into local leaves ---------- */
  /* remote: { key: { v: "<json>", t: ms } }
     returns { leaves, stamps, changed, heal } */
  function merge(localLeaves, localStamps, remote) {
    const leaves = {};
    const stamps = {};
    Object.keys(localLeaves).forEach(function (k) { leaves[k] = localLeaves[k]; });
    Object.keys(localStamps || {}).forEach(function (k) { stamps[k] = localStamps[k]; });

    let changed = false;
    const heal = {};

    Object.keys(remote || {}).forEach(function (key) {
      const entry = remote[key];
      if (!entry || typeof entry.t !== "number") return;
      let value;
      try { value = JSON.parse(entry.v); } catch (err) { return; }

      const mine = stamps[key];
      if (mine === undefined || entry.t > mine) {
        if (JSON.stringify(leaves[key]) !== JSON.stringify(value) || mine !== entry.t) changed = true;
        leaves[key] = value;
        stamps[key] = entry.t;
      } else if (entry.t < mine) {
        // remote is older than what we hold: send ours back up
        heal[key] = { v: JSON.stringify(leaves[key]), t: mine };
      }
    });

    // a tombstone wins over any field of that item that is older than it
    const dead = tombstones(leaves);
    Object.keys(dead).forEach(function (id) {
      const deadAt = stamps["del:" + id] || 0;
      Object.keys(leaves).forEach(function (k) {
        if (k.indexOf("del:") === 0) return;
        if (itemId(k) !== id) return;
        if ((stamps[k] || 0) <= deadAt) {
          delete leaves[k];
          delete stamps[k];
        }
      });
      // and keep the id out of its order list
      Object.keys(leaves).forEach(function (k) {
        if (k.indexOf("chorder:") !== 0 && k !== "taskorder") return;
        const list = leaves[k];
        if (!Array.isArray(list) || list.indexOf(id.split(":").pop()) === -1) return;
        const target = id.split(":").pop();
        leaves[k] = list.filter(function (x) { return x !== target; });
        changed = true;
      });
    });

    return { leaves: leaves, stamps: stamps, changed: changed, heal: heal };
  }

  /* every local leaf stamped at one time: used the first time a device
     links up, and as the starting clock for a fresh browser */
  function stampAll(leaves, now) {
    const out = {};
    Object.keys(leaves).forEach(function (k) { out[k] = now; });
    return out;
  }

  /* the document payload for a set of keys: { key: { v: "<json>", t: ms } } */
  function patchFrom(leaves, stamps, keys) {
    const out = {};
    (keys || Object.keys(leaves)).forEach(function (k) {
      if (!(k in leaves)) return;
      out[k] = { v: JSON.stringify(leaves[k]), t: Number(stamps[k]) || 0 };
    });
    return out;
  }

  const api = {
    flatten: flatten,
    unflatten: unflatten,
    diff: diff,
    tombstonePatch: tombstonePatch,
    merge: merge,
    reconcileFocus: reconcileFocus,
    stampAll: stampAll,
    patchFrom: patchFrom,
    tombstones: tombstones,
    itemId: itemId,
    clone: clone
  };

  root.OPSyncCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
