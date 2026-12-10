/**
 * Voice points: the talk key (owner, 10 Dec 2026, "Say HEC, no set-up, plus a talk key").
 *
 * One key on the laptop, or one button of a presentation clicker (a clicker is a keyboard: its
 * buttons send Page Down, Page Up, B, F5...), starts a command with no wake word: press, say
 * "add five to Bella", stop talking. The key is the person's choice on this device; F9 until
 * they pick another. It works while the app's window is in front.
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
