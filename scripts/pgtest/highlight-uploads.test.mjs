// Class highlights: clips upload in the background (src/lib/highlightUploads).
//
// What the teacher asked for (1 Dec 2026): record several clips on an iPhone and have them upload in the
// background, even after moving to another page, while the next one is recorded. This runs the REAL queue
// (queue.ts) with stand-ins for the video work, the file store, the database, the clock and the device
// store, and holds it to:
//   - adding a clip never waits: five clips are accepted at once, shrunk one at a time, uploaded two at a time;
//   - it does not need a page: with nobody subscribed every clip still gets all the way up;
//   - the row (what an admin approves) is made only when the clip is up AND the teacher sent it with the
//     consent box ticked, once, with the details as they were then; a send whose answer was lost is not doubled;
//   - a dropped connection is tried again by itself, a refusal is not, and "Try again" works either way;
//   - a clip survives a reload (a new queue on the same device store) and a clip of another person is not theirs;
//   - taking out a clip that is already up deletes its file (a teacher may delete only a file a pending row names);
//   - an upload that hangs (a phone put away) is given up on and tried again;
//   - while a take is being filmed a real shrink waits (the take would stutter); uploads and camera clips do not;
//   - the words: which sentence each state gets, and that the copy file has every sentence in both languages;
//   - the toast on other pages: the Boot is mounted inside AfterSignIn beside RecorderBoot, and nothing is toasted on
//     /teacher/highlights itself (a stopped clip stays until it is opened, the others go away).
import { readFileSync, readdirSync } from "node:fs";
import { makeHighlightQueue, KEEP_ORIGINAL_BELOW, ERR_LOST, ERR_TOO_BIG, ERR_STALLED, RETRY_DELAYS_MS } from "../../src/lib/highlightUploads/queue.ts";
import { memoryClipStore } from "../../src/lib/highlightUploads/store.ts";
import { describeClip, summarize, summaryLine, sentLine, sendBlocker, canSendNow, failReason, summaryToast, summaryKey, sentToast, HIGHLIGHTS_PATH, SUMMARY_TOAST_MS } from "../../src/lib/highlightUploads/words.ts";
import { classHighlightsCopy, hlEn, hlVi } from "../../src/lib/copy/classHighlights.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`);
};
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const CLASS_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const KID = "kkkkkkkk-kkkk-kkkk-kkkk-kkkkkkkkkkkk";
const clip = (bytes = 5_000_000, type = "video/quicktime") => ({ size: bytes, type });

/** A queue with every outside call held until the test lets it through, a clock the test moves, and a device store. */
function rig(opts = {}) {
  let clock = 1_000_000, tid = 0, n = 0;
  const timers = [];
  const store = opts.store ?? memoryClipStore();
  const pend = { prepare: [], upload: [], insert: [], removeFile: [], deleteRow: [] };
  const log = { insert: [], upload: [], removeFile: [], deleteRow: [], order: [] };
  const live = { upload: 0, maxUpload: 0, prepare: 0, maxPrepare: 0 };
  const defer = (list, args) => new Promise((resolve, reject) => list.push({ args, resolve, reject }));
  const q = makeHighlightQueue({
    store,
    prepare: (blob, name, onProgress) => {
      log.order.push("prepare:" + name);
      live.prepare++; live.maxPrepare = Math.max(live.maxPrepare, live.prepare);
      return defer(pend.prepare, { blob, name, onProgress }).finally(() => { live.prepare--; });
    },
    upload: (path, blob, type) => {
      log.upload.push(path); log.order.push("upload:" + path);
      live.upload++; live.maxUpload = Math.max(live.maxUpload, live.upload);
      return defer(pend.upload, { path, blob, type }).finally(() => { live.upload--; });
    },
    removeFile: (path) => { log.removeFile.push(path); log.order.push("removeFile"); return defer(pend.removeFile, { path }); },
    insertRow: (row) => { log.insert.push(row); log.order.push("insert"); return defer(pend.insert, { row }); },
    deleteRow: (id) => { log.deleteRow.push(id); log.order.push("deleteRow"); return defer(pend.deleteRow, { id }); },
    tryLock: opts.tryLock,
    now: () => clock,
    uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
    setTimer: (fn, ms) => { const t = { fn, at: clock + ms, id: ++tid }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    uploadTimeoutMs: () => 60_000,
    ...(opts.deps ?? {}),
  });
  const advance = async (ms) => {
    const end = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift(); clock = Math.max(clock, t.at); t.fn(); await settle();
    }
    clock = end; await settle();
  };
  /** Let the oldest waiting call of `kind` finish. */
  const done = async (kind, value) => { const p = pend[kind].shift(); p.resolve(value); await settle(); return p.args; };
  const fail_ = async (kind, message, extra = {}) => { const p = pend[kind].shift(); p.reject(Object.assign(new Error(message), extra)); await settle(); };
  const prepared = () => ({ blob: clip(2_000_000, "video/mp4"), ext: "mp4", note: { key: "note.shrunk", vars: { w: 1920, h: 1080, from: "210", to: "18" } } });
  return { q, store, pend, log, live, advance, done, fail: fail_, prepared, now: () => clock };
}
const item = (r, id) => r.q.snapshot().find((i) => i.id === id);

console.log("=== five clips, one after another: nothing waits ===");
{
  const r = rig();
  await r.q.start(ME);
  const t0 = Date.now();
  const ids = [];
  for (let k = 1; k <= 5; k++) ids.push(await r.q.add({ file: clip(), name: `IMG_${k}.MOV`, ext: "mov", classId: CLASS_A, durationSeconds: 30 }));
  ok("five adds return while nothing has been shrunk or uploaded yet", r.pend.prepare.length === 1 && r.pend.upload.length === 0 && Date.now() - t0 < 2000);
  eq("all five are listed, oldest first", r.q.snapshot().map((i) => i.name), ["IMG_1.MOV", "IMG_2.MOV", "IMG_3.MOV", "IMG_4.MOV", "IMG_5.MOV"]);
  eq("the first one is being shrunk, the rest wait", r.q.snapshot().map((i) => i.busy), ["prepare", null, null, null, null]);

  // nobody is subscribed to the queue: no page is open. It still gets every clip up.
  for (let k = 0; k < 5; k++) {
    await r.done("prepare", r.prepared());
    // while clip k uploads the next one is already being shrunk
    if (k < 4) ok(`clip ${k + 1}: the next clip is shrunk while it uploads`, r.pend.prepare.length === 1);
  }
  ok("shrinking is one at a time", r.live.maxPrepare === 1);
  ok("uploads run two at a time, never more", r.live.maxUpload === 2, `max ${r.live.maxUpload}`);
  while (r.pend.upload.length) await r.done("upload");
  ok("all five are up with nobody on the page", r.q.snapshot().every((i) => i.uploaded && !i.busy), JSON.stringify(r.q.snapshot().map((i) => [i.prepared, i.uploaded, i.busy])));
  ok("none was sent for approval by itself (the teacher has not said so)", r.log.insert.length === 0);
  ok("every clip went under its class's folder", r.log.upload.every((p) => p.startsWith(CLASS_A + "/") && p.endsWith(".mp4")));
  ok("every clip has its own name", new Set(r.log.upload).size === 5);
  ok("the videos are off the device once up (the originals were saved when added)", r.store.blobs.size === 0, `${r.store.blobs.size} left`);
}

console.log("\n=== Send before the upload ends: the row waits for the file ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A, sessionId: "sess-1", durationSeconds: 31 });
  ok("Send is refused until the consent box is ticked", r.q.send(id) === false && item(r, id).sendRequested === false);
  r.q.update(id, { title: "  Show and tell  ", captionEn: "Hello", captionVi: "Xin chào", studentIds: [KID, KID], consent: true });
  ok("Send is accepted once it is ticked", r.q.send(id) === true);
  await r.done("prepare", r.prepared());
  ok("not recorded while the file is still going up", r.log.insert.length === 0 && item(r, id).busy === "upload");
  await r.done("upload");
  ok("recorded as soon as it is up", r.log.insert.length === 1);
  const row = r.log.insert[0];
  eq("the row", row, {
    id, class_id: CLASS_A, session_id: "sess-1", storage_path: r.log.upload[0], title: "Show and tell", caption_vi: "Xin chào", caption_en: "Hello",
    student_ids: [KID], duration_seconds: 31, uploaded_by: ME,
  });
  const sent = [];
  r.q.onSent((e) => sent.push(e));
  await r.done("insert", null);
  eq("the teacher is told it was sent", sent, [{ id, classId: CLASS_A }]);
  ok("the clip leaves the list and the device", r.q.snapshot().length === 0 && r.store.records.size === 0 && r.store.blobs.size === 0);
}
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  r.q.update(id, { consent: true }); r.q.send(id);
  await r.done("prepare", r.prepared());
  r.q.update(id, { consent: false }); // Send was pressed, then the box un-ticked while the file is still going up
  await r.done("upload");
  ok("un-ticking the box after Send holds the send: no row is made", r.log.insert.length === 0 && item(r, id).uploaded);
  ok("and it says what is missing", describeClip(item(r, id)).line.key === "line.tick");
  r.q.update(id, { consent: true });
  ok("ticking it again sends it", r.log.insert.length === 1 && r.log.insert[0].id === id);
}
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared()); await r.done("upload");
  r.q.unsend(id);
  ok("Take back does nothing to a clip that was never sent", item(r, id).sendRequested === false);
  r.q.update(id, { consent: true }); r.q.send(id);
  ok("a sent clip is being recorded", r.log.insert.length === 1);
  r.pend.insert.shift().resolve({ code: "23514", message: "CLASS_HIGHLIGHT: every tagged child must be enrolled in the class" });
  await settle();
  ok("a refusal stops the clip and says why", item(r, id).halted && item(r, id).permanent && /enrolled/.test(item(r, id).error) && item(r, id).errorStep === "send");
  ok("the file stays up (only the row failed)", item(r, id).uploaded);
  r.q.update(id, { studentIds: [] });
  ok("changing the details does not send it by itself", r.log.insert.length === 1);
  r.q.send(id);
  await settle();
  ok("Send again records it, with the same id", r.log.insert.length === 2 && r.log.insert[1].id === id && r.log.insert[1].student_ids.length === 0);
  r.pend.insert.shift().resolve(null); await settle();
  ok("and then it is done", r.q.snapshot().length === 0);
}
{
  // the answer to a send was lost, so it is sent again: the row exists already (23505): that is a send that worked
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  r.q.update(id, { consent: true }); r.q.send(id);
  await r.done("prepare", r.prepared()); await r.done("upload");
  r.pend.insert.shift().reject(new Error("Failed to fetch")); await settle();
  ok("a dropped connection on the send is tried again later", item(r, id).retryAt != null && !item(r, id).halted && item(r, id).errorStep === "send");
  await r.advance(RETRY_DELAYS_MS[0]);
  ok("it is sent again with the SAME id (never a second row)", r.log.insert.length === 2 && r.log.insert[1].id === id);
  r.pend.insert.shift().resolve({ code: "23505", message: "duplicate key value violates unique constraint" }); await settle();
  ok("a duplicate means it was already there: done", r.q.snapshot().length === 0);
}

console.log("\n=== naming children ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  const KID2 = "mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm";
  r.q.toggleStudent(id, KID); r.q.toggleStudent(id, KID2); // two taps in the same instant: both count
  eq("two quick taps name both children", item(r, id).details.studentIds, [KID, KID2]);
  r.q.toggleStudent(id, KID);
  eq("a tap on a named child takes them out", item(r, id).details.studentIds, [KID2]);
  await settle();
  eq("and it is saved on the device", r.store.records.get(id).details.studentIds, [KID2]);
}

console.log("\n=== a dropped connection is tried again; a refusal is not ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  const path = r.log.upload[0];
  await r.fail("upload", "Failed to fetch");
  ok("it waits to try again, and says it is a connection problem", item(r, id).retryAt === r.now() + RETRY_DELAYS_MS[0] && !item(r, id).halted && describeClip(item(r, id)).badge.tone === "warn");
  ok("nothing is retried before its time", (await r.advance(RETRY_DELAYS_MS[0] - 1), r.log.upload.length === 1));
  await r.advance(1);
  ok("it goes again when its time comes, to the same place", r.log.upload.length === 2 && r.log.upload[1] === path);
  await r.fail("upload", "Load failed");
  ok("the wait grows", item(r, id).retryAt === r.now() + RETRY_DELAYS_MS[1]);
  r.q.retryAll();
  await settle();
  ok("the connection coming back sends it at once", r.log.upload.length === 3 && item(r, id).busy === "upload");
  // use up every try
  for (let k = 0; k < RETRY_DELAYS_MS.length; k++) { await r.fail("upload", "Load failed"); await r.advance(RETRY_DELAYS_MS[k]); }
  await r.fail("upload", "Load failed");
  ok("after the last try it stops and waits for the teacher", item(r, id).halted && !item(r, id).permanent && describeClip(item(r, id)).canRetry);
  const calls = r.log.upload.length;
  await r.advance(3_600_000);
  ok("a stopped clip does not try by itself", r.log.upload.length === calls);
  r.q.retryAll(); await settle();
  ok("but the connection coming back restarts a clip that only lost its connection", item(r, id).busy === "upload");
  await r.fail("upload", "Load failed", {});
  r.q.retry(id); await settle();
  ok("Try again restarts it", item(r, id).busy === "upload" && item(r, id).attempts === 0);
}
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  await r.fail("upload", "File service error (403)");
  ok("a refusal (not your class) stops it at once", item(r, id).halted && item(r, id).permanent);
  ok("and offers no Try again for it", describeClip(item(r, id)).canRetry === false);
  r.q.retryAll(); await settle();
  ok("the connection coming back does not retry a refusal", item(r, id).halted && r.log.upload.length === 1);
}
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  const first = r.log.upload[0];
  await r.fail("upload", "Upload failed (409)");
  await settle();
  ok("a taken name gets a new one and goes again at once", r.log.upload.length === 2 && r.log.upload[1] !== first && r.log.upload[1].startsWith(CLASS_A + "/"));
  await r.done("upload");
  ok("and the clip is up under the new name", item(r, id).uploaded && item(r, id).storagePath === r.log.upload[1]);
}
{
  // Step 9 (31 Dec 2026): a 47 MB clip shrinks under 40 MB and uploads, or (when unshrinkable) stops with one clear message and 0 upload tries.
  const r = rig();
  await r.q.start(ME);
  const shrunkId = await r.q.add({ file: clip(47 * 1024 * 1024), name: "47mb-shrunk.mp4", ext: "mp4", classId: CLASS_A, durationSeconds: 60 });
  await r.done("prepare", { blob: clip(28 * 1024 * 1024, "video/mp4"), ext: "mp4", note: { key: "note.shrunk", vars: { w: 1920, h: 1080, from: "47", to: "28" } } });
  await r.done("upload");
  ok("a 47 MB clip that shrinks under 40 MB uploads cleanly", item(r, shrunkId).uploaded === true && r.log.upload.length === 1);

  const r2 = rig();
  await r2.q.start(ME);
  await r2.q.add({ file: clip(47 * 1024 * 1024), name: "47mb-unshrunk.mov", ext: "mov", classId: CLASS_A });
  await r2.done("prepare", { blob: clip(47 * 1024 * 1024, "video/mp4"), ext: "mp4", note: { key: "note.unsupported" } });
  const it = r2.q.snapshot()[0];
  ok("a 47 MB clip still over the real 40 MB limit stops at once, gives one clear 40 MB message, and is never uploaded",
    it.halted && it.permanent && it.error === ERR_TOO_BIG && r2.log.upload.length === 0
    && /40 MB/.test(hlEn(failReason(it).key)) && describeClip(it).canRetry === false);

  // Even if the server refuses a file with the bucket's plain size message ("File is ... bytes; class-highlights allows 41943040"),
  // it is recognized as permanent, never retried, and mapped to the clear 40 MB message.
  const r3 = rig();
  await r3.q.start(ME);
  const srvRefused = await r3.q.add({ file: clip(30 * 1024 * 1024), name: "refused.mp4", ext: "mp4", classId: CLASS_A });
  await r3.done("prepare", r3.prepared());
  await r3.fail("upload", "File is 49283072 bytes; class-highlights allows 41943040");
  r3.q.retryAll();
  await r3.advance(3_600_000);
  const refIt = item(r3, srvRefused);
  ok("a server bucket-size refusal stops after 1 attempt with no retries and shows the clear 40 MB reason",
    refIt.halted && refIt.permanent && r3.log.upload.length === 1 && failReason(refIt).key === "fail.tooBig" && describeClip(refIt).canRetry === false);
}
{
  // a hung upload (the phone was put away): given up on, tried again
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  await r.advance(60_000);
  ok("an upload that never answers is called stalled", item(r, id).error === ERR_STALLED && item(r, id).retryAt != null && !item(r, id).busy);
  await r.advance(RETRY_DELAYS_MS[0]);
  ok("and goes again", r.log.upload.length === 2 && item(r, id).busy === "upload");
}

console.log("\n=== a reload loses nothing ===");
{
  const store = memoryClipStore();
  const a = rig({ store });
  await a.q.start(ME);
  const small = await a.q.add({ file: clip(3_000_000), name: "small.mov", ext: "mov", classId: CLASS_A, durationSeconds: 20 });
  const second = await a.q.add({ file: clip(4_000_000), name: "second.mov", ext: "mov", classId: CLASS_A });
  a.q.update(small, { title: "Kept", consent: true });
  a.q.send(small);
  await a.done("prepare", a.prepared());      // the first is shrunk and its upload begins ...
  const path = a.log.upload[0];
  ok("the first is saved shrunk, with the name it will have", store.records.get(small).prepared === true && store.records.get(small).storagePath === path && store.blobs.get(small).size === 2_000_000);
  ok("the second is saved as it came (it is small enough to keep)", store.records.get(second).prepared === false && store.blobs.has(second));
  // ... and the page is reloaded: a new queue over the same device store
  const b = rig({ store });
  await b.q.start(ME);
  await settle(); // the saved videos are read back from the device before each step begins
  eq("both clips are back, in order", b.q.snapshot().map((i) => i.id), [small, second]);
  eq("with their details", [item(b, small).details.title, item(b, small).details.consent, item(b, small).sendRequested], ["Kept", true, true]);
  ok("the first goes straight on to upload, to the same place", b.log.upload[0] === path && b.pend.upload.length === 1);
  ok("the second goes on to be shrunk", b.pend.prepare.length === 1 && b.pend.prepare[0].args.name === "second.mov");
  await b.done("upload");
  ok("the first was asked to be sent as before", b.log.insert.length === 1 && b.log.insert[0].id === small && b.log.insert[0].title === "Kept");
  await b.done("insert", null);
  ok("and is gone from the device once recorded", !store.records.has(small) && !store.blobs.has(small));
  ok("the second stays saved", store.records.has(second));
}
{
  const store = memoryClipStore();
  const a = rig({ store });
  await a.q.start(ME);
  await a.q.add({ file: clip(), name: "mine.mov", ext: "mov", classId: CLASS_A });
  const b = rig({ store });
  await b.q.start(OTHER);
  ok("another person signing in on this device does not get my clip", b.q.snapshot().length === 0 && b.pend.prepare.length === 0);
}
{
  const store = memoryClipStore();
  const a = rig({ store });
  await a.q.start(ME);
  await a.q.add({ file: clip(), name: "mine.mov", ext: "mov", classId: CLASS_A });
  const b = rig({ store, tryLock: async () => false });
  await b.q.start(ME);
  ok("a second tab does not take the clips the first tab is working on", b.q.snapshot().length === 0 && b.pend.prepare.length === 0);
  const id = await b.q.add({ file: clip(), name: "its-own.mov", ext: "mov", classId: CLASS_A });
  ok("but it works on a clip added in itself", b.pend.prepare.length === 1 && item(b, id).busy === "prepare");
}
{
  // 2 Jan 2027: signed out and in again. One lock for the whole browser, as the real one.
  const store = memoryClipStore();
  let by = null;
  const locks = (who) => ({ tryLock: async () => { if (by && by !== who) return false; by = who; return true; }, deps: { unlock: () => { if (by === who) by = null; } } });
  const a = rig({ store, ...locks("a") });
  await a.q.start(ME);
  await a.q.add({ file: clip(), name: "mine.mov", ext: "mov", classId: CLASS_A });
  const b = rig({ store, ...locks("b") });
  a.q.stop();
  await b.q.start(ME);
  ok("signed out in one tab: another tab goes on with the clips", b.q.snapshot().length === 1);
}
for (const [what, size, again] of [["the same size", "same", false], ["another size", 1, true], ["a size that cannot be told", null, true]]) {
  let asked = null;
  const r = rig({ deps: { sizeAt: async (p) => { asked = p; return size === "same" ? r.pend.upload0size : size; } } });
  await r.q.start(ME);
  await r.q.add({ file: clip(), name: "lost-answer.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  r.pend.upload0size = r.pend.upload[0].args.blob.size;
  await r.fail("upload", "A file with that name is already there");
  await r.advance(60_000);
  ok(`"already there" with ${what}: ${again ? "sent under a new name" : "it is this clip, done"}`, asked === r.log.upload[0] && (again ? r.log.upload.length === 2 && r.log.upload[1] !== r.log.upload[0] : r.log.upload.length === 1));
}
{
  // a clip too big to keep as it came, lost in a reload before it was shrunk
  const store = memoryClipStore();
  const a = rig({ store });
  await a.q.start(ME);
  const id = await a.q.add({ file: clip(KEEP_ORIGINAL_BELOW + 1), name: "huge.mov", ext: "mov", classId: CLASS_A });
  ok("a big original is not copied to the device while it is being added", store.records.has(id) && !store.blobs.has(id));
  const b = rig({ store });
  await b.q.start(ME);
  await settle();
  const it = item(b, id);
  ok("after a reload it says plainly that the video must be added again", it.halted && it.permanent && it.error === ERR_LOST && b.log.upload.length === 0);
  await b.q.remove(id);
  ok("and Remove clears it", b.q.snapshot().length === 0 && store.records.size === 0 && b.log.insert.length === 0);
}
{
  // a device that cannot save anything: the queue still works from memory
  const broken = { list: async () => { throw new Error("no idb"); }, getBlob: async () => { throw new Error("no idb"); }, put: async () => { throw new Error("no idb"); }, delete: async () => { throw new Error("no idb"); } };
  const r = rig({ store: broken });
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared()); await r.done("upload");
  r.q.update(id, { consent: true }); r.q.send(id); await settle();
  await r.done("insert", null);
  ok("a store that cannot save does not stop a clip getting through", r.q.snapshot().length === 0);
}

console.log("\n=== taking a clip out ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  await r.q.remove(id);
  ok("removing a clip that is only waiting leaves nothing behind and calls nothing", r.q.snapshot().length === 0 && r.log.insert.length === 0 && r.log.removeFile.length === 0);
}
{
  // up, never sent: a teacher may delete a file only while a pending row of theirs names it, so it gets one for a moment
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  r.q.update(id, { title: "Secret", captionEn: "x", studentIds: [KID] });
  await r.done("prepare", r.prepared()); await r.done("upload");
  const path = r.log.upload[0];
  const gone = r.q.remove(id);
  await settle();
  ok("the list loses it at once", r.q.snapshot().length === 0);
  eq("a bare pending row is made first (no words, no children)", [r.log.insert.length, r.log.insert[0].title, r.log.insert[0].student_ids, r.log.insert[0].id, r.log.insert[0].storage_path], [1, null, [], id, path]);
  await r.done("insert", null);
  await r.done("removeFile");
  await r.done("deleteRow");
  await gone;
  eq("then the file goes, then the row", r.log.order.filter((o) => ["insert", "removeFile", "deleteRow"].includes(o)), ["insert", "removeFile", "deleteRow"]);
  ok("and the file's name is the one that was uploaded", r.log.removeFile[0] === path && r.log.deleteRow[0] === id);
}
{
  // removed while it is uploading: when the upload ends, its file is cleaned up, and nothing is sent
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  r.q.update(id, { consent: true }); r.q.send(id);
  await r.done("prepare", r.prepared());
  await r.q.remove(id);
  ok("it is gone from the list while the upload is still running", r.q.snapshot().length === 0 && r.log.insert.length === 0);
  await r.done("upload");
  ok("when the upload ends the file is cleaned up: a bare row, no real send", r.log.insert.length === 1 && r.log.insert[0].title === null);
  await r.done("insert", null); await r.done("removeFile"); await r.done("deleteRow");
  ok("and the clip does not come back", r.q.snapshot().length === 0 && r.store.records.size === 0);
}

console.log("\n=== signing out, or someone else signing in ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "mine.mov", ext: "mov", classId: CLASS_A });
  await r.done("prepare", r.prepared());
  const record = () => r.store.records.get(id);
  r.q.stop();
  ok("signing out empties the list", r.q.snapshot().length === 0);
  await r.done("upload"); // the upload that was already running finishes
  ok("a finished upload is remembered on the device, so the next sign-in does not send it again", record().uploaded === true && r.store.blobs.has(id) === false);
  ok("and does not appear for whoever is signed in now", r.q.snapshot().length === 0);
  await r.q.start(OTHER);
  ok("the other person starts with nothing", r.q.snapshot().length === 0);
  await r.q.start(ME);
  eq("the first person finds their clip, up and waiting for them", [item(r, id).uploaded, item(r, id).sendRequested, r.log.upload.length], [true, false, 1]);
}
{
  const r = rig();
  let err = null;
  try { await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A }); } catch (e) { err = e; }
  ok("a clip cannot be added before anyone is signed in", !!err);
}

console.log("\n=== while the camera is open ===");
{
  const r = rig();
  await r.q.start(ME);
  r.q.holdHeavyPrepare(true);
  const big = await r.q.add({ file: clip(), name: "from-photos.mov", ext: "mov", classId: CLASS_A });
  ok("a clip chosen from the device is not shrunk while a take is being filmed", r.pend.prepare.length === 0 && item(r, big).busy === null);
  const small = await r.q.add({ file: clip(2_000_000, "video/mp4"), name: "highlight-120000.mp4", ext: "mp4", classId: CLASS_A, source: "camera" });
  ok("a clip from the in-app camera is (it is already small)", r.pend.prepare.length === 1 && item(r, small).busy === "prepare");
  await r.done("prepare", r.prepared());
  ok("and it uploads while the take is still being filmed", r.pend.upload.length === 1 && r.pend.prepare.length === 0);
  r.q.holdHeavyPrepare(false);
  await settle();
  ok("when the filming stops the held shrink begins", r.pend.prepare.length === 1 && item(r, big).busy === "prepare");
  ok("a camera clip is saved as such", r.store.records.get(small).source === "camera" && r.store.records.get(big).source === "library");
}

console.log("\n=== the words ===");
{
  const r = rig();
  await r.q.start(ME);
  const id = await r.q.add({ file: clip(), name: "a.mov", ext: "mov", classId: CLASS_A });
  const line = () => describeClip(item(r, id));
  await settle();
  eq("being shrunk: a neutral badge with the figure, the bar and its percentage", [line().badge.tone, line().badge.key, line().badge.vars, line().percent, line().busy], ["neutral", "badge.shrinking", { n: 0 }, 0, true]);
  r.pend.prepare[0].args.onProgress(0.456);
  eq("the figure follows the shrink", [line().badge.vars, line().percent], [{ n: 46 }, 46]);
  await r.done("prepare", r.prepared());
  eq("uploading: neutral, and the sentence says the teacher may go on to another page", [line().badge.key, line().line.key], ["badge.uploading", "line.uploading"]);
  ok("the upload sentence is honest that leaving the app pauses it", /leaving the app pauses it/.test(hlEn("line.uploading")));
  eq("Send is not offered until it is up, and says why", sendBlocker(item(r, id)), "card.sendWaitUpload");
  r.q.update(id, { consent: true });
  eq("still not offered while it uploads, even with the box ticked", [sendBlocker(item(r, id)), canSendNow(item(r, id))], ["card.sendWaitUpload", false]);
  r.q.update(id, { consent: false });
  await r.done("upload");
  eq("up: a success badge", [line().badge.tone, line().badge.key, line().line.key], ["success", "badge.uploaded", "line.uploaded"]);
  eq("up, box not ticked: Send says to tick it", [sendBlocker(item(r, id)), canSendNow(item(r, id))], ["card.sendTick", false]);
  r.q.update(id, { consent: true });
  eq("up and ticked: Send is open, and Send all counts it", [sendBlocker(item(r, id)), canSendNow(item(r, id))], [null, true]);
  const s = summarize(r.q.snapshot());
  eq("summary", s, { total: 1, working: 0, waitingForYou: 1, stopped: 0 });
  eq("the toast line for a clip waiting for the teacher", summaryLine(s), { tone: "ready", key: "toast.ready.one" });
}
{
  // a stopped clip: a danger badge, one panel with a plain reason, and Try again only where trying can help
  const base = {
    id: "x", userId: ME, classId: CLASS_A, sessionId: null, name: "a.mov", ext: "mov", mime: "video/quicktime", originalBytes: 1, bytes: 1, durationSeconds: null,
    prepared: true, uploaded: false, storagePath: "p", sendRequested: false, details: { title: "", captionVi: "", captionEn: "", studentIds: [], consent: false },
    note: null, addedAt: 1, busy: null, progress: null, error: null, errorStep: null, permanent: false, halted: false, attempts: 0, retryAt: null,
  };
  const stopped = (o) => ({ ...base, halted: true, ...o });
  const cases = [
    ["a poor connection (upload)", stopped({ errorStep: "upload", error: "Failed to fetch" }), "badge.failedUpload", "fail.connection", true],
    ["a stalled upload that ran out of tries", stopped({ errorStep: "upload", error: ERR_STALLED }), "badge.failedUpload", "fail.connection", true],
    ["a refusal by the file service", stopped({ errorStep: "upload", error: "File service error (403)", permanent: true }), "badge.failedUpload", "fail.refused", false],
    ["a video lost in a reload", stopped({ errorStep: "prepare", error: ERR_LOST, permanent: true }), "badge.failedUpload", "fail.lost", false],
    ["a video that is too big", stopped({ errorStep: "prepare", error: ERR_TOO_BIG, permanent: true }), "badge.failedUpload", "fail.tooBig", false],
    ["a child no longer enrolled", stopped({ errorStep: "send", error: "CLASS_HIGHLIGHT: every tagged child must be enrolled in the class", permanent: true }), "badge.failedSend", "fail.notEnrolled", true],
    ["a refused send", stopped({ errorStep: "send", error: "new row violates row-level security policy", permanent: true }), "badge.failedSend", "fail.sendRefused", true],
    ["a send that lost its connection", stopped({ errorStep: "send", error: "Failed to fetch" }), "badge.failedSend", "fail.sendConnection", true],
  ];
  for (const [name, it, badge, reason, retry] of cases) {
    const l = describeClip(it);
    eq(name, [l.badge.tone, l.badge.key, l.problem, l.reason.key, l.canRetry, l.line], ["danger", badge, true, reason, retry, null]);
    ok(`${name}: the reason is in plain words (no codes)`, !/\b[A-Z_]{4,}\b|\(\d{3}\)|Failed to fetch/.test(hlEn(failReason(it).key)));
  }
  const waiting = describeClip({ ...base, retryAt: 5 });
  eq("waiting for a retry is a warn badge with a plain sentence", [waiting.badge, waiting.line], [{ tone: "warn", key: "badge.connection" }, { key: "line.connection" }]);
  eq("a stopped clip offers no Send", sendBlocker(stopped({ errorStep: "send" })), null);
}
{
  const some = (o) => ({ total: 0, working: 0, waitingForYou: 0, stopped: 0, ...o });
  eq("nothing to say when there is nothing", summaryLine(some({})), null);
  eq("one clip going up", summaryLine(some({ working: 1 })), { tone: "working", key: "toast.working.one" });
  eq("three going up", summaryLine(some({ working: 3 })), { tone: "working", key: "toast.working.many", vars: { n: 3 } });
  eq("a finished run asks to be sent", summaryLine(some({ waitingForYou: 3 })), { tone: "ready", key: "toast.ready.many", vars: { n: 3 } });
  eq("a stopped clip comes first, and is a problem", summaryLine(some({ stopped: 2, working: 4, waitingForYou: 1 })), { tone: "problem", key: "toast.problem.many", vars: { n: 2 } });
  eq("sent", [sentLine(1), sentLine(4)], [{ key: "toast.sent.one" }, { key: "toast.sent.many", vars: { n: 4 } }]);
  ok("the toast says what is true on an iPhone: it carries on while the app is open and pauses when it is left", /while the app is open/.test(hlEn("toast.working.many")) && /pauses/.test(hlEn("toast.working.many")));
  ok("and the page says it too", /pause/.test(hlEn("add.appOpen")) && /carry on when you come back/.test(hlEn("add.appOpen")));
}

console.log("\n=== the copy file ===");
{
  const entries = Object.entries(classHighlightsCopy);
  const bad = entries.filter(([, e]) => !(e.en.trim() && e.vi.trim() && e.en !== e.vi)).map(([k]) => k);
  ok("every entry has an English line and a Vietnamese line", bad.length === 0, bad.join(", "));
  ok("every Vietnamese line is marked draft until a Vietnamese speaker has read it", entries.every(([, e]) => e.draft === true));
  const vars = (t) => JSON.stringify((t.match(/\{\w+\}/g) ?? []).sort());
  ok("the placeholders of the two languages match", entries.every(([, e]) => vars(e.en) === vars(e.vi)));
  ok("no exclamation marks, no codes", entries.every(([, e]) => !/!/.test(e.en + e.vi) && !/\b[A-Z][A-Z_]{3,}\b/.test(e.en)));
  // every key that the code asks for exists: found in the sources, so a typo or a deleted line fails here, not on a teacher's phone
  const sources = [
    "src/lib/highlightUploads/words.ts", "src/lib/highlightUploads/index.ts", "src/pages/TeacherHighlights.tsx",
    ...readdirSync("src/components/classHighlights").map((f) => "src/components/classHighlights/" + f),
  ];
  const used = new Set();
  for (const f of sources) for (const m of readFileSync(f, "utf8").matchAll(/["'`]((?:page|add|clips|card|badge|line|fail|note|toast|mine)\.[A-Za-z]+(?:\.[A-Za-z]+)?)["'`]/g)) used.add(m[1]);
  const missing = [...used].filter((k) => !(k in classHighlightsCopy));
  ok(`every key the code uses is in the copy file (${used.size} keys)`, missing.length === 0 && used.size > 40, missing.join(", "));
  const plural = ["working", "ready", "problem", "sent"].flatMap((g) => [`toast.${g}.one`, `toast.${g}.many`]);
  ok("and the plural pairs the toast builds", plural.every((k) => k in classHighlightsCopy));
  eq("fill", [hlEn("badge.shrinking", { n: 40 }), hlVi("badge.shrinking", { n: 40 })], ["Shrinking 40 %", "Đang thu nhỏ 40 %"]);
}

console.log("\n=== the toast on other pages ===");
{
  const app = readFileSync("src/App.tsx", "utf8");
  const boot = readFileSync("src/components/classHighlights/HighlightUploadsBoot.tsx", "utf8");
  ok("App lazy-loads the Boot", app.includes('import("./components/classHighlights/HighlightUploadsBoot")') && app.includes("const HighlightUploadsBoot = lazyRetry("));
  const after = app.slice(app.indexOf("<AfterSignIn>"), app.indexOf("</AfterSignIn>"));
  ok("it is mounted inside AfterSignIn (signed in only), beside the recorder's Boot", after.includes("<RecorderBoot />") && after.includes("<HighlightUploadsBoot />"), after.replace(/\s+/g, " ").slice(0, 200));
  ok("and only once", (app.match(/<HighlightUploadsBoot \/>/g) ?? []).length === 1);
  ok("the highlights page is routed at the path the Boot suppresses its toasts for", app.includes(`path="${HIGHLIGHTS_PATH}"`) && HIGHLIGHTS_PATH === "/teacher/highlights");
  ok("the Boot asks for no toast on that path", boot.includes("const onPage = pathname === PAGE;") && boot.includes("const PAGE = HIGHLIGHTS_PATH;") && boot.includes("summaryToast(line, onPage)") && boot.includes("toast.dismiss(SUMMARY_ID)"));
  ok("nor the 'sent' toast", boot.includes("sentToast(n, onPageRef.current)"));
  ok("the queue ends only when the person is gone, never for a briefly unread role", boot.includes("if (!uid) highlightQueue.stop();") && boot.split("highlightQueue.stop()").length === 2);
  ok("a connection coming back or the phone picked up again retries what was waiting", boot.includes('addEventListener("online"') && boot.includes("visibilitychange") && boot.includes("highlightQueue.retryAll()"));
}
{
  const lines = { working: summaryLine({ total: 3, working: 3, waitingForYou: 0, stopped: 0 }), ready: summaryLine({ total: 3, working: 0, waitingForYou: 3, stopped: 0 }), problem: summaryLine({ total: 3, working: 1, waitingForYou: 0, stopped: 2 }) };
  for (const tone of ["working", "ready", "problem"]) {
    eq(`on the highlights page: no toast for ${tone}`, summaryToast(lines[tone], true), { show: false });
    const off = summaryToast(lines[tone], false);
    ok(`elsewhere: a toast for ${tone}, in the copy file's words`, off.show === true && off.tone === tone && hlEn(off.key, off.vars).length > 10);
  }
  eq("nothing to say, nothing shown, wherever you are", [summaryToast(null, false), summaryToast(null, true)], [{ show: false }, { show: false }]);
  ok("a note goes away by itself", summaryToast(lines.working, false).duration === 8000 && summaryToast(lines.ready, false).duration === 15000);
  ok("a stopped clip stays until it is opened", summaryToast(lines.problem, false).duration === Infinity && SUMMARY_TOAST_MS.problem === Infinity);
  ok("a run of clips going up is one change: the count moving does not show the toast again",
    summaryKey(summaryLine({ total: 5, working: 5, waitingForYou: 0, stopped: 0 })) === summaryKey(summaryLine({ total: 5, working: 2, waitingForYou: 3, stopped: 0 })));
  ok("but finishing, or a clip stopping, is a change", summaryKey(lines.working) !== summaryKey(lines.ready) && summaryKey(lines.ready) !== summaryKey(lines.problem));
  eq("the 'sent' line: none on the page, one line elsewhere", [sentToast(2, true), sentToast(1, false), sentToast(3, false), sentToast(0, false)], [null, { key: "toast.sent.one" }, { key: "toast.sent.many", vars: { n: 3 } }, null]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
