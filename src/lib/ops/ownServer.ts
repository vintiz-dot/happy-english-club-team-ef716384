/**
 * Admin > Control center, the main database's card when the app runs on our own server (since 1 Jan 2027; the one
 * setting is supabase/functions/_lib/app-host.ts). Pure: the database's own figures (ops_db_vitals) and the newest
 * hourly copy (GET /v1/backup/newest, read from the place it is stored) in, plain words out.
 *
 * Only what is measured is said. Not shown, because nothing records it where this page can read it: the machine's
 * memory as the database sees it (the lesson server's card has the same machine's memory), and a size limit (our disk
 * is shared; the lesson server's card shows how full it is). The memory levels of dbMemoryCheck.ts were measured on
 * the old small server and are never used here.
 */
import { bytesWords, durationWords, SLOW_MS, type DbVitals, type Level, type StateWords } from "./controlCenter";
import { whenWords } from "./backupCheck";

export interface OwnDatabaseInput {
  vitals: DbVitals | null;
  /** The last ops_db_vitals read failed or timed out. */
  silent: boolean;
  /** Since when it has not answered (ms epoch), when silent. */
  silentSince: number | null;
  /** The last answer's time, measured in the browser. */
  pingMs: number | null;
  now: number;
}

export function ownDatabaseState(i: OwnDatabaseInput): StateWords {
  if (i.silent) {
    const s = i.silentSince != null ? (i.now - i.silentSince) / 1000 : null;
    const since = s != null && s >= 30 ? `No answer for ${durationWords(s)}.` : "No answer in the last few seconds.";
    return {
      level: "act", badge: "Not answering", title: "The database is not answering",
      why: `${since} This page asks again by itself. If it lasts more than 5 minutes, ask Claude to look at the server.`,
    };
  }
  if ((i.pingMs != null && i.pingMs >= SLOW_MS) || (i.vitals && i.vitals.longestS >= 20)) {
    const why = i.vitals && i.vitals.longestS >= 20
      ? `One request has been running for ${durationWords(i.vitals.longestS)}. Pages may wait.`
      : `It takes ${(i.pingMs! / 1000).toFixed(1)} s to answer. Pages feel slow.`;
    return { level: "watch", badge: "Slow", title: "The database is slow", why };
  }
  const v = i.vitals;
  if (!v) return { level: "unknown", badge: "Checking", title: "Checking the database", why: "" };
  if (v.maxConnections > 0 && v.connections / v.maxConnections >= 0.9) {
    return {
      level: "watch", badge: "Busy", title: "The database is nearly out of connections",
      why: `${v.connections} of ${v.maxConnections} are in use. Past the limit, pages stop loading.`,
    };
  }
  return { level: "ok", badge: "Running", title: "The database is running", why: i.pingMs != null ? `Answers in ${Math.round(i.pingMs)} ms.` : "Answering." };
}

/** A copy is made every hour: two missed is worth watching, a day without one needs a person. */
export const HOURLY_WATCH_H = 2;
export const HOURLY_ACT_H = 26;

/** The newest hourly copy. undefined: being read; "no_answer": could not be read; null: there is none. */
export type HourlyCopy = { at: string; bytes: number | null } | null | "no_answer" | undefined;

export function hourlyWords(c: HourlyCopy, now: number): { level: Level; title: string; figure: string } {
  if (c === undefined) return { level: "unknown", title: "Checking the hourly backup", figure: "Checking" };
  if (c === "no_answer") return { level: "unknown", title: "The hourly backup could not be checked", figure: "Could not be read this time" };
  if (c === null) return { level: "act", title: "No backup seen", figure: "No backup seen" };
  const h = (now - Date.parse(c.at)) / 3.6e6;
  const when = whenWords(c.at, now);
  const figure = `${when.charAt(0).toUpperCase()}${when.slice(1)}${c.bytes ? `, ${bytesWords(c.bytes)}` : ""}`;
  if (!Number.isFinite(h) || h > HOURLY_ACT_H) return { level: "act", title: `The last hourly backup was made ${when}`, figure };
  if (h > HOURLY_WATCH_H) return { level: "watch", title: `The last hourly backup was made ${when}`, figure };
  return { level: "ok", title: "Backed up this hour", figure };
}
