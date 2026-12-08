import { describe, expect, test } from "bun:test";
import { keysWords } from "../src/lib/ops/larkKeysCheck";

describe("Fix it fast Lark upload line (SKY 1, 8 Dec 2026)", () => {
  test("nothing heard: no line", () => expect(keysWords(null)).toBeNull());
  test("working: no action", () => {
    const w = keysWords({ state: "ok" })!;
    expect([w.level, w.fix]).toEqual(["ok", null]);
  });
  test("refused: says Cloudflare's reason, that uploads still go, and how to make a new token", () => {
    const w = keysWords({ state: "refused", reason: "Cloudflare said: 10000 Authentication error (HTTP 403)" })!;
    expect(w.level).toBe("act");
    expect(w.why).toContain("Authentication error");
    expect(w.why).toContain("still upload");
    expect(w.fix).toContain("R2_PARENT_TOKEN");
  });
  test("keys made by the file service: nothing stuck", () => {
    const w = keysWords({ state: "local", reason: "x" })!;
    expect([w.level, w.fix?.startsWith("Nothing is stuck")]).toEqual(["info", true]);
  });
  test("not set up: plain", () => expect(keysWords({ state: "not_set_up" })!.level).toBe("info"));
});
