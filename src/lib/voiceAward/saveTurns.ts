/**
 * Whose turn it is to be saved (2 Jan 2027). One thing is saved or undone at a time. A card confirmed while another
 * save ran used to be dropped without a word; now it waits its turn, in the order the cards were confirmed.
 *
 * `busy`: something is being saved or undone at this moment. Pure, so the rule is tested without a page.
 */
export class SaveTurns<C> {
  /** The card being saved now. */
  saving: C | null = null;
  private line: C[] = [];

  /** A card was confirmed: save it now, it waits, or it is already saved or waiting. */
  confirm(card: C, busy: boolean): "save" | "waits" | "already" {
    if (card === this.saving || this.line.includes(card)) return "already";
    if (!busy) return "save";
    this.line.push(card);
    return "waits";
  }

  /** The next card to save, when nothing else is being saved. */
  next(busy: boolean): C | null {
    return busy ? null : this.line.shift() ?? null;
  }

  /** Cancelled: false for the card being saved at this moment, which is too late. */
  cancel(card: C): boolean {
    if (card === this.saving) return false;
    this.line = this.line.filter((c) => c !== card);
    return true;
  }

  /** Another person signed in: nothing of the last one is saved as theirs. */
  clear(): void {
    this.line = [];
  }
}
