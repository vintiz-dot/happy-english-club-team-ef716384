import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ensureFamilyAccount, findFamilyAccount } from "../supabase/functions/_lib/student-account.ts";

const root = resolve(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

function fakeSb(handlers: Record<string, () => Promise<{ data: unknown; error: unknown }>>) {
  const chain = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "neq", "is", "order", "limit"]) q[m] = () => q;
    q.maybeSingle = () => handlers[table]();
    q.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => handlers[table]().then(res, rej);
    return q;
  };
  return { from: chain, auth: { admin: { getUserById: async () => ({ data: null, error: { message: "boom" } }) } } };
}

describe("student-account fail-closed guards", () => {
  const student = { id: "s1", full_name: "An", family_id: "f1", linked_user_id: "u1" };

  test("findFamilyAccount throws when user_roles lookup errors", async () => {
    const sb = fakeSb({
      students: async () => ({ data: [], error: null }),
      families: async () => ({ data: { primary_user_id: null }, error: null }),
      user_roles: async () => ({ data: null, error: { message: "timeout" } }),
    });
    await expect(findFamilyAccount(sb, student)).rejects.toThrow("Could not verify account roles");
  });

  test("ensureFamilyAccount throws when user_roles lookup errors", async () => {
    const sb = fakeSb({
      students: async () => ({ data: [], error: null }),
      families: async () => ({ data: { primary_user_id: null }, error: null }),
      user_roles: async () => ({ data: null, error: { message: "timeout" } }),
    });
    await expect(ensureFamilyAccount(sb, student)).rejects.toThrow("Could not verify account roles");
  });

  test("ensureFamilyAccount throws when sibling lookup errors instead of creating a duplicate", async () => {
    const sb = fakeSb({
      students: async () => ({ data: null, error: { message: "timeout" } }),
      families: async () => ({ data: { primary_user_id: null }, error: null }),
      user_roles: async () => ({ data: [], error: null }),
    });
    await expect(ensureFamilyAccount(sb, { ...student, linked_user_id: null })).rejects.toThrow("Could not read family student logins");
  });

  test("ensureFamilyAccount throws when family lookup errors instead of creating a duplicate", async () => {
    const sb = fakeSb({
      students: async () => ({ data: [], error: null }),
      families: async () => ({ data: null, error: { message: "timeout" } }),
      user_roles: async () => ({ data: [], error: null }),
    });
    await expect(ensureFamilyAccount(sb, { ...student, linked_user_id: null })).rejects.toThrow("Could not read family login");
  });
});

describe("edge-function and frontend security guards", () => {
  test("record-practice validates bank membership, uses .in(), checks errors, and caps daily points", () => {
    const src = read("supabase/functions/record-practice/index.ts");
    expect(src).not.toContain(".or(`notes.eq.vocab save:");
    expect(src).toContain('.in("notes", [`vocab save: ${word}`, `vocab practice: ${word}`])');
    expect(src).toContain("isWordInStudentBank");
    expect(src).toContain("DAILY_PRACTICE_POINTS_CAP");
    expect(src).toContain("checkRateLimit");
    expect(src).toContain("Asia/Ho_Chi_Minh");
    expect(src).not.toContain("details: error?.message");
  });

  test("save-word uses .in() instead of raw .or() interpolation for word points", () => {
    const src = read("supabase/functions/save-word/index.ts");
    expect(src).not.toContain(".or(`notes.eq.vocab save:");
    expect(src).toContain('.in("notes", [`vocab save: ${word}`, `vocab practice: ${word}`])');
  });

  test("redeem-access-code and manage-student-access fail closed on role lookup errors", () => {
    const redeem = read("supabase/functions/redeem-access-code/index.ts");
    expect(redeem).toContain("error: roleErr");
    expect(redeem).toContain("if (roleErr) throw roleErr;");
    expect(redeem).toContain('.is("used_at", null)');
    expect(redeem).toContain('.select("id")');

    const manage = read("supabase/functions/manage-student-access/index.ts");
    expect(manage).toMatch(/rolesOf[\s\S]{0,200}if \(error\) throw new Error/);

    const parent = read("supabase/functions/parent-link-signup/index.ts");
    expect(parent).toContain("if (pinErr) throw pinErr;");
    expect(parent).toContain("primary_user_id");
    expect(parent).not.toContain('why: "try_again", error:');
  });

  test("index.html uses self-hosted OG preview image and friendly title", () => {
    const html = read("index.html");
    expect(html).not.toContain("gpt-engineer-file-uploads");
    expect(html).not.toContain("Education Manager");
    expect(html).toContain("https://user.hanoienglish.com/images/og-share.png");
    expect(existsSync(join(root, "public/images/og-share.png"))).toBe(true);
  });

  test("notifications queryKey is scoped by user.id and StudentProfileContext guards localStorage", () => {
    const bell = read("src/components/NotificationBell.tsx");
    const card = read("src/components/family/NeedsYouCard.tsx");
    const ctx = read("src/contexts/StudentProfileContext.tsx");
    expect(bell).toContain('["notifications", user?.id ?? null, studentId, role]');
    expect(card).toContain('["notifications", user?.id ?? null, studentId, role]');
    expect(bell).toContain("UUID_RE.test(studentId)");
    expect(ctx).toContain("try {");
    expect(ctx).toContain("useCallback");
  });
});
