/**
 * Is an "Add Lark mics" panel (LarkImport.tsx) open in this tab, and for which lesson? The classroom laptop's
 * Lark mics card (DesktopLarkMics.tsx) steps aside while one is: two panels showing the same transmitters, one for
 * every lesson and one for this lesson, would confuse which button sends what.
 */
const open = new Map<string, number>();
const subs = new Set<() => void>();

export function larkPanelOpened(recordingId: string): () => void {
  open.set(recordingId, (open.get(recordingId) ?? 0) + 1);
  subs.forEach((f) => f());
  return () => {
    const n = (open.get(recordingId) ?? 1) - 1;
    if (n > 0) open.set(recordingId, n); else open.delete(recordingId);
    subs.forEach((f) => f());
  };
}

export const larkPanelIsOpen = () => open.size > 0;
export function subscribeLarkPanel(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
