/**
 * Writing down what became of one message, after it went out. The message is already on the phone, so a note that fails
 * must neither stop the messages behind it nor send this one again: it is tried once more, then left. What it leaves is
 * a row in state 'sending', which the next claim turns into "interrupted; it may or may not have arrived" after 15
 * minutes and never sends again (20261209230000, 20261210180000). The note itself is safe to repeat: both functions
 * only move a row that is still 'sending'.
 */
export async function noteSent(note: () => PromiseLike<{ error: unknown }>, what: string): Promise<boolean> {
  for (let go = 1; go <= 2; go++) {
    try {
      const { error } = await note();
      if (!error) return true;
      console.error(`${what}: the note failed (try ${go}):`, String((error as { message?: string })?.message ?? error).slice(0, 200));
    } catch (e) {
      console.error(`${what}: the note failed (try ${go}):`, String((e as Error)?.message ?? e).slice(0, 200));
    }
  }
  return false;
}
