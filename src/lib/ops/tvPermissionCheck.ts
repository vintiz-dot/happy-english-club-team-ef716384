/**
 * Admin > Fix it, the reception TV's permission line (owner, 11 Dec 2026: "if that option was available why didn't
 * you do it from the first time you built the app?"). Pure: the one row of public.reception_tv_permission in, plain
 * words out.
 *
 * The TV runs the display in LG's Developer Mode, which lasts 50 hours from each renewal. When it runs out, the TV
 * removes the display the next time it restarts and the mode has to be set up again at the TV. The server renews it
 * twice a day with the TV's code (edge function reception-tv-permission); the laptop's helper hands that code in
 * whenever it is on the TV's Wi-Fi, and renews by itself too.
 */
export interface TvPermissionRow {
  /** When the laptop last handed in the TV's code; null = the server has none yet. */
  codeAt: string | null;
  /** The last renewal LG accepted, and who made it. */
  renewedAt: string | null;
  renewedBy: "server" | "laptop" | null;
  /** The server's last try, and why it failed (null = it worked). */
  triedAt: string | null;
  error: string | null;
  /** LG answered and said no: the code is no longer the TV's. */
  refused: boolean;
}
export type TvPermissionLevel = "ok" | "soon" | "act" | "unknown";
export interface TvPermissionWords {
  level: TvPermissionLevel; title: string; why: string; fix: string | null;
  /** Show "Renew now": the server has a code to renew with. */
  canRenew: boolean;
}

/** LG's session length. */
export const TV_PERMISSION_HOURS = 50;
/** Two renewals a day: with less than this left, at least two have been missed. */
export const TV_PERMISSION_SOON_H = 24;

const LAPTOP_VISIT = "Open HEC Classroom on the laptop at the centre, on the HEC Wi-Fi, with the TV on, and leave it for five minutes. It reads the TV's code and hands it to the server by itself.";
const SET_UP_AGAIN = "If the TV shows its home screen instead of the display, Developer Mode has ended on the TV and has to be set up again there: ask Claude.";

function hoursWords(h: number): string {
  if (h < 1) return "less than an hour";
  const n = Math.floor(h);
  return n === 1 ? "1 hour" : `${n} hours`;
}
const byWords = (by: TvPermissionRow["renewedBy"]) => (by === "laptop" ? "the laptop" : "the server");

/** Hours of permission left, counted from the last accepted renewal; null when none is known. */
export function hoursLeft(row: TvPermissionRow | null, now: number): number | null {
  if (!row?.renewedAt) return null;
  const at = Date.parse(row.renewedAt);
  if (!Number.isFinite(at)) return null;
  return TV_PERMISSION_HOURS - (now - at) / 3.6e6;
}

export function tvPermissionWords(row: TvPermissionRow | null, now: number): TvPermissionWords {
  const hasCode = !!row?.codeAt;
  const left = hoursLeft(row, now);
  const failed = !!row?.error;

  if (!hasCode) {
    return {
      level: "act",
      title: "The server cannot renew the TV's permission yet",
      why: "The reception TV lets our display run for 50 hours at a time. The server can renew that by itself, but it needs the TV's code first, and only the laptop can read it from the TV.",
      fix: `${LAPTOP_VISIT} This is needed once.`,
      canRenew: false,
    };
  }
  if (row!.refused) {
    return {
      level: "act",
      title: "LG no longer accepts the TV's code",
      why: `${row!.error ?? "LG said no to the code."} That happens when Developer Mode ended on the TV or was started afresh.`,
      fix: `${LAPTOP_VISIT} ${SET_UP_AGAIN}`,
      canRenew: true,
    };
  }
  if (left == null) {
    return {
      level: failed ? "act" : "unknown",
      title: failed ? "The TV's permission could not be renewed" : "The TV's permission has not been renewed by the server yet",
      why: failed ? `${row!.error}` : "The server has the TV's code and renews at 08:11 and 20:11.",
      fix: failed ? "Press Renew now. If it fails again, ask Claude to look." : "Press Renew now to do it at once.",
      canRenew: true,
    };
  }
  if (left <= 0) {
    return {
      level: "act",
      title: "The TV's permission has run out",
      why: `The last renewal was by ${byWords(row!.renewedBy)}, ${hoursWords((now - Date.parse(row!.renewedAt!)) / 3.6e6)} ago.${failed ? ` The last try failed: ${row!.error}` : ""} The display keeps running until the TV next restarts.`,
      fix: `Press Renew now. ${SET_UP_AGAIN}`,
      canRenew: true,
    };
  }
  if (left < TV_PERMISSION_SOON_H) {
    return {
      level: "soon",
      title: `The TV's permission runs out in ${hoursWords(left)}`,
      why: failed ? `The server's last try failed: ${row!.error}` : "The server's renewals have not gone through for a day.",
      fix: "Press Renew now. If it fails, ask Claude to look before the time runs out.",
      canRenew: true,
    };
  }
  return {
    level: "ok",
    title: "The TV keeps its permission",
    why: `Renewed by ${byWords(row!.renewedBy)}; ${hoursWords(left)} left of 50. The server renews it at 08:11 and 20:11, with or without the laptop.${failed ? ` Its last try failed (${row!.error}); it tries again at the next one.` : ""}`,
    fix: null,
    canRenew: true,
  };
}
