import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  cloudRunGauges,
  cloudRunState,
  firebaseLiveGauges,
  firebaseLiveState,
  watchdogAnswerWords,
  type CloudRunHealth,
  type FirebaseLiveHealth,
} from "../src/lib/ops/googleRelief";
import {
  engagementTierOf,
  filterAndSortEngagement,
  parentEngagementGauges,
  parentEngagementState,
  summarizeParentEngagement,
  type ParentEngagementRow,
} from "../src/lib/ops/parentEngagement";

const ALL_TRUE = {
  tts: true,
  r2_cache: true,
  ai_openai: true,
  ai_gemini: true,
  pdf: true,
  db_watchdog: true,
  firebase_rtdb: true,
};

describe("Control Center: Google Cloud, Firebase, and Parent Engagement", () => {
  it("computes Cloud Run state and gauges cleanly across healthy, partial, and down states", () => {
    const healthy: CloudRunHealth = {
      configured: true,
      url: "https://hec-worker.a.run.app",
      reachable: true,
      ms: 210,
      checkedAt: "2026-12-14T01:00:00Z",
      service: "hec-cloud-run-worker",
      capabilities: ALL_TRUE,
      error: null,
    };
    expect(cloudRunState(healthy).level).toBe("ok");
    expect(cloudRunState(healthy).badge).toBe("Running");
    const g = cloudRunGauges(healthy, { reachable: true, ms: 90, versionAt: null, error: null });
    expect(g[0].figure).toBe("7/7");
    expect(g[2].figure).toBe("Live");

    const partial: CloudRunHealth = { ...healthy, capabilities: { ...ALL_TRUE, tts: false, db_watchdog: false } };
    expect(cloudRunState(partial).level).toBe("watch");
    expect(cloudRunState(partial).badge).toBe("5/7 ready");

    const down: CloudRunHealth = { ...healthy, reachable: false, ms: null, error: "timeout" };
    expect(cloudRunState(down).level).toBe("act");
    expect(cloudRunState(down).badge).toBe("Not answering");
  });

  it("computes Firebase live state, privacy lock check, and watchdog words", () => {
    const fbOk: FirebaseLiveHealth = {
      configured: true,
      url: "https://hec-live-sync-default-rtdb.asia-southeast1.firebasedatabase.app",
      reachable: true,
      ms: 145,
      checkedAt: "2026-12-14T01:00:00Z",
      rootLocked: true,
      defensePulse: null,
      tvNow: null,
      lastTestPing: null,
      error: null,
    };
    expect(firebaseLiveState(fbOk).level).toBe("ok");
    expect(firebaseLiveGauges(fbOk)[1].figure).toBe("Locked");

    const fbOpen: FirebaseLiveHealth = { ...fbOk, rootLocked: false };
    expect(firebaseLiveState(fbOpen).level).toBe("watch");
    expect(firebaseLiveGauges(fbOpen)[1].figure).toBe("Open");

    expect(watchdogAnswerWords({ ok: true, authOk: true, swapMb: 295, decision: { action: "noop", reason: "outside_nightly_window" } }).level).toBe("ok");
    expect(watchdogAnswerWords({ ok: true, authOk: false, decision: { action: "restart", reason: "supabase_unresponsive_emergency_recovery" } }).level).toBe("watch");
    expect(watchdogAnswerWords({ ok: false, error: "Offline" }).level).toBe("act");
  });

  it("summarizes, tiers, filters, and sorts parent link engagement accurately", () => {
    const now = Date.parse("2026-12-14T02:00:00Z");
    const rows: ParentEngagementRow[] = [
      {
        student_id: "s1",
        full_name: "An Nguyen",
        family_id: "f1",
        family_name: "Nguyen Family",
        class_names: "Venus",
        has_link: true,
        link_created_at: "2026-12-10T00:00:00Z",
        first_seen_at: "2026-12-10T10:00:00Z",
        last_seen_at: "2026-12-13T12:00:00Z",
        open_count: 6,
        visits_7d: 4,
        visits_30d: 6,
        alert_phones: 2,
        signed_phones: 1,
        app_sign_ins: 3,
        last_signup_at: "2026-12-12T10:00:00Z",
        has_account: true,
      },
      {
        student_id: "s2",
        full_name: "Binh Tran",
        family_id: "f2",
        family_name: "Tran Family",
        class_names: "Jupiter",
        has_link: true,
        link_created_at: "2026-12-01T00:00:00Z",
        first_seen_at: "2026-12-01T10:00:00Z",
        last_seen_at: "2026-12-01T10:00:00Z",
        open_count: 1,
        visits_7d: 0,
        visits_30d: 1,
        alert_phones: 0,
        signed_phones: 0,
        app_sign_ins: 0,
        last_signup_at: null,
        has_account: false,
      },
      {
        student_id: "s3",
        full_name: "Chi Le",
        family_id: "f3",
        family_name: "Le Family",
        class_names: "Venus",
        has_link: true,
        link_created_at: "2026-12-10T00:00:00Z",
        first_seen_at: null,
        last_seen_at: null,
        open_count: 0,
        visits_7d: 0,
        visits_30d: 0,
        alert_phones: 0,
        signed_phones: 0,
        app_sign_ins: 0,
        last_signup_at: null,
        has_account: false,
      },
      {
        student_id: "s4",
        full_name: "Dung Pham",
        family_id: "f4",
        family_name: "Pham Family",
        class_names: "Mars",
        has_link: false,
        link_created_at: null,
        first_seen_at: null,
        last_seen_at: null,
        open_count: 0,
        visits_7d: 0,
        visits_30d: 0,
        alert_phones: 0,
        signed_phones: 0,
        app_sign_ins: 0,
        last_signup_at: null,
        has_account: false,
      },
    ];

    expect(engagementTierOf(rows[0], now)).toBe("active");
    expect(engagementTierOf(rows[1], now)).toBe("occasional");
    expect(engagementTierOf(rows[2], now)).toBe("sent_unopened");
    expect(engagementTierOf(rows[3], now)).toBe("no_link");

    const sum = summarizeParentEngagement(rows, now);
    expect(sum.totalStudents).toBe(4);
    expect(sum.linksCreated).toBe(3);
    expect(sum.openedEver).toBe(2);
    expect(sum.active7d).toBe(1);
    expect(sum.totalVisits7d).toBe(4);
    expect(sum.totalVisits30d).toBe(7);
    expect(sum.totalVisitsAll).toBe(7);
    expect(sum.withAlertsOrApp).toBe(1);

    expect(parentEngagementState(sum).badge).toBe("2/4 opened");
    expect(parentEngagementGauges(sum)[0].figure).toBe("2/4");

    const unopened = filterAndSortEngagement(rows, { filter: "unopened", sort: "followup", search: "", nowMs: now });
    expect(unopened.map((r) => r.student_id)).toEqual(["s3", "s4"]);

    const venus = filterAndSortEngagement(rows, { filter: "all", sort: "active", search: "venus", nowMs: now });
    expect(venus.map((r) => r.student_id)).toEqual(["s1", "s3"]);
  });

  it("wires all three new panels into ControlCenterTab with zero emoji", () => {
    const files = [
      "src/components/admin/tabs/ControlCenterTab.tsx",
      "src/components/admin/control/GoogleCloudPanel.tsx",
      "src/components/admin/control/FirebaseLivePanel.tsx",
      "src/components/admin/control/ParentEngagementPanel.tsx",
    ];
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const f of files) {
      const txt = fs.readFileSync(path.resolve(f), "utf8");
      expect(emojiRe.test(txt)).toBe(false);
    }
    const tab = fs.readFileSync(path.resolve("src/components/admin/tabs/ControlCenterTab.tsx"), "utf8");
    expect(tab).toContain("GoogleCloudPanel");
    expect(tab).toContain("FirebaseLivePanel");
    expect(tab).toContain("ParentEngagementPanel");
  });
});
