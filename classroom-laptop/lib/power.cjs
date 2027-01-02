// Keeping the classroom laptop awake while work nobody watches is going (owner, 5 Dec 2026: "keep the laptop awake
// until recording + Lark uploads finish").
//
// - While any reason is held (the website says which: "recorder", "recorder-saving", "lark-import"), Windows is
//   kept from sleeping on its own (powerSaveBlocker "prevent-app-suspension"; the screen may still go dark).
// - Optionally (on by default) the lid too: while busy, closing the lid ON POWER does nothing instead of sleeping.
//   The laptop's own setting is read first, kept in a file, and put back when the work ends, when the app quits, and
//   at the next start if the app was stopped in between. On battery the lid still sleeps the laptop as before.
//   Done with Windows' own powercfg on the current power plan (no administrator rights needed on a normal plan).
const { execFile } = require("node:child_process");
const fs = require("node:fs");

/** Pure: the "Current AC Power Setting Index" in `powercfg /q ... LIDACTION` output. */
function parseLidAc(text) {
  const m = /Current AC Power Setting Index:\s*0x([0-9a-f]+)/i.exec(String(text || ""));
  return m ? parseInt(m[1], 16) : null;
}

/** Pure: the reasons map after one change; and whether anything is held. */
function applyReason(reasons, reason, on) {
  const next = new Set(reasons);
  if (on) next.add(String(reason)); else next.delete(String(reason));
  return next;
}

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, timeout: 15000 }, (err, stdout) => resolve(err ? null : String(stdout))));
}

function makePower({ powerSaveBlocker, restoreFile, log, platform = process.platform }) {
  const byOwner = new Map();
  let blocker = null;
  let lidWanted = true;
  let lidHeld = false;
  let lidBusy = Promise.resolve();
  const listeners = new Set();

  const allReasons = () => {
    const all = new Set();
    for (const set of byOwner.values()) for (const r of set) all.add(r);
    return all;
  };

  const readRestore = () => { try { return JSON.parse(fs.readFileSync(restoreFile, "utf8")); } catch { return null; } };

  async function setLid(value) {
    if ((await run("powercfg", ["/setacvalueindex", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION", String(value)])) === null) return false;
    await run("powercfg", ["/setactive", "SCHEME_CURRENT"]);
    return true;
  }

  async function holdLid() {
    if (platform !== "win32" || lidHeld) return;
    const before = parseLidAc(await run("powercfg", ["/q", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION"]));
    if (before == null) { log("lid: could not read the laptop's lid setting; left as it is"); return; }
    if (before === 0) return;                       // already "do nothing"
    fs.writeFileSync(restoreFile, JSON.stringify({ lidAc: before, at: new Date().toISOString() }));
    if (await setLid(0)) { lidHeld = true; log(`lid: closing the lid on power does nothing while busy (was ${before})`); }
    else { try { fs.unlinkSync(restoreFile); } catch {} log("lid: Windows refused the change; left as it is"); }
  }

  async function releaseLid() {
    const r = readRestore();
    if (!r || typeof r.lidAc !== "number") { lidHeld = false; return; }
    if (platform === "win32" && (await setLid(r.lidAc))) log(`lid: put back to ${r.lidAc}`);
    try { fs.unlinkSync(restoreFile); } catch {}
    lidHeld = false;
  }

  function sync() {
    const reasons = allReasons();
    const busy = reasons.size > 0;
    if (busy && blocker == null) blocker = powerSaveBlocker.start("prevent-app-suspension");
    if (!busy && blocker != null) { try { powerSaveBlocker.stop(blocker); } catch {} blocker = null; }
    const wantLid = busy && lidWanted;
    lidBusy = lidBusy.then(() => (wantLid ? holdLid() : releaseLid())).catch((e) => log(`lid: ${e && e.message}`));
    listeners.forEach((f) => f([...reasons]));
  }

  return {
    /** At start: a lid setting left changed by a stopped app is put back. */
    recover: () => { lidBusy = lidBusy.then(releaseLid); return lidBusy; },
    set(reason, on, owner = "page") {
      const key = String(owner || "page");
      const prev = allReasons();
      const next = applyReason(byOwner.get(key) || new Set(), reason, on);
      if (next.size) byOwner.set(key, next); else byOwner.delete(key);
      const now = allReasons();
      if (now.size === prev.size && [...now].every((x) => prev.has(x))) return;
      sync();
    },
    clear(owner = "page") {
      const key = String(owner || "page");
      if (!byOwner.has(key)) return;
      const prev = allReasons();
      byOwner.delete(key);
      const now = allReasons();
      if (now.size === prev.size && [...now].every((x) => prev.has(x))) return;
      sync();
    },
    reasons: () => [...allReasons()],
    busy: () => allReasons().size > 0,
    setLidWanted(v) { lidWanted = !!v; sync(); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    /** Before quitting: let go of everything (and wait for the lid to be put back). */
    async shutdown() { byOwner.clear(); sync(); await lidBusy; },
  };
}

module.exports = { parseLidAc, applyReason, makePower };
