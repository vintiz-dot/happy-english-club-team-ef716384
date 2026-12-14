/**
 * Pure engagement metrics, tiers, gauges, and sorting for the Parent Link Engagement Monitor
 * inside Admin > System > Control center.
 */
import type { Gauge, Level, StateWords } from "./controlCenter";

export interface ParentEngagementRow {
  student_id: string;
  full_name: string;
  family_id: string | null;
  family_name: string | null;
  class_names: string | null;
  has_link: boolean;
  link_created_at: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  open_count: number;
  visits_7d: number;
  visits_30d: number;
  alert_phones: number;
  signed_phones: number;
  app_sign_ins: number;
  last_signup_at: string | null;
  has_account: boolean;
}

export type EngagementTier = "active" | "occasional" | "sent_unopened" | "no_link";

export interface ParentEngagementSummary {
  totalStudents: number;
  linksCreated: number;
  openedEver: number;
  active7d: number;
  regular30d: number;
  withAlertsOrApp: number;
  totalVisits7d: number;
  totalVisits30d: number;
  totalVisitsAll: number;
  byTier: Record<EngagementTier, number>;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function engagementTierOf(row: ParentEngagementRow, nowMs = Date.now()): EngagementTier {
  if (!row.has_link) return "no_link";
  const lastMs = row.last_seen_at ? Date.parse(row.last_seen_at) : NaN;
  const seenIn7d = Number.isFinite(lastMs) && nowMs - lastMs <= SEVEN_DAYS_MS;
  if (row.visits_7d > 0 || seenIn7d || row.visits_30d >= 2 || row.open_count >= 2) {
    return "active";
  }
  if (row.last_seen_at || row.open_count > 0 || row.alert_phones > 0 || row.signed_phones > 0) {
    return "occasional";
  }
  return "sent_unopened";
}

export const TIER_LABEL: Record<EngagementTier, { label: string; tone: "success" | "brass" | "warn" | "neutral" }> = {
  active: { label: "Checking in", tone: "success" },
  occasional: { label: "Opened before", tone: "brass" },
  sent_unopened: { label: "Link not opened", tone: "warn" },
  no_link: { label: "No link sent", tone: "neutral" },
};

export function summarizeParentEngagement(
  rows: ParentEngagementRow[],
  nowMs = Date.now(),
): ParentEngagementSummary {
  const byTier: Record<EngagementTier, number> = {
    active: 0,
    occasional: 0,
    sent_unopened: 0,
    no_link: 0,
  };
  let linksCreated = 0;
  let openedEver = 0;
  let active7d = 0;
  let regular30d = 0;
  let withAlertsOrApp = 0;
  let totalVisits7d = 0;
  let totalVisits30d = 0;
  let totalVisitsAll = 0;

  for (const r of rows) {
    const tier = engagementTierOf(r, nowMs);
    byTier[tier]++;
    if (r.has_link) linksCreated++;
    if (r.last_seen_at || r.open_count > 0) openedEver++;
    const lastMs = r.last_seen_at ? Date.parse(r.last_seen_at) : NaN;
    if (r.visits_7d > 0 || (Number.isFinite(lastMs) && nowMs - lastMs <= SEVEN_DAYS_MS)) {
      active7d++;
    }
    if (r.visits_30d >= 2 || r.open_count >= 2) regular30d++;
    if (r.alert_phones > 0 || r.signed_phones > 0) withAlertsOrApp++;
    totalVisits7d += Math.max(0, Number(r.visits_7d) || 0);
    totalVisits30d += Math.max(0, Number(r.visits_30d) || 0);
    totalVisitsAll += Math.max(0, Number(r.open_count) || (r.last_seen_at ? 1 : 0));
  }

  return {
    totalStudents: rows.length,
    linksCreated,
    openedEver,
    active7d,
    regular30d,
    withAlertsOrApp,
    totalVisits7d,
    totalVisits30d,
    totalVisitsAll,
    byTier,
  };
}

export function parentEngagementState(summary: ParentEngagementSummary | null | undefined): StateWords {
  if (!summary) {
    return { level: "unknown", badge: "Checking", title: "Checking parent link engagement", why: "" };
  }
  if (summary.totalStudents === 0) {
    return { level: "unknown", badge: "No students", title: "No active students found", why: "" };
  }
  const pct = Math.round((summary.openedEver / summary.totalStudents) * 100);
  if (summary.openedEver === 0) {
    return {
      level: "watch",
      badge: `0/${summary.totalStudents} opened`,
      title: "No families have opened their report link yet",
      why: "Send each family their report link once in Admin > Fix it > Parent report pages.",
    };
  }
  if (pct < 50) {
    return {
      level: "watch",
      badge: `${summary.openedEver}/${summary.totalStudents} opened`,
      title: `${summary.openedEver} of ${summary.totalStudents} families have opened their link (${pct}%)`,
      why: `${summary.active7d} checked in during the last 7 days (${summary.totalVisits7d} check-ins this week).`,
    };
  }
  return {
    level: "ok",
    badge: `${summary.openedEver}/${summary.totalStudents} opened`,
    title: `${summary.openedEver} of ${summary.totalStudents} families are connected (${pct}%)`,
    why: `${summary.active7d} checked in this week (${summary.totalVisits7d} visits) and ${summary.withAlertsOrApp} have phone alerts or app sign-in.`,
  };
}

export function parentEngagementGauges(summary: ParentEngagementSummary | null | undefined): Gauge[] {
  if (!summary || summary.totalStudents === 0) {
    return [
      { key: "opened", label: "Links opened", value: null, figure: "–", sub: "all students", level: "unknown" },
      { key: "active7d", label: "Active (7d)", value: null, figure: "–", sub: "checked in", level: "unknown" },
      { key: "connected", label: "Alerts / App", value: null, figure: "–", sub: "phones connected", level: "unknown" },
    ];
  }
  const tot = summary.totalStudents;
  const openRatio = summary.openedEver / tot;
  const weekRatio = summary.active7d / tot;
  const connRatio = summary.withAlertsOrApp / tot;

  const openLevel: Level = openRatio >= 0.6 ? "ok" : openRatio >= 0.2 ? "watch" : "act";
  const weekLevel: Level = weekRatio >= 0.35 ? "ok" : weekRatio > 0 ? "watch" : "unknown";
  const connLevel: Level = connRatio >= 0.4 ? "ok" : connRatio > 0 ? "watch" : "unknown";

  return [
    {
      key: "opened",
      label: "Links opened",
      value: openRatio,
      figure: `${summary.openedEver}/${tot}`,
      sub: `${Math.round(openRatio * 100)}% of students`,
      level: openLevel,
    },
    {
      key: "active7d",
      label: "Active (7 days)",
      value: weekRatio,
      figure: `${summary.active7d}/${tot}`,
      sub: `${summary.totalVisits7d} check-ins`,
      level: weekLevel,
    },
    {
      key: "connected",
      label: "Alerts / App",
      value: connRatio,
      figure: `${summary.withAlertsOrApp}/${tot}`,
      sub: "phones connected",
      level: connLevel,
    },
  ];
}

export type EngagementSort = "active" | "recent" | "name" | "followup";
export type EngagementFilter = "all" | "active7d" | "opened" | "unopened";

export function filterAndSortEngagement(
  rows: ParentEngagementRow[],
  opts: { filter: EngagementFilter; sort: EngagementSort; search: string; nowMs?: number },
): ParentEngagementRow[] {
  const nowMs = opts.nowMs ?? Date.now();
  const q = opts.search.trim().toLowerCase();

  const filtered = rows.filter((r) => {
    if (q) {
      const hay = `${r.full_name} ${r.family_name ?? ""} ${r.class_names ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const tier = engagementTierOf(r, nowMs);
    if (opts.filter === "active7d") {
      const lastMs = r.last_seen_at ? Date.parse(r.last_seen_at) : NaN;
      return r.visits_7d > 0 || (Number.isFinite(lastMs) && nowMs - lastMs <= SEVEN_DAYS_MS);
    }
    if (opts.filter === "opened") return tier === "active" || tier === "occasional";
    if (opts.filter === "unopened") return tier === "sent_unopened" || tier === "no_link";
    return true;
  });

  const ts = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0);

  return [...filtered].sort((a, b) => {
    if (opts.sort === "name") return a.full_name.localeCompare(b.full_name);
    if (opts.sort === "recent") {
      const d = ts(b.last_seen_at) - ts(a.last_seen_at);
      return d !== 0 ? d : a.full_name.localeCompare(b.full_name);
    }
    if (opts.sort === "followup") {
      // Sent-but-unopened first, then no-link, then least recently seen
      const rank = (r: ParentEngagementRow) => {
        const t = engagementTierOf(r, nowMs);
        return t === "sent_unopened" ? 0 : t === "no_link" ? 1 : t === "occasional" ? 2 : 3;
      };
      const rd = rank(a) - rank(b);
      return rd !== 0 ? rd : a.full_name.localeCompare(b.full_name);
    }
    // Default: "active" — highest 7d visits, then 30d visits, then total opens, then most recent
    const d7 = (b.visits_7d || 0) - (a.visits_7d || 0);
    if (d7 !== 0) return d7;
    const d30 = (b.visits_30d || 0) - (a.visits_30d || 0);
    if (d30 !== 0) return d30;
    const dAll = (b.open_count || 0) - (a.open_count || 0);
    if (dAll !== 0) return dAll;
    const dTs = ts(b.last_seen_at) - ts(a.last_seen_at);
    return dTs !== 0 ? dTs : a.full_name.localeCompare(b.full_name);
  });
}
