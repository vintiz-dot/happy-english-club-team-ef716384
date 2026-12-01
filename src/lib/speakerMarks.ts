/**
 * Who's speaking: the pure part. A mark says who speaks FROM that moment on;
 * the screen's "active" tiles are just the latest mark read back.
 * Teacher and chorus are exclusive tiles; children can be several at once.
 */
export type SpeakerKind = "student" | "teacher" | "chorus" | "stop";
export interface SpeakerState { kind: SpeakerKind; studentIds: string[] }
export const NOBODY: SpeakerState = { kind: "stop", studentIds: [] };

export function stateOf(latest: { kind: SpeakerKind; student_ids: string[] | null } | null | undefined): SpeakerState {
  if (!latest) return NOBODY;
  return { kind: latest.kind, studentIds: latest.kind === "student" ? [...(latest.student_ids ?? [])] : [] };
}

/** What tapping a tile makes the next mark. */
export function tap(cur: SpeakerState, tile: { kind: "teacher" | "chorus" } | { kind: "student"; id: string }): SpeakerState {
  if (tile.kind !== "student") return cur.kind === tile.kind ? NOBODY : { kind: tile.kind, studentIds: [] };
  const ids = cur.kind === "student" ? cur.studentIds : [];
  const next = ids.includes(tile.id) ? ids.filter((x) => x !== tile.id) : [...ids, tile.id];
  return next.length ? { kind: "student", studentIds: next } : NOBODY;
}

/**
 * 24 Nov 2026 (owner: tapping on and off was tedious). A plain tap on a child
 * is "now THIS child speaks": it replaces whoever was marked, so the next
 * child's tap ends the last one's turn and nobody needs tapping off. The
 * teacher's own turns come from their microphone overnight, and a child's
 * turn ends there on its own when the teacher speaks. Tapping the one child
 * who is speaking stops them. A long press adds a child to whoever is
 * speaking: a conversation (`tap`).
 */
export function tapOne(cur: SpeakerState, tile: { kind: "teacher" | "chorus" } | { kind: "student"; id: string }): SpeakerState {
  if (tile.kind !== "student") return tap(cur, tile);
  const ids = cur.kind === "student" ? cur.studentIds : [];
  if (ids.includes(tile.id)) {
    const rest = ids.filter((x) => x !== tile.id);
    return rest.length ? { kind: "student", studentIds: rest } : NOBODY;
  }
  return { kind: "student", studentIds: [tile.id] };
}

/** "1:05:09" / "4:07" into the recording. */
export function offsetLabel(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "";
  const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

/**
 * 23 Nov 2026 (owner): two or more children speaking at once is a
 * conversation / dialogue. A mark already holds everyone speaking from that
 * moment, so this is read from the mark, never stored twice.
 */
export function isConversation(s: { kind: SpeakerKind; studentIds?: string[]; student_ids?: string[] | null }): boolean {
  const ids = s.studentIds ?? s.student_ids ?? [];
  return s.kind === "student" && ids.length >= 2;
}

/** How the board names what is going on now. */
export function speakingLabel(s: SpeakerState, nameOf: (id: string) => string): string {
  if (s.kind === "teacher") return "Teacher speaking";
  if (s.kind === "chorus") return "Everyone (chorus)";
  if (s.kind === "stop" || !s.studentIds.length) return "Nobody marked";
  const names = s.studentIds.map(nameOf).join(" + ");
  return isConversation(s) ? `Conversation: ${names}` : `${names} speaking`;
}

/**
 * The children to show: those marked Present or Late at this lesson. With no
 * register read (not marked yet, or not readable), everyone enrolled.
 */
export function presentChildren<K extends { student_id: string }>(roster: K[], register: { student_id: string; status: string }[] | null | undefined): K[] {
  if (!register || !register.length) return roster;
  const here = new Set(register.filter((r) => /^(present|late)$/i.test(r.status)).map((r) => r.student_id));
  return roster.filter((k) => here.has(k.student_id));
}

/** A hold of this long on a child's tile is the long press (a conversation). */
export const LONG_PRESS_MS = 450;

// ---------------------------------------------------------------------------
// Lesson highlights (1 Dec 2026): the strip on the recording bar. The same
// marks, plus a star for a great moment, and keys (opt-in).
// ---------------------------------------------------------------------------

/** What a key means on the strip. null = not one of ours. */
export type KeyAction =
  | { kind: "student"; id: string }
  | { kind: "teacher" }
  | { kind: "chorus" }
  | { kind: "stop" }
  | { kind: "star" }
  | { kind: "undo" };

/**
 * 1-9 = the children on the chips, in order (a number with no child on it is
 * nothing); T = teacher, E = everyone, 0 = nobody, S = star, Z = undo. The
 * deck player's keys (arrows, Space, PageUp/PageDown, Escape, N) are not here.
 */
export function keyToTile(key: string, childIds: string[]): KeyAction | null {
  if (typeof key !== "string" || key.length !== 1) return null;
  if (key >= "1" && key <= "9") {
    const id = childIds[Number(key) - 1];
    return id ? { kind: "student", id } : null;
  }
  switch (key.toLowerCase()) {
    case "0": return { kind: "stop" };
    case "t": return { kind: "teacher" };
    case "e": return { kind: "chorus" };
    case "s": return { kind: "star" };
    case "z": return { kind: "undo" };
    default: return null;
  }
}

/** The part of a key event this rule reads (a DOM KeyboardEvent fits). */
export interface KeyEventLike {
  ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; repeat?: boolean; isComposing?: boolean;
  target?: unknown;
}

/**
 * True when a key must be left alone: with Ctrl / Alt / Meta, auto-repeat,
 * while an input method is composing, while the person is typing (input,
 * textarea, select, contenteditable), or while a modal dialog is open.
 */
export function keyIgnored(e: KeyEventLike, modalOpen: boolean): boolean {
  if (modalOpen) return true;
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing) return true;
  const t = e.target as { tagName?: string; isContentEditable?: boolean; getAttribute?: (n: string) => string | null } | null | undefined;
  if (!t) return false;
  const tag = String(t.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (t.isContentEditable) return true;
  const ce = typeof t.getAttribute === "function" ? t.getAttribute("contenteditable") : null;
  if (ce != null && ce.toLowerCase() !== "false") return true;
  const role = typeof t.getAttribute === "function" ? t.getAttribute("role") : null;
  return role === "textbox" || role === "combobox" || role === "searchbox";
}

/**
 * The tables of lesson highlights are missing until the owner pastes the
 * migration (Postgres 42P01, PostgREST PGRST205, or a "schema cache" text).
 * Everything of highlights then stays hidden instead of showing an error.
 */
export function highlightsMissing(err: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? "");
  const msg = String(err.message ?? "");
  return code === "42P01" || code === "PGRST205" || /schema cache|relation .* does not exist|could not find the table/i.test(msg);
}

/**
 * Whether the strip starts open. In full screen it always starts collapsed
 * (owner's D5); elsewhere the person's last choice (collapsed when unknown).
 */
export function stripStartsOpen(stored: boolean | null | undefined, fullscreen: boolean): boolean {
  return fullscreen ? false : stored === true;
}

/**
 * The row a star inserts: the lesson, the children picked (none = whoever the speaker marks say) and the time the
 * teacher PRESSED the star. Pressed, never picked: "who was it?" can wait 5 s, and the server stamps `at` at the
 * insert, so the press time is what tells the lesson monitor where the moment is. The server fills the rest.
 */
export function starRow(sessionId: string, studentIds: string[], pressedAtIso: string): { session_id: string; client_at: string; student_ids?: string[] } {
  const row: { session_id: string; client_at: string; student_ids?: string[] } = { session_id: sessionId, client_at: pressedAtIso };
  if (studentIds.length) row.student_ids = studentIds;
  return row;
}

/**
 * A key that changes who is speaking (a child, teacher, everyone, nobody) or undoes a mark waits while the last
 * write is still going: "3 then Z" fast must not undo the PREVIOUS mark, and a one-child mark is attendance proof.
 * The star is its own path.
 */
export function keyWaitsForIdle(a: KeyAction): boolean {
  return a.kind !== "star";
}
