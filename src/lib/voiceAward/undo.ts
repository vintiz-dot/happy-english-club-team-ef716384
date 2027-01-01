/**
 * Taking a saved point back (2 Jan 2027).
 *
 * Undo deletes the point's row. When the delete failed or named no row, the opposite points used to be written at
 * once: if the row was already gone, or the delete had worked and only its answer was lost, the child ended up BELOW
 * where they started. Now the row is looked for by its id first, and the opposite is written only for a row that is
 * still there (or still waits on this device and will be sent). When that cannot be found out, nothing is changed.
 *
 * Pure: the two server calls and this device's list come in as `deps` (undoLive.ts).
 */
export interface UndoDeps {
  /** Delete these rows. `ids`: the ones the server says it deleted. `answered`: false when no answer came back. */
  remove(ids: string[]): Promise<{ ids: string[]; answered: boolean }>;
  /** Which of these rows are stored now; null when that could not be read. */
  stored(ids: string[]): Promise<string[] | null>;
  /** Which of these still wait on this device to be sent (src/lib/classroomOutbox.ts). */
  waitingHere(ids: string[]): string[];
}

/** Nothing could be found out, so nothing was written. Undo may simply be asked again. */
export class UndoUnknown extends Error {
  constructor() {
    super("I could not check what is saved, so I changed nothing. Try undo again in a moment");
    this.name = "UndoUnknown";
  }
}

/** Deletes the rows and returns the ids that need the opposite points: those not deleted and truly there. */
export async function removePoints(ids: string[], deps: UndoDeps): Promise<Set<string>> {
  const need = new Set(deps.waitingHere(ids));
  const sent = ids.filter((id) => !need.has(id));
  if (!sent.length) return need;
  const gone = await deps.remove(sent);
  const left = sent.filter((id) => !gone.ids.includes(id));
  if (!left.length) return need;
  const there = await deps.stored(left);
  if (!there) throw new UndoUnknown();
  const still = left.filter((id) => there.includes(id));
  // A delete that got no answer may still be on its way: the opposite beside it would take the points twice.
  if (still.length && !gone.answered) throw new UndoUnknown();
  still.forEach((id) => need.add(id));
  return need;
}
