/* HEC reception display: restarts the TV made, and what the display was doing at the time.
 *
 * ES5 ONLY (Chromium 38 on the reception TV). Pure: the storage and the clock
 * are passed in, so `scripts/pgtest/reception-restarts.test.mjs` runs it in Node.
 *
 * 10 Dec 2026: the TV restarted the display three times in 30 s as the 21:00
 * pick-up began, and nothing said what it was showing then. app.js notes its
 * state every few seconds (note); a page that starts soon after the last note,
 * with no planned reload noted, was restarted by the TV (out of memory, a
 * crash, an install), and start() keeps that last note as a restart. The
 * newest KEEP ride on every "now" report (Admin > Reception > Screen).
 */
(function (root) {
  "use strict";

  var LAST_KEY = "hec-last-v1", RESTARTS_KEY = "hec-restarts-v1";
  // A note older than this is a TV that was switched off, not a restart.
  var GAP_MS = 3 * 60 * 1000, KEEP = 5;

  function read(storage, key) {
    try { return JSON.parse(storage.getItem(key) || "null"); } catch (e) { return null; }
  }
  function write(storage, key, value) {
    try { storage.setItem(key, JSON.stringify(value)); } catch (e) { /* full or blocked: the display carries on */ }
  }

  /**
   * Once, as the page starts: { list, fresh }. list: the restarts kept so far, newest first, with the last note added
   * when the TV restarted this page; fresh: it did (music.js then waits a minute before decoding its first song).
   */
  function start(storage, nowMs, build) {
    var kept = read(storage, RESTARTS_KEY), last = read(storage, LAST_KEY), list = [], i, gap, at, fresh = false;
    if (kept && kept.length) for (i = 0; i < kept.length && list.length < KEEP; i++) if (kept[i] && kept[i].at) list.push(kept[i]);
    gap = last && typeof last.at === "number" ? nowMs - last.at : -1;
    if (last && !last.planned && gap >= 0 && gap < GAP_MS) {
      at = new Date(last.at).toISOString();
      // the same note seen twice (a page that could not write its own): one restart, kept once
      if (!list.length || list[0].at !== at) {
        list.unshift({
          at: at, up: last.up, t: last.t, kind: last.kind, music: last.music,
          video: last.video, clip: last.clip, heap: last.heap,
          // the page that starts has another build: the helper installed an update
          nb: !!(last.build && build && last.build !== build)
        });
        list = list.slice(0, KEEP);
        write(storage, RESTARTS_KEY, list);
      }
      fresh = true;
    }
    return { list: list, fresh: fresh };
  }

  /** The page's state now. planned: a reload the page asked for itself, never counted as a restart. */
  function note(storage, nowMs, s) {
    write(storage, LAST_KEY, {
      at: nowMs, up: s.up, t: s.t || "", kind: s.kind || "", music: s.music || "", video: s.video || "",
      clip: s.clip || "", heap: s.heap == null ? null : s.heap, build: s.build || "", planned: !!s.planned
    });
  }

  root.HEC_RESTARTS = { start: start, note: note, GAP_MS: GAP_MS, KEEP: KEEP, LAST_KEY: LAST_KEY, RESTARTS_KEY: RESTARTS_KEY };
})(typeof window !== "undefined" ? window : this);
