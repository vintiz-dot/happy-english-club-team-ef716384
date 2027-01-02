// parent-link-signup: a parent taps "Open the app" on their child's lesson report page (/r/<token>) and the phone is
// signed in to the family's account, for good, with no password (owner, 10 Dec 2026: "securely sign up on very few
// clicks from the lesson reports ... save the sign up on device"; then, in words: "they can also set up a 4 digit
// pin"). Migration 20261210170000_parent_link_signup.sql; which account is in _lib/student-account.ts; the PIN's
// rules are in _lib/parent-pin.ts.
//
// WHO MAY CALL (verify_jwt = true, so the app's public key at least):
//   - anyone holding a child's secret link: "open". The link (128 random bits, sent by the school to that family
//     only) opens the door; the family's 4-digit PIN keeps a forwarded link out (mode 'pin', the default):
//       * the FIRST sign-up chooses the PIN (the answer is set_pin until the request carries new_pin);
//       * a browser that signed up before is known by its own random id (only its SHA-256 is stored) and signs in
//         again with one tap;
//       * any other browser must give the PIN (the answer is pin until the request carries pin). A try is counted
//         before the digits are compared; the fifth wrong one locks the PIN until an admin resets it;
//       * mode 'link' (an admin's choice): no PIN, the link alone, on a few browsers per child only.
//     And in every mode: 10 tries per address per 10 minutes; NEVER an account that holds admin or teacher, whatever
//     the child's record says; every wrong, renewed or malformed link answers the same way; each sign-up is written
//     to audit_log.
//   - an admin: "renew" - the child's link is replaced (report_parent_link_renew, as the admin) and, when browsers had
//     signed up with the old one, the family's account is signed out everywhere, so a link that reached the wrong
//     person opens nothing and keeps nothing open. `sign_out: true` signs out whatever the record says (the page's
//     second try when the first sign-out did not go through).
//
// HOW THE PHONE IS SIGNED IN: the function asks Auth for a one-time sign-in token for the account's address
// (admin.generateLink, which sends no mail: the addresses are not real mailboxes) and returns only its hash; the page
// exchanges it at once (auth.verifyOtp). The token works once and for an hour. No password is set, read or returned.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";
import { beginSharedAddressTry, checkRateLimit, getClientIP, rateLimitResponse } from "../_lib/rate-limit.ts";
import { ensureFamilyAccount, findFamilyAccount, STAFF_ROLES, type StudentRow } from "../_lib/student-account.ts";
import { pinHash, pinProblem, randomSalt, sameHex } from "../_lib/parent-pin.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const TOKEN = /^[0-9a-f]{32}$/;
const DEVICE = /^[0-9a-f]{32,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function deviceLabel(ua: string): string {
  const where = /\bZalo\b/i.test(ua) ? " (Zalo)" : "";
  if (/iPhone|iPad|iPod/i.test(ua)) return `iPhone${where}`;
  if (/Android/i.test(ua)) return `Android${where}`;
  return `Computer${where}`;
}

/** A one-time sign-in token for this address (its hash; nothing is mailed). */
async function signInToken(sb: SupabaseClient, email: string): Promise<string | null> {
  const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });
  if (error) { console.error("parent-link-signup: generateLink", error.message); return null; }
  return data?.properties?.hashed_token ?? null;
}

/** Every session of the account ends (its sign-in tokens stop renewing). Best effort. */
async function signOutEverywhere(sb: SupabaseClient, email: string): Promise<boolean> {
  try {
    const hash = await signInToken(sb, email);
    if (!hash) return false;
    const once = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await once.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
    if (error || !data?.session?.access_token) return false;
    const { error: outErr } = await sb.auth.admin.signOut(data.session.access_token, "global");
    return !outErr;
  } catch (e) {
    console.error("parent-link-signup: sign out", (e as Error)?.message ?? e);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "");
  const ip = getClientIP(req);

  try {
    if (action === "open") {
      // Shared address at school: right links pass freely; wrong links and wrong PINs count per address over 10 minutes.
      const addrCheck = checkRateLimit(`parent-link-addr:${ip}`, 600, 60_000, "ip");
      if (addrCheck.limited) return rateLimitResponse(addrCheck.resetAt, cors);

      const attempt = await beginSharedAddressTry(`parent-link-signup:${ip}`, 10, 10 * 60_000);
      if (attempt.blocked) return rateLimitResponse(attempt.resetAt, cors);

      let wrongTry = false;
      try {
        const token = typeof body?.token === "string" ? body.token.trim() : "";
        const device = typeof body?.device === "string" ? body.device.trim().toLowerCase() : "";
        const pin = typeof body?.pin === "string" ? body.pin.trim() : "";
        const newPin = typeof body?.new_pin === "string" ? body.new_pin.trim() : "";
        // One answer for every link that does not open: wrong, renewed, malformed.
        if (!TOKEN.test(token) || !DEVICE.test(device)) {
          wrongTry = true;
          return json({ ok: false, why: "no_link" }, 404);
        }

        const deviceHash = await sha256(device);
        const label = deviceLabel(req.headers.get("user-agent") ?? "");
        const { data: look, error } = await sb.rpc("parent_link_signup_look", { p_token: token, p_device_hash: deviceHash });
        if (error) throw error;
        const c = (look ?? {}) as {
          ok?: boolean; why?: string; mode?: string; phones?: number; student_id?: string; full_name?: string;
          family_id?: string | null; linked_user_id?: string | null; known?: boolean; room?: boolean;
        };
        if (!c.ok) {
          if (c.why === "off") return json({ ok: false, why: "off" }, 403);
          wrongTry = true;
          return json({ ok: false, why: "no_link" }, 404);
        }
        const student: StudentRow = {
          id: String(c.student_id), full_name: String(c.full_name ?? ""), family_id: c.family_id ?? null,
          linked_user_id: c.linked_user_id ?? null,
        };
        const pinMode = c.mode === "pin";
        if (!pinMode && !c.room) return json({ ok: false, why: "full", phones: c.phones ?? null }, 403);

        const blockedStaff = async () => {
          wrongTry = true;
          await sb.from("audit_log").insert({
            action: "parent_link_signup_blocked_staff", entity: "student", entity_id: student.id, diff: { ip },
          });
          console.error(`parent-link-signup: BLOCKED staff account for student ${student.id}`);
          return json({ ok: false, why: "ask_school" }, 403);
        };

        // ---- the PIN, for a browser that has not signed up with this link before
        let pinWasSet = false;
        let mustSetPin = false;
        if (pinMode && !c.known) {
          const existing = await findFamilyAccount(sb, student);
          // (=== false / === true: this project's type-check narrows a union only on a compared value)
          if (existing && existing.ok === false) return await blockedStaff();
          const existingUser = existing && existing.ok === true ? existing.userId : null;
          let has = false;
          if (existingUser) {
            const { data: pinRow, error: pinErr } = await sb.from("parent_signup_pins").select("user_id").eq("user_id", existingUser).maybeSingle();
            if (pinErr) throw pinErr;
            has = !!pinRow;
          }
          if (!has) {
            // The first sign-up chooses the PIN. Nothing is made until it is chosen.
            if (!newPin) {
              if (pin) wrongTry = true;
              return json({ ok: false, why: "set_pin" }, 401);
            }
            const bad = pinProblem(newPin);
            if (bad) return json({ ok: false, why: "weak_pin", problem: bad }, 400);
            mustSetPin = true;
          } else {
            if (!pin) return json({ ok: false, why: "pin" }, 401);
            if (!/^[0-9]{4}$/.test(pin)) {
              wrongTry = true;
              return json({ ok: false, why: "wrong_pin", left: null }, 401);
            }
            const { data: t, error: te } = await sb.rpc("parent_pin_try", { p_user: existingUser });
            if (te) throw te;
            const tr = (t ?? {}) as { state?: string; salt?: string; pin_hash?: string; left?: number };
            if (tr.state === "locked") {
              wrongTry = true;
              return json({ ok: false, why: "locked" }, 403);
            }
            if (tr.state !== "try" || !tr.salt || !tr.pin_hash) return json({ ok: false, why: "set_pin" }, 401);
            if (!sameHex(await pinHash(pin, tr.salt), tr.pin_hash)) {
              wrongTry = true;
              await sb.from("audit_log").insert({
                action: "parent_link_wrong_pin", entity: "student", entity_id: student.id, diff: { left: tr.left ?? 0, device: label, ip },
              });
              return (tr.left ?? 0) <= 0 ? json({ ok: false, why: "locked" }, 403) : json({ ok: false, why: "wrong_pin", left: tr.left }, 401);
            }
            await sb.rpc("parent_pin_ok", { p_user: existingUser });
          }
        }

        const account = await ensureFamilyAccount(sb, student);
        if (account.ok === false) {
          if (account.why === "staff") return await blockedStaff();
          console.error("parent-link-signup: account", account.why, account.detail ?? "");
          return json({ ok: false, why: "ask_school" }, 500);
        }

        if (mustSetPin) {
          const salt = randomSalt();
          const { data: set, error: se } = await sb.rpc("parent_pin_set", { p_user: account.userId, p_salt: salt, p_hash: await pinHash(newPin, salt) });
          if (se) throw se;
          // Another phone of the family chose a PIN a moment ago: this one must give it.
          if (!set) return json({ ok: false, why: "pin" }, 401);
          pinWasSet = true;
        }

        const { data: noted, error: ne } = await sb.rpc("parent_link_signup_note", {
          p_student: student.id, p_device_hash: deviceHash, p_device: label, p_capped: !pinMode,
        });
        if (ne) throw ne;
        if (!noted) {
          if (pinMode) wrongTry = true;
          return json({ ok: false, why: pinMode ? "no_link" : "full", phones: c.phones ?? null }, pinMode ? 404 : 403);
        }

        const hash = await signInToken(sb, account.email);
        if (!hash) return json({ ok: false, why: "try_again" }, 503);

        await sb.from("audit_log").insert({
          action: account.created ? "parent_link_signup_created" : "parent_link_signup",
          entity: "student",
          entity_id: student.id,
          diff: {
            student_name: student.full_name, account_from: account.from, known_device: c.known === true,
            pin_set: pinWasSet, mode: c.mode, device: label, ip,
          },
        });
        return json({ ok: true, token_hash: hash, student_id: student.id, created: account.created, pin_set: pinWasSet });
      } finally {
        attempt.finish(wrongTry);
      }
    }

    if (action === "renew") {
      const gate = await requireRole(req, sb, ["admin"], cors, { allowServiceRole: false });
      if (gate instanceof Response) return gate;
      const studentId = typeof body?.student_id === "string" ? body.student_id.trim() : "";
      if (!UUID.test(studentId)) return json({ error: "Pick a child" }, 400);
      // sign_out: the page asks again after a renewal whose sign-out did not go through (the browsers are no longer
      // on record by then, so the count cannot say it is needed).
      const force = body?.sign_out === true;

      const { count } = await sb.from("report_link_devices").select("id", { count: "exact", head: true }).eq("student_id", studentId);
      const { data: kid } = await sb.from("students").select("linked_user_id, family_id").eq("id", studentId).maybeSingle();
      let familyPrimaryUserId: string | null = null;
      if (kid?.family_id) {
        const { data: fam } = await sb.from("families").select("primary_user_id").eq("id", kid.family_id).maybeSingle();
        familyPrimaryUserId = fam?.primary_user_id ?? null;
      }

      // As the admin, so the database's own rule decides who may renew.
      const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      });
      const { data: renewed, error } = await asCaller.rpc("report_parent_link_renew", { p_student: studentId });
      if (error) return json({ error: error.message }, 400);
      if (!renewed) return json({ ok: false, renewed: false, signed_out: false });

      let signedOut = false;
      if ((count ?? 0) > 0 || force) {
        const targets = [...new Set([kid?.linked_user_id, familyPrimaryUserId].filter((id): id is string => !!id))];
        let attempted = 0;
        let failed = 0;
        for (const uid of targets) {
          const { data: rRows, error: rErr } = await sb.from("user_roles").select("role").eq("user_id", uid);
          if (rErr) { failed++; continue; }
          if ((rRows || []).some((r: { role: string }) => STAFF_ROLES.includes(String(r.role)))) continue;
          const { data: u, error: uErr } = await sb.auth.admin.getUserById(uid);
          if (uErr || !u?.user?.email) { failed++; continue; }
          attempted++;
          if (!(await signOutEverywhere(sb, u.user.email))) failed++;
        }
        signedOut = attempted > 0 && failed === 0;
      }
      await sb.from("audit_log").insert({
        actor_user_id: gate.userId, action: "parent_link_renewed", entity: "student", entity_id: studentId,
        diff: { browsers: count ?? 0, signed_out: signedOut, forced: force, ip },
      });
      return json({ ok: true, renewed: true, browsers: count ?? 0, signed_out: signedOut });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("parent-link-signup", (e as Error)?.message ?? e);
    return json({ ok: false, why: "try_again" }, 500);
  }
});
