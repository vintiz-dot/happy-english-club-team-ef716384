/**
 * Voice points: the talk key (owner, 10 Dec 2026, "Say HEC, no set-up, plus a talk key").
 *
 * One key on the laptop, or one button of a presentation clicker (a clicker is a keyboard: its
 * buttons send Page Down, Page Up, B, F5...), starts a command with no wake word: press, say
 * "add five to Bella", stop talking. The key is the person's choice on this device; F9 until
 * they pick another. In a browser it works while the page is in front. In the classroom laptop's
 * app (11 Dec 2026, classroom-laptop/lib/talkKey.cjs) a key nothing else needs works from any
 * window on the laptop: `talkKeyAnyWindow`.
 *
 * Pure: imports nothing. scripts/pgtest/voice-talk-key.test.mjs holds it.
 */

/** KeyboardEvent.code of the key used until the person picks one. */
export const TALK_KEY_DEFAULT = "F9";
/** Stored when the person wants no talk key. */
export const TALK_KEY_OFF = "off";
export const TALK_KEY_STORE = (userId: string) => `hec-voice-talk-key:${userId}`;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Keys that can never be the talk key: they leave a dialog, move the focus, or press what has it. */
const NEVER = new Set(["Escape", "Tab", "Enter", "NumpadEnter", "Space", "Backspace", "Delete"]);
const MODIFIER = /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^(CapsLock|ContextMenu|Fn|FnLock|NumLock|ScrollLock)$/;

export function talkKeyOk(code: string | null | undefined): boolean {
  return !!code && code !== "Unidentified" && code.length <= 24 && !NEVER.has(code) && !MODIFIER.test(code);
}

/** The key's code, or "" when the person switched the talk key off. */
export function readTalkKey(userId: string | null, store?: Store | null): string {
  if (!userId) return TALK_KEY_DEFAULT;
  try {
    const s = store ?? localStorage;
    const v = s.getItem(TALK_KEY_STORE(userId));
    if (v === TALK_KEY_OFF) return "";
    return talkKeyOk(v) ? (v as string) : TALK_KEY_DEFAULT;
  } catch {
    return TALK_KEY_DEFAULT;
  }
}

/** `code` null: back to F9. "": no talk key. */
export function writeTalkKey(userId: string | null, code: string | null, store?: Store | null): void {
  if (!userId) return;
  try {
    const s = store ?? localStorage;
    if (code === null) s.removeItem(TALK_KEY_STORE(userId));
    else if (code === "") s.setItem(TALK_KEY_STORE(userId), TALK_KEY_OFF);
    else if (talkKeyOk(code)) s.setItem(TALK_KEY_STORE(userId), code);
  } catch {
    /* private window: the choice lasts until the page closes */
  }
}

/** "F9", "Page Down", "B", "5", "Arrow Right": the key's name as printed on it, near enough. */
export function talkKeyLabel(code: string): string {
  if (!code) return "none";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return `Numpad ${code.slice(6)}`;
  return code.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export interface KeyPress {
  code: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  /** The press happened in a text box (input, textarea, an editable element). */
  typing?: boolean;
}

/**
 * Is this press the talk key? Never a held key repeating, never with Ctrl, Alt or the Windows/Command
 * key (those are shortcuts), and while the person types in a text box only a function key (F1-F24)
 * counts: a letter or Page Down there belongs to the text.
 */
export function isTalkPress(e: KeyPress, talkKey: string): boolean {
  if (!talkKey || e.code !== talkKey || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.typing && !/^F\d{1,2}$/.test(e.code)) return false;
  return true;
}

/**
 * Can the classroom laptop's app take this key from the whole laptop, so that it works while slides,
 * a video or the board window are in front? Only keys nothing else needs: the function keys, Page Up
 * and Page Down (a presentation clicker's two buttons), the media and volume buttons (a small
 * Bluetooth remote) and the number pad. Never a letter, a digit, an arrow or a full stop: nobody
 * could type any more. The SAME list as `acceleratorFor` in classroom-laptop/lib/talkKey.cjs
 * (voice-talk-key-anywhere.test.mjs compares the two key by key).
 */
const ANY_WINDOW = new Set([
  "PageUp", "PageDown",
  "MediaPlayPause", "MediaTrackNext", "MediaTrackPrevious", "MediaStop",
  "AudioVolumeUp", "AudioVolumeDown",
  "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal",
]);
export function talkKeyAnyWindow(code: string | null | undefined): boolean {
  if (!code) return false;
  const f = /^F(\d{1,2})$/.exec(code);
  if (f) return Number(f[1]) >= 1 && Number(f[1]) <= 24;
  return /^Numpad\d$/.test(code) || ANY_WINDOW.has(code);
}

/** Where the talk key works on this device, for the Voice points card. */
export type TalkKeyReach =
  | "page" // a browser: while this page is in front
  | "any" // the laptop's app holds it: from any window
  | "app_key" // the laptop's app, but this key is never taken from the whole laptop
  | "app_taken" // the laptop's app asked Windows and another program holds the key
  | "app_old"; // the laptop's app from before 11 Dec 2026

/** One sentence for the card. `label` is the key's name ("F9", "Page Down"). */
export function talkKeyReachWords(reach: TalkKeyReach, label: string): string | null {
  switch (reach) {
    case "any":
      return `${label} works from any window on this laptop while voice points listens, and does nothing else meanwhile.`;
    case "app_key":
      return `${label} works only while HEC Classroom is in front. To use it from any window, choose F9, another F key, or a clicker's Page Up or Page Down button.`;
    case "app_taken":
      return `Another program is using ${label}, so it works only while HEC Classroom is in front. Choose another key.`;
    case "app_old":
      return "After this app's next update the talk key will work from any window.";
    default:
      return null;
  }
}
