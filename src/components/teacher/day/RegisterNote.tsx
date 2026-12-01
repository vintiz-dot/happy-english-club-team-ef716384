/**
 * What this device knows about a register's save, beside its roster action (C1 TCH-DAY): "Saving",
 * "Still saving", "Not saved" (what failed), "3 changes not saved" (marks kept on this device) or
 * "Saved at 14:32" (only after the server answered). The words are registerNote's (lib/copy/teacherDay.ts);
 * the state is this tab's memory and the kept draft (lib/registerDraft.ts). Nothing here reads the database.
 *
 * Motion: the badge fades in once when it changes (StateChange, remembered per lesson), so "Saved at" appears
 * once after the save succeeded and never replays on a re-render or a revisit.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, CircleDashed, Hourglass, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { useAuth } from "@/hooks/useAuth";
import {
  SLOW_SAVE_MS,
  draftCount,
  bindOutcomesTo,
  dropLegacyDrafts,
  getOutcome,
  readDraft,
  registerVersion,
  sessionStore,
  subscribeRegister,
  type SaveOutcome,
} from "@/lib/registerDraft";
import { registerNote, type NoteKind, type RegisterNote } from "@/lib/copy/teacherDay";
import { StateChange } from "./StateChange";

export type { RegisterNote };

export const NOTE_ICON: Record<NoteKind, LucideIcon> = {
  saving: Hourglass,
  slow: Hourglass,
  failed: CircleAlert,
  draft: CircleDashed,
  saved: CircleCheck,
};

/** "14:32" on the school's clock. */
export const schoolHm = (ms: number) => dayjs(ms).tz().format("HH:mm");

/** Re-renders when this tab's register state changes (a save's outcome, a kept draft written or cleared). */
export function useRegisterVersion(): number {
  return useSyncExternalStore(subscribeRegister, registerVersion, registerVersion);
}

/** This tab's last save outcome for one register (null: none since the page loaded). */
export function useRegisterOutcome(sessionId: string | null | undefined): SaveOutcome | null {
  useRegisterVersion();
  return sessionId ? getOutcome(sessionId) : null;
}

/**
 * The note for each register that has one, by lesson id. While a save is on its way it re-reads once a second,
 * so "Saving" becomes "Still saving" after SLOW_SAVE_MS without another event. `canSave(id)` false (the register
 * has closed) drops a "not saved" note: marks kept for a register that can no longer be saved ask for nothing.
 */
export function useRegisterNotes(ids: readonly string[], canSave?: (id: string) => boolean): Record<string, RegisterNote> {
  useRegisterVersion();
  // Only the signed-in person's kept marks (QA-ENGINEERING-2: a shared classroom tab never shows another
  // teacher's unsaved marks); the first version's drafts, kept without a user, are removed (storage only).
  const { user } = useAuth();
  const userId = user?.id ?? null;
  useEffect(() => {
    dropLegacyDrafts(sessionStore());
  }, []);
  // The last save's outcome is this person's: another teacher on the same tab does not read it (R6 Minor 12).
  useEffect(() => {
    bindOutcomesTo(userId);
  }, [userId]);
  const saving = ids.some((id) => getOutcome(id)?.kind === "saving");
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!saving) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [saving]);
  const now = Date.now();
  const store = sessionStore();
  const out: Record<string, RegisterNote> = {};
  for (const id of ids) {
    const note = registerNote(getOutcome(id), draftCount(readDraft(store, userId, id, now)), now, schoolHm, SLOW_SAVE_MS, canSave ? canSave(id) : true);
    if (note) out[id] = note;
  }
  return out;
}

/** The note as a badge: icon + word, its tone, faded in once when it changes. */
export function RegisterNoteBadge({ note, lessonId }: { note: RegisterNote; lessonId: string }) {
  return (
    <StateChange stateKey={`note:${note.kind}:${note.word}`} memoryId={`note:${lessonId}`}>
      <StatusBadge tone={note.tone} icon={NOTE_ICON[note.kind]}>
        {note.word}
      </StatusBadge>
    </StateChange>
  );
}
