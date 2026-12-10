// Printing a lesson's papers from the school laptop (owner, 10 Dec 2026: "from the school laptop that runs the app, it
// finds the printer on the wifi, prints the previous class's homework ... for the number of enrolled students").
//
// What was measured on the laptop that day decides the rules here:
//   - Windows' default printer on it is ANOTHER school's printer, so nothing is ever sent to "the default". A job goes
//     only to a printer chosen by name: the one a teacher picked (tray menu or the Lesson packs page), or, until
//     someone picks, the club's own queue "Canon LBP251 (Copy 1)" (the owner's choice) when Windows has it.
//     With neither, nothing prints and the page says "Choose the printer".
//   - The network does not let the laptop discover printers, so the list is the queues Windows already knows.
//   - A queue can take a job while its printer is off or out of reach. Left alone, those pages would come out hours
//     later with nobody there. So after sending, the queue is watched; pages still waiting after a few minutes are
//     cancelled and the lesson is recorded as not printed.
//
// The website makes the pages (HEC Docs, the same documents its PDF buttons make) and hands them over as HTML; this
// file only chooses the printer, sends one document after another, and watches the queue. Everything Electron or
// Windows does is passed in, so node test/classroom-laptop.test.mjs runs it with no printer.
const { execFile } = require("node:child_process");

const CLUB_PRINTER = "Canon LBP251 (Copy 1)";
const MAX_DOCS = 40;
const MAX_HTML = 3_000_000;
/** Every job's name in the Windows queue starts with this, so the watch touches only this app's own pages. */
const JOB_PREFIX = "HEC pack";

/** Pure: which printer a job goes to. Never "the default": a name from the list, or nothing. */
function pickPrinter(printers, chosen) {
  const names = (printers || []).map((p) => String((p && p.name) || "")).filter(Boolean);
  if (chosen && names.includes(chosen)) return { name: chosen, why: "chosen", missing: null };
  if (names.includes(CLUB_PRINTER)) return { name: CLUB_PRINTER, why: "club", missing: chosen || null };
  return { name: null, why: null, missing: chosen || null };
}

/** Pure: the job the page sent, checked. { ok, docs, twoSided } or { ok: false, error }. */
function cleanJob(job) {
  if (!job || !Array.isArray(job.docs) || job.docs.length === 0) return { ok: false, error: "Nothing to print" };
  if (job.docs.length > MAX_DOCS) return { ok: false, error: `More than ${MAX_DOCS} documents in one go` };
  const docs = [];
  for (const d of job.docs) {
    if (!d || typeof d.html !== "string" || d.html.length < 20 || d.html.length > MAX_HTML) return { ok: false, error: "A document is empty or too large" };
    docs.push({ title: String(d.title || "page").replace(/[\r\n\t"<>|]/g, " ").slice(0, 80), html: d.html });
  }
  return { ok: true, docs, twoSided: job.twoSided !== false, label: String(job.label || "").slice(0, 80) };
}

/** Pure: Electron's print options. A4 and black and white always; both sides unless the school turned that off. */
function printOptions(deviceName, twoSided) {
  return {
    silent: true, deviceName, printBackground: true, color: false, pageSize: "A4",
    margins: { marginType: "default" }, landscape: false, copies: 1,
    duplexMode: twoSided ? "longEdge" : "simplex",
  };
}

/** Pure: `Get-PrintJob | ConvertTo-Json` (one job is an object, several an array, none is empty) as [{ id, name }]. */
function parseJobs(text) {
  let v;
  try { v = JSON.parse(String(text || "").trim() || "[]"); } catch { return []; }
  return (Array.isArray(v) ? v : [v]).filter((j) => j && (j.Id != null || j.ID != null))
    .map((j) => ({ id: Number(j.Id != null ? j.Id : j.ID), name: String(j.DocumentName || "") }));
}
const ours = (jobs) => jobs.filter((j) => j.name.startsWith(JOB_PREFIX));

/** How long a pile may sit in the queue before it is cancelled: three minutes and ten seconds a document. */
const watchMs = (docs) => 180_000 + 10_000 * docs;

// The Windows queue, through PowerShell's own print cmdlets. The printer's name travels in the environment, never in
// the command text.
function powershell(script, env) {
  return new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, timeout: 20_000, env: { ...process.env, ...env } },
      (err, stdout) => resolve(err ? null : String(stdout)));
  });
}
function windowsQueue(platform = process.platform) {
  if (platform !== "win32") return { list: async () => [], remove: async () => true };
  return {
    list: async (printer) => {
      const out = await powershell("Get-PrintJob -PrinterName $env:HEC_PRINTER | Select-Object Id, DocumentName | ConvertTo-Json -Compress", { HEC_PRINTER: printer });
      return out == null ? null : parseJobs(out);
    },
    remove: async (printer, id) => (await powershell("Remove-PrintJob -PrinterName $env:HEC_PRINTER -ID ([int]$env:HEC_JOB)", { HEC_PRINTER: printer, HEC_JOB: String(id) })) != null,
  };
}

/**
 * deps: listPrinters() -> [{ name, displayName }]; printHtml({ html, title, options }) -> { ok, error };
 * queue { list(printer) -> [{ id, name }] | null, remove(printer, id) }; getChosen() / setChosen(name); log(msg);
 * sleep(ms); now(); onBusy(on).
 */
function makePrinting(deps) {
  const { listPrinters, printHtml, queue, getChosen, setChosen, log = () => {}, onBusy = () => {} } = deps;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now || (() => Date.now());
  let running = false;
  let known = [];

  async function list() {
    let printers = [];
    try { printers = (await listPrinters()) || []; } catch (e) { log(`printers: ${e && e.message}`); }
    known = printers.map((p) => ({ name: String(p.name), label: String(p.displayName || p.name) }));
    const pick = pickPrinter(known, getChosen());
    return { printers: known, chosen: getChosen() || null, ready: pick.name, why: pick.why, missing: pick.missing, club: CLUB_PRINTER };
  }

  async function choose(name) {
    const printers = (await list()).printers;
    if (!printers.some((p) => p.name === name)) return { ok: false, error: "Windows does not know that printer" };
    setChosen(name);
    log(`printer for lesson papers: ${name}`);
    return { ok: true };
  }

  /** Wait for this app's pages to leave the queue; cancel the ones still there when the time is up. */
  async function watch(printer, docs) {
    const until = now() + watchMs(docs);
    let waiting = [];
    for (;;) {
      const jobs = await queue.list(printer);
      if (jobs == null) return { stuck: 0, watched: false }; // the queue cannot be read: nothing is claimed about it
      waiting = ours(jobs);
      if (waiting.length === 0) return { stuck: 0, watched: true };
      if (now() >= until) break;
      await sleep(5000);
    }
    for (const j of waiting) await queue.remove(printer, j.id);
    log(`print: ${waiting.length} page job(s) still waiting on ${printer}: cancelled so they do not print later`);
    return { stuck: waiting.length, watched: true };
  }

  async function run(job) {
    if (running) return { ok: false, error: "The laptop is already printing" };
    const j = cleanJob(job);
    if (!j.ok) return { ok: false, error: j.error };
    running = true; // taken before the first wait, so two piles asked at once cannot both start
    let ready = null;
    try { ready = (await list()).ready; } finally { if (!ready) running = false; }
    if (!ready) return { ok: false, error: "Choose the printer first", noPrinter: true };
    onBusy(true);
    let printed = 0, error = null;
    try {
      const before = await queue.list(ready);
      if (before && ours(before).length) {
        // Pages of an earlier pile are still waiting: the printer is not taking them. Adding more would only pile up.
        for (const old of ours(before)) await queue.remove(ready, old.id);
        log(`print: ${ours(before).length} earlier page job(s) were still waiting on ${ready}: cancelled`);
      }
      for (const d of j.docs) {
        const r = await printHtml({ html: d.html, title: `${JOB_PREFIX} · ${d.title}`, options: printOptions(ready, j.twoSided) });
        if (!r || !r.ok) { error = String((r && r.error) || "The printer refused the page"); break; }
        printed++;
      }
      log(`print: ${printed} of ${j.docs.length} sent to ${ready}${j.label ? ` (${j.label})` : ""}${error ? `; stopped: ${error}` : ""}`);
      const w = printed ? await watch(ready, printed) : { stuck: 0, watched: true };
      if (w.stuck) {
        return { ok: false, printer: ready, printed: Math.max(0, printed - w.stuck), total: j.docs.length, stuck: w.stuck,
          error: `${ready} did not take ${w.stuck} of ${j.docs.length} documents (is it switched on and on this network?). They were cancelled, so nothing prints later` };
      }
      if (error) return { ok: false, printer: ready, printed, total: j.docs.length, stuck: 0, error };
      return { ok: true, printer: ready, printed, total: j.docs.length, stuck: 0, watched: w.watched };
    } catch (e) {
      log(`print: ${e && e.message}`);
      return { ok: false, printer: ready, printed, total: j.docs.length, error: String((e && e.message) || e) };
    } finally {
      running = false;
      onBusy(false);
    }
  }

  return { list, choose, run, busy: () => running, known: () => known };
}

module.exports = { CLUB_PRINTER, JOB_PREFIX, MAX_DOCS, pickPrinter, cleanJob, printOptions, parseJobs, watchMs, windowsQueue, makePrinting };
