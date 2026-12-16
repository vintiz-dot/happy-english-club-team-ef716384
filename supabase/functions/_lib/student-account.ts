/**
 * _lib/student-account.ts - which login a child's family signs in with, made when there is none.
 *
 * For parent-link-signup (owner, 10 Dec 2026: a parent signs up from the lesson report link in one tap). The account
 * rules are manage-student-access's (the front-desk card), restated here because that function is a served entry
 * point and cannot be imported: one login per family, `firstname@firstname.com` handles that are never mailed,
 * pre-confirmed, role `student`, and NEVER an account holding `admin` or `teacher`.
 *
 * Which login, in order:
 *   1. the child's own (students.linked_user_id);
 *   2. a brother's or sister's (same family, active): the child is linked to it, so the family keeps ONE login;
 *   3. the family's own login (families.primary_user_id);
 *   4. a new one, linked to the child and every active child of the family.
 * The pure parts (the handle, the choice) are tested by scripts/parentSignup.test.ts.
 */

/** Roles that must never be reachable from a parent's link. */
export const STAFF_ROLES = ["admin", "teacher"];

/** Strip Vietnamese diacritics so "Nguyễn Thị Hạnh" -> "nguyen thi hanh". */
export function deaccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

/** The default login from the child's given name (the LAST word of a Vietnamese name): hanh -> hanh@hanh.com. */
export function defaultHandle(fullName: string): { local: string; email: string } {
  const cleaned = deaccent(fullName).toLowerCase().replace(/[^a-z\s]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const given = parts.length ? parts[parts.length - 1] : "student";
  const local = given.slice(0, 20) || "student";
  return { local, email: `${local}@${local}.com` };
}

export interface AccountChoiceInput {
  own: string | null;
  /** Logins of the family's other active children, in name order. */
  siblings: Array<string | null>;
  familyPrimary: string | null;
}

/** Which existing login to use, or "new". */
export function chooseAccount(i: AccountChoiceInput): { userId: string; from: "own" | "sibling" | "family" } | "new" {
  if (i.own) return { userId: i.own, from: "own" };
  const sib = i.siblings.find((s): s is string => !!s);
  if (sib) return { userId: sib, from: "sibling" };
  if (i.familyPrimary) return { userId: i.familyPrimary, from: "family" };
  return "new";
}

// deno-lint-ignore no-explicit-any
type Sb = any;

async function rolesOf(sb: Sb, userId: string): Promise<string[]> {
  const { data, error } = await sb.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error("Could not verify account roles");
  return (data || []).map((r: { role: string }) => String(r.role));
}

/** hanh@hanh.com, hanh2@hanh.com, ... decided by letting createUser fail on a taken address (never by listing users). */
async function createWithHandle(sb: Sb, base: string, studentName: string): Promise<{ userId: string; email: string }> {
  let last = "could not create the account";
  for (let n = 1; n <= 50; n++) {
    const local = n === 1 ? base : `${base}${n}`;
    const email = `${local}@${base}.com`;
    const { data, error } = await sb.auth.admin.createUser({
      email,
      // Nobody ever sees it. The family signs in by their link (or later chooses a password with a front-desk card).
      password: crypto.randomUUID() + crypto.randomUUID(),
      // No confirmation mail: the domain is not the school's and nothing may be sent there.
      email_confirm: true,
      user_metadata: { created_by_parent_link: true, student_name: studentName },
    });
    if (data?.user) return { userId: data.user.id, email };
    last = error?.message || last;
    if (!/already|registered|exists|duplicate/i.test(last)) throw new Error(last);
  }
  throw new Error(last);
}

export interface StudentRow { id: string; full_name: string; family_id: string | null; linked_user_id: string | null }

export type AccountResult =
  | { ok: true; userId: string; email: string; created: boolean; from: "own" | "sibling" | "family" | "new" }
  | { ok: false; why: "staff" | "no_email" | "failed"; detail?: string };

interface FamilyLogins { siblings: Array<string | null>; familyPrimary: string | null }

async function familyLogins(sb: Sb, student: StudentRow): Promise<FamilyLogins> {
  if (!student.family_id) return { siblings: [], familyPrimary: null };
  const { data: sib, error: sibErr } = await sb.from("students").select("linked_user_id, full_name")
    .eq("family_id", student.family_id).eq("is_active", true).neq("id", student.id).order("full_name");
  if (sibErr) throw new Error("Could not read family student logins");
  const { data: fam, error: famErr } = await sb.from("families").select("primary_user_id").eq("id", student.family_id).maybeSingle();
  if (famErr) throw new Error("Could not read family login");
  return {
    siblings: (sib || []).map((s: { linked_user_id: string | null }) => s.linked_user_id),
    familyPrimary: fam?.primary_user_id ?? null,
  };
}

/**
 * The login the family already has, without making or linking anything: null when there is none yet. Asked before
 * the PIN is checked, so nothing is created for a caller who has not passed it.
 */
export async function findFamilyAccount(sb: Sb, student: StudentRow): Promise<{ ok: true; userId: string } | { ok: false; why: "staff" } | null> {
  const choice = chooseAccount({ own: student.linked_user_id, ...(await familyLogins(sb, student)) });
  if (choice === "new") return null;
  const staff = (await rolesOf(sb, choice.userId)).filter((r) => STAFF_ROLES.includes(r));
  return staff.length ? { ok: false, why: "staff" } : { ok: true, userId: choice.userId };
}

/** The login this child's family signs in with (made and linked when there is none). */
export async function ensureFamilyAccount(sb: Sb, student: StudentRow): Promise<AccountResult> {
  const choice = chooseAccount({ own: student.linked_user_id, ...(await familyLogins(sb, student)) });

  if (choice !== "new") {
    const staff = (await rolesOf(sb, choice.userId)).filter((r) => STAFF_ROLES.includes(r));
    if (staff.length) return { ok: false, why: "staff" };
    const { data: u, error: uErr } = await sb.auth.admin.getUserById(choice.userId);
    if (uErr) return { ok: false, why: "failed", detail: "Could not read account" };
    const email = u?.user?.email ?? null;
    if (!email) return { ok: false, why: "no_email" };
    if (choice.from === "sibling") {
      // The family keeps one login: this child joins the brother's or sister's (only while still unlinked).
      await sb.from("students").update({ linked_user_id: choice.userId }).eq("id", student.id).is("linked_user_id", null);
      await sb.rpc("claim_vocab_for_student", { p_student_id: student.id, p_user_id: choice.userId }).then(() => {}, () => {});
    }
    return { ok: true, userId: choice.userId, email, created: false, from: choice.from };
  }

  let made: { userId: string; email: string };
  try {
    made = await createWithHandle(sb, defaultHandle(student.full_name).local, student.full_name);
  } catch (e) {
    return { ok: false, why: "failed", detail: String((e as Error)?.message ?? e).slice(0, 200) };
  }
  // Two phones at once: only the first to link wins; the other's new account is removed and the winner's is used.
  const { data: won } = await sb.from("students").update({ linked_user_id: made.userId, has_synthetic_login: true })
    .eq("id", student.id).is("linked_user_id", null).select("id");
  if (!won?.length) {
    await sb.auth.admin.deleteUser(made.userId).then(() => {}, () => {});
    const { data: now } = await sb.from("students").select("id, full_name, family_id, linked_user_id").eq("id", student.id).maybeSingle();
    if (!now?.linked_user_id) return { ok: false, why: "failed", detail: "The account could not be linked" };
    return await ensureFamilyAccount(sb, now as StudentRow);
  }
  if (student.family_id) {
    await sb.from("students").update({ linked_user_id: made.userId, has_synthetic_login: true })
      .eq("family_id", student.family_id).eq("is_active", true).is("linked_user_id", null);
  }
  await sb.from("user_roles").upsert({ user_id: made.userId, role: "student" }, { onConflict: "user_id,role" });
  const { data: linked } = await sb.from("students").select("id").eq("linked_user_id", made.userId);
  for (const s of linked || []) {
    await sb.rpc("claim_vocab_for_student", { p_student_id: s.id, p_user_id: made.userId }).then(() => {}, () => {});
  }
  return { ok: true, userId: made.userId, email: made.email, created: true, from: "new" };
}
