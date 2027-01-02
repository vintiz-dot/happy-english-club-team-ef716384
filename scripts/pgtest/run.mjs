#!/usr/bin/env node
/**
 * Runs the migration harnesses in this folder.
 *
 *   node scripts/pgtest/run.mjs
 *
 * WHAT THESE ARE. Each harness starts an in-process PostgreSQL (pglite),
 * creates the handful of base tables and the anon / authenticated /
 * service_role roles that Supabase provides, then executes the REAL
 * migration files listed below, in order. What is tested is the SQL that
 * actually gets pasted into the Supabase editor - its grants, its row
 * policies, its triggers and its arithmetic - rather than a description
 * of it.
 *
 * WHAT THEY ARE NOT. The prelude is a dozen tables, not the ninety this
 * database has. A passing run says the migration does what it intends;
 * it does not say it fits production. Applying it is still the proof.
 *
 * WHY THEY EXIST. Every assertion here was added because something went
 * wrong, and three of them were expensive:
 *
 *   - a PARTIAL unique index cannot serve as an ON CONFLICT target, so
 *     every upsert against one fails with 42P10 at plan time - while a
 *     plain INSERT against the same index works perfectly, which is how
 *     it got through twice;
 *   - SUM() over bigint returns NUMERIC, which silently turns integer
 *     division into decimal division and drops every rounding remainder,
 *     so allocated shares stop adding up to the bill;
 *   - a freeze that upserts rather than deletes leaves a class's old
 *     share standing when it drops out of a re-closed month, and the
 *     month then reports more overhead than the ledger holds.
 *
 * Add a migration that touches payroll, expenditures or the class
 * overhead, and add it to the list below.
 */
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const migrations = resolve(here, "..", "..", "supabase", "migrations");
const m = (name) => join(migrations, name);

const SUITES = [
  // Button busy state for async onClick (instant feedback, no double submit).
  { name: "pending click", file: "pending-click.test.mjs", migrations: [] },
  { name: "family payment month", file: "family-payment-month.test.mjs", migrations: [] },
  // Payment screens take typed cash, never the balance (Nov 2026 tuition audit).
  { name: "cash entry", file: "cash-entry.test.mjs", migrations: [] },
  // Who's speaking on the recorder screen: tap on / off, two or more = conversation, present children only.
  { name: "speaker board", file: "speaker-board.test.mjs", migrations: [] },
  { name: "voice award", file: "voice-award.test.mjs", migrations: [] },
  { name: "voice award overlay", file: "voice-award-overlay.test.mjs", migrations: [] },
  { name: "voice wake heard animation", file: "voice-wake-heard.test.mjs", migrations: [] },
  { name: "voice card clickable over a sheet", file: "voice-card-clickable.test.mjs", migrations: [] },
  { name: "voice learn from confirm", file: "voice-learn.test.mjs", migrations: [] },
  { name: "voice award flow", file: "voice-award-flow.test.mjs", migrations: [] },
  { name: "voice listener", file: "voice-listener.test.mjs", migrations: [] },
  { name: "voice close-mic check", file: "voice-close-mic.test.mjs", migrations: [] },
  // Voice points with no set-up (owner, 10 Dec 2026): the phrase spotter on real (synthetic) speech, the engine
  // and the talk key around it, and the record of every try.
  { name: "voice phrase spotter", file: "voice-phrase-spotter.test.mjs", migrations: [] },
  { name: "voice no set-up and talk key", file: "voice-no-setup.test.mjs", migrations: [] },
  { name: "voice try record", file: "voice-try-log.test.mjs", migrations: ["20261210120000_voice_point_tries.sql"] },
  { name: "game voice tries", file: "game-voice-tries.test.mjs", migrations: ["20261216164000_game_voice_tries.sql"] },
  // 11 Dec 2026: the listening service is asked with a thinking setting its model takes, a second time when slow.
  { name: "voice award ask", file: "voice-award-ask.test.mjs", migrations: [] },
  { name: "voice talk key from any window", file: "voice-talk-key-anywhere.test.mjs", migrations: [] },
  // 11 Dec 2026: points for a child marked absent wait for the register; the class figures from the record of tries.
  { name: "voice points in lessons", file: "voice-points-in-lessons.test.mjs", migrations: [] },
  // Voice points always on (1 Dec 2026): the state machine, microphone claims, the lesson-now rule, the resampler.
  { name: "voice always on", file: "voice-always-on.test.mjs", migrations: [] },
  { name: "lesson monitor voices view", file: "lesson-monitor-voices-view.test.mjs", migrations: [] },
  // Vocabulary: 10 new words a Hanoi day, held by the database; the word bank only through save-word.
  { name: "vocab pay", file: "vocab-pay.test.mjs", migrations: ["20270102053000_vocab_pay.sql"] },
  { name: "vocab daily cap", file: "vocab-daily-cap.test.mjs", migrations: [] },
  // A bill's paid figure moves only with a payment behind it (audit phase 1).
  { name: "recorded payment guard", file: "recorded-payment-guard.test.mjs", migrations: [] },
  // Payment screens suggest the oldest month still owed; the admin confirms (pattern D).
  { name: "owing month", file: "owing-month.test.mjs", migrations: [] },
  // Every amount of money on screen goes through src/lib/money.ts ("3.780.000 ₫").
  { name: "money format", file: "money-format.test.mjs", migrations: [] },
  // D5: every write to a money table and every RPC is pinned; a new one fails until read (docs/evidence/D5-audit.md).
  { name: "money write paths", file: "money-write-paths.test.mjs", migrations: [] },
  // A family payment is one transaction (audit phase 1b). The suite pastes its own migrations in order.
  { name: "family payment transaction", file: "family-payment-tx.test.mjs", migrations: [] },
  // Tuition audit phase 2: the reconciliation register. Every decision is a
  // payment or correction through record_admin_payment, decided once.
  {
    name: "reconciliation register",
    file: "reconciliation-register.test.mjs",
    migrations: ["20261113090000_invoice_paid_label.sql", "20261117121000_record_admin_payment.sql", "20261121090000_recorded_payment_guard.sql", "20261121100000_tuition_reconciliation_register.sql"],
  },
  // Its loader: the fee sheet and the app's bills compared per family, with a pattern.
  { name: "reconciliation loader", file: "reconciliation-loader.test.mjs", migrations: [] },
  // And its screen's logic: totals that tie, decisions offered, legs sent.
  { name: "reconciliation screen", file: "reconciliation-lib.test.mjs", migrations: [] },
  // Tuition audit phase 3: a historical (opening-balance) payments row behind
  // every recorded dong from before 17 Nov 2026, on the real record_admin_payment;
  // no ledger or invoice change, idempotent, readers do not double-count.
  {
    name: "historical payments",
    file: "historical-payments.test.mjs",
    migrations: ["20261117121000_record_admin_payment.sql", "20261121090000_recorded_payment_guard.sql", "20261121110000_historical_payment_rows.sql"],
  },
  // Tuition audit phase 4: merging duplicate students (every student_id
  // table, read at run time) and the leftover-dong corrections through the
  // real record_admin_payment.
  { name: "merge students", file: "merge-students.test.mjs", migrations: ["20261121120000_admin_merge_students.sql"] },
  { name: "student homework", file: "student-homework.test.mjs", migrations: [] },
  { name: "student band portals", file: "student-band-portals.test.mjs", migrations: [] },
  // The child's home is three things: the next thing, the teacher's game, the stars (UX check, owner, 12 Dec 2026).
  // What left it is on Me > Achievements, by band; nothing a child could reach is lost.
  { name: "student home is three things", file: "student-home-three.test.mjs", migrations: [] },
  { name: "leftover dong", file: "leftover-dong.test.mjs", migrations: ["20261117121000_record_admin_payment.sql", "20261113090000_invoice_paid_label.sql", "20261121090000_recorded_payment_guard.sql"] },
  // The one place a month is priced (the owner's tuition rules, 23 Nov 2026): lessons, the custom
  // rate as the price, the discount order, the sibling class. Both calculators call it.
  { name: "tuition pricing", file: "tuition-pricing.test.mjs", migrations: [] },
  { name: "dated enrollment discounts", file: "enrollment-discounts.test.mjs", migrations: [] },
  { name: "class finance tuition", file: "class-tuition.test.mjs", migrations: [] },
  // Finance > Recorded and Reports > Executive: the early-warning checks on
  // a month's money (bill vs payments, payments vs ledger, labels, register).
  { name: "payment checks", file: "payment-checks.test.mjs", migrations: [] },
  // The three family payments deleted in Oct 2025 without a reversal, reversed once (23 Nov 2026).
  { name: "reverse deleted payments", file: "reverse-deleted-payments.test.mjs", migrations: [] },
  // Two overlapping enrollments of one class: the one created first prices
  // the lesson, in both calculators, whatever order the rows are fetched in.
  { name: "enrollment row order", file: "enrollment-order.test.mjs", migrations: [] },
  // A recalculation must not un-confirm or un-pay a bill. The real
  // calculate-tuition, -bulk and confirm-tuition handlers over an invoices
  // table carrying the real CHECK, carry, audit and freeze migrations; and
  // every figure compared with the function as it was before the change.
  {
    name: "invoice status",
    file: "invoice-status.test.mjs",
    migrations: [
      "20251117061416_2afa5f4f-f2a4-48ba-9c52-9939e4ece5e9.sql",
      "20261009120000_keep_invoice_carry_balances_correct.sql",
      "20261009130000_audit_every_admin_action.sql",
      "20261106120000_invoice_tuition_freeze.sql",
    ],
  },
  // The admin tuition list reads the calculator instead of summing invoice
  // rows itself: both real handlers beside the old browser sum, case by case.
  { name: "tuition prior balance", file: "tuition-prior-balance.test.mjs", migrations: [] },
  // Every child with lessons to pay for has a bill that matches the register: the check
  // beside the real calculate-tuition, and the hourly refresh-month-bills (Nov 2026: seven bills missing or 0).
  { name: "tuition bill check", file: "tuition-bill-check.test.mjs", migrations: [] },
  {
    name: "cancelled lessons",
    file: "cancelled-lessons.test.mjs",
    migrations: ["20261027090000_cancelled_lesson_attendance_guard.sql"],
  },
  { name: "session held evidence", file: "session-evidence.test.mjs", migrations: ["20261027090000_cancelled_lesson_attendance_guard.sql", "20261112090000_session_held_evidence.sql"] },
  // The cancellation guard on top of the real audit trigger, the real
  // cancelled-lesson guard and the evidence function, in paste order.
  {
    name: "session cancel guard",
    file: "session-cancel-guard.test.mjs",
    migrations: [
      "20261009130000_audit_every_admin_action.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261112090000_session_held_evidence.sql",
      "20261112091000_session_cancel_guard.sql",
    ],
  },
  // manage-session and bulk-cancel-sessions bundled and driven with
  // requests, their Supabase clients a stand-in for PostgREST over the same
  // real migrations: the checked RPCs run, and every sessions write is
  // checked to be on the admin's own JWT.
  {
    name: "session guard functions",
    file: "session-guard-functions.test.mjs",
    migrations: [
      "20261009130000_audit_every_admin_action.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261112090000_session_held_evidence.sql",
      "20261112091000_session_cancel_guard.sql",
    ],
  },
  // D4 step 3B (G-13): update-enrollment-rate, create-family, manage-demo-student and
  // admin-data-import bundled and driven per role over the live 3B guard migration.
  {
    name: "d4 functions inputs",
    file: "d4-functions-inputs.test.mjs",
    expect: 62,
    migrations: [
      "20261009130000_audit_every_admin_action.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261106090000_attendance_enrollment_guard.sql",
      "20261112090000_session_held_evidence.sql",
      "20261112091000_session_cancel_guard.sql",
      "20261106120000_invoice_tuition_freeze.sql",
      "20261114090000_d4_floors.sql",
      "20261114091000_d4_core_register.sql",
      "20261106100000_attendance_guard_no_auto_changes.sql",
      "20261106100001_date_aware_enrollment_changes.sql",
      "20261113120000_pause_enrollment_admin_only.sql",
      "20260403051502_c6a09ad3-08c3-4ee2-ac06-2637acd66dff.sql",
      "20261114094000_d4_money_inputs_guard.sql",
    ],
  },
  // Not a database test: it asserts that the modules duplicated between
  // src/ and supabase/functions/_lib/ are still identical. Listed first
  // because a drifted mirror makes everything below it meaningless.
  { name: "shared-module mirrors", file: "mirrors.test.mjs", migrations: [] },
  // Nor is this one: it runs the repo's TypeScript over supabase/functions
  // with the remote imports stubbed. There is no Deno here and the
  // functions are deployed by hand, so without it a symbol used but not
  // imported reaches production before anything complains.
  { name: "edge functions typecheck", file: "edge-functions.test.mjs", migrations: [] },
  // The app's own types. `tsc --noEmit` at the root checks nothing - see
  // the file - so this is the type check, not that.
  { name: "app typecheck", file: "app-typecheck.test.mjs", migrations: [] },
  { name: "nav sections", file: "nav-sections.test.mjs", migrations: [] },
  // Parent screens Vietnamese-first ordering and good-news-first ChildPortrait when level is not yet approved.
  { name: "family vietnamese first", file: "family-vietnamese-first.test.mjs", migrations: [] },
  { name: "materials entry", file: "materials-entry.test.mjs", migrations: [] },
  // Defend My Level: the combined case, the facts, standardized score bands.
  { name: "level defense", file: "level-defense.test.mjs", migrations: [] },
  // Defend My Level's adaptive test (5 Dec 2026): the Rasch engine on simulated children, and the bank's tables.
  { name: "defend adaptive engine", file: "defend-cat-engine.test.mjs", migrations: [] },
  { name: "defend question bank", file: "defend-cat-bank-db.test.mjs", migrations: [] },
  // The starter bank (10 Dec 2026): 258 drafts, each a sound question, none live until a teacher approves.
  { name: "defend starter bank", file: "defend-starter-bank.test.mjs", migrations: [] },
  // New-student adaptive diagnostic tests & placement drafts (26 Dec 2026).
  { name: "adaptive diagnostic db", file: "adaptive-diagnostic-db.test.mjs", migrations: [] },
  // The public sign-up form offers no staff role (audit F-01).
  // Sign-in without a mail service: no sign-up, no reset mail; the admin sets a teacher's password (2 Jan 2027).
  // The Control center on our own server: no call or link to the hosted project, only measured facts (2 Jan 2027).
  { name: "own server control", file: "own-server-control.test.mjs", migrations: [] },
  { name: "sign in help", file: "sign-in-help.test.mjs", migrations: [] },
  { name: "signup form (F-01)", file: "signup-form.test.mjs", migrations: [] },
  // Bug audit fixes (A31 recovery flow, A34/Minor 5 login streak, Minor 7b teacher+TA class access).
  { name: "bug audit fixes", file: "bug-audit-fixes.test.mjs", migrations: [] },
  // Nor this: the assistant's chat function, run against a stand-in for
  // PostgREST that knows the real schema, and a scripted model. It checks
  // what the model is told about who is asking, and that every tool's
  // query names columns and relationships that exist.
  { name: "chat assistant", file: "chat-assistant.test.mjs", migrations: [] },
  // What the assistant may set up for an admin, and undo: only through
  // these functions, all of it or none, refused once people depend on it.
  {
    name: "AI admin actions",
    file: "ai-actions.test.mjs",
    // 20261113090000 (T4) swaps their label CASE for invoice_paid_label, in
    // whatever definition is installed; run after it, as production will.
    migrations: ["20261107090000_ai_assisted_admin_actions.sql", "20261113090000_invoice_paid_label.sql", "20261117121000_record_admin_payment.sql", "20261117150000_ai_action_payment_on_ledger.sql"],
  },
  { name: "payroll session rules", file: "payroll-sessions.test.mjs", migrations: [] },
  // Also not a database test: the admin Payroll screen reads
  // calculate-payroll instead of recomputing the month, and this is the
  // mapping that stands between the two.
  { name: "payroll screen rows", file: "payroll-rows.test.mjs", migrations: [] },
  { name: "teacher payroll totals", file: "teacher-payroll-totals.test.mjs", migrations: [] },
  { name: "school month stamps", file: "school-month-stamps.test.mjs", migrations: [] },
  { name: "preload sign in", file: "preload-sign-in.test.mjs", migrations: [] },
  { name: "sign in first paint", file: "sign-in-first-paint.test.mjs", migrations: [] },
  { name: "public paths", file: "public-paths.test.mjs", migrations: [] },
  { name: "remembered child", file: "remembered-child.test.mjs", migrations: [] },
  { name: "aurelia thead sticky", file: "aurelia-thead-sticky.test.mjs", migrations: [] },
  { name: "csp headers", file: "csp-headers.test.mjs", migrations: [] },
  // Who may change a journal membership, which account is the lesson server, how many wrong Zalo codes a day.
  { name: "access gaps", file: "access-gaps.test.mjs", migrations: ["20261231160000_close_access_gaps.sql"] },
  { name: "visitor table rights", file: "visitor-table-rights.test.mjs", migrations: ["20270104010000_visitor_table_rights.sql"] },
  { name: "journal create", file: "journal-create.test.mjs", migrations: ["20251101045236_004626b2-c170-49ef-84f9-20b957389e14.sql", "20270102052000_journal_create.sql"] },
  { name: "ai gate", file: "ai-gate.test.mjs", migrations: [] },
  { name: "journal invitation", file: "journal-invitation.test.mjs", migrations: ["20261202130100_journal_invitation_names_its_journal.sql"] },
  { name: "schedule grid c5adm", file: "schedule-grid-c5adm.test.mjs", migrations: [] },
  { name: "schedule grid c6adm", file: "schedule-grid-c6adm.test.mjs", migrations: [] },
  { name: "schedule grid c7adm", file: "schedule-grid-c7adm.test.mjs", migrations: [] },
  { name: "schedule grid c8adm", file: "schedule-grid-c8adm.test.mjs", migrations: [] },
  { name: "schedule grid c9adm", file: "schedule-grid-c9adm.test.mjs", migrations: [] },
  { name: "schedule grid c10adm", file: "schedule-grid-c10adm.test.mjs", migrations: [] },
  { name: "schedule grid c11adm", file: "schedule-grid-c11adm.test.mjs", migrations: [] },
  {
    name: "pay-rate history",
    file: "payhist.mjs",
    migrations: [
      "20261021090000_staff_pay_rate_history.sql",
      "20261021094000_fix_staff_pay_rate_upsert_target.sql",
    ],
  },
  {
    name: "payroll month locking",
    file: "paylock.mjs",
    migrations: [
      "20261021092000_expenditure_source_key.sql",
      "20261021093000_payroll_month_locking.sql",
      "20261021096000_fix_payroll_lines_upsert_target.sql",
      "20261022091000_protect_closed_payroll_expenditures.sql",
    ],
  },
  {
    name: "stars sync",
    file: "stars-sync.test.mjs",
    migrations: ["20261023100000_stars_sync_foundation.sql"],
  },
  {
    name: "stars sync engine",
    file: "stars-sync-engine.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261023100000_stars_sync_foundation.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261027100000_stars_sync_engine.sql",
      "20261028090000_stars_sync_review_fixes.sql",
    ],
  },
  // The same migrations, but the old engine runs first and the fix is
  // pasted over what it decided - as it will be in production.
  {
    name: "stars sync upgrade",
    file: "stars-sync-upgrade.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261023100000_stars_sync_foundation.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261027100000_stars_sync_engine.sql",
      "20261028090000_stars_sync_review_fixes.sql",
    ],
  },
  // Homework and grades. The engine as production has it runs first, then
  // this is pasted over what it decided.
  {
    name: "stars sync homework",
    file: "stars-sync-homework.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261023100000_stars_sync_foundation.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261027100000_stars_sync_engine.sql",
      "20261028090000_stars_sync_review_fixes.sql",
      "20261104090000_stars_sync_homework.sql",
    ],
  },
  // Not a database test: the edge function's own decisions, and the
  // after-effects of a mark that mark-attendance and the sync share.
  { name: "stars sync core", file: "stars-sync-core.test.mjs", migrations: [] },
  // Nor these: the admin screens' reasoning, without the screens. Who a
  // Pixel Pal child probably is, and how the record log is read and sliced.
  { name: "stars link tool", file: "stars-link.test.mjs", migrations: [] },
  { name: "stars records", file: "stars-records.test.mjs", migrations: [] },
  // 23 Nov 2026: every breadcrumb opens a real route; a stale chunk reloads the page in place.
  { name: "breadcrumbs", file: "breadcrumbs.test.mjs", migrations: [] },
  { name: "navigation reachability", file: "navigation-reachability.test.mjs", migrations: [] },
  // Owner, 2 Jan 2027: the speaking figures are for staff only; the real pages are drawn and searched for them.
  { name: "speaking figures staff only", file: "speaking-figures-staff-only.test.mjs", migrations: [] },
  // Owner, 2 Jan 2027: "put lessons and class reports together in the students account".
  { name: "student lessons with reports", file: "student-lessons-with-reports.test.mjs", migrations: [] },
  // Owner, 2 Jan 2027: a small change is a small download. Reads the build the website workflow made just before.
  { name: "small updates", file: "small-updates.test.mjs", migrations: [] },
  { name: "family learning navigation", file: "family-learning-navigation.test.mjs", migrations: [] },
  // Owner, 10 Dec 2026: a parent link's "Review quiz" never sends a signed-in teacher to a child's homework page.
  { name: "review quiz target", file: "review-quiz-target.test.mjs", migrations: [] },
  // Aurelia C1 FAM (30 Nov 2026): ?student= resolved against the family's own children; a late answer never paints.
  { name: "family child switch", file: "family-child-switch.test.mjs", migrations: [] },
  { name: "family week sentence", file: "family-week-sentence.test.mjs", migrations: [] },
  // Aurelia C1 TCH-DAY (30 Nov 2026): unsaved register marks kept and restored only onto a good read; one set of words.
  { name: "register draft", file: "register-draft.test.mjs", migrations: [] },
  // Aurelia C1 AUTH-HOME (30 Nov 2026): the admin home's balances from admin_balances_to_check(), shown as returned.
  { name: "admin balances", file: "admin-balances.test.mjs", migrations: [] },
  // Aurelia C1 TCH-PAGES (30 Nov 2026): a video matched by child id, the grading filter round trip, class context.
  { name: "teacher pages c1", file: "teacher-pages-c1.test.mjs", migrations: [] },
  // Aurelia C3 FIN (30 Nov 2026): a family payment with an unclear answer is held until Recorded payments is checked.
  { name: "family payment guard", file: "family-payment-guard.test.mjs", migrations: [] },
  { name: "family payment retry key", file: "family-payment-retry-key.test.mjs", migrations: [] }, // A35: a family payment sent twice is recorded once
  { name: "lesson report navigation", file: "lesson-report-navigation.test.mjs", migrations: [] },
  { name: "finance and reception navigation", file: "../finance-reception-navigation.test.mjs", migrations: [] },
  { name: "lesson workspace", file: "lesson-workspace.test.mjs", migrations: [] },
  { name: "chunk reload", file: "chunk-reload.test.mjs", migrations: [] },
  { name: "service worker never keeps a page as a script", file: "service-worker-cache.test.mjs", migrations: [] },
  // The leaderboard: one calculation for every board (rank, ties, periods,
  // categories, level, streak, what a family sees of classmates, the TV).
  { name: "leaderboard engine", file: "leaderboard.test.mjs", migrations: ["20261117120000_leaderboard_engine.sql", "20261117130000_leaderboard_review_fixes.sql", "20261117140000_leaderboard_recheck_fixes.sql"] },
  // How the screens read that board: order, ties, per-lesson, the month list.
  { name: "leaderboard board mapping", file: "leaderboard-board.test.mjs", migrations: [] },
  { name: "leaderboard boards on Remotion", file: "leaderboard-remotion.test.mjs", migrations: [] },
  {
    name: "homework grading",
    file: "homework-grading.test.mjs",
    migrations: ["20261023090000_homework_grading_integrity.sql"],
  },
  // KNOWN_ISSUES A45 (7 Dec 2026): the daily check-in's +1 point. The fault as production had it, then the
  // fix: the type rule takes 'engagement' and the month's points count it. Paste order; the fix last.
  {
    name: "daily check-in points",
    file: "daily-checkin-points.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261130090000_pay_early_and_checkin_points.sql",
      "20261207020000_daily_checkin_points.sql",
    ],
  },
  // Bug audit, 2 Jan 2027: two points at once, and an attendance tap that comes in late.
  {
    name: "points and register races",
    file: "points-and-register-races.test.mjs",
    migrations: [
      "20261207020000_daily_checkin_points.sql",
      "20270102070000_student_points_one_at_a_time.sql",
    ],
  },
  // Security review, 12 Dec 2026: a child's check-in, early bonus and class-cash request pay only what the school
  // decides (1, 5, the class's rate), whatever the browser sent; a deposit gives back only cash the child holds.
  {
    name: "points only as earned",
    file: "points-as-earned.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261130090000_pay_early_and_checkin_points.sql",
      "20261207020000_daily_checkin_points.sql",
      "20261212020000_points_only_as_earned.sql",
    ],
  },
  // Video homework: families never see the AI draft, classmates never see
  // a score, a child cannot approve their own, and re-approving replaces.
  { name: "video homework rules", file: "video-homework-rules.test.mjs", migrations: [] },
  // Language Support: the picture strip, set import and the easy video
  // recorder's helpers (no database), then the class-activation policies.
  { name: "language support lib", file: "language-support-lib.test.mjs", migrations: [] },
  // Reception display: the public feedback form sends pending rows only;
  // content, settings and approval are admin-only.
  // Reception display, class time: which classes the screen is about now (focus.js).
  { name: "reception focus", file: "reception-focus.test.mjs", migrations: [] },
  // Reception class time: a lesson's clips (own class, the children's other classes, siblings).
  { name: "reception highlight links", file: "reception-highlight-links.test.mjs", migrations: [] },
  // Reception TV: "Now on the TV" words, and the fragmented-MP4 check that keeps black clips off the TV.
  { name: "reception now on the TV", file: "reception-now.test.mjs", migrations: [] },
  // Reception TV background music: kids' music when no lesson runs (music.js, reception-music, admin naming).
  { name: "reception music", file: "reception-music.test.mjs", migrations: [] },
  // Reception TV counts (9 Dec 2026): seats only when 3 or fewer, homework 1 per lesson per child, news at drop-off/pick-up.
  { name: "reception TV counts", file: "reception-tv-counts.test.mjs", migrations: [] },
  // One media element at a time on the TV (8 Dec 2026): music through Web Audio, so highlights and the keep-awake clip play.
  { name: "reception TV one media element", file: "reception-tv-one-media.test.mjs", migrations: [] },
  // Reception TV memory (10 Dec 2026, "closing this app to free up memory"): each song decoded once, half rate, mono; kept through videos.
  { name: "reception TV music memory", file: "reception-music-memory.test.mjs", migrations: [] },
  // Reception TV restarts (10 Dec 2026: three in 30 s at the 21:00 pick-up): what the display was doing, on Admin > Reception > Screen.
  { name: "reception TV restarts", file: "reception-restarts.test.mjs", migrations: [] },
  // The TV's lighter song copies (10 Dec 2026): 24 kHz, one channel, made by scripts/reception-tv-songs.mjs; listed, bundled, streamed.
  { name: "reception TV song copies", file: "reception-tv-songs.test.mjs", migrations: [] },
  // Reception TV animations: twenty 10-second animations shuffled between scenes (motion.js, motion-content.js, motion.css).
  { name: "reception TV animations", file: "reception-motion.test.mjs", migrations: [] },
  { name: "reception TV screens moved frame by frame (Remotion design)", file: "reception-frames.test.mjs", migrations: [] },
  // Reception TV, "Top speakers this week" (owner, 10 Dec 2026): each class's top speaker in the speaking games; the rule, the real feed, the scene, the loop.
  { name: "reception TV top speakers of the week", file: "reception-speakers.test.mjs", migrations: [] },
  { name: "reception TV keeps its permission without the laptop", file: "reception-tv-permission.test.mjs", migrations: ["20261211210000_reception_tv_permission.sql"] },
  // A class highlight the TV cannot play (10 Dec 2026): its backup (still, cleaned sound, subtitles) takes over.
  { name: "reception highlight backup", file: "reception-highlight-backup.test.mjs", migrations: [] },
  { name: "reception highlight backup database", file: "reception-highlight-backup-db.test.mjs", migrations: [] },
  // Class highlights shrunk in the browser (10 Dec 2026): a copy whose picture stops before its sound is never sent.
  { name: "highlight shrink picture check", file: "shrink-picture-check.test.mjs", migrations: [] },
  // Reception TV on/off hours from the timetable (ESP32 + PC helper ask reception-feed op "hours").
  { name: "reception hours", file: "reception-hours.test.mjs", migrations: [] },
  // Class highlights: teachers/TAs upload pending clips, only admins approve (reception TV).
  // Reception lesson highlights (WP3): the pure card/recap/numbers/stars lib, the real reception-feed against a fake database, the TV files.
  { name: "reception lesson cards", file: "reception-lesson-cards.test.mjs", migrations: [] },
  { name: "class highlights", file: "class-highlights.test.mjs", migrations: ["20261129090000_class_highlights.sql"] },
  // Class highlights, the teacher's page: clips upload in the background (src/lib/highlightUploads): the queue, the words, the copy file.
  { name: "highlight uploads", file: "highlight-uploads.test.mjs", migrations: [] },
  // Lark mic imports outlive their page (src/lib/larkImports, 2 Dec 2026): the queue with the real pipeline, resume after a reload, the lock, chunkReload waits.
  { name: "lark imports", file: "lark-imports.test.mjs", migrations: [] },
  // Lark transmitters announce themselves (src/lib/larkImports/drives.ts, 5 Dec 2026): the number file, the empty file, how a recording is recognised on the server, which lesson it belongs to.
  { name: "lark drives", file: "lark-drives.test.mjs", migrations: [] },
  // Lark mics: tick the drives, Read, Upload (10 Dec 2026, replaces plug-and-go): what goes to which lesson, what is left out, nothing saved holds a recording.
  { name: "lark select and upload", file: "lark-select-upload.test.mjs", migrations: [] },
  // Lark files sent whole (5 Dec 2026): the SQL, the real Worker multipart and runLarkRaw on a lossy line, resume, fallback.
  // The upload speed on the Lark panel (5 Dec 2026).
  { name: "upload meter", file: "upload-meter.test.mjs", migrations: [] },
  { name: "file host", file: "file-host.test.mjs", migrations: [] },
  // hanoienglish.com reads class times and seat counts with the anon key (owner, 7 Dec 2026).
  { name: "website classes", file: "website-classes.test.mjs", migrations: ["20261207200000_website_classes.sql"] },
  { name: "lark cut 15 min after the lesson", file: "lark-lesson-cut.test.mjs", migrations: [] },
  { name: "lark raw uploads", file: "lark-raw.test.mjs", migrations: ["20261205170000_lark_raw_uploads.sql", "20261209010000_lark_mics_up_to_8.sql"] },
  { name: "lark rclone in the app", file: "lark-rclone.test.mjs", migrations: [] },
  // "Lark mics uploaded" in the teacher's bell (5 Dec 2026).
  { name: "lark mics added notice", file: "lark-mics-added-notice.test.mjs", migrations: ["20261205120000_lark_mics_added_notice.sql"] },
  // hanoienglish.com's camp and enquiry forms send here (7 Dec 2026).
  { name: "website sign-ups", file: "website-signups.test.mjs", migrations: ["20261207180000_website_signups.sql"] },
  { name: "website sign-ups list", file: "website-signups-lib.test.mjs", migrations: [] },
  {
    name: "reception display",
    file: "reception-display.test.mjs",
    migrations: ["20261116090000_reception_display.sql", "20261116100000_reception_media.sql", "20261121090000_reception_tv_commands.sql"],
  },
  {
    name: "language support",
    file: "language-support.test.mjs",
    migrations: ["20261110090000_language_support.sql"],
  },
  {
    name: "student work gallery",
    file: "work-gallery.test.mjs",
    migrations: ["20261118100000_student_work_gallery.sql"],
  },
  {
    name: "video homework",
    file: "video-homework.test.mjs",
    migrations: [
      "20261023090000_homework_grading_integrity.sql",
      "20261109090000_video_homework.sql",
      "20261110120000_video_parent_links.sql",
      "20261117160200_video_analysis_claim.sql",
      "20270102051000_video_rows_own.sql",
    ],
  },
  // Audit clips: admin-only store of children's clips, consent before upload.
  { name: "audit clips lib", file: "audit-clips-lib.test.mjs", migrations: [] },
  {
    name: "audit clips",
    file: "audit-clips.test.mjs",
    migrations: ["20261111090000_audit_voice_clips.sql", "20261111100000_audit_clips_youtube_links.sql"],
  },
  // R2 file store: files there obey the storage.objects policies as installed.
  {
    name: "file store access",
    file: "file-store-access.test.mjs",
    migrations: ["20261118090000_file_store_access.sql", "20261118110000_file_store_bucket_lookup.sql"],
  },
  // Course-book videos and audio in R2 (course-media/): staff read, admins write (22 Nov 2026).
  { name: "course media", file: "course-media.test.mjs", migrations: ["20261118090000_file_store_access.sql", "20261118110000_file_store_bucket_lookup.sql", "20261122190000_course_media_bucket.sql"] },
  { name: "hec-files worker", file: "hec-files-worker.test.mjs", migrations: [] },
  // A teacher's flipbook link is a plain web address: it is framed and opened as whoever looks (security review, 12 Dec 2026).
  { name: "flipbook link is a web address", file: "flipbook-link-scheme.test.mjs", migrations: ["20261212010000_flipbook_link_web_only.sql"] },
  // Supabase quota trim (7 Dec 2026): Recorded in class reads every recording's last chunk in one request.
  { name: "quota trim", file: "quota-trim.test.mjs", migrations: [] },
  { name: "file store client", file: "file-store-client.test.mjs", migrations: [] },
  { name: "edge file store", file: "edge-file-store.test.mjs", migrations: [] },
  { name: "copy bucket to r2", file: "copy-bucket.test.mjs", migrations: [] },
  { name: "shrink stored photos", file: "shrink-stored.test.mjs", migrations: [] },
  {
    name: "ta standing assignments",
    file: "ta-standing.test.mjs",
    migrations: ["20261111110000_ta_standing_assignments_and_homework_upload.sql"],
  },
  // The class recorder (C1-C5).
  { name: "analysis claude fallback", file: "analysis-claude-fallback.test.mjs", migrations: [] },
  { name: "recorder retention", file: "recorder-retention.test.mjs", migrations: [] },
  // "Delete it" for a Lark file the voice engine left out: only the chunks wholly inside the file go (30 Nov 2026).
  { name: "recorder lark file delete", file: "recorder-lark-file-delete.test.mjs", migrations: [] },
  // The recorder engine (src/lib/recorder) against the contract-enforcing fake
  // server: synthetic audio, no browser. Slow (minutes): it encodes real FLAC.
  { name: "recorder engine", file: "../recorder/unit.test.mjs", migrations: [] },
  { name: "recorder screens logic", file: "../recorder/ui.test.mjs", migrations: [] },
  { name: "recorder screens render", file: "../recorder/screens.test.mjs", migrations: [] },
  // 2 Dec 2026: a Stop is sent at once, never behind the upload queue (1 Dec: queued 1 h 52 min, recording abandoned).
  { name: "recorder stop not queued", file: "recorder-stop-not-queued.test.mjs", migrations: [] },
  // 2 Dec 2026: registration in its own lane, up to 3 uploads per track at once, per-leg timings (1 Dec: 50 min behind).
  { name: "recorder upload lanes", file: "recorder-upload-lanes.test.mjs", migrations: [] },
  // The phone link's private Realtime channel: only the account in the topic, teacher or admin (23 Nov 2026).
  { name: "recorder phone link channel", file: "recorder-link-realtime.test.mjs", migrations: ["20261123170000_recorder_link_realtime.sql"] },
  // The retention schedule (pg_cron / pg_net stand-ins: pglite has neither).
  { name: "recorder cron", file: "recorder-cron.test.mjs", migrations: ["20261112101000_recorder_retention_cron.sql"] },
  // 20260717090000 first: the existing class-recordings bucket and its policy,
  // so the suite proves the recorder leaves them alone (C1 critic 2, N1).
  { name: "class recorder", file: "recorder.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql"] },
  // The lesson monitor pilot on top of the recorder (were run by hand only until 20 Nov 2026).
  { name: "lesson monitor", file: "lesson-monitor.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql"] },
  // The same suite with the report's voice part allowed (27 Nov 2026: every report with a voice step was refused).
  { name: "lesson monitor with voice part", file: "lesson-monitor.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261127110000_lesson_monitor_report_voice_part.sql"] },
  { name: "lesson monitor with voice and mics parts", file: "lesson-monitor.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261128180000_lesson_monitor_report_mics_part.sql"] },
  { name: "lesson monitor transcribes a recording stopped late", file: "lesson-monitor.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130170000_cover_from_counts_late_stopped.sql"] },
  { name: "lesson monitor review", file: "lesson-monitor-review.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql"] },
  // Lesson reports (21 Nov 2026): the contract, then each stage's migration (2026112113xxxx_lesson_report_*).
  { name: "lesson reports", file: "lesson-reports.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121131000_lesson_report_family.sql", "20261121132000_lesson_report_quiz.sql", "20261202130000_lesson_report_approval_guard.sql", "20261202160000_lesson_report_approval_closes_the_old_door.sql", "20261209160000_review_quiz_grammar_writing.sql", "20261211220000_review_quiz_pre_readers.sql", "20261217020000_mars_first_sentences_bridge.sql"] },
  // Who's speaking (21 Nov 2026): staff tap who talks during a recorded lesson.
  { name: "lesson monitor voiceprints", file: "lesson-monitor-voiceprints.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql"] },
  // Speaking journey (owner, 5 Dec 2026): each child's spoken contribution per lesson, only what a person tied to the child.
  { name: "speaking journey", file: "speaking-journey.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261205140000_speaking_journey.sql"] },
  { name: "speaking journey view", file: "speaking-journey-view.test.mjs", migrations: [] },
  // Learning journey step 3 (owner, 7 Dec 2026): the staff Journey tab on the child profile, and Class speaking.
  { name: "learning journey view", file: "learning-journey-view.test.mjs", migrations: [] },
  { name: "learning journey evidence", file: "learning-journey-evidence.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261205140000_speaking_journey.sql", "20261128090000_lesson_mic_seats.sql", "20261207090000_learning_journey_seats_and_evidence.sql"] },
  { name: "learning journey highlights", file: "learning-journey-highlights.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261205140000_speaking_journey.sql", "20261128090000_lesson_mic_seats.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql"] },
  { name: "recorder delete after transcribed", file: "recorder-delete-after-transcribed.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql"] },
  { name: "recorder audio grace 3h", file: "recorder-audio-grace-3h.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql"] },
  { name: "recorder audio kept for voice groups", file: "recorder-audio-kept-for-voice-groups.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql"] },
  // Importing a lesson recorded outside the app (owner, 25 Nov 2026): admin only, consent as in the app, never evidence.
  { name: "recorder import", file: "recorder-import.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql"] },
  { name: "recorder laptop first", file: "recorder-laptop-first.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261209000000_recorder_laptop_first.sql"] },
  { name: "recorder R2 upload", file: "recorder-r2-upload.test.mjs", migrations: [] },
  { name: "recorder audio in R2", file: "recorder-audio-in-r2.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql"] },
  // Lark transmitters as mic1..mic4 tracks of a lesson's recording (owner, 28 Nov 2026): the RPCs, upload policy,
  // "import in progress" signal and deletion rule, plus the WAV parsing and the 16 kHz FLAC encode round trip.
  { name: "recorder lark tracks", file: "recorder-lark-tracks.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261208090000_recorder_lark_cut.sql", "20261209130000_lark_chunk_path_free.sql", "20261209140000_lark_chunk_free_path_shape.sql", "20261209150000_lark_import_handover.sql"] },
  // The teacher holds a lesson for its Lark mics and says "Done, transcribe now" (owner, 30 Nov 2026): the hold, its 6 h
  // lapse, start now / transcribe again (report replaced, run failed rerun_requested), refused while running or without audio.
  { name: "lesson monitor hold", file: "lesson-monitor-hold.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261209010000_lark_mics_up_to_8.sql"] },
  // 11 Dec 2026: an admin keeps one lesson's audio past the early deletion, never past its own last day (for the voice test set); and the two lessons of 3 Dec kept on the owner's decision.
  { name: "recorder audio hold", file: "recorder-audio-hold.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261211150000_recorder_audio_hold.sql", "20261211150100_hold_3dec_lesson_audio.sql", "20261211150200_hold_three_more_lessons_audio.sql"] },
  // 11 Dec 2026 (the outside review): the hand-checked test set for naming by voice: turns, two blind answers, a third look, the export for the scorer.
  { name: "voice gold set", file: "voice-gold-set.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261211213000_voice_gold_set.sql"] },
  // 16 Dec 2026: one admin's answer settles a turn immediately ('single'), sequential chunk order, and `next` prefetch card.
  { name: "voice gold single admin", file: "voice-gold-single-admin.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261211213000_voice_gold_set.sql", "20261216083500_voice_gold_single_admin.sql"] },
  // 11 Dec 2026: before the voice roll call the lesson's staff read whether the teacher's and the room's microphone are sending sound (counts only).
  { name: "lesson recording live check", file: "lesson-recording-live-check.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261211194000_lesson_recording_live_check.sql"] },
  // 10 Dec 2026 (audit of the recording chain): the report waits for the Lark mics by itself (a hold set when the
  // recording finishes), starts 10 minutes after the last one is in, and is made again by itself for a late mic.
  { name: "report waits for the lark mics", file: "report-waits-for-mics.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261209010000_lark_mics_up_to_8.sql", "20261210090000_report_waits_for_lark_mics.sql", "20270102072000_lark_expected_two_lessons.sql"] },
  { name: "lark mic waits until it may be added", file: "lark-mic-waits.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261205170000_lark_raw_uploads.sql", "20261208090000_recorder_lark_cut.sql", "20261209010000_lark_mics_up_to_8.sql", "20261209130000_lark_chunk_path_free.sql", "20261209140000_lark_chunk_free_path_shape.sql", "20261209150000_lark_import_handover.sql", "20261210210000_lark_mic_waits_until_it_may_be_added.sql"] },
  // A mic sent while the recording is still being saved waits for it on the server (10 Dec 2026: "uploading is more important than transcribing").
  { name: "lark mic waits for the recording", file: "lark-mic-waits-for-recording.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261205170000_lark_raw_uploads.sql", "20261208090000_recorder_lark_cut.sql", "20261209010000_lark_mics_up_to_8.sql", "20261209130000_lark_chunk_path_free.sql", "20261209140000_lark_chunk_free_path_shape.sql", "20261209150000_lark_import_handover.sql", "20261210210000_lark_mic_waits_until_it_may_be_added.sql", "20261211010000_lark_mic_waits_for_the_recording.sql"] },
  // Reading the lessons asks each question once per query, and shows everyone the same lessons as before (2 Jan 2027).
  { name: "lessons read fast", file: "sessions-read-fast.test.mjs", migrations: [] },
  { name: "late send is not a second recording", file: "late-send-not-second.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261209000000_recorder_laptop_first.sql", "20261210233000_late_send_is_not_a_second_recording.sql"] },
  { name: "recorder offline rescue of abandoned recordings", file: "recorder-offline-rescue.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261209000000_recorder_laptop_first.sql", "20261210233000_late_send_is_not_a_second_recording.sql", "20261216160500_rescue_abandoned_offline_recordings.sql"] },
  // A Lark file the voice engine left out waits for the teacher (owner, 30 Nov 2026): the chunk rule, who decides,
  // the deletion done, the page's list, and the audio kept while a file waits.
  { name: "recorder lark file decisions", file: "recorder-lark-file-decisions.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130170000_cover_from_counts_late_stopped.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261130200000_lark_file_decisions.sql"] },
  { name: "recorder device takeover", file: "recorder-device-takeover.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261130140000_recorder_device_takeover.sql"] },
  { name: "lesson report ready notice", file: "lesson-report-ready-notice.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261127100000_lesson_report_ready_notice.sql"] },
  // Mic map (28 Nov 2026): who sits at which Lark mic; a hint for the voice engine.
  { name: "mic map", file: "mic-map.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261128090000_lesson_mic_seats.sql"] },
  { name: "mic board suggest", file: "mic-board-suggest.test.mjs", migrations: [] },
  { name: "mic board: 5 mics, taps kept until saved", file: "mic-board-five.test.mjs", migrations: [] },
  // 7 Dec 2026: a two-transmitter receiver (BOYA): the teacher's side, the students' side as a mic after class.
  { name: "two channel kit", file: "two-channel.test.mjs", migrations: [] },
  { name: "lesson speaker marks", file: "lesson-speaker-marks.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql"] },
  // Course book lessons: what a lesson set out to teach, given to the report draft as context.
  { name: "curriculum lessons", file: "curriculum-lessons.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121150000_curriculum_lessons.sql", "20261121151000_od2e_level3_lessons.sql", "20261122100000_od2e_level1_lessons.sql", "20261122101000_od2e_level2_lessons.sql", "20261122130000_reach_higher_3a_lessons.sql", "20261122160000_reach_higher_3b_lessons.sql"] },
  // How the family / child screen reads one of those reports (stage B).
  { name: "lesson report view", file: "lesson-report-view.test.mjs", migrations: [] },
  { name: "lesson report batch download", file: "lesson-report-batch.test.mjs", migrations: [] },
  { name: "lesson quiz helpers", file: "lesson-quiz-lib.test.mjs", migrations: [] },
  // Lesson decks (Flipbooks): name slots, pacing guide, and the rules every deck keeps.
  { name: "lesson decks lib", file: "lesson-decks-lib.test.mjs", migrations: [] },
  { name: "lesson deck copies", file: "lesson-decks-copies.test.mjs", migrations: [] },
  { name: "lesson deck catalog", file: "lesson-decks-catalog.test.mjs", migrations: [] },
  { name: "student lesson shelf", file: "student-lesson-shelf.test.mjs", migrations: ["20261205131000_student_class_deck_now.sql"] },
  { name: "week homework", file: "week-homework.test.mjs", migrations: [] },
  { name: "speaking and writing lab", file: "lesson-decks-lab.test.mjs", migrations: [] },
  { name: "fluency revamp in the lesson decks", file: "lesson-decks-revamp.test.mjs", migrations: [] },
  // Class plays: one script cast to any class size, every play against its rules (25 Nov 2026).
  { name: "class plays", file: "lesson-plays.test.mjs", migrations: [] },
  // Where each class left off in its book and decks, and its homework interest groups (22 Nov 2026).
  { name: "class access request", file: "class-access-request.test.mjs", migrations: ["20261122140000_class_access_request.sql"] },
  { name: "class deck state", file: "class-deck-state.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20260521230000_add_teacher_flipbooks.sql", "20261122092000_class_deck_state.sql"] },
  { name: "homework for present", file: "homework-for-present.test.mjs", migrations: ["20261122150000_homework_for_present.sql"] },
  // Aurelia C1 (30 Nov 2026): a child hands in the form's exact row and reads it back after a reload; others cannot.
  // The homework list without the texts, and one text when it is opened (2 Jan 2027).
  { name: "homework list light", file: "homework-list-light.test.mjs", migrations: [] },
  { name: "student homework journey", file: "student-homework-journey.test.mjs", migrations: ["20261116095000_homework_grade_staff_only.sql", "20261122150000_homework_for_present.sql"] },
  // A lesson with no mark never lowers a saved bill; marks deleted by old transfers go back (23 Nov 2026).
  { name: "attendance proof", file: "attendance-proof.test.mjs", migrations: ["20261123100000_attendance_proof.sql"] },
  // An unmarked lesson is billed and flagged; a closed month's bill is held until an admin approves.
  { name: "register holes", file: "register-holes.test.mjs", migrations: [] },
  // Finance > Tuition lists the held bills of every closed month for an admin to approve one by one.
  { name: "closed month changes", file: "closed-month-changes.test.mjs", migrations: [] },
  // "What changed since you paid": the sentence families and admins read (the pricing is in tuition pricing).
  { name: "since paid line", file: "since-paid-line.test.mjs", migrations: [] },
  // Who belongs to a month: enrolled on a day of it. A child who left stays in their last month only.
  { name: "month roster", file: "month-roster.test.mjs", migrations: [] },
  // The sibling discount moved to the child the family paid for, and free trial lessons (owner, 24 Nov 2026).
  { name: "sibling swap by payments", file: "sibling-swap.test.mjs", migrations: [] },
  { name: "restore transfer marks", file: "restore-transfer-marks.test.mjs", migrations: [] },
  { name: "uncancel restores marks", file: "uncancel-restores-marks.test.mjs", migrations: [] },
  // Stage A without a database: the AI reply checked against the records, and what approval sends.
  { name: "lesson report approval", file: "lesson-report-approval.test.mjs", migrations: [] },
  { name: "lesson report speaking grade", file: "lesson-report-speaking.test.mjs", migrations: [] },
  // Schedule -> class report page: which transcript belongs to a lesson, talk-time share, per-child rows.
  { name: "session class report", file: "session-class-report.test.mjs", migrations: [] },
  // A phone recording over Whisper's cap goes to R2 and the lesson monitor's engine (owner, 1 Dec 2026).
  // A note that fails after one message: the rest still go, nothing goes twice (2 Jan 2027).
  { name: "message batch", file: "message-batch.test.mjs", migrations: [] },
  { name: "phone recording upload", file: "phone-recording-upload.test.mjs", migrations: [] },
  { name: "student progress report", file: "student-report.test.mjs", migrations: [] },
  { name: "voice admin page", file: "voice-admin.test.mjs", migrations: ["20261126090000_voice_admin_overview.sql", "20261128190000_voice_stats_health.sql"] },
  { name: "recorded lesson state", file: "recorded-lesson-state.test.mjs", migrations: [] },
  // Admin > Fix it (owner, 8 Dec 2026): each recent lesson's problem, its reason and its button; and the two server
  // functions behind the consent and "Try again" buttons, on the real recorder + lesson monitor chain.
  { name: "fix it lessons", file: "fix-it-lessons.test.mjs", migrations: [] },
  { name: "ops fix it lessons", file: "ops-fix-it-lessons.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261208140000_ops_fix_it_lessons.sql"] },
  { name: "ops fix it uploads", file: "ops-fix-it-uploads.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql"] },
  { name: "ops server checkin", file: "ops-server-checkin.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql"] },
  { name: "ops server address", file: "ops-server-address.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208210000_ops_server_address.sql"] },
  // Admin > Fix it, "Update the server": the page asks, the server takes it between lessons (8 Dec 2026).
  { name: "ops server update", file: "ops-server-update.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208210000_ops_server_address.sql", "20261208220000_ops_server_update.sql"] },
  // Admin > Control center (owner, 9 Dec 2026): the database's own figures and the lesson server's buttons.
  { name: "ops control center", file: "ops-control-center.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208210000_ops_server_address.sql", "20261208220000_ops_server_update.sql", "20261210010000_ops_control_center.sql"] },
  // The nightly database backup made on the lesson server (10 Dec 2026): who may store it, the row Fix it reads, the Worker's PUT /v1/backup.
  { name: "db backup on server", file: "db-backup-on-server.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208235000_ops_backups.sql", "20261210130000_db_backup_on_server.sql"] },
  { name: "backup restore and files", file: "backup-restore-files.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208235000_ops_backups.sql", "20261210130000_db_backup_on_server.sql", "20261211193000_backup_restore_and_files.sql"] },
  { name: "backup test button", file: "backup-test-button.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208210000_ops_server_address.sql", "20261208220000_ops_server_update.sql", "20261208235000_ops_backups.sql", "20261210010000_ops_control_center.sql", "20261210130000_db_backup_on_server.sql", "20261211193000_backup_restore_and_files.sql", "20261212040000_backup_test_button.sql"] },
  { name: "rebuild kit and gdrive db", file: "rebuild-kit-db.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208235000_ops_backups.sql", "20261210130000_db_backup_on_server.sql", "20261212041000_ops_rebuild_kit.sql", "20261212042000_ops_backups_gdrive.sql"] },
  // Admin > Fix it, the classroom laptop part: the HEC Classroom app checks in with its version (8 Dec 2026).
  { name: "ops device checkin", file: "ops-device-checkin.test.mjs", migrations: ["20261208190000_ops_device_checkin.sql"] },
  { name: "ops migration ledger", file: "ops-migration-ledger.test.mjs", migrations: ["20261208200000_ops_migration_ledger.sql"] },
  // Money in by bank transfer (SePay, Techcombank) and bills paid short, on Admin > Fix it (owner, 8 Dec 2026).
  { name: "bank inflow", file: "bank-inflow.test.mjs", migrations: ["20261208230000_bank_inflow.sql", "20261231180000_payments_in_one_step.sql"] },
  { name: "finance snapshots in one step", file: "finance-snapshots-one-step.test.mjs", migrations: ["20260507120000_add_monthly_finance_snapshots.sql", "20261208230000_bank_inflow.sql", "20261231180000_payments_in_one_step.sql"] },
  // Lesson reports to parents by Zalo (ZNS): numbers, queue, test/live, the parent link (owner, 9 Dec 2026).
  { name: "zalo lesson reports", file: "zalo-lesson-reports.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql"] },
  // Lesson reports reach parents as free phone alerts: phones, queue, claim/done, the page's calls (owner, 9 Dec 2026).
  { name: "parent page manifest", file: "parent-page-manifest.test.mjs", migrations: [] },
  { name: "app icons for home screens and the taskbar", file: "app-icons.test.mjs", migrations: [] },
  // Class nicknames + feedback names the child by the official full name (owner, 9 Dec 2026).
  { name: "student nicknames", file: "student-nicknames.test.mjs", migrations: ["20261210030000_student_nicknames.sql"] },
  { name: "parent push alerts", file: "parent-push-alerts.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql"] },
  // Parents sign up from the lesson report link with one tap and a family PIN; the report shows the lesson's class
  // clips, consent checked; Fix it's list grouped by family and class (owner, 10 Dec 2026).
  { name: "parent link signup", file: "parent-link-signup.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql"] },
  // Approved lesson reports reach parents on Zalo through the school's free Zalo Bot: connect codes, the queue,
  // test and on (owner, 10 Dec 2026).
  { name: "zalo bot reports", file: "zalo-bot-reports.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql"] },
  // New homework to parents on Zalo by the same bot (owner, 17 Dec 2026): who is told, the wait, one message per
  // child, what is not news, test mode, the switches.
  { name: "zalo homework notices", file: "zalo-homework-notices.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql", "20261217004500_zalo_homework_notices.sql"] },
  // Zalo messages to parents start with one class (owner's decision list, 31 Dec 2026).
  { name: "zalo pilot", file: "zalo-pilot.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql", "20261217004500_zalo_homework_notices.sql", "20261214020000_zalo_parent_reminders_and_broadcasts.sql", "20261231171000_zalo_one_class_first.sql"] },
  // A parent connects with no code to copy, and never to another child; the list of classes (owner, 1 Jan 2027).
  { name: "zalo connect", file: "zalo-connect.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql", "20261217004500_zalo_homework_notices.sql", "20261214020000_zalo_parent_reminders_and_broadcasts.sql", "20261231171000_zalo_one_class_first.sql", "20270101020000_zalo_one_tap_connect.sql", "20270102050000_report_link_renewal.sql"] },
  // A lesson cancelled, put back or moved reaches its families once; the phone reminder the evening before (2 Jan 2027).
  { name: "lesson notices", file: "lesson-notices.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql", "20261217004500_zalo_homework_notices.sql", "20261214020000_zalo_parent_reminders_and_broadcasts.sql", "20261231171000_zalo_one_class_first.sql", "20270101020000_zalo_one_tap_connect.sql", "20270102050000_report_link_renewal.sql", "20270102061000_lesson_change_alerts.sql", "20270102062000_lesson_reminder.sql"] },
  // Lesson packs: what a lesson needs on paper and in the teacher's hand, the laptop's print
  // claim and record, the 20:00 message to a teacher's Zalo (owner, 10 Dec 2026).
  { name: "lesson packs", file: "lesson-packs.test.mjs", migrations: ["20261209200000_zalo_lesson_reports.sql", "20261209230000_parent_push_alerts.sql", "20261210170000_parent_link_signup.sql", "20261210180000_zalo_bot_reports.sql", "20261210190000_zalo_bot_link.sql", "20261210200000_lesson_packs.sql", "20261222143000_lesson_pack_unsubmitted_homework.sql"] },
  { name: "lesson pack zalo pdf", file: "lesson-pack-pdf.test.mjs", migrations: [] },
  // Calendar sync (owner, 11 Dec 2026): secret links Google, Apple and Outlook calendars read; what each link shows
  // and to whom; the site's /cal/<token> function.
  { name: "calendar feeds", file: "calendar-feeds.test.mjs", migrations: ["20261212030000_calendar_feeds.sql", "20270102060000_closed_days.sql", "20270102063000_report_calendar_link.sql"] },
  { name: "calendar link", file: "calendar-link.test.mjs", migrations: [] },
  // Review quiz sized to each class (owner, 10 Dec 2026, "too easy"): the level from the class's book and ages, the
  // step from the last quizzes, the checks that drop guessable items, the warm up to stretch order.
  { name: "lesson quiz level", file: "lesson-quiz-level.test.mjs", migrations: [] },
  // Research review, Phase 1 (owner, 11 Dec 2026): quiz levels 0 and 1 (Stars, Stars 2, Mars) listen, point, match and
  // trace, with nothing written from memory: the checks on the draft, the photos, the child's screen, the paper sheet.
  { name: "review quiz for children who cannot read yet", file: "quiz-floor.test.mjs", migrations: [] },
  // The teacher's "too easy / about right / too hard" on the quiz a lesson started with (owner, 10 Dec 2026).
  { name: "quiz level feel", file: "quiz-level-feel.test.mjs", migrations: ["20261210230000_quiz_level.sql"] },
  // The database server's memory, kept every half hour for the Fix it line (owner, 10 Dec 2026).
  { name: "ops db memory samples", file: "ops-db-memory-samples.test.mjs", migrations: ["20261210140000_ops_db_memory_samples.sql"] },
  // Admin > Fix it, the database check: which migration files are not in the database (8 Dec 2026).
  { name: "ops schema check", file: "ops-schema-check.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261124150000_recorder_byte_floor_16khz.sql", "20261125090000_recorder_import_recording.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261127090000_recorder_audio_in_r2.sql", "20261127110000_lesson_monitor_report_voice_part.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128120000_recorder_lark_tracks.sql", "20261128180000_lesson_monitor_report_mics_part.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261130160000_lark_mics_for_late_stopped_recordings.sql", "20261130190000_lesson_monitor_hold_and_start_now.sql", "20261205170000_lark_raw_uploads.sql", "20261208140000_ops_fix_it_lessons.sql", "20261208150000_ops_fix_it_uploads.sql", "20261208160000_ops_server_checkin.sql", "20261208180000_ops_schema_check.sql"] },
  // The left-out Lark files on the lesson report page, in words, and which buttons each gets (30 Nov 2026).
  { name: "lark left out files", file: "lark-left-out-files.test.mjs", migrations: [] },
  // Voice roll call (30 Nov 2026, docs/VOICE_ROLL_CALL.md): the screen's marks, published figures, roster and print
  // status; and the screens' one rule for a print's state, the cards and the refusal words.
  { name: "voice roll call", file: "voice-roll-call.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261126090000_voice_admin_overview.sql", "20261128090000_lesson_mic_seats.sql", "20261128190000_voice_stats_health.sql", "20261130210000_voice_roll_call.sql"] },
  { name: "voice roll call screens", file: "voice-roll-call-lib.test.mjs", migrations: [] },
  // Daily voice reading (1 Dec 2026): script marks, group kind and answer source, reading trust (2 teacher
  // confirmations, then readings teach by themselves), untrain tombstones, the auto-name RPC, reading_today. The merge
  // file comes last on purpose (its table lists are checked against the new trust table).
  { name: "voice daily reading", file: "voice-daily-reading.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261126090000_voice_admin_overview.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128090000_lesson_mic_seats.sql", "20261128190000_voice_stats_health.sql", "20261130210000_voice_roll_call.sql", "20261201170000_voice_daily_reading.sql", "20261121120000_admin_merge_students.sql"] },
  // Voice groups save with one journey rebuild, and a failed save keeps the audio (fix thread, 8 Dec 2026).
  { name: "voice groups save one refresh", file: "voice-groups-save-one-refresh.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261126090000_voice_admin_overview.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128090000_lesson_mic_seats.sql", "20261128190000_voice_stats_health.sql", "20261130210000_voice_roll_call.sql", "20261201170000_voice_daily_reading.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261205140000_speaking_journey.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql", "20261208100000_voice_groups_save_one_refresh.sql"] },
  { name: "roll call teaches by itself", file: "roll-call-teaches-by-itself.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261126090000_voice_admin_overview.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128090000_lesson_mic_seats.sql", "20261128190000_voice_stats_health.sql", "20261130210000_voice_roll_call.sql", "20261201170000_voice_daily_reading.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261205140000_speaking_journey.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql", "20261208100000_voice_groups_save_one_refresh.sql", "20261210140000_roll_call_teaches_by_itself.sql"] },
  // Naming by mic first goes live: the database names a child the lesson server's mic-first rule named (23 Dec 2026).
  { name: "mic first names children", file: "mic-first-names-children.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261124140000_recorder_delete_after_transcribed.sql", "20261125120000_recorder_audio_grace_3h.sql", "20261126090000_voice_admin_overview.sql", "20261127140000_recorder_audio_kept_for_voice_groups.sql", "20261128090000_lesson_mic_seats.sql", "20261128190000_voice_stats_health.sql", "20261130210000_voice_roll_call.sql", "20261201170000_voice_daily_reading.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261205140000_speaking_journey.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql", "20261208100000_voice_groups_save_one_refresh.sql", "20261210140000_roll_call_teaches_by_itself.sql", "20261223110000_mic_first_names_children.sql", "20261231170000_mic_first_back_to_testing.sql"] },
  // The daily reading scripts (src/content/voiceScripts): 30 a band, sizes, sounds, the rotation, which band a class reads.
  { name: "voice scripts", file: "voice-scripts.test.mjs", migrations: [] },
  // Lesson highlights (1 Dec 2026, docs/LESSON_HIGHLIGHTS_BUILD.md WP0): stars, runs, cards, the staff's decision, the bell,
  // the lesson monitor's live queue and may-continue (no monitor run opened).
  // The teacher's review page (WP2): tag sentences, card order, run wording, the TV window, polling, the one-tap plan.
  { name: "lesson highlights view", file: "lesson-highlights-view.test.mjs", migrations: [] },
  // The judge (WP4): the real lesson-highlights-judge bundled with Claude stubbed, against the real migrations: verbatim quotes, spans, opt-outs, one card per child, the gate, reruns, the register.
  { name: "lesson highlights judge", file: "lesson-highlights-judge.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121150000_curriculum_lessons.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261205140000_speaking_journey.sql", "20261128090000_lesson_mic_seats.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql", "20261217033000_prevent_teacher_speech_student_attribution.sql"] },
  { name: "prevent teacher attribution", file: "prevent-teacher-attribution.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261121140000_lesson_speaker_marks.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql", "20261124120000_lesson_monitor_voiceprints.sql", "20261205140000_speaking_journey.sql", "20261128090000_lesson_mic_seats.sql", "20261207090000_learning_journey_seats_and_evidence.sql", "20261207120000_learning_journey_highlights_every_child.sql", "20261207150000_learning_journey_sentences.sql", "20261217033000_prevent_teacher_speech_student_attribution.sql"] },
  { name: "lesson highlights db", file: "lesson-highlights-db.test.mjs", migrations: ["20260717090000_audio_transcript_pipeline.sql", "20261111110000_ta_standing_assignments_and_homework_upload.sql", "20261112100000_class_recorder.sql", "20261117090000_lesson_monitor_pilot.sql", "20261120090000_lesson_monitor_cover_earlier.sql", "20261121130000_lesson_reports.sql", "20261129090000_class_highlights.sql", "20261130140000_transcribe_stopped_late_recordings.sql", "20261201180000_lesson_highlights.sql"] },
  {
    name: "assistant absence",
    file: "assistant-absence.test.mjs",
    migrations: ["20261022090000_assistant_absence_on_a_session.sql"],
  },
  {
    name: "recurring expenditures",
    file: "recurring-expenditures.test.mjs",
    migrations: ["20261021095000_recurring_expenditures_in_production.sql"],
  },
  {
    name: "class overhead",
    file: "class-overhead.test.mjs",
    migrations: [
      "20261021092000_expenditure_source_key.sql",
      "20261021093000_payroll_month_locking.sql",
      "20261021095000_recurring_expenditures_in_production.sql",
      "20261021096000_fix_payroll_lines_upsert_target.sql",
      "20261021097000_class_overhead_allocation.sql",
      "20261021098000_targeted_expenditure_allocation.sql",
      "20261021099000_class_overhead_breakdown.sql",
      "20261022091000_protect_closed_payroll_expenditures.sql",
    ],
  },
  // Speaking games (owner, 10 Dec 2026): the bank of things to say from every deck, the hearing rule, each child's
  // ladder; and the database record (skill, boxes, coins, streak, capped class points), compared with ladder.ts.
  { name: "speaking games", file: "speak-games.test.mjs", migrations: [] },
  { name: "speaking games db", file: "speak-games-db.test.mjs", migrations: ["20261211100000_speak_games.sql"] },
  { name: "speaking games play", file: "speak-games-play.test.mjs", migrations: [] },
  // The youngest classes (owner, 11 Dec 2026): common first words with real photos, for classes with no decks.
  { name: "speaking games first words", file: "speak-first-words.test.mjs", migrations: [] },
  // Grammar Coach (owner, 11 Dec 2026): a grammar teacher as a game, one rule at a time from the class's own
  // grammar slides and worksheets; and the one thing the database learns, the game's name.
  { name: "speaking games grammar coach", file: "speak-coach.test.mjs", migrations: [] },
  { name: "speaking games grammar coach db", file: "speak-coach-db.test.mjs", migrations: ["20261211100000_speak_games.sql", "20261211120000_speak_grammar_coach.sql"] },
  { name: "speaking games feel", file: "speak-games-feel.test.mjs", migrations: [] },
  { name: "teach pip", file: "teach-pip.test.mjs", migrations: [] },
  { name: "teach pip db", file: "teach-pip-db.test.mjs", migrations: ["20261211100000_speak_games.sql", "20261211110000_teach_pip.sql"] },
  // The games arcade (owner, 11 Dec 2026): the teacher's question sets read from a spreadsheet, one question card
  // and one price for an answer in every mode, Crew Run's rules; and the database side: sets, assigning by staff of
  // the class only, and a home game refused until the teacher has set it.
  { name: "games arcade", file: "arcade.test.mjs", migrations: [] },
  // Phase 1 of the research review (11 Dec 2026): missed questions come back next game and right ones a week later,
  // each child's record for the teacher only, every retry with a hint, and ages 4-6 never type or build.
  { name: "games arcade learning rules", file: "arcade-record.test.mjs", migrations: [] },
  // Bug audit, 2 Jan 2027: questions from earlier games are asked in the first half of the next, in every game.
  { name: "games arcade returning questions", file: "arcade-returning.test.mjs", migrations: [] },
  { name: "games screens", file: "games-screens.test.mjs", migrations: [] },
  { name: "games arcade db", file: "arcade-db.test.mjs", migrations: ["20261211100000_speak_games.sql", "20261211120000_speak_grammar_coach.sql", "20261211130000_arcade_games.sql", "20270102073000_speak_games_count_once.sql"] },
  // Lane Dash, the three-lane runner in the arcade: the answer pays, the dash stays small beside it, speed scores
  // nothing, no blocks under ten, the crew behind earns double.
  { name: "games arcade lane dash", file: "arcade-dash.test.mjs", migrations: [] },
  // Boom Shot, the launcher in the arcade: the real forts stood and shot with the real physics, whole games; the
  // answer pays and the bells stay small beside it, a missed shot takes nothing, under ten the fort is kind.
  { name: "games arcade boom shot", file: "arcade-boom.test.mjs", migrations: [] },
  // The monster modes of the arcade (Loudling Keep, Roar Ring): their rules as pure code, whole games many times
  // over, the roster against the model files in public/arcade/monsters, and the class album.
  { name: "games arcade monsters", file: "arcade-monsters.test.mjs", migrations: [] },
  // The Midnight Guest, the arcade's mystery game (owner, 11 Dec 2026): every guest unique and every clue halving the
  // room, every clue sentence, a guest's trap answers, the rules of the case, and 240 whole simulated games.
  { name: "games arcade mystery", file: "arcade-mystery.test.mjs", migrations: [] },
  // Spell Vault, the word grid (owner, 11 Dec 2026): rows follow the word, only real words spelled right use a row,
  // letters lit fairly with repeated letters, gems for letters and words, whole games with the real word list.
  { name: "games arcade spell vault", file: "arcade-vault.test.mjs", migrations: [] },
  // Case Files, the arcade's investigation game (owner, 11 Dec 2026): every case proved fair by its checker (one
  // culprit, every innocent cleared, nothing to guess), the report out of 40, and 960 whole simulated games.
  { name: "games arcade case files", file: "arcade-casefiles.test.mjs", migrations: [] },
  // Home Missions (owner, 11 Dec 2026): an arcade game on the teacher's question set, played by one child at home.
  // The rules with nobody to judge (only what the game can check, the microphone never marks wrong), and the
  // database side: questions handed out only while the teacher's assignment is open, games kept by function only.
  { name: "games arcade missions", file: "arcade-missions.test.mjs", migrations: [] },
  { name: "games arcade missions db", file: "arcade-missions-db.test.mjs", migrations: ["20261211100000_speak_games.sql", "20261211120000_speak_grammar_coach.sql", "20261211130000_arcade_games.sql", "20261211140000_arcade_missions.sql"] },
  { name: "games avatars & privacy db", file: "arcade-avatars-privacy-db.test.mjs", migrations: ["20261221113000_student_game_avatars_and_privacy.sql"] },
  // Ready-made book sets for Oxford Discover 1-4 and Reach Higher 3 (80 units).
  { name: "games arcade ready sets", file: "arcade-ready.test.mjs", migrations: [] },
  // Each child's part of the lesson report from the child's own lines (owner, 11 Dec 2026: "it must contain real
  // details from the class"): whose line is whose, what may be quoted, every quote copied by the app, every sentence
  // the model writes held to a real line or dropped, the fixed rules when there is no model. Then the real
  // lesson-report-draft function, bundled, with the model and the database stood in for: the second read beside the
  // draft's own call, a class too big for one call, each way the read can fail, and "Write the children's parts again".
  { name: "child highlights", file: "child-highlights.test.mjs", migrations: [] },
  { name: "child highlights function", file: "child-highlights-fn.test.mjs", migrations: [] },
  // What a family reads about their own child: never the teacher's talk, points or "took part" (owner, 1 Jan 2027).
  { name: "child part", file: "child-part.test.mjs", migrations: [] },
  { name: "lesson child taps", file: "lesson-child-taps.test.mjs", migrations: ["20270103000000_lesson_child_taps.sql"] },
  {
    name: "zalo teacher alerts",
    file: "zalo-teacher-alerts.test.mjs",
    migrations: [
      "20261209200000_zalo_lesson_reports.sql",
      "20261209230000_parent_push_alerts.sql",
      "20261210170000_parent_link_signup.sql",
      "20261210180000_zalo_bot_reports.sql",
      "20261210200000_lesson_packs.sql",
      "20261222143000_lesson_pack_unsubmitted_homework.sql",
      "20261214150000_zalo_teacher_upload_report_alerts.sql",
    ],
  },
  {
    name: "lesson report daily limit",
    file: "lesson-report-claim-limit.test.mjs",
    migrations: [
      "20261121130000_lesson_reports.sql",
      "20261215080000_lesson_report_claim_daily_limit.sql",
      "20261215090000_cap_auto_lesson_report_builds.sql",
    ],
  },
  {
    name: "parent link leaderboard",
    file: "parent-link-leaderboard.test.mjs",
    migrations: [
      "20261117120000_leaderboard_engine.sql",
      "20261117130000_leaderboard_review_fixes.sql",
      "20261117140000_leaderboard_recheck_fixes.sql",
      "20261221043000_parent_link_leaderboard.sql",
    ],
  },
  {
    name: "gdrive backup admin ui",
    file: "gdrive-backup-admin-ui.test.mjs",
    migrations: [
      "20260717090000_audio_transcript_pipeline.sql",
      "20261111110000_ta_standing_assignments_and_homework_upload.sql",
      "20261112100000_class_recorder.sql",
      "20261117090000_lesson_monitor_pilot.sql",
      "20261120090000_lesson_monitor_cover_earlier.sql",
      "20261124120000_lesson_monitor_voiceprints.sql",
      "20261124140000_recorder_delete_after_transcribed.sql",
      "20261124150000_recorder_byte_floor_16khz.sql",
      "20261125090000_recorder_import_recording.sql",
      "20261125120000_recorder_audio_grace_3h.sql",
      "20261127090000_recorder_audio_in_r2.sql",
      "20261127110000_lesson_monitor_report_voice_part.sql",
      "20261127140000_recorder_audio_kept_for_voice_groups.sql",
      "20261128120000_recorder_lark_tracks.sql",
      "20261128180000_lesson_monitor_report_mics_part.sql",
      "20261130140000_transcribe_stopped_late_recordings.sql",
      "20261130160000_lark_mics_for_late_stopped_recordings.sql",
      "20261130190000_lesson_monitor_hold_and_start_now.sql",
      "20261205170000_lark_raw_uploads.sql",
      "20261208140000_ops_fix_it_lessons.sql",
      "20261208150000_ops_fix_it_uploads.sql",
      "20261208160000_ops_server_checkin.sql",
      "20261208180000_ops_schema_check.sql",
      "20261208210000_ops_server_address.sql",
      "20261208220000_ops_server_update.sql",
      "20261208235000_ops_backups.sql",
      "20261210010000_ops_control_center.sql",
      "20261210130000_db_backup_on_server.sql",
      "20261211193000_backup_restore_and_files.sql",
      "20261212040000_backup_test_button.sql",
      "20261212042000_ops_backups_gdrive.sql",
      "20261221044000_gdrive_backup_admin_ui.sql",
    ],
  },
  {
    name: "parent report flow state",
    file: "parent-report-flow-state.test.mjs",
    migrations: [
      "20261209200000_zalo_lesson_reports.sql",
      "20261209230000_parent_push_alerts.sql",
      "20261210170000_parent_link_signup.sql",
      "20261210180000_zalo_bot_reports.sql",
      "20261221050000_parent_report_flow_state.sql",
    ],
  },
  {
    name: "llm api control center",
    file: "llm-control.test.mjs",
    migrations: ["20261221163000_llm_api_control_center.sql"],
  },
  {
    name: "school wifi switch",
    file: "school-wifi.test.mjs",
    migrations: ["20261226163000_school_wifi_control.sql"],
  },
  { name: "reception holidays", file: "reception-holidays.test.mjs", migrations: [] },
  {
    name: "ta 48h lesson expiry window",
    file: "ta-lesson-expiry-window.test.mjs",
    migrations: [
      "20260508015301_630eb15d-0216-4476-aeb5-74a8bf333452.sql",
      "20260508120000_add_resource_hub.sql",
      "20260508130000_fix_resource_rls_for_families.sql",
      "20260711235255_c842cc29-545f-4682-a18b-3d560b26b26e.sql",
      "20260711235319_d0254ddd-b9a9-439c-b8ec-92bde0831da5.sql",
      "20260721090000_lesson_context_resources_aliases.sql",
      "20261111110000_ta_standing_assignments_and_homework_upload.sql",
      "20261113140000_creator_rows_need_class_staff.sql",
      "20261116094000_teacher_storage_by_class.sql",
      "20261122092000_class_deck_state.sql",
      "20261209200000_zalo_lesson_reports.sql",
      "20261209230000_parent_push_alerts.sql",
      "20261210170000_parent_link_signup.sql",
      "20261210180000_zalo_bot_reports.sql",
      "20261210200000_lesson_packs.sql",
      "20261222143000_lesson_pack_unsubmitted_homework.sql",
      "20261226180000_ta_lesson_expiry_window.sql",
      "20261231110500_close_resource_files_expired_ta.sql",
    ],
  },
  {
    name: "moved lesson preserved across rebuilds",
    file: "moved-lesson-rebuild.test.mjs",
    migrations: [
      "20261009130000_audit_every_admin_action.sql",
      "20261027090000_cancelled_lesson_attendance_guard.sql",
      "20261112090000_session_held_evidence.sql",
      "20261112091000_session_cancel_guard.sql",
      "20261231110000_preserve_moved_lessons.sql",
      "20261212030000_calendar_feeds.sql",
      "20270102060000_closed_days.sql",
    ],
  },
  {
    name: "step 8 uploads and rescued audio",
    file: "step8-uploads-and-rescued-audio.test.mjs",
    migrations: [
      "20260717090000_audio_transcript_pipeline.sql",
      "20261111110000_ta_standing_assignments_and_homework_upload.sql",
      "20261112100000_class_recorder.sql",
      "20261117090000_lesson_monitor_pilot.sql",
      "20261120090000_lesson_monitor_cover_earlier.sql",
      "20261124120000_lesson_monitor_voiceprints.sql",
      "20261124140000_recorder_delete_after_transcribed.sql",
      "20261124150000_recorder_byte_floor_16khz.sql",
      "20261125090000_recorder_import_recording.sql",
      "20261125120000_recorder_audio_grace_3h.sql",
      "20261127090000_recorder_audio_in_r2.sql",
      "20261127110000_lesson_monitor_report_voice_part.sql",
      "20261127140000_recorder_audio_kept_for_voice_groups.sql",
      "20261128120000_recorder_lark_tracks.sql",
      "20261128180000_lesson_monitor_report_mics_part.sql",
      "20261130140000_transcribe_stopped_late_recordings.sql",
      "20261130160000_lark_mics_for_late_stopped_recordings.sql",
      "20261130190000_lesson_monitor_hold_and_start_now.sql",
      "20261205170000_lark_raw_uploads.sql",
      "20261208150000_ops_fix_it_uploads.sql",
      "20261209010000_lark_mics_up_to_8.sql",
      "20261210090000_report_waits_for_lark_mics.sql",
      "20261210210000_lark_mic_waits_until_it_may_be_added.sql",
      "20261211010000_lark_mic_waits_for_the_recording.sql",
      "20261211150000_recorder_audio_hold.sql",
      "20261231111000_lark_upload_tries_and_rescued_audio.sql",
    ],
  },
  {
    name: "step 9 class clips",
    file: "step9-class-clips.test.mjs",
    migrations: [
      "20261207210000_quota_trim.sql",
      "20261231111500_repair_class_clips.sql",
    ],
  },
  {
    name: "step 10 register points and approval",
    file: "step10-register-points-and-approval.test.mjs",
    migrations: [
      "20261214150000_zalo_teacher_upload_report_alerts.sql",
      "20261231112000_fix_register_points_and_approval.sql",
    ],
  },
  {
    name: "register reminder hours",
    file: "register-reminder-hours.test.mjs",
    migrations: [
      "20261214150000_zalo_teacher_upload_report_alerts.sql",
      "20261231112000_fix_register_points_and_approval.sql",
      "20270102010000_register_reminder_hours.sql",
    ],
  },
  {
    name: "approval live attendance",
    file: "approval-live-attendance.test.mjs",
    migrations: [
      "20260717090000_audio_transcript_pipeline.sql",
      "20261111110000_ta_standing_assignments_and_homework_upload.sql",
      "20261112100000_class_recorder.sql",
      "20261117090000_lesson_monitor_pilot.sql",
      "20261120090000_lesson_monitor_cover_earlier.sql",
      "20261121130000_lesson_reports.sql",
      "20261121131000_lesson_report_family.sql",
      "20261121132000_lesson_report_quiz.sql",
      "20261125110000_approve_report_refreshes_quiz_text.sql",
      "20261202130000_lesson_report_approval_guard.sql",
      "20261202160000_lesson_report_approval_closes_the_old_door.sql",
      "20261209200000_zalo_lesson_reports.sql",
      "20261209230000_parent_push_alerts.sql",
      "20261210170000_parent_link_signup.sql",
      "20261210180000_zalo_bot_reports.sql",
      "20261231112000_fix_register_points_and_approval.sql",
      "20270102020000_approval_live_attendance.sql",
    ],
  },
  {
    name: "step 12 hide photo leaderboards",
    file: "step12-hide-photo-leaderboards.test.mjs",
    migrations: [
      "20261117120000_leaderboard_engine.sql",
      "20261117130000_leaderboard_review_fixes.sql",
      "20261117140000_leaderboard_recheck_fixes.sql",
      "20261221043000_parent_link_leaderboard.sql",
      "20261221113000_student_game_avatars_and_privacy.sql",
      "20261231113000_leaderboard_hide_photo_privacy.sql",
    ],
  },
];

const run = (suite) =>
  new Promise((done) => {
    const child = spawn(
      process.execPath,
      [join(here, suite.file), ...suite.migrations.map(m)],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => done({ ...suite, code, out }));
  });

let failed = 0;
let total = 0;

// The recorder's suite walks through whole lessons and takes 6 to 12 minutes, a third of the run. It goes next to the
// others, and the rest still go one after another (2 Jan 2027: a slow machine passed the check's 30 minutes).
const ALONGSIDE = new Set(["recorder engine"]);
const chosen = SUITES.filter((s) => !process.env.ONLY || process.env.ONLY.split(",").includes(s.name));
const early = chosen.filter((s) => ALONGSIDE.has(s.name)).map((s) => run(s));

const results = async function* () {
  for (const suite of chosen) if (!ALONGSIDE.has(suite.name)) yield await run(suite);
  for (const r of early) yield await r;
};

for await (const r of results()) {
  const suite = r;
  const summary = r.out.trim().split("\n").pop() ?? "";
  const counted = /^(\d+) passed, (\d+) failed$/.exec(summary);
  if (counted) total += Number(counted[1]);
  if (r.code === 0) {
    console.log(`  ok    ${suite.name.padEnd(24)} ${summary}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${suite.name.padEnd(24)} ${summary}`);
    // Only the failures, so a green run stays one screen.
    for (const line of r.out.split("\n")) {
      if (line.includes("FAIL") || /^\s*(error|Error)/.test(line)) console.log(`        ${line.trim()}`);
    }
  }
}

console.log(`\n${total} assertions across ${SUITES.length} suites, ${failed} suite(s) failed`);
process.exit(failed ? 1 : 0);
