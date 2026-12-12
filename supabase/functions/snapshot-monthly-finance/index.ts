// snapshot-monthly-finance
// =========================
// Pure persistence layer for closed-month finance snapshots.
//
// Architectural rule: this function NEVER recomputes tuition. It accepts
// the verbatim payload from calculate-tuition-bulk (consumed by the
// client) and writes it into monthly_finance_snapshots. The bulk function
// remains the single source of truth for finance math; this function only
// freezes its output.
//
// Versioning: re-closing a month does not overwrite. The active row is
// marked superseded and a new version is inserted with a reason. The full
// audit trail is preserved.
//
// One step (12 Dec 2026, code review H3): the supersede and the insert are
// one SQL function, close_month_snapshots (20261212036000), so one
// transaction. They used to be two calls from here, numbered from the active
// row only: an insert that failed after the supersede left the month with no
// active copy, and every retry was refused as "version 1 again". This
// function no longer writes monthly_finance_snapshots itself.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Mirrors the shape of one element of calculate-tuition-bulk results.
const BulkResultSchema = z.object({
  studentId: z.string().uuid(),
  baseAmount: z.number().nonnegative().optional().default(0),
  totalDiscount: z.number().nonnegative().optional().default(0),
  totalAmount: z.number().nonnegative().optional().default(0),
  payments: z
    .object({
      monthPayments: z.number().optional().default(0),
      priorPayments: z.number().optional().default(0),
      cumulativePaidAmount: z.number().optional().default(0),
    })
    .optional()
    .default({}),
  carry: z
    .object({
      carryInCredit: z.number().optional().default(0),
      carryInDebt: z.number().optional().default(0),
      carryOutCredit: z.number().optional().default(0),
      carryOutDebt: z.number().optional().default(0),
    })
    .optional()
    .default({}),
  sessionCount: z.number().nonnegative().optional().default(0),
  error: z.boolean().optional(),
}).passthrough();

const InputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM"),
  // Verbatim results array from calculate-tuition-bulk { results: [...] }.
  results: z.array(BulkResultSchema).min(1),
  closeReason: z.string().max(500).optional(),
  // When supersedeReason is provided, any existing active snapshot for
  // (student, month) is superseded and a new version is inserted. Without
  // it, students that already have an active snapshot for this month are
  // skipped and reported under `skipped`.
  supersedeReason: z.string().max(500).optional(),
});

// One closing copy as close_month_snapshots takes it. The month, the version,
// who closed it and why are the SQL function's: it numbers each copy itself.
type SnapshotRow = {
  student_id: string;
  final_payable: number;
  base_amount: number;
  total_discount: number;
  total_amount: number;
  recorded_payment: number;
  carry_in_credit: number;
  carry_in_debt: number;
  carry_out_credit: number;
  carry_out_debt: number;
  session_count: number;
  source_payload: unknown;
};

function deriveFinalPayable(r: z.infer<typeof BulkResultSchema>): number {
  // Mirrors the client-side derivation in useLiveTuitionData.ts:134.
  // Locked here as the single canonical formula, sourced from the edge
  // function output (we are not redefining tuition math).
  const totalAmount = Number(r.totalAmount ?? 0);
  const carryInDebt = Number(r.carry?.carryInDebt ?? 0);
  const carryInCredit = Number(r.carry?.carryInCredit ?? 0);
  return Math.round(totalAmount + carryInDebt - carryInCredit);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Auth: admin only.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await supabase.auth.getUser(token);
    if (claimsErr || !claims?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", claims.user.id);
    const isAdmin = roleRows?.some((r: any) => r.role === "admin");
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden — admin only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { month, results, closeReason, supersedeReason } = InputSchema.parse(body);
    const closedBy = claims.user.id;

    const rows: SnapshotRow[] = [];
    const failed: { studentId: string; reason: string }[] = [];

    for (const r of results) {
      if (r.error) {
        failed.push({ studentId: r.studentId, reason: "Upstream calculate-tuition-bulk reported error" });
        continue;
      }

      rows.push({
        student_id: r.studentId,
        final_payable: deriveFinalPayable(r),
        base_amount: Math.round(Number(r.baseAmount ?? 0)),
        total_discount: Math.round(Number(r.totalDiscount ?? 0)),
        total_amount: Math.round(Number(r.totalAmount ?? 0)),
        recorded_payment: Math.round(Number(r.payments?.monthPayments ?? 0)),
        carry_in_credit: Math.round(Number(r.carry?.carryInCredit ?? 0)),
        carry_in_debt: Math.round(Number(r.carry?.carryInDebt ?? 0)),
        carry_out_credit: Math.round(Number(r.carry?.carryOutCredit ?? 0)),
        carry_out_debt: Math.round(Number(r.carry?.carryOutDebt ?? 0)),
        session_count: Math.round(Number(r.sessionCount ?? 0)),
        source_payload: r,
      });
    }

    // One call, one transaction (12 Dec 2026, H3). close_month_snapshots
    // decides per student under a lock: an active copy and no supersede
    // reason is skipped; with a reason it is superseded; the new copy is
    // numbered after EVERY copy the student has for the month, superseded
    // ones included. If anything fails, nothing is superseded and nothing is
    // inserted, so the month is never left without its active copies.
    let insertedCount = 0;
    let supersededCount = 0;
    let skipped: string[] = [];
    if (rows.length > 0) {
      const { data: saved, error: saveErr } = await supabase.rpc("close_month_snapshots", {
        p_month: month,
        p_snapshots: rows,
        p_closed_by: closedBy,
        p_close_reason: closeReason ?? null,
        p_supersede_reason: supersedeReason ?? null,
      });
      // A database error is a plain object, not an Error: say what it said.
      if (saveErr) throw new Error(saveErr.message || "The month could not be saved. Nothing was changed.");
      insertedCount = Number(saved?.inserted ?? 0);
      supersededCount = Number(saved?.superseded ?? 0);
      skipped = Array.isArray(saved?.skipped) ? saved.skipped.map(String) : [];
    }

    return new Response(
      JSON.stringify({
        month,
        insertedCount,
        supersededCount,
        skippedCount: skipped.length,
        failedCount: failed.length,
        skipped,
        failed,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("snapshot-monthly-finance error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
