/**
 * The assistant's changes that touch a bill: a child's register marks, a
 * child's own price per lesson, a fixed amount off one month.
 *
 * NOTHING HERE WRITES. The tool reads, as the signed-in admin, what the
 * school's own money check (money_change_preview, D4) says about each
 * change, and hands the browser a card. The change itself is made by the
 * admin pressing a button on that card, through the same paths the admin
 * screens use (mark-attendance and money_change_checked), so the reason, the
 * confirmation and the second administrator's approval are asked for by the
 * database exactly as they are on those screens.
 *
 * Rules kept here:
 * - one student per card, named by the admin; a name read past a typing slip
 *   is said on the card;
 * - an amount is only accepted when the admin typed it (amountsIn), so the
 *   model cannot invent a price or a discount;
 * - a date typed two ways (02/03) is asked about, never guessed;
 * - the lessons come from the register, never from the model.
 */
import { foldName, weekdayOf, type SchoolDay } from "../_lib/chat-context.ts";
import { amountsIn, dateLabel, dateOrAsk, dong, pick, readMonth } from "../_lib/chat-plan.ts";

/** The one database function this file calls: STABLE, admin only, writes nothing. */
export const MONEY_PREVIEW_RPC = "money_change_preview";

export type ChangeKind = "attendance" | "lesson_price" | "amount_off";

export interface CheckedChange {
  id: string;
  kind: ChangeKind;
  entity: "attendance" | "enrollment" | "discount_assignment";
  op: "set_marks" | "set_terms_from" | "assign";
  args: Record<string, unknown>;
  /**
   * attendance only: how the browser makes the change. "register" is a lesson
   * of an earlier day, saved by mark-attendance as the Attendance page does
   * (which also marks a past lesson Held). "checked" is a lesson of today or
   * later, written by the money check alone: marking a child away in advance
   * must not mark a lesson Held before it has been taught.
   */
  via?: "register" | "checked";
  /** amount_off only: the discount the browser creates before assigning it. */
  definition?: { name: string; type: "amount"; value: number; cadence: "once"; start_month: string; end_month: string };
  /** What changes, in one line. */
  label: string;
  /** The stored bill it reaches, when there is one to show. */
  bill: string | null;
  /** What the money check will ask for when the button is pressed. */
  needs: "nothing" | "reason" | "second_admin";
}

export interface CheckedProposal {
  proposal_id: string;
  instruction: string;
  student: { id: string; name: string };
  changes: CheckedChange[];
  notes: string[];
}

export interface ChangeTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  roles: string[];
  run: (userDb: any, args: any, ctx: any) => Promise<unknown>;
}

export interface ChangeKit {
  Refusal: new (message: string) => Error;
  one: (v: any) => any;
}

type Named = { id: string; name: string };

const STATUSES = ["Excused", "Absent", "Present", "Late"];
const MAX_LESSONS = 40;
const MAX_RANGE_DAYS = 92;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09" -> "Sep 2026" */
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1] ?? month.slice(5, 7)} ${month.slice(0, 4)}`;

const STATE_WORDS: Record<string, string> = {
  none: "no bill yet",
  issued: "billed, nothing paid",
  paid: "paid or part-paid",
  signed: "confirmed",
  frozen: "frozen",
  unknown: "could not be read",
};

const REFUSE_TEXT: Record<string, string> = {
  lesson_canceled: "That lesson is cancelled, so it is already not charged.",
  nothing_to_change: "That is already how it is. Nothing to change.",
  no_enrollment: "This child is not enrolled in that class.",
  bad_args: "The money check could not read this change.",
};

/** What the money check will ask for, from its own preview. */
export function needsOf(plan: any): CheckedChange["needs"] {
  if (plan?.approval?.required) return "second_admin";
  if (Number(plan?.tier ?? 3) >= 1 || plan?.requires?.reason || plan?.requires?.confirm) return "reason";
  return "nothing";
}

/** The stored bills of this child that the change reaches, in words. */
export function billLine(plan: any, studentId: string): string | null {
  const pairs: any[] = (plan?.reach?.pairs ?? []).filter((p: any) => p?.student_id === studentId && p?.month);
  if (!pairs.length) return null;
  const bills = new Map<string, any>((plan?.invoices_before ?? []).map((i: any) => [`${i.student_id}:${i.month}`, i]));
  const parts = pairs.slice(0, 4).map((p: any) => {
    const b = bills.get(`${p.student_id}:${p.month}`);
    const money = b ? `, ${dong(Number(b.total_amount) || 0)} billed, ${dong(Number(b.recorded_payment) || 0)} paid` : "";
    return `${monthLabel(String(p.month))}: ${STATE_WORDS[String(p.state)] ?? String(p.state)}${money}`;
  });
  if (pairs.length > 4) parts.push(`and ${pairs.length - 4} more month(s)`);
  return parts.join("; ");
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export function changeTools(k: ChangeKit): ChangeTool[] {
  const { Refusal, one } = k;

  const preview = async (userDb: any, entity: string, op: string, args: Record<string, unknown>) => {
    const { data, error } = await userDb.rpc(MONEY_PREVIEW_RPC, { p_entity: entity, p_op: op, p_args: args });
    if (error) {
      const code = String(error.code ?? "");
      if (code === "PGRST202" || code === "42883" || code === "HC015") {
        throw new Refusal("The school's money check is not installed for this kind of change, so it cannot be set up from the chat.");
      }
      if (code === "42501") throw new Refusal("Only an administrator can set this up.");
      throw new Error(error.message);
    }
    return data;
  };

  return [
    {
      name: "propose_money_change",
      description:
        "Set up, for ONE student, a change that touches their bill, as a card the admin checks and " +
        "confirms. kind 'attendance': mark the child Excused, Absent, Present or Late for the lessons " +
        "on the dates given (an Excused lesson is not charged). kind 'lesson_price': set the child's " +
        "own price per lesson in a class from a date, or remove it so the class fee applies again. " +
        "kind 'amount_off': take a fixed amount off ONE month's bill. The school's money check then " +
        "asks the admin for a reason when the month is already billed, and for a second administrator " +
        "when it must. Pass names, dates and amounts EXACTLY as the admin typed them and leave out " +
        "what they did not say. Nothing changes until the admin presses the button on the card. If " +
        "it returns questions, ask them and call again with the answers.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          kind: { type: "string", enum: ["attendance", "lesson_price", "amount_off"] },
          student_name: { type: "string", description: "the student's name as typed" },
          class_name: { type: "string", description: "the class, when the admin named one" },
          status: { type: "string", enum: STATUSES, description: "attendance: the mark to give" },
          dates: {
            type: "array",
            items: { type: "string" },
            description: "attendance: each lesson date as typed, e.g. 05/09/2026",
          },
          from_date: { type: "string", description: "attendance: first day of a range, as typed" },
          to_date: { type: "string", description: "attendance: last day of a range, as typed" },
          price_vnd: { type: "number", description: "lesson_price: the new price of one lesson, in dong, as typed" },
          remove_price: { type: "boolean", description: "lesson_price: true to go back to the class fee" },
          start_date: { type: "string", description: "lesson_price: the day it starts, as typed; leave out for today" },
          amount_vnd: { type: "number", description: "amount_off: the amount in dong, as typed" },
          month: { type: "string", description: "amount_off: the month of the bill, YYYY-MM; leave out for this month" },
          discount_name: { type: "string", description: "amount_off: a name for it, if the admin gave one" },
        },
        required: ["kind", "student_name"],
      },
      roles: ["admin"],
      run: async (userDb, args, ctx) => {
        const today: SchoolDay = ctx.today;
        const kind = String(args?.kind ?? "") as ChangeKind;
        if (!["attendance", "lesson_price", "amount_off"].includes(kind)) {
          return { status: "needs_answer", ask_the_admin: ["What should change: a register mark, the price per lesson, or an amount off a bill?"] };
        }
        const ask: string[] = [];
        const notes: string[] = [];
        const typed: string[] = (ctx.userTexts ?? []).slice(-6);

        const studs = await userDb.from("students").select("id, full_name, is_active").order("full_name").limit(1000);
        if (studs.error) throw new Error(studs.error.message);
        const student = pick<Named>(
          (studs.data ?? []).map((s: any) => ({ id: s.id as string, name: s.full_name as string })),
          String(args?.student_name ?? ""), "student", ask, notes,
        );
        if (!student) return { status: "needs_answer", ask_the_admin: ask };

        // The child's enrolments, with the class of each.
        const enr = await userDb.from("enrollments")
          .select("id, class_id, start_date, end_date, rate_override_vnd, classes(id, name)")
          .eq("student_id", student.id).order("start_date", { ascending: false }).limit(200);
        if (enr.error) throw new Error(enr.error.message);
        const enrolments: any[] = (enr.data ?? []).map((e: any) => ({ ...e, class_name: one(e.classes)?.name ?? "the class" }));
        const classes: Named[] = [...new Map<string, Named>(
          enrolments.map((e) => [e.class_id as string, { id: e.class_id as string, name: e.class_name as string }]),
        ).values()];
        if (!classes.length && kind !== "amount_off") {
          return { status: "needs_answer", ask_the_admin: [`${student.name} is not enrolled in any class.`] };
        }
        let wanted = classes;
        if (args?.class_name) {
          const c = pick<Named>(classes, String(args.class_name), `class of ${student.name}`, ask, notes, /\b(class|lop)\b/g);
          if (!c) return { status: "needs_answer", ask_the_admin: ask };
          wanted = [c];
        }
        const enrolledOn = (classId: string, date: string) =>
          enrolments.some((e) => e.class_id === classId && e.start_date <= date && (!e.end_date || e.end_date >= date));

        const changes: CheckedChange[] = [];
        const finish = () => {
          if (!changes.length) {
            return { status: "nothing_to_do", tell_the_admin: notes.length ? notes : ["There is nothing to change."] };
          }
          ctx.proposeChecked({
            proposal_id: crypto.randomUUID(),
            instruction: (ctx.userTexts ?? []).slice(-3).join(" / ").slice(0, 2000),
            student: { id: student.id, name: student.name },
            changes,
            notes,
          } satisfies CheckedProposal);
          return { status: "ready", on_the_card: changes.map((c) => c.label), notes };
        };

        // ── a register mark ────────────────────────────────────────────
        if (kind === "attendance") {
          const status = STATUSES.find((s) => foldName(s) === foldName(args?.status ?? ""));
          if (!status) ask.push("Which mark: Excused, Absent, Present or Late?");
          let from: string | null = null, to: string | null = null;
          let days: Set<string> | null = null;
          const listed: unknown[] = Array.isArray(args?.dates) ? args.dates.filter((d: unknown) => String(d ?? "").trim()) : [];
          if (listed.length) {
            days = new Set<string>();
            for (const d of listed) {
              const iso = dateOrAsk(d, "lesson date", ask);
              if (iso) days.add(iso);
            }
            const sorted = [...days].sort();
            from = sorted[0] ?? null;
            to = sorted[sorted.length - 1] ?? null;
          } else if (args?.from_date || args?.to_date) {
            from = dateOrAsk(args?.from_date ?? args?.to_date, "first day", ask);
            to = dateOrAsk(args?.to_date ?? args?.from_date, "last day", ask);
          } else {
            ask.push("Which lesson dates?");
          }
          if (ask.length) return { status: "needs_answer", ask_the_admin: ask };
          if (!from || !to || to < from) return { status: "needs_answer", ask_the_admin: ["Which lesson dates?"] };
          if (daysBetween(from, to) > MAX_RANGE_DAYS) {
            return { status: "needs_answer", ask_the_admin: ["That is more than three months of lessons. Which dates exactly?"] };
          }

          const ses = await userDb.from("sessions").select("id, class_id, date, start_time, end_time, status")
            .in("class_id", wanted.map((c) => c.id)).gte("date", from).lte("date", to)
            .order("date").order("start_time").limit(400);
          if (ses.error) throw new Error(ses.error.message);
          const className = new Map(classes.map((c) => [c.id, c.name]));
          const lessons = (ses.data ?? []).filter((s: any) => (!days || days.has(s.date)) && enrolledOn(s.class_id, s.date));
          if (days) {
            for (const d of [...days].sort()) {
              if (!lessons.some((s: any) => s.date === d)) {
                notes.push(`${student.name} had no lesson on ${dateLabel(d)}${wanted.length === 1 ? ` in ${wanted[0].name}` : ""}.`);
              }
            }
          }
          const open = lessons.filter((s: any) => {
            if (s.status !== "Canceled") return true;
            notes.push(`The ${className.get(s.class_id)} lesson on ${dateLabel(s.date)} is cancelled, so it is already not charged.`);
            return false;
          });
          if (open.length > MAX_LESSONS) {
            return { status: "needs_answer", ask_the_admin: [`That is ${open.length} lessons. Please give a shorter range (up to ${MAX_LESSONS} lessons).`] };
          }
          const plans = await Promise.all(open.map((s: any) =>
            preview(userDb, "attendance", "set_marks", { session_id: s.id, marks: [{ student_id: student.id, status }] })));
          open.forEach((s: any, i: number) => {
            const plan = plans[i];
            const where = `${weekdayOf(s.date).slice(0, 3)} ${dateLabel(s.date)}, ${className.get(s.class_id)}`;
            const item = (plan?.change?.items ?? [])[0] ?? {};
            if (plan?.allowed === false) {
              notes.push(`${where}: ${REFUSE_TEXT[String(plan.refuse_code)] ?? `the money check refused it (${plan.refuse_code}).`}`);
              return;
            }
            if (item.old_status === status) {
              notes.push(`${where}: already ${status}.`);
              return;
            }
            changes.push({
              id: `c${changes.length + 1}`,
              kind,
              entity: "attendance",
              op: "set_marks",
              args: { session_id: s.id, marks: [{ student_id: student.id, status }] },
              via: s.date < today.date ? "register" : "checked",
              label: `${where}: ${item.old_status ?? "no mark"} to ${status}`,
              bill: billLine(plan, student.id),
              needs: needsOf(plan),
            });
          });
          if (changes.length) notes.push("An Excused lesson is not charged. The bill is worked out again when the mark is changed.");
          return finish();
        }

        // ── the child's own price per lesson ────────────────────────────
        if (kind === "lesson_price") {
          const current = classes.filter((c) => enrolments.some((e) => e.class_id === c.id && (!e.end_date || e.end_date >= today.date)));
          if (!args?.class_name) {
            if (current.length === 1) wanted = current;
            else ask.push(`Which class: ${(current.length ? current : classes).map((c) => c.name).join(", ")}?`);
          }
          const remove = args?.remove_price === true;
          const price = Number(args?.price_vnd);
          if (!remove) {
            if (args?.price_vnd === 0 || price === 0) {
              ask.push("A price of 0 cannot be set here. For a free place, give a 100% discount on the student's page instead.");
            } else if (!Number.isInteger(price) || price <= 0) {
              ask.push("What should one lesson cost?");
            } else if (!typed.flatMap(amountsIn).includes(price)) {
              ask.push(`I read ${dong(price)} a lesson, but I can't see that amount in your message. What should one lesson cost?`);
            }
          }
          const starts = args?.start_date ? dateOrAsk(args.start_date, "start date", ask) : today.date;
          if (ask.length || !starts) return { status: "needs_answer", ask_the_admin: ask };
          const cls = wanted[0];
          const rows = enrolments.filter((e) => e.class_id === cls.id);
          const row = rows.find((e) => e.start_date <= starts && (!e.end_date || e.end_date >= starts))
            ?? rows.find((e) => !e.end_date || e.end_date >= starts);
          if (!row) {
            return { status: "needs_answer", ask_the_admin: [`${student.name} is not enrolled in ${cls.name} on ${dateLabel(starts)}.`] };
          }
          const argsOut = { enrollment_id: row.id, terms: { rate_override_vnd: remove ? null : price }, effective_date: starts };
          const plan = await preview(userDb, "enrollment", "set_terms_from", argsOut);
          if (plan?.refuse_code === "nothing_to_change") {
            notes.push(`${student.name}'s price per lesson in ${cls.name} is already ${remove ? "the class fee" : dong(price)}.`);
            return finish();
          }
          if (plan?.allowed === false) {
            return { status: "needs_answer", ask_the_admin: [REFUSE_TEXT[String(plan.refuse_code)] ?? `The money check refused this (${plan.refuse_code}).`] };
          }
          const old = Number(row.rate_override_vnd) > 0 ? dong(Number(row.rate_override_vnd)) : "the class fee";
          changes.push({
            id: "c1",
            kind,
            entity: "enrollment",
            op: "set_terms_from",
            args: argsOut,
            label: `${cls.name}: price per lesson from ${old} to ${remove ? "the class fee" : dong(price)}, from ${dateLabel(starts)}`,
            bill: billLine(plan, student.id),
            needs: needsOf(plan),
          });
          return finish();
        }

        // ── a fixed amount off one month ────────────────────────────────
        const amount = Number(args?.amount_vnd);
        if (!Number.isInteger(amount) || amount <= 0) ask.push("How much should come off the bill?");
        else if (!typed.flatMap(amountsIn).includes(amount)) {
          ask.push(`I read ${dong(amount)} off, but I can't see that amount in your message. How much should come off?`);
        }
        const month = args?.month ? readMonth(args.month, today) : today.month;
        if (!month) ask.push("Which month's bill?");
        if (ask.length || !month) return { status: "needs_answer", ask_the_admin: ask };
        const inv = await userDb.from("invoices").select("month, total_amount, recorded_payment")
          .eq("student_id", student.id).eq("month", month).limit(1);
        if (inv.error) throw new Error(inv.error.message);
        const bill = (inv.data ?? [])[0];
        const name = String(args?.discount_name ?? "").trim().slice(0, 80) || `${dong(amount)} off ${monthLabel(month)} - ${student.name}`;
        // The 2nd, not the 1st: a discount's reach starts the day before it, and
        // the 1st would reach into the month before (as the percentage discount does).
        const on = `${month}-02`;
        changes.push({
          id: "c1",
          kind,
          entity: "discount_assignment",
          op: "assign",
          args: { student_id: student.id, effective_from: on, effective_to: on, note: "Set up by the assistant" },
          definition: { name, type: "amount", value: amount, cadence: "once", start_month: month, end_month: month },
          label: `${dong(amount)} off the ${monthLabel(month)} bill ("${name}")`,
          bill: bill
            ? `${monthLabel(month)} now: ${dong(Number(bill.total_amount) || 0)} billed, ${dong(Number(bill.recorded_payment) || 0)} paid`
            : `${monthLabel(month)}: no bill yet`,
          needs: month < today.month ? "reason" : "nothing",
        });
        notes.push("The amount comes off once, on that month only. The bill is worked out again when it is added.");
        return finish();
      },
    },
  ];
}
