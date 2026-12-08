// The HEC Classroom app checks in with its version (src/lib/desktopCheckin.ts; Admin > Fix it, 8 Dec 2026).
import { describe, expect, test } from "bun:test";
import { CHECKIN_EVERY_MS, DEVICE_KEY, cleanVersion, deviceId, startCheckin } from "../src/lib/desktopCheckin";

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("deviceId", () => {
  test("made once, then kept", () => {
    const s = memory();
    const a = deviceId(s, () => "0f8e2c1a-5b7d-4e3f-9a6c-1d2e3f4a5b6c");
    expect(a).toBe("0f8e2c1a-5b7d-4e3f-9a6c-1d2e3f4a5b6c");
    expect(deviceId(s, () => "another-one-1234")).toBe(a);
    expect(s.m.get(DEVICE_KEY)).toBe(a);
  });
  test("a damaged id is replaced", () => {
    const s = memory({ [DEVICE_KEY]: "bad id!" });
    expect(deviceId(s, () => "fresh-id-12345678")).toBe("fresh-id-12345678");
  });
  test("no storage, or storage that refuses: no id (no check-in)", () => {
    expect(deviceId(null)).toBeNull();
    expect(deviceId({ getItem: () => { throw new Error("denied"); }, setItem: () => {} })).toBeNull();
    expect(deviceId({ getItem: () => null, setItem: () => {} }, () => "fresh-id-12345678")).toBeNull();
  });
});

describe("cleanVersion", () => {
  test("a version number passes; anything else is unknown", () => {
    expect(cleanVersion("1.0.30")).toBe("1.0.30");
    expect(cleanVersion(" 1.0.30 ")).toBe("1.0.30");
    expect(cleanVersion("1.0.30-beta+2")).toBe("1.0.30-beta+2");
    expect(cleanVersion("1.0 30")).toBeNull();
    expect(cleanVersion("")).toBeNull();
    expect(cleanVersion(undefined)).toBeNull();
    expect(cleanVersion(30)).toBeNull();
    expect(cleanVersion("x".repeat(41))).toBeNull();
  });
});

describe("startCheckin", () => {
  function rig(answers: ({ error: unknown } | Error)[]) {
    const sent: unknown[][] = [];
    const logs: string[] = [];
    let fire: (() => void) | null = null;
    let every = 0;
    let cleared = false;
    const stop = startCheckin({
      device: "dev-12345678", version: "1.0.30", detail: { rclone: true },
      send: async (...a) => {
        sent.push(a);
        const x = answers.shift() ?? { error: null };
        if (x instanceof Error) throw x;
        return x;
      },
      log: (m) => logs.push(m),
      timers: { set: (fn, ms) => { fire = fn; every = ms; return 7; }, clear: (h) => { cleared = h === 7; } },
    });
    return { sent, logs, fire: () => fire?.(), every: () => every, stop, cleared: () => cleared };
  }

  test("checks in at once, then every 10 minutes, with the laptop, version and facts", async () => {
    const r = rig([]);
    await tick();
    expect(r.sent).toEqual([["dev-12345678", "1.0.30", { rclone: true }]]);
    expect(r.every()).toBe(CHECKIN_EVERY_MS);
    expect(CHECKIN_EVERY_MS).toBe(600_000);
    r.fire();
    await tick();
    expect(r.sent.length).toBe(2);
  });

  test("a failure is said once, never thrown; said again only after one went through", async () => {
    const r = rig([{ error: { message: "Could not find the function" } }, new Error("offline"), { error: null }, new Error("offline")]);
    await tick();
    r.fire(); await tick();
    expect(r.logs).toEqual(["[desktop] check-in not sent: Could not find the function (said once)"]);
    r.fire(); await tick();
    r.fire(); await tick();
    expect(r.logs.length).toBe(2);
    expect(r.logs[1]).toContain("offline");
  });

  test("stopping clears the timer and sends no more", async () => {
    const r = rig([]);
    await tick();
    r.stop();
    expect(r.cleared()).toBe(true);
    r.fire();
    await tick();
    expect(r.sent.length).toBe(1);
  });
});
