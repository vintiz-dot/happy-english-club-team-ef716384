// Lark transmitters' WAV files sent with rclone (owner, 7 Dec 2026: "Use rclone inside the app").
//
// Why: the page's own upload (16 MB parts through our Worker, src/lib/fileStore.ts) lives and dies with the page,
// and every part goes through workers.dev, which lost 20-30 % of packets on the school hotspot (5 Dec). rclone is
// the most used tool for big files to S3-style storage: it sends each file in parts straight to R2's own S3 address,
// several parts at once, retries a failed part on its own, and keeps going while the page reloads.
//
// Straight from the transmitter, never via the laptop's disk (owner, 7 Dec: "the laptop has no space!").
// No lasting key on the laptop: for each file the page asks the Worker (op "s3-keys") for keys that open ONLY that
// one object for 12 hours, and passes them here. They go to rclone in its environment, never on its command line.
//
// Known limit (rclone's own): a file cut off half way (app quit, laptop off) starts again from its first part.
// The Lark MAX 2 writes files of a few hundred MB, so that is minutes, not the whole lesson.
//
// Pure where it can be (args, source, the log reader), so node tests it: test/classroom-laptop.test.mjs.
const path = require("node:path");

/**
 * Parts of 8 MB (above R2's 5 MiB S3 multipart minimum, halving retry waste on a lossy line; up to 80 GiB at 10,000 parts).
 * One transmitter alone uses 4 parts at once; when several upload together they share TOTAL_PARTS_BUDGET (6) with a
 * floor of 2 per file (1 -> 4, 2 -> 3, 3 -> 2, 4+ -> 2), keeping 4 drives within 8 x 8 MiB = 64 MiB in flight.
 */
const CHUNK = "8M";
const PARTS_PER_FILE = 4;
const TOTAL_PARTS_BUDGET = 6;

/** Per-file upload concurrency across all active transmitters, or an explicit 1..PARTS_PER_FILE override. */
function partsForUpload(activeCount, requested) {
  if (Number.isInteger(requested) && requested >= 1 && requested <= PARTS_PER_FILE) return requested;
  const n = Math.max(1, Math.floor(Number(activeCount) || 1));
  return n <= 1 ? PARTS_PER_FILE : Math.max(2, Math.min(PARTS_PER_FILE, Math.floor(TOTAL_PARTS_BUDGET / n)));
}

/** rclone's command line for one file. Nothing secret in it. */
function rcloneArgs(src, keys, configFile, concurrency = PARTS_PER_FILE) {
  return [
    "copyto", src, `:s3:${keys.bucket}/${keys.key}`,
    "--config", configFile,
    "--s3-provider", "Cloudflare",
    "--s3-endpoint", keys.endpoint,
    "--s3-region", "auto",
    // The keys open one object, not the bucket: never ask about or make the bucket.
    "--s3-no-check-bucket",
    // Every file in parts (the default sends files under 200 MB in one go: one lost packet = all again).
    "--s3-upload-cutoff", CHUNK,
    "--s3-chunk-size", CHUNK,
    "--s3-upload-concurrency", String(concurrency),
    // Reading a whole transmitter file once more first, only for a checksum in the metadata: skipped. Each part
    // still carries its own MD5, which R2 checks.
    "--s3-disable-checksum",
    // A lossy line: many quiet retries before giving up.
    "--retries", "10", "--retries-sleep", "10s", "--low-level-retries", "30",
    "--contimeout", "30s", "--timeout", "5m",
    "--stats", "2s", "--stats-log-level", "INFO", "--log-level", "INFO", "--use-json-log",
  ];
}

/** The keys go in rclone's environment (another program's command line is visible to anyone on the PC). */
function rcloneEnv(keys, base = process.env) {
  return {
    ...base,
    RCLONE_S3_ACCESS_KEY_ID: keys.accessKeyId,
    RCLONE_S3_SECRET_ACCESS_KEY: keys.secretAccessKey,
    RCLONE_S3_SESSION_TOKEN: keys.sessionToken,
  };
}

/**
 * Where the file is on this laptop. The page names it by the path it read through the drive ("<drive>/REC/a.wav",
 * the first part being the drive's own name) and by its transmitter's number; the app knows each transmitter's
 * drive letter (drives.cjs). The size must match, or it is not that file.
 */
async function findSource(fs, drives, { relativePath, transmitter, bytes }) {
  const rest = String(relativePath || "").split("/").slice(1).filter(Boolean);
  if (!rest.length || rest.some((p) => p === ".." || p === ".")) return null;
  const own = drives.filter((d) => d.tag && d.tag.transmitter === transmitter);
  const others = drives.filter((d) => !own.includes(d));
  for (const d of [...own, ...others]) {
    const p = path.join(d.root, ...rest);
    try { if ((await fs.promises.stat(p)).size === bytes) return p; } catch { /* not on this drive */ }
  }
  return null;
}

/** Reads rclone's JSON log lines: progress, and the last error. */
function readLogLine(line) {
  let j;
  try { j = JSON.parse(line); } catch { return null; }
  if (!j || typeof j !== "object") return null;
  if (j.stats && typeof j.stats === "object") {
    return { kind: "stats", bytes: Number(j.stats.bytes) || 0, total: Number(j.stats.totalBytes) || 0, speed: Number(j.stats.speed) || 0 };
  }
  if (j.level === "error" || j.level === "critical") return { kind: "error", msg: String(j.msg || "rclone error").slice(0, 300) };
  return null;
}

/**
 * The running uploads, one per R2 path. A page that loads again and asks for a file already going gets the same
 * run, not a second one.
 */
function makeRclone({ bin, spawn, fs, configFile, log = () => {}, onProgress = () => {}, onBusy = () => {} }) {
  const runs = new Map();

  function busy() { onBusy(runs.size > 0); }

  function upload(req, drives) {
    const id = String((req && req.id) || "");
    if (runs.has(id)) return runs.get(id).done;
    const activeDrives = Array.isArray(drives)
      ? drives.filter((d) => d && d.tag && (!(typeof d.wavs === "number") || d.wavs > 0)).length
      : 0;
    const activeCount = Math.max(runs.size + 1, activeDrives, 1);
    const concurrency = partsForUpload(activeCount, req && req.concurrency);
    const run = { child: null, stopped: false, done: null };
    run.done = (async () => {
      const src = await findSource(fs, drives, req);
      if (!src) return { ok: false, error: "The transmitter with that file is not plugged in" };
      if (run.stopped) return { ok: false, error: "paused" };
      log(`rclone: ${src} -> ${req.keys.key} (${req.bytes} bytes)`);
      return await new Promise((resolve) => {
        let lastError = "";
        let child;
        try {
          child = spawn(bin, rcloneArgs(src, req.keys, configFile, concurrency), { env: rcloneEnv(req.keys), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
        } catch (e) { resolve({ ok: false, error: `rclone did not start: ${e && e.message}` }); return; }
        run.child = child;
        let buf = "";
        const take = (chunk) => {
          buf += String(chunk);
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const r = readLogLine(buf.slice(0, i).trim());
            buf = buf.slice(i + 1);
            if (!r) continue;
            if (r.kind === "stats") onProgress({ id, bytes: r.bytes, total: r.total || req.bytes, speed: r.speed });
            else lastError = r.msg;
          }
        };
        child.stdout && child.stdout.on("data", take);
        child.stderr && child.stderr.on("data", take);
        child.on("error", (e) => resolve({ ok: false, error: `rclone did not start: ${e && e.message}` }));
        child.on("close", (code) => {
          if (code === 0) { onProgress({ id, bytes: req.bytes, total: req.bytes, speed: 0 }); log(`rclone: ${req.keys.key} done`); resolve({ ok: true }); return; }
          const error = run.stopped ? "paused" : lastError || `rclone stopped (code ${code})`;
          log(`rclone: ${req.keys.key} not done: ${error}`);
          resolve({ ok: false, error });
        });
      });
    })().finally(() => { runs.delete(id); busy(); });
    runs.set(id, run);
    busy();
    return run.done;
  }

  function stop(id) {
    const run = runs.get(String(id));
    if (!run) return;
    run.stopped = true;
    try { run.child && run.child.kill(); } catch { /* gone */ }
  }

  function stopAll() { for (const id of runs.keys()) stop(id); }

  return { upload, stop, stopAll, running: () => [...runs.keys()] };
}

module.exports = { CHUNK, PARTS_PER_FILE, TOTAL_PARTS_BUDGET, partsForUpload, rcloneArgs, rcloneEnv, findSource, readLogLine, makeRclone };
