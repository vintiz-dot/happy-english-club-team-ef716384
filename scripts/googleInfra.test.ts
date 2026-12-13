import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { firebaseLiveRestUrl, normalizeFirebaseDbUrl } from "../src/lib/firebaseLive";
import { normalizeCloudRunUrl } from "../src/lib/cloudRunWorker";

describe("Google Infrastructure Relief Layer (Firebase RTDB + Cloud Run + Nightly Restart)", () => {
  it("validates Firebase Realtime Database URLs strictly and builds REST paths cleanly", () => {
    expect(normalizeFirebaseDbUrl("https://hec-live-default-rtdb.asia-southeast1.firebasedatabase.app/")).toBe(
      "https://hec-live-default-rtdb.asia-southeast1.firebasedatabase.app",
    );
    expect(normalizeFirebaseDbUrl("https://hec-live.firebaseio.com")).toBe("https://hec-live.firebaseio.com");
    expect(normalizeFirebaseDbUrl("http://insecure.firebaseio.com")).toBeNull();
    expect(normalizeFirebaseDbUrl("https://example.com")).toBeNull();
    expect(normalizeFirebaseDbUrl("")).toBeNull();

    expect(
      firebaseLiveRestUrl("/hec_live/defense_monitor/pulse/", "https://hec-live.firebaseio.com"),
    ).toBe("https://hec-live.firebaseio.com/hec_live/defense_monitor/pulse.json");
    expect(firebaseLiveRestUrl("hec_live/reception/tv_now", null)).toBeNull();
  });

  it("validates Google Cloud Run worker URLs strictly", () => {
    expect(normalizeCloudRunUrl("https://hec-worker-abc123-as.a.run.app/")).toBe(
      "https://hec-worker-abc123-as.a.run.app",
    );
    expect(normalizeCloudRunUrl("http://localhost:8080")).toBeNull();
    expect(normalizeCloudRunUrl("")).toBeNull();
  });

  it("keeps Firebase RTDB security rules read-only for browsers (zero public writes)", () => {
    const rules = JSON.parse(
      fs.readFileSync(path.resolve("firebase/database.rules.json"), "utf8"),
    );
    expect(rules.rules[".read"]).toBe(false);
    expect(rules.rules[".write"]).toBe(false);
    expect(rules.rules.hec_live.defense_monitor[".write"]).toBe(false);
    expect(rules.rules.hec_live.class_boards.$classId[".write"]).toBe(false);
    expect(rules.rules.hec_live.reception.tv_now[".write"]).toBe(false);
  });

  it("wires Firebase RTDB into DefenseLiveMonitor, NowOnTv, useClassBoard, cefr-defense, and reception-feed", () => {
    const monitor = fs.readFileSync(path.resolve("src/components/cefr/DefenseLiveMonitor.tsx"), "utf8");
    const tvNow = fs.readFileSync(path.resolve("src/components/admin/reception/NowOnTv.tsx"), "utf8");
    const board = fs.readFileSync(path.resolve("src/hooks/useClassBoard.ts"), "utf8");
    const defenseFn = fs.readFileSync(path.resolve("supabase/functions/cefr-defense/index.ts"), "utf8");
    const tvFn = fs.readFileSync(path.resolve("supabase/functions/reception-feed/index.ts"), "utf8");

    expect(monitor).toContain("subscribeFirebaseLive");
    expect(monitor).toContain("hec_live/defense_monitor/pulse");
    expect(tvNow).toContain("subscribeFirebaseLive");
    expect(tvNow).toContain("hec_live/reception/tv_now");
    expect(board).toContain("subscribeFirebaseLive");
    expect(board).toContain("hec_live/class_boards/");
    expect(defenseFn).toContain("pushFirebaseLive");
    expect(tvFn).toContain("pushFirebaseLive");
  });

  it("routes game TTS through Google Cloud Run first with seamless Supabase fallback", () => {
    const tts = fs.readFileSync(path.resolve("src/lib/speakGames/ttsEngine.ts"), "utf8");
    expect(tts).toContain("isCloudRunWorkerEnabled");
    expect(tts).toContain("callCloudRunJson");
    expect(tts).toContain('"/v1/tts"');
    expect(tts).toContain('"game-tts"');
  });

  it("hardens db-nightly-restart with 400 MB swap threshold and 44-hour max uptime guard", () => {
    const fn = fs.readFileSync(path.resolve("supabase/functions/db-nightly-restart/index.ts"), "utf8");
    expect(fn).toContain("SWAP_RESTART_MB = 400");
    expect(fn).toContain("MAX_HOURS_BETWEEN_RESTARTS = 44");
    expect(fn).toContain("x-cloud-run-worker-secret");
  });
});
