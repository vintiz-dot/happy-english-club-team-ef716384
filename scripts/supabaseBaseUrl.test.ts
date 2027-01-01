import { describe, expect, test } from "bun:test";
import { resolveSupabaseBaseUrl } from "../src/lib/supabaseUrl";

// Families hold report links on three addresses of the same site. Each must reach the back end through its own /sb:
// the address built into the page is the old hosted project, which no longer answers (1 Jan 2027).
describe("resolveSupabaseBaseUrl", () => {
  const DIRECT = "https://old.example.supabase.co";
  for (const hostname of ["user.hanoienglish.com", "user.hanoienglish.vip", "happy-class-mate.pages.dev", "a1b2.happy-class-mate.pages.dev"]) {
    test(`${hostname} uses its own /sb`, () => {
      expect(resolveSupabaseBaseUrl(DIRECT, { origin: `https://${hostname}`, hostname })).toBe(`https://${hostname}/sb`);
    });
  }
  test("a look-alike address and localhost do not", () => {
    for (const hostname of ["nothappy-class-mate.pages.dev", "localhost"]) {
      expect(resolveSupabaseBaseUrl(DIRECT, { origin: `https://${hostname}`, hostname })).toBe(DIRECT);
    }
  });
});
