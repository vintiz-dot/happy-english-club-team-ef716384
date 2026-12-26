// Lesson packs: reading and writing through the database's functions (20261210200000_lesson_packs.sql), and loading
// the lesson's slides to build its run sheet. Used by the Lesson packs pages and the laptop's printing.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import { CATALOG } from "@/lib/lessonDecks/catalog.generated";
import type { Deck, Unit } from "@/lib/lessonDecks/types";
import {
  buildRunSheet, deckOutline, findDeck, suggestDeck,
  type DeckOutline, type PackCatalog, type PackData, type PrintDetail, type RunSheet, type Suggestion,
} from "./runSheet";
import type { PackDays } from "./autopilot";

const db = supabase as any;
const text = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
/** The functions are not there yet (the update has not reached the database). */
export const packMissing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(text(e));
export const packError = text;

// Each call names its function in plain sight (db.rpc("...")), so the list of pinned functions in
// scripts/pgtest/money-write-paths.test.mjs sees every one.
async function out<T>(call: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await call;
  if (error) throw error;
  return data as T;
}

export type PackDataWithWindow = PackData & {
  ta_only?: boolean;
  ta_window?: boolean;
  expires_at?: string | null;
};

export const readDays = (from?: string, to?: string) => out<PackDays>(db.rpc("lesson_pack_days", { p_from: from ?? null, p_to: to ?? null }));
export const readPackData = (sessionId: string) => out<PackDataWithWindow>(db.rpc("lesson_pack_data", { p_session: sessionId }));
export const setDeck = (sessionId: string, deckId: string | null) => out<null>(db.rpc("lesson_pack_set_deck", { p_session: sessionId, p_deck: deckId }));
export const claimPrint = (sessionId: string, device: string, force = false) =>
  out<{ ok: boolean; state: string; why?: string }>(db.rpc("lesson_pack_print_claim", { p_session: sessionId, p_device: device, p_force: force }));
export const printDone = (sessionId: string, device: string, state: "printed" | "nothing" | "skipped" | "failed", detail: PrintDetail) =>
  out<null>(db.rpc("lesson_pack_print_done", { p_session: sessionId, p_device: device, p_state: state, p_detail: detail }));

export interface ZaloCard { bot: boolean; bot_name?: string | null; bot_link?: string | null; code?: string; linked?: boolean; linked_name?: string | null; linked_at?: string | null }
export const readZaloCard = () => out<ZaloCard>(db.rpc("lesson_pack_zalo_card"));
export const unlinkZalo = () => out<null>(db.rpc("lesson_pack_zalo_unlink"));

export interface PackAdmin {
  settings: { print_mode: "off" | "ask" | "auto"; print_minutes_before: number; spare_copies: number; two_sided: boolean; run_sheet_on_paper: boolean; evening_time: string; teacher_zalo: boolean; site_base: string | null; last_tick_at: string | null };
  staff: { user_id: string; name: string; assistant: boolean; prints_for_all: boolean; zalo: boolean }[];
  sends: { sent_7d: number; waiting: number; failed_7d: number; last_error: string | null };
  bot: boolean;
}
export const readAdmin = () => out<PackAdmin>(db.rpc("lesson_pack_admin"));
export const saveSettings = (patch: Record<string, unknown>) => out<null>(db.rpc("lesson_pack_save_settings", { p_patch: patch }));
export const setPrinterAccount = (userId: string, on: boolean) => out<null>(db.rpc("lesson_pack_set_printer", { p_user: userId, p_on: on }));

// ---------------------------------------------------------------- the slides

let catalogPromise: Promise<PackCatalog> | null = null;
/** Without the site's own file (an old build, offline): the same order from the app's unit list, lessons unnamed. */
function catalogFromApp(): PackCatalog {
  const books = new Map<string, PackCatalog["books"][number]>();
  for (const e of CATALOG) {
    const key = `${e.curriculum}|${e.level}`;
    if (!books.has(key)) books.set(key, { curriculum: e.curriculum, level: e.level, decks: [] });
    e.deckIds.forEach((id, i) => books.get(key)!.decks.push({ id, unit: e.unit, lesson: i + 1, title: `Lesson ${i + 1}`, unitTitle: e.title }));
  }
  const out = [...books.values()];
  for (const b of out) b.decks.sort((a, c) => a.unit - c.unit || a.lesson - c.lesson);
  return { v: 1, books: out };
}
/** Every book's lessons in teaching order: the file the build wrote (the one the 20:00 message reads too). */
export function loadCatalog(): Promise<PackCatalog> {
  catalogPromise ??= (async () => {
    try {
      const r = await fetch("/lesson-pack/catalog.json", { cache: "no-cache" });
      const j = r.ok && /json/i.test(r.headers.get("content-type") ?? "") ? ((await r.json()) as PackCatalog) : null;
      if (j && j.v === 1 && Array.isArray(j.books) && j.books.length) return j;
    } catch { /* the app's own list below */ }
    return catalogFromApp();
  })();
  return catalogPromise;
}

/** A lesson's slides and their unit, loaded as the slide screens load them (one unit's file). */
export async function loadDeck(deckId: string): Promise<{ deck: Deck; unit: Unit } | null> {
  const id = deckId.replace(/-grammar$/, "");
  const entry = CATALOG.find((e) => e.deckIds.includes(id));
  if (!entry) return null;
  const unit = await entry.load();
  const deck = unit.decks.find((d) => d.id === id);
  return deck ? { deck, unit } : null;
}

export interface Pack {
  data: PackDataWithWindow;
  catalog: PackCatalog;
  suggestion: Suggestion;
  outline: DeckOutline | null;
  deck: { deck: Deck; unit: Unit } | null;
  sheet: RunSheet;
}

/** Everything one lesson's pack shows and prints. */
export async function loadPack(sessionId: string): Promise<Pack> {
  const [data, catalog] = await Promise.all([readPackData(sessionId), loadCatalog()]);
  const suggestion = suggestDeck(data.deck, catalog);
  let deck: Pack["deck"] = null;
  if (suggestion.deckId) {
    try { deck = await loadDeck(suggestion.deckId); } catch { deck = null; }
  }
  const outline = deck ? deckOutline(deck.deck, deck.unit) : null;
  // The slides could not be loaded: the sheet says there is no plan instead of showing an empty one.
  const shown: Suggestion = suggestion.deckId && !outline ? { deckId: null, why: "none" } : suggestion;
  return { data, catalog, suggestion: shown, outline, deck, sheet: buildRunSheet(data, outline, shown) };
}

/** The book a class's lessons come from in the catalog: by the lesson suggested, else by the class's own book. */
export function bookFor(pack: Pick<Pack, "catalog" | "suggestion">, classBook: { curriculum: string; level: number } | null): PackCatalog["books"][number] | null {
  const at = findDeck(pack.catalog, pack.suggestion.deckId ?? pack.suggestion.after?.deckId);
  if (at) return at.book;
  return classBook ? pack.catalog.books.find((b) => b.curriculum === classBook.curriculum && b.level === classBook.level) ?? null : null;
}
