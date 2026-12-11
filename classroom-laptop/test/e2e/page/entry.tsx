/**
 * The test page (test/e2e/run.mjs): the site's REAL Lark mics card, panel, queue and file hand-off, with only the
 * server, the file service and the sign-in replaced by stand-ins (fakeSupabase.ts, fakeFiles.ts, fakeAuth.ts).
 * It then presses the buttons a teacher would, and tells the runner what it saw. See run.mjs for the scenarios.
 */
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { DesktopLarkMics } from "@/components/recorder/DesktopLarkMics";
import { LarkImportsBoot } from "@/components/recorder/LarkImportsBoot";
import { noteRecordedHere } from "@/lib/desktop";
import { larkImports } from "@/lib/larkImports";
import { indexedDbLarkStore } from "@/lib/larkImports/store";
import { calls, check, db, server } from "./fakeSupabase";
import { hooks, received } from "./fakeFiles";

interface Config {
  mode: "seed" | "run";
  lessons: { id: string; className: string; date: string; start: string; end: string; status: string; here: boolean }[];
  early: boolean;
  upload: boolean;
  /** Play the lesson server after the upload (never on real transmitters: a checked recording is deleted from them). */
  serverChecks: boolean;
  /** Reload the page in the middle of the upload, after asking the runner to move a drive to another letter. */
  reloadMidway: boolean;
  expectDrives: number;
  seedMegabytes: number;
  uploadTimeoutMs: number;
}

const post = (path: string, body: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
const say = (line: string) => { console.info(`[lark e2e] ${line}`); return post("/log", { line }); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const qa = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => qa(sel).map((e) => e.innerText.replace(/\s*\n\s*/g, " / ").trim());
async function until(what: string, test: () => boolean, ms: number, each?: () => void) {
  const end = Date.now() + ms;
  let n = 0;
  while (Date.now() < end) { if (test()) return; if (each && ++n % 10 === 0) each(); await sleep(500); }
  throw new Error(`waited ${Math.round(ms / 1000)} s for: ${what}`);
}
/** Tell the runner the outcome, then ask the test app to close (by the window's title: the page has no other way). */
async function finish(body: unknown) { await post("/result", body); await sleep(300); document.title = "quit:now"; }
async function shot(name: string) { const t = document.title; document.title = `shot:${name}`; await sleep(900); document.title = t; }

// The stand-in server keeps its state across a reload of the page, as a real server would.
const KEEP = "hec-e2e-server";
function saveServer() { localStorage.setItem(KEEP, JSON.stringify({ db, received: [...received], calls: calls.length })); }
function loadServer(): boolean {
  const s = localStorage.getItem(KEEP);
  if (!s) return false;
  const j = JSON.parse(s);
  for (const k of Object.keys(db)) db[k] = j.db[k] ?? [];
  for (const [k, v] of j.received) received.set(k, v);
  return true;
}

/** Every File or Blob anywhere in what this browser keeps of the Lark uploads (the cause of the 25 GB on drive C). */
async function copiesKept(): Promise<{ jobs: number; fileRows: number; copies: number; bytes: number }> {
  const open = indexedDB.open("hec-lark-imports");
  const idb = await new Promise<IDBDatabase>((res, rej) => { open.onsuccess = () => res(open.result); open.onerror = () => rej(open.error); });
  const out = { jobs: 0, fileRows: 0, copies: 0, bytes: 0 };
  const walk = (v: unknown) => {
    if (v instanceof Blob) { out.copies++; out.bytes += v.size; return; }
    if (v && typeof v === "object") for (const x of Object.values(v as object)) walk(x);
  };
  for (const name of [...idb.objectStoreNames]) {
    const rows = await new Promise<unknown[]>((res, rej) => { const r = idb.transaction(name).objectStore(name).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    if (name === "jobs") out.jobs = rows.length; else out.fileRows += rows.length;
    rows.forEach(walk);
  }
  idb.close();
  return out;
}

const statuses = () => qa("[data-lark-lesson]").map((l) => `${l.querySelector(".font-medium")?.textContent?.split(" · ")[0]}: ${[
  ...[...l.querySelectorAll<HTMLElement>("[data-lark-mic]")].map((m) => `${/Transmitter (\d)/.exec(m.innerText)?.[1]} ${m.dataset.larkMic}`),
  ...[...l.querySelectorAll<HTMLElement>("[data-lark-held]")].map((m) => `server ${m.dataset.larkHeld} ${m.dataset.larkHeldMics}`),
].join(", ")}`);
const micCount = (status: string) => qa(`[data-lark-mic="${status}"]`).length;

async function seed(cfg: Config) {
  // What an upload from before 10 Dec 2026 left behind: a finished upload whose saved layout carries each recording's
  // File. Saved through the store's own `put`, as the queue saved it then.
  await say("saving an upload the way it was saved before 10 Dec 2026");
  const each = Math.floor((cfg.seedMegabytes * 1048576) / 3);
  const wavs = [0, 1, 2].map((i) => new File([new Uint8Array(each)], `2026120${i}_1735_006${i}_32Float_9KQ2.wav`));
  await indexedDbLarkStore().put({
    id: "old-lesson", userId: "e2e-teacher", recordingId: "old-lesson", label: "Venus, 2026-12-08",
    layouts: [{ transmitter: 1, durationMs: 5_340_000, outFrames: 1, notes: [], problems: [],
      files: wavs.map((file, i) => ({ key: `k${i}`, name: file.name, relativePath: `LARK/${file.name}`, bytes: file.size, lastModified: 1, file, info: { frames: 1, sampleRate: 48000 } })) }],
    files: wavs.map((file, i) => ({ key: `k${i}`, name: file.name, relativePath: `LARK/${file.name}`, bytes: file.size, lastModified: 1, transmitter: 1, device: null, kept: "none" })),
    states: { 1: { kind: "done", raw: true } }, wanted: "run", addedAt: Date.now() - 86_400_000, updatedAt: Date.now() - 86_400_000,
  } as never);
  const seeded = await copiesKept();
  await finish({ ok: true, seeded });
}

async function drive(cfg: Config) {
  const step = sessionStorage.getItem("hec-e2e-step") ?? "start";
  const report: Record<string, unknown> = JSON.parse(sessionStorage.getItem("hec-e2e-report") ?? "{}");
  const keep = () => sessionStorage.setItem("hec-e2e-report", JSON.stringify(report));
  const jobLines = () => text("[data-lark-job] [role=status]");

  if (step === "start") {
    await sleep(2500);                                   // the queue's start and the freeing of old copies
    report.copiesAtStart = await copiesKept();
    await until("the Lark mics card with the plugged-in transmitters", () => qa("[data-desktop-lark]").length === 1 && qa("[data-lark-drive]").length >= cfg.expectDrives, 60_000);
    report.plugged = text("[data-lark-drive], [data-lark-unnumbered]");
    report.uploadsBeforeAnyPress = calls.filter((c) => c.fn === "lark_raw_begin").length + received.size;
    await say(`plugged in: ${(report.plugged as string[]).join(" | ")}`);
    await shot("1-plugged-in");
    // Nothing may start by itself: give it time to, then look.
    await sleep(6000);
    report.startedByItself = calls.filter((c) => c.fn === "lark_raw_begin").length + received.size + larkImports.snapshot().filter((j) => j.phase !== "done").length;
    report.readShownBeforePress = qa("[data-lark-plan]").length;

    qa("[data-lark-read]")[0].click();
    await until("the summary after Read", () => qa("[data-lark-plan]").length === 1 && !qa("[data-lark-read]")[0]?.hasAttribute("disabled"), 600_000);
    report.before = { lessons: statuses(), lines: text("[data-lark-lesson] li"), leftOut: text("[data-lark-left-out] li"), button: text("[data-lark-upload]")[0] ?? null, notYet: text("[data-lark-lesson] p.text-amber-700") };
    report.afterReadNothingSent = calls.filter((c) => c.fn === "lark_raw_begin").length + received.size;
    for (const l of [...(report.before as { lines: string[] }).lines, ...(report.before as { leftOut: string[] }).leftOut]) await say(`read: ${l}`);
    await shot("2-read");
    keep();
    if (!cfg.upload || !qa("[data-lark-upload]").length) { await finish({ ok: true, report }); return; }

    qa("[data-lark-upload]")[0].click();
    await say(`pressed: ${(report.before as { button: string }).button}`);
    if (cfg.reloadMidway) {
      await until("the first recording to land", () => received.size >= 1, cfg.uploadTimeoutMs);
      report.landedBeforeReload = received.size;
      report.moved = await post("/move-drive", {});     // the runner moves one transmitter to another "drive letter"
      saveServer();
      // The stand-in server's list of what it was asked is lost with the page: keep what matters from before the reload.
      report.holdsBeforeReload = calls.filter((c) => c.fn === "lesson_monitor_hold").map((c) => c.args.p_recording);
      report.releasedBeforeReload = calls.filter((c) => c.fn === "lesson_monitor_start_now").length;
      sessionStorage.setItem("hec-e2e-step", "after-reload");
      keep();
      await say(`reloading the page in the middle of the upload (${received.size} recordings landed; one transmitter moved: ${JSON.stringify(report.moved)})`);
      location.reload();
      return;
    }
  }

  if (step === "after-reload") report.afterReload = { jobs: larkImports.snapshot().map((j) => j.phase) };
  await until("every upload to end", () => {
    const jobs = larkImports.snapshot();
    return jobs.length > 0 && jobs.every((j) => j.phase === "done");
  }, cfg.uploadTimeoutMs, () => void say(`uploading: ${jobLines().join(" | ") || larkImports.snapshot().map((j) => j.phase).join(", ")}`));
  report.jobsNeededATap = larkImports.snapshot().some((j) => j.phase === "needs_permission" || j.phase === "needs_files");
  report.received = [...received].map(([path, g]) => ({ path, ...g }));
  report.rows = db.lark_raw_uploads.map((r) => ({ lesson: r.recording_id, transmitter: r.transmitter, state: r.state, files: (r.source?.files ?? []).map((f: { name: string }) => f.name) }));
  saveServer();
  // The panel reads again by itself after a press (every 30 s at first): the after summary.
  await until("the summary to say the recordings are on the server", () => micCount("ready") + micCount("uploading") + micCount("queued") === 0 && micCount("on_server") > 0, 90_000);
  report.after = { lessons: statuses(), lines: text("[data-lark-lesson] li"), button: text("[data-lark-upload]")[0] ?? null };
  report.copiesAfterUpload = await copiesKept();
  for (const l of (report.after as { lines: string[] }).lines) await say(`after: ${l}`);
  await shot("3-on-the-server");

  if (cfg.serverChecks) {
    // The lesson server's turn. A lesson whose recording is not saved yet keeps its mics waiting.
    report.checkedWhileRecordingUnsaved = check();
    for (const r of db.class_recordings) if (r.status !== "complete") r.status = "complete";
    report.checkedOnceSaved = check();
    saveServer();
    // Once cleared, a transmitter has no line of its own left: each lesson says what the server holds instead.
    await until("the transmitters to be cleared of what the server checked", () => qa("[data-lark-mic]").length === 0 && qa('[data-lark-held="added"]').length === 2 && text("[data-lark-drives] p.text-emerald-700").length > 0, 120_000);
    await sleep(1500);
    report.checked = { lessons: statuses(), said: text("[data-lark-drives] p.text-emerald-700").filter((l) => /deleted from it/.test(l)), nothingLeft: qa("[data-lark-nothing-left]").length,
      drives: text("[data-lark-drive]"), emptied: text("[data-lark-emptied]"), leftOut: text("[data-lark-left-out] li"), button: text("[data-lark-upload]")[0] ?? null };
    for (const l of (report.checked as { said: string[] }).said) await say(`cleared: ${l}`);
    await shot("4-checked-and-cleared");
  }
  report.releasedByItself = Number(report.releasedBeforeReload ?? 0) + calls.filter((c) => c.fn === "lesson_monitor_start_now").length;
  report.holds = [...((report.holdsBeforeReload as string[] | undefined) ?? []), ...calls.filter((c) => c.fn === "lesson_monitor_hold").map((c) => c.args.p_recording)];
  await finish({ ok: true, report });
}

async function main() {
  const cfg: Config = await (await fetch("/config.json")).json();
  server.early = cfg.early;
  if (cfg.mode === "seed") { await seed(cfg).catch((e) => finish({ ok: false, error: String(e?.message ?? e) })); return; }
  hooks.changed = saveServer;
  if (!loadServer()) {
    for (const l of cfg.lessons) {
      db.classes.push({ id: `class-${l.id}`, name: l.className });
      db.class_recordings.push({ id: l.id, status: l.status, audio_deleted_at: null, scheduled_start: l.start, scheduled_end: l.end, started_at: l.start, ended_at: l.status === "recording" ? null : l.end, session_date: l.date, class_id: `class-${l.id}` });
      if (l.here) noteRecordedHere(l.id);
    }
    saveServer();
  }
  createRoot(document.getElementById("root")!).render(
    <MemoryRouter>
      <LarkImportsBoot />
      <DesktopLarkMics />
    </MemoryRouter>,
  );
  drive(cfg).catch((e) => finish({
    ok: false, error: String(e?.message ?? e), report: JSON.parse(sessionStorage.getItem("hec-e2e-report") ?? "{}"),
    // What the page and the stand-in server held when it gave up.
    seen: { lessons: statuses(), jobs: larkImports.snapshot().map((j) => `${j.label} ${j.phase} ${j.error ?? ""}`), rows: db.lark_raw_uploads.map((r) => `${r.recording_id} ${r.transmitter} ${r.state}`), got: received.size,
      missing: db.lark_raw_uploads.filter((r) => r.state === "uploading").flatMap((r) => (r.layout.files as { path: string; bytes: number }[]).filter((f) => received.get(f.path)?.bytes !== f.bytes).map((f) => `${f.path} wants ${f.bytes} has ${received.get(f.path)?.bytes ?? "nothing"}`)),
      files: larkImports.snapshot().flatMap((j) => j.files.map((f) => `${j.recordingId} ${f.relativePath} ${f.bytes} ${f.kept}`)) },
    dom: document.getElementById("root")?.innerText.slice(0, 1500),
  }));
}
void main();
