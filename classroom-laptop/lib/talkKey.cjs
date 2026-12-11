// Voice points: the talk key from ANY window on the classroom laptop (owner's outside review, 11 Dec 2026:
// "the F9 talk key only works when the browser window has keyboard focus ... pair the talk key with a dedicated
// wireless clicker so teachers do not have to manage keyboard focus mid-lesson").
//
// The website knows the key the teacher chose (src/lib/voiceAward/talkKey.ts) and tells the app while voice points
// is listening. The app then does two things:
//   1. asks Windows for that key everywhere (Electron globalShortcut), so a press reaches voice points while
//      slides, a video or the board window are in front. ONLY for keys nothing else needs: the function keys, Page
//      Up / Page Down (a presentation clicker's two buttons), the media and volume buttons (a small Bluetooth
//      remote) and the number pad. A letter, a digit, an arrow or a full stop is never taken from the whole laptop:
//      the teacher could not type any more. `acceleratorFor` is the list; talkKey.ts has the same list
//      (`talkKeyAnyWindow`) and voice-talk-key-anywhere.test.mjs holds the two together.
//   2. for every key, hears it in the app's OTHER windows (the board window has no voice points of its own, so a
//      press there used to do nothing).
// While the key is held everywhere it does nothing else on the laptop; the Voice points card says so. Nothing here
// opens the microphone, shows a window or takes the focus: the app only tells the page "the talk key was pressed".
//
// A held key repeats (after 0.25 to 1 s, then up to 30 times a second) and a second press ENDS a command, so a
// press counts only when the key was quiet for REPEAT_MS before it.

const REPEAT_MS = 1100;

const FIXED = {
  PageUp: "PageUp",
  PageDown: "PageDown",
  MediaPlayPause: "MediaPlayPause",
  MediaTrackNext: "MediaNextTrack",
  MediaTrackPrevious: "MediaPreviousTrack",
  MediaStop: "MediaStop",
  AudioVolumeUp: "VolumeUp",
  AudioVolumeDown: "VolumeDown",
  NumpadAdd: "numadd",
  NumpadSubtract: "numsub",
  NumpadMultiply: "nummult",
  NumpadDivide: "numdiv",
  NumpadDecimal: "numdec",
};

/** Pure: KeyboardEvent.code -> the Electron accelerator Windows is asked for, or null when the key stays in the app. */
function acceleratorFor(code) {
  const c = String(code || "");
  const f = /^F(\d{1,2})$/.exec(c);
  if (f) { const n = Number(f[1]); return n >= 1 && n <= 24 ? `F${n}` : null; }
  const pad = /^Numpad(\d)$/.exec(c);
  if (pad) return `num${pad[1]}`;
  return Object.prototype.hasOwnProperty.call(FIXED, c) ? FIXED[c] : null;
}

/** The codes of FIXED, for the suite that compares this list with the website's. */
const FIXED_CODES = Object.keys(FIXED);

/**
 * `globalShortcut`: Electron's. `send(code, where)`: tell the page. `now`: a clock, for the suite.
 * `set(code)` answers { ok, anyWindow, why? }: why "key" = this key is never taken from the whole laptop,
 * "taken" = another program holds it (or Windows refused).
 */
function makeTalkKey({ globalShortcut, send, log = () => {}, now = Date.now }) {
  let wanted = "";          // the key the page asked for, whatever it is
  let held = null;          // { code, accel } while Windows gives it to us everywhere
  let lastEvent = 0;

  const press = (where) => {
    const t = now();
    const quiet = t - lastEvent;
    lastEvent = t;
    if (quiet < REPEAT_MS) return false;      // the key is being held, or pressed twice at once
    try { send(wanted, where); } catch { /* the page is gone */ }
    return true;
  };

  const release = () => {
    if (!held) return;
    try { globalShortcut.unregister(held.accel); } catch { /* already gone */ }
    held = null;
  };

  function set(code) {
    const c = typeof code === "string" ? code.slice(0, 24) : "";
    if (!c) { clear(); return { ok: true, anyWindow: false }; }
    wanted = c;
    const accel = acceleratorFor(c);
    if (!accel) { release(); return { ok: true, anyWindow: false, why: "key" }; }
    if (held && held.accel === accel) return { ok: true, anyWindow: true };
    release();
    let got = false;
    try { got = globalShortcut.register(accel, () => { press("anywhere"); }) === true; } catch (e) { log(`talk key ${accel}: ${e && e.message}`); }
    if (!got) { log(`talk key ${accel}: Windows did not give it (another program holds it)`); return { ok: false, anyWindow: false, why: "taken" }; }
    held = { code: c, accel };
    log(`talk key ${accel}: works from any window`);
    return { ok: true, anyWindow: true };
  }

  function clear() {
    if (held) log(`talk key ${held.accel}: given back`);
    release();
    wanted = "";
  }

  /**
   * A key press in one of the app's other windows (Electron's before-input-event). True = it was the talk key and
   * the window must not act on it. Ctrl, Alt and the Windows key make it a shortcut, never the talk key.
   */
  function fromWindow(input) {
    if (!wanted || !input || input.type !== "keyDown" || input.code !== wanted) return false;
    if (input.control || input.alt || input.meta) return false;
    if (!input.isAutoRepeat) press("window");
    return true;
  }

  return { set, clear, fromWindow, state: () => ({ wanted, anyWindow: !!held }) };
}

module.exports = { acceleratorFor, makeTalkKey, REPEAT_MS, FIXED_CODES };
