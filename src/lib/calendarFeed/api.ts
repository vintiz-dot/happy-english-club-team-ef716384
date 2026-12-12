// Calendar sync: the page's calls to the database's functions (20261212030000_calendar_feeds.sql).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import type { FeedLang } from "./ics";

const db = supabase as any;
export const feedError = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
/** The functions are not there yet (the update has not reached the database): the card is not drawn. */
export const feedMissing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(feedError(e));

export interface FeedLink { token: string | null; lang?: FeedLang; made_at?: string | null; last_read_at?: string | null; reads?: number }
export interface ClassLink extends FeedLink { id: string; name: string }
export interface MyFeeds { ok: boolean; mine: FeedLink | null; classes: ClassLink[] }
export type FeedAction = "look" | "make" | "reset" | "stop";

// Each call names its function in plain sight (db.rpc("...")), so the list of pinned functions in
// scripts/pgtest/money-write-paths.test.mjs sees every one.
async function out<T>(call: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await call;
  if (error) throw error;
  return data as T;
}

export const readMyFeeds = () => out<MyFeeds>(db.rpc("calendar_feed_mine"));
export const feedAction = (classId: string | null, action: FeedAction, lang?: FeedLang | null) =>
  out<FeedLink & { ok: boolean }>(db.rpc("calendar_feed_get", { p_class: classId, p_action: action, p_lang: lang ?? null }));
