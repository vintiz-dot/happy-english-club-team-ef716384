/**
 * The class's Loudling album: which Loudlings a class has hatched, kept between games so a new one can be called
 * NEW and the album fills up over the weeks (owner, 11 Dec 2026: "i need the game to give the students dopamine
 * rush"; the evidence report's rule is that a collection belongs to the class, never to one child).
 *
 * For now the album lives in the browser of the class board (one list per class where the game is told the class,
 * else one for the board). Nothing about a child is in it: only roster ids. Every finished game also saves its
 * hatches with the class's play (KeepSummary.hatched), so the album can be read from there once it is wanted on
 * other devices.
 */
import { LOUDLINGS } from "./roster";

export interface AlbumStore { getItem(key: string): string | null; setItem(key: string, value: string): void }

const KEY = "hec.arcade.loudlings.v1";
const keyFor = (classId?: string) => (classId ? `${KEY}.${classId}` : KEY);

function browserStore(): AlbumStore | null {
  try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; } catch { return null; }
}

/** Roster ids, in the order they were first hatched. Anything not on the roster is dropped. */
export function readAlbum(classId?: string, store: AlbumStore | null = browserStore()): string[] {
  if (!store) return [];
  try {
    const raw: unknown = JSON.parse(store.getItem(keyFor(classId)) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const real = new Set(LOUDLINGS.map((m) => m.id));
    return raw.filter((id): id is string => typeof id === "string" && real.has(id)).filter((id, i, all) => all.indexOf(id) === i);
  } catch { return []; }
}

/** Add what a game hatched; returns the album as it now is. A browser that refuses to keep it changes nothing. */
export function addToAlbum(ids: string[], classId?: string, store: AlbumStore | null = browserStore()): string[] {
  const have = readAlbum(classId, store);
  const real = new Set(LOUDLINGS.map((m) => m.id));
  for (const id of ids) if (real.has(id) && !have.includes(id)) have.push(id);
  try { store?.setItem(keyFor(classId), JSON.stringify(have)); } catch { /* private window or full disk: the game goes on */ }
  return have;
}
