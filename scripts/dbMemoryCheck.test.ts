import { describe, expect, test } from "bun:test";
import { dbMemoryWords, parseMemoryMetrics, restartWords } from "../src/lib/ops/dbMemoryCheck";

const MB = 1048576;
const mem = (swapUsedMb: number) => ({ memTotal: 400 * MB, memAvailable: 60 * MB, swapTotal: 1024 * MB, swapFree: (1024 - swapUsedMb) * MB });

describe("Fix it database memory line", () => {
  // Measured on Supabase's own charts, 9-10 Dec 2026: 285 MB ten minutes after a restart, 370 MB twenty minutes
  // later, 320 to 440 MB all of the day before, one-minute peaks near 500 MB, lessons running normally. None of that
  // is a fault, and a restart does not change it.
  test("the level half an hour after a restart (370 MB) is the usual level, and says a restart does not lower it", () => {
    const w = dbMemoryWords(mem(370));
    expect(w.level).toBe("ok");
    expect(w.fix).toBeNull();
    expect(w.why).toContain("always borrows 300 to 500 MB of slow disk");
    expect(w.why).toContain("a restart does not lower it");
    expect(w.why).toContain("It is borrowing 370 MB now");
  });
  test("the level the owner restarted for on 10 Dec (453 MB) is still the usual level", () => {
    expect(dbMemoryWords(mem(453)).level).toBe("ok");
    expect(dbMemoryWords(mem(505)).level).toBe("ok");
  });
  test("600 MB or more borrowed is past the usual band: restart between lessons", () => {
    expect(dbMemoryWords(mem(599)).level).toBe("ok");
    const w = dbMemoryWords(mem(650));
    expect(w.level).toBe("watch");
    expect(w.why).toContain("650 MB");
    expect(w.fix).toContain("Restart project");
  });
  test("the 8 Dec freeze (about 900 MB borrowed) asks for a restart now", () => {
    const w = dbMemoryWords(mem(900));
    expect(w.level).toBe("act");
    expect(w.why).toContain("900 MB of slow disk out of 1024 MB");
    expect(w.fix).toContain("Restart project");
    expect(dbMemoryWords(mem(800)).level).toBe("act");
  });
  test("reads the node_exporter figures, with or without labels", () => {
    const text = [
      "# HELP node_memory_MemTotal_bytes Memory information field MemTotal_bytes.",
      'node_memory_MemTotal_bytes{service_type="db"} 4.0e+08',
      "node_memory_MemAvailable_bytes 6.0e+07",
      'node_memory_SwapTotal_bytes{service_type="db"} 1073741824',
      "node_memory_SwapFree_bytes 1.5e+08",
    ].join("\n");
    expect(parseMemoryMetrics(text)).toEqual({ memTotal: 4e8, memAvailable: 6e7, swapTotal: 1073741824, swapFree: 1.5e8 });
  });
  test("a missing figure gives null", () => {
    expect(parseMemoryMetrics("node_memory_MemTotal_bytes 1")).toBeNull();
  });
});

describe("Fix it nightly restart sentence", () => {
  const NOW = Date.parse("2026-12-10T02:00:00Z");
  const at = (h: number) => new Date(NOW - h * 3.6e6).toISOString();
  test("nothing yet: says nothing", () => {
    expect(restartWords(null, NOW)).toBeNull();
  });
  test("restarted last night", () => {
    expect(restartWords({ at: at(5), outcome: "restarting", detail: null }, NOW)).toEqual({ ok: true, text: "Restarted by itself 5 hours ago." });
  });
  test("skipped gives the reason", () => {
    expect(restartWords({ at: at(5), outcome: "skipped", detail: "A lesson was recording." }, NOW)?.text).toContain("A lesson was recording.");
  });
  test("failed is not ok", () => {
    expect(restartWords({ at: at(5), outcome: "failed", detail: "The restart key is missing" }, NOW)?.ok).toBe(false);
  });
  test("no row for 36+ hours: the timer stopped", () => {
    expect(restartWords({ at: at(50), outcome: "restarting", detail: null }, NOW)?.ok).toBe(false);
  });
});
