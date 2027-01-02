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

const NON_TEXT_INPUT = new Set([
  "button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit",
]);
const TEXT_ROLES = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);

/** Pure: is this DOM element a text field or other control where key presses belong to the field? */
function isTextField(el) {
  let cur = el;
  try {
    while (cur && typeof cur === "object") {
      if (cur.shadowRoot && cur.shadowRoot.activeElement) { cur = cur.shadowRoot.activeElement; continue; }
      if (typeof cur.tagName === "string" && cur.tagName.toUpperCase() === "IFRAME" && cur.contentDocument && cur.contentDocument.activeElement) {
        cur = cur.contentDocument.activeElement;
        continue;
      }
      break;
    }
  } catch { /* cross-origin frame */ }
  if (!cur || typeof cur !== "object" || cur.disabled) return false;
  if (cur.isContentEditable === true) return true;
  if (typeof cur.contentEditable === "string") {
    const ce = cur.contentEditable.toLowerCase();
    if (ce === "true" || ce === "plaintext-only" || (ce === "" && Object.prototype.hasOwnProperty.call(cur, "contentEditable"))) return true;
  }
  const tag = typeof cur.tagName === "string" ? cur.tagName.toUpperCase() : "";
  if (tag === "TEXTAREA") return !cur.readOnly;
  if (tag === "SELECT") return true;
  if (tag === "INPUT") {
    if (cur.readOnly) return false;
    const type = typeof cur.type === "string" && cur.type ? cur.type.toLowerCase() : "text";
    return !NON_TEXT_INPUT.has(type);
  }
  const role = String((typeof cur.getAttribute === "function" ? cur.getAttribute("role") : cur.role) || "").toLowerCase();
  return TEXT_ROLES.has(role);
}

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

  const typingWindows = new Set();
  let pendingWindow = null;

  function setTyping(on, windowId = 0) {
    if (on) typingWindows.add(windowId);
    else typingWindows.delete(windowId);
  }

  function atWindow(windowId) {
    pendingWindow = windowId;
  }

  function inputInTextField(input, extra) {
    const winId = pendingWindow;
    pendingWindow = null;
    if (winId != null ? typingWindows.has(winId) : typingWindows.has(0)) return true;
    if (!input) return false;
    if (input.typing === true || input.isComposing === true) return true;
    if (isTextField(input.target) || isTextField(input.activeElement)) return true;
    if (extra === true) return true;
    if (extra && typeof extra === "object") {
      if (extra.typing === true || isTextField(extra.target) || isTextField(extra.activeElement) || isTextField(extra)) return true;
    }
    return false;
  }

  /**
   * A key press in one of the app's other windows (Electron's before-input-event). True = it was the talk key and
   * the window must not act on it. Ctrl, Alt and the Windows key make it a shortcut, never the talk key, and while
   * someone types in a text field the key is let through to that field.
   */
  function fromWindow(input, extra) {
    const typing = inputInTextField(input, extra);
    if (!wanted || !input || input.type !== "keyDown" || input.code !== wanted) return false;
    if (input.control || input.alt || input.meta || typing) return false;
    if (!input.isAutoRepeat) press("window");
    return true;
  }

  return { set, clear, fromWindow, setTyping, atWindow, state: () => ({ wanted, anyWindow: !!held }) };
}

module.exports = { acceleratorFor, isTextField, makeTalkKey, REPEAT_MS, FIXED_CODES };
