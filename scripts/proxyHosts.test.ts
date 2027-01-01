import { describe, expect, test } from "bun:test";
import { isCloudflareProxyHost, resolveSupabaseBaseUrl } from "../src/lib/supabaseUrl";

// 1 Jan 2027: the school's second address has nothing in front of "happy-class-mate.pages.dev". The rule covered only
// its previews, so a parent's report link there asked the old project, which refused (402).
const DIRECT = "https://old-project.example";
const at = (host: string) => resolveSupabaseBaseUrl(DIRECT, { origin: `https://${host}`, hostname: host });

describe("every address of the school's site reaches the back end through its own /sb", () => {
  for (const host of [
    "user.hanoienglish.com", "user.hanoienglish.vip", "happy-class-mate.pages.dev", "8329ccd3.happy-class-mate.pages.dev",
  ]) {
    test(host, () => {
      expect(isCloudflareProxyHost(host)).toBe(true);
      expect(at(host)).toBe(`https://${host}/sb`);
    });
  }

  test("a look-alike address and a developer's machine do not", () => {
    for (const host of ["evil-happy-class-mate.pages.dev", "happy-class-mate.pages.dev.example.com", "localhost"]) {
      expect(isCloudflareProxyHost(host)).toBe(false);
      expect(at(host)).toBe(DIRECT);
    }
  });
});
