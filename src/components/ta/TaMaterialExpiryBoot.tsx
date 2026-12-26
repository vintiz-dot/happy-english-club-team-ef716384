import { useTaMaterialAccess } from "@/hooks/useTaMaterialAccess";

/**
 * Keeps the 48-hour TA material cache wiper running across the whole signed-in session so expired lesson packs,
 * decks, books, and resources are purged from memory and localStorage even if the TA leaves the materials tab.
 */
export function TaMaterialExpiryBoot() {
  useTaMaterialAccess();
  return null;
}
