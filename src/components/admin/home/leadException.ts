/**
 * Which decision the admin home puts first ("Start here"): the brief's "lead with the most important VERIFIED
 * exception, the affected record, the reason and its action" (CLAUDE_CONTINUATION_BRIEF s.4, Administrator).
 *
 * The decisions come from several reads, in a fixed order of importance (the order of the list below them):
 *   1 balances to check (the server's figure, largest first)   2 Reports > Checks problems
 *   3 bills needing review, open audit items                     4 pending enrolment requests
 *   5 low attendance, ungraded work                              6 unread reception feedback
 * The lead is the first row, in that order, that is verified (its read answered, its count is known and above 0)
 * and opens a record. A read still running ABOVE the first candidate holds the choice ("pending": the screen shows
 * the lead's skeleton), so the lead never jumps from a lesser item to a bigger one as the reads arrive. A read that
 * FAILED is passed over and named (`skipped`), so the screen can say the choice was made without it.
 *
 * Pure: imports nothing (scripts/pgtest/admin-balances.test.mjs).
 */

export type LeadSlotStatus = "pending" | "failed" | "ready";

export interface LeadSlot<R> {
  /** what this read is, in words, for "chosen without ..." ("balances to check") */
  name: string;
  status: LeadSlotStatus;
  /** its rows, in the list's order */
  rows: R[];
}

export type Lead<R> =
  | { state: "pending" }
  | { state: "chosen"; row: R; skipped: string[] }
  | { state: "none"; skipped: string[] };

export function chooseLead<R>(slots: LeadSlot<R>[], eligible: (row: R) => boolean): Lead<R> {
  const skipped: string[] = [];
  for (const slot of slots) {
    if (slot.status === "pending") return { state: "pending" };
    if (slot.status === "failed") {
      skipped.push(slot.name);
      continue;
    }
    const row = slot.rows.find(eligible);
    if (row !== undefined) return { state: "chosen", row, skipped };
  }
  return { state: "none", skipped };
}

/** "balances to check", "balances to check and the review queues", "a, b and c". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
