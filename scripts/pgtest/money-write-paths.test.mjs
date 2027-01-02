// D5: every write path to the money tables, pinned (docs/evidence/D5-audit.md,
// section "Write paths"). A static scan of src/ and supabase/functions/.
//
// What this suite holds:
//   1. THE INVENTORY. Every `.from("<money table>").insert|update|upsert|delete`
//      in the app and the edge functions is in the pinned list below, by file,
//      table and operation. A NEW writer fails here until someone has read it,
//      decided which guard it goes through and added it to the list and to the
//      audit's table; a writer that is GONE fails too, so the list stays true.
//      Writes through a table name held in a variable are pinned the same way.
//   2. Every RPC the app and the functions call is in a pinned list: a new RPC
//      is a new way to change data and is read before it is added.
//   3. Money never written from the browser: no file under src/ writes
//      payments, payment_allocations, ledger_entries, ledger_accounts,
//      payroll_lines, payroll_periods, payroll_summaries, settlements or
//      monthly_finance_snapshots.
//   4. recorded_payment: outside the compare-and-set helper (both copies) and
//      the one insert of a brand-new bill in smart-family-payment, no write
//      payload in TypeScript names recorded_payment; in SQL only the AI
//      action (row-locked) and the past-credit script (compare-and-set) set it.
//   5. invoices.status: every TypeScript file that writes the invoices table
//      with a status takes the label from the one rule (invoice-status /
//      invoiceStatus) - except InvoiceStatusManager's hand-set, pinned as
//      gap G-5.
//   6. No NEW browser pricing: outside src/lib, the pricing functions
//      (sessionPayVnd, totalPayVnd, varianceCostVnd, rateOnDate,
//      datedPayrollTotal, splitPayrollByClass, apportion) are imported only by
//      the files pinned as gap G-8 (being moved to the functions by the
//      browser-pricing task). Removing a file from that list is the fix.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
let pass = 0, fail = 0;
const ok = (name, value, extra) => {
  console.log(`  ${value ? 'PASS' : 'FAIL'} ${name}${!value && extra !== undefined ? `  -- ${JSON.stringify(extra).slice(0, 1500)}` : ''}`);
  value ? pass++ : fail++;
};

const MONEY_TABLES = ['invoices', 'payments', 'payment_allocations', 'ledger_entries', 'ledger_accounts', 'payroll_lines',
  'payroll_periods', 'payroll_summaries', 'payroll_adjustments', 'attendance', 'sessions', 'enrollments', 'expenditures',
  'settlements', 'monthly_finance_snapshots', 'class_fee_history', 'classes', 'discount_assignments', 'discount_definitions',
  'sibling_discount_state', 'session_participants', 'staff_pay_rates', 'referral_bonuses', 'families', 'students',
  'payment_deletions', 'payment_modifications'];

const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p); continue; }
    if (/\.(ts|tsx)$/.test(n) && !n.endsWith('.d.ts') && !p.endsWith(join('supabase', 'types.ts'))) files.push(p);
  }
};
walk(join(repo, 'src'));
walk(join(repo, 'supabase', 'functions'));
const rel = (p) => relative(repo, p).replace(/\\/g, '/');
const src = new Map(files.map((f) => [rel(f), readFileSync(f, 'utf8').replace(/\r\n/g, '\n')]));

// --------------------------------------------------------------- scanning
const writes = [];      // { file, table, op, at }
const dynamic = [];     // { file, op } writes through a variable table name
for (const [file, text] of src) {
  const re = /\.from\(\s*(["'`])([a-z_]+)\1\s*\)/g; let m;
  while ((m = re.exec(text))) {
    const table = m[2];
    if (!MONEY_TABLES.includes(table)) continue;
    const tail = text.slice(m.index + m[0].length, m.index + m[0].length + 300);
    const w = /^\s*(?:\/\/[^\n]*\n\s*)*\.(insert|update|upsert|delete)\s*\(/.exec(tail);
    if (w) writes.push({ file, table, op: w[1], at: m.index + m[0].length + w.index });
  }
  const dyn = /\.from\(\s*([A-Za-z_$][\w$.]*)\s*(?:as\s+any\s*)?\)\s*\.(insert|update|upsert|delete)\s*\(/g;
  while ((m = dyn.exec(text))) dynamic.push({ file, op: m[2], name: m[1] });
}
const key = (w) => `${w.file} ${w.table} ${w.op}`;
const inventory = {};
for (const w of writes) inventory[key(w)] = (inventory[key(w)] ?? 0) + 1;

// ------------------------------------------------------- 1. the inventory
// file table op: how many call sites. The audit's "Write paths" table says,
// for each, which guard it goes through.
const PINNED = {
  'src/components/admin/AddSessionModal.tsx session_participants insert': 1,
  'src/components/admin/ClassForm.tsx classes insert': 1,
  'src/components/admin/EditSessionModal.tsx session_participants delete': 1,
  'src/components/admin/EditSessionModal.tsx session_participants upsert': 1,
  'src/components/admin/ExpendituresManager.tsx expenditures delete': 1,
  'src/components/admin/ExpendituresManager.tsx expenditures insert': 1,
  'src/components/admin/ExpendituresManager.tsx expenditures update': 1,
  'src/components/admin/InvoiceStatusManager.tsx invoices update': 1,
  'src/components/admin/PaymentIntegrityRepair.tsx invoices update': 1,
  'src/components/admin/RecurringExpendituresManager.tsx expenditures upsert': 1,
  'src/components/admin/TeacherScheduleTransfer.tsx sessions update': 2,
  'src/components/admin/class/AttendanceDrawer.tsx session_participants update': 1,
  'src/components/admin/class/AttendanceDrawer.tsx sessions update': 1,
  'src/components/admin/class/ClassAdminActions.tsx classes delete': 1,
  'src/components/admin/class/ClassAdminActions.tsx classes update': 3,
  'src/components/admin/class/ClassSettings.tsx classes update': 1,
  'src/components/admin/class/RecurringSessionsManager.tsx classes update': 1,
  'src/components/admin/class/SessionDetailDrawer.tsx sessions update': 1,
  'src/components/admin/ta/TAClassAssignment.tsx session_participants delete': 1,
  'src/components/admin/ta/TAClassAssignment.tsx session_participants upsert': 2,
  'src/components/admin/tabs/PayrollTab.tsx expenditures upsert': 1,
  'src/components/leaderboard/useClassBoardStyle.ts classes update': 1,
  'src/components/student/BillFreezePanel.tsx invoices update': 1,
  'src/components/teacher/AttendanceMarking.tsx sessions update': 1,
  'src/components/teacher/ClassEconomySettings.tsx classes update': 1,
  'src/lib/recordedPaymentWrite.ts invoices insert': 1,
  'src/lib/recordedPaymentWrite.ts invoices update': 2,
  'supabase/functions/_lib/recorded-payment-write.ts invoices insert': 1,
  'supabase/functions/_lib/recorded-payment-write.ts invoices update': 2,
  'supabase/functions/auto-mark-attendance/index.ts attendance insert': 1,
  'supabase/functions/calculate-payroll/index.ts payroll_summaries upsert': 1,
  // 3 since 23 Nov 2026: a held bill (lessons with no mark) writes only its flags, labels and balances, never base / discount / total.
  'supabase/functions/calculate-tuition/index.ts invoices upsert': 3,
  'supabase/functions/close-payroll-month/index.ts payroll_periods update': 1,
  // One call site since 23 Nov 2026: every state the function saves goes through saveState.
  'supabase/functions/compute-sibling-discounts/index.ts sibling_discount_state upsert': 1,
  // 24 Nov 2026 (owner): the month's decision moved to the child the family paid for, when every
  // payment fits it to the dong (swapByPayments). Conditional on the decision that was judged.
  'supabase/functions/compute-sibling-discounts/index.ts sibling_discount_state update': 1,
  'supabase/functions/confirm-tuition/index.ts invoices update': 2,
  'supabase/functions/delete-payment/index.ts ledger_entries insert': 1,
  'supabase/functions/delete-payment/index.ts payment_deletions insert': 1,
  'supabase/functions/delete-payment/index.ts payments delete': 1,
  'supabase/functions/manage-demo-student/index.ts classes insert': 1,
  'supabase/functions/manage-demo-student/index.ts enrollments delete': 1,
  'supabase/functions/manage-demo-student/index.ts enrollments insert': 1,
  'supabase/functions/manage-session/index.ts sessions insert': 1,
  'supabase/functions/manage-session/index.ts sessions update': 3,
  'supabase/functions/mark-attendance/index.ts attendance upsert': 1,
  'supabase/functions/mark-attendance/index.ts sessions update': 1,
  'supabase/functions/schedule-sessions/index.ts sessions delete': 1,
  'supabase/functions/schedule-sessions/index.ts sessions insert': 1,
  'supabase/functions/schedule-sessions/index.ts sessions update': 3,
  'supabase/functions/watch-sibling-threshold/index.ts sibling_discount_state upsert': 1,
  // create-family and update-enrollment-rate no longer write enrolments: since 23 Nov 2026 they go
  // through money_change_checked as the caller (D4 3B, gap G-13 closed; d4-functions-inputs.test.mjs).
  // Gone since the audit: family-payment / smart-family-payment write through record_family_payment
  // (20261121130000), modify-payment is a 410 stub, close-payroll-month closes through
  // close_payroll_month_apply (20261117153000).
  // families / students (family link and sibling fields: D4 G-19, step 3B, NOT live), discount definitions, adjustments
  'src/components/admin/discount/AssignDiscountModal.tsx discount_definitions insert': 1,
  // The assistant's "amount off one month" card (5 Dec 2026): the same two steps as AssignDiscountModal's custom
  // discount: the definition (prices nothing until assigned), then the checked discount_assignment:assign.
  'src/components/chat/CheckedChangesCard.tsx discount_definitions insert': 1,
  'src/components/admin/FamilyLinkDialog.tsx families update': 1,
  'src/components/admin/payroll/PayrollMonthLock.tsx payroll_adjustments insert': 1,
  'src/components/admin/StudentEditDrawer.tsx families insert': 1,
  'src/components/admin/StudentEditDrawer.tsx students update': 1,
  'src/components/admin/StudentForm.tsx students insert': 1,
  // reception_video_opt_out only (Admin > Reception > Class highlights); no money column.
  'src/components/admin/reception/HighlightsReview.tsx students update': 1,
  'src/components/shared/EconomyActions.tsx students update': 1,
  'src/components/student/StudentProfileEdit.tsx students update': 2,
  'supabase/functions/create-family/index.ts families insert': 1,
  'supabase/functions/create-family/index.ts students insert': 1,
  // New-student diagnostics (f56d72d55, 26 Dec 2026): read before pinning. staff_link_student, admin only (403
  // otherwise), on a diagnostic the admin holds, creates the child's record when none exists: full_name,
  // date_of_birth, notes, is_active only - no family, fee, discount or enrolment, so it reaches no bill until an
  // admin enrols the child through the checked path. The table's audit trigger records the insert.
  'supabase/functions/cefr-diagnostic/index.ts students insert': 1,
  'supabase/functions/link-student-user/index.ts families insert': 1,
  'supabase/functions/link-student-user/index.ts families update': 1,
  'supabase/functions/link-student-user/index.ts students update': 6,
  'supabase/functions/manage-admin-users/index.ts families update': 1,
  'supabase/functions/manage-demo-student/index.ts students insert': 1,
  'supabase/functions/manage-student-access/index.ts students update': 3,
  // Parents sign up from the report link (10 Dec 2026): read before pinning. The same three writes as
  // manage-student-access above (the child's and unlinked siblings' linked_user_id, has_synthetic_login): no fee,
  // family, discount or enrolment field.
  'supabase/functions/_lib/student-account.ts students update': 3,
  'supabase/functions/student-create-migration-account/index.ts students update': 1,
  'supabase/functions/update-student-avatar/index.ts students update': 1,
};

console.log('\n1. every direct write to a money table is pinned');
{
  const added = Object.keys(inventory).filter((k) => !(k in PINNED)).map((k) => `${k} x${inventory[k]}`);
  const gone = Object.keys(PINNED).filter((k) => !(k in inventory));
  const moved = Object.keys(PINNED).filter((k) => k in inventory && inventory[k] !== PINNED[k]).map((k) => `${k}: pinned ${PINNED[k]}, found ${inventory[k]}`);
  ok(`no new writer (${Object.keys(inventory).length} file/table/op found; read a new one, then pin it here and in D5-audit.md)`, added.length === 0, added);
  ok('no pinned writer has gone (remove it here and from D5-audit.md)', gone.length === 0, gone);
  ok('the number of call sites of each pinned writer is unchanged', moved.length === 0, moved);
  if (process.env.D5_PRINT_INVENTORY) console.log(JSON.stringify(inventory, null, 2));
}
{
  // Writes through a table name held in a variable (a generic helper): none may reach a money table unseen.
  const PINNED_DYNAMIC = {
    'supabase/functions/admin-data-import/index.ts': 'the import writes whitelisted tables; D4 G-20 took sessions, attendance, enrollments, discounts out of the whitelist and drops classes.session_rate_vnd',
  };
  // G-9 (fixed in D5 fix round 1): the unmounted browser CSV importer is deleted.
  ok('G-9: src/components/admin/DataImportExport.tsx is gone and nothing names it', ![...src.keys()].some((f) => /DataImportExport/.test(f) || /DataImportExport/.test(src.get(f))));
  const found = [...new Set(dynamic.map((d) => d.file))];
  const unknown = found.filter((f) => !(f in PINNED_DYNAMIC));
  ok('writes through a variable table name: only the pinned generic writers', unknown.length === 0, dynamic.filter((d) => unknown.includes(d.file)));
  ok('the pinned generic writers still exist (else unpin them)', Object.keys(PINNED_DYNAMIC).every((f) => found.includes(f)), found);
}

// --------------------------------------------------------------- 2. RPCs
console.log('\n2. every RPC called is pinned');
{
  const rpcs = new Map();
  for (const [file, text] of src) {
    const re = /\.rpc\(\s*["'`]([a-z_0-9]+)["'`]/g; let m;
    while ((m = re.exec(text))) (rpcs.get(m[1]) ?? rpcs.set(m[1], new Set()).get(m[1])).add(file);
  }
  // name: does it change money-relevant data?  (the audit says through which guard)
  const PINNED_RPCS = {
    ai_action_preview: 'read', approve_video_feedback: 'points', archive_and_reset_monthly_leaderboard: 'points',
    assert_job_lock: 'lock', audit_clip_enrol: 'no', award_homework_points: 'points', can_view_student_in_class: 'read',
    cancel_session_checked: 'D2 checked path', cancel_sessions_checked_bulk: 'D2 checked path', claim_vocab_for_student: 'no',
    class_overhead_breakdown: 'read', class_overhead_for_month: 'read', class_overhead_pool: 'read', count_vocab_saves_today: 'read',
    closed_days_set: 'no', closed_days_open: 'no',
    get_class_skill_points: 'read', get_class_skill_summary: 'read', get_class_video_wall: 'read', get_student_homeworks: 'read', get_student_homework_list: 'read', get_homework_body: 'read',
    // get_student_weekly_stats left the list on 29 Nov 2026: its only caller, WeeklyProgressCard.tsx, was imported nowhere and was deleted (Aurelia STU-HOME).
    get_video_homework_for_student: 'read', get_video_progress: 'read', has_role: 'read',
    is_teacher_of_class: 'read', log_money_automation_refused: 'D4 event',
    money_change_checked: 'D4 checked path', money_change_preview: 'read', money_changes_checked_bulk: 'D4 checked path',
    post_sibling_retro_credit: 'tuition credit (admin / cron secret only, Q7)', prune_admin_auth_state: 'no',
    record_money_change_event: 'D4 event', record_session_override_event: 'D2 event', recorder_class_missing_consent: 'read',
    recorder_confirm_chunk: 'evidence', recorder_expire_stale: 'evidence', recorder_mark_audio_deleted: 'evidence',
    recorder_register_chunk: 'evidence', recorder_retention_due: 'read', recorder_server_time: 'read',
    // 8 Dec 2026 (laptop first): audio sent after the lesson; the row is imported_at, so never evidence (20261209000000).
    recorder_late_begin: 'no (imported: never evidence)',
    return_video_for_rerecord: 'no', stars_sync_apply_page: 'register (service lane, D4 G-11 rule 7)', stars_sync_effect_failed: 'queue',
    stars_sync_effects_done: 'queue', stars_sync_finish_run: 'queue', stars_sync_readiness: 'read',
    stars_sync_resolve_conflict: 'register (person, D4 G-11)', stars_sync_retry_pending: 'queue', stars_sync_status: 'read',
    stars_sync_try_lock: 'lock', toggle_video_heart: 'no', video_staff_for_class: 'read',
    // Pinned 23 Nov 2026 (read before pinning). Money first:
    record_admin_payment: 'payment: payments row + ledger legs + bill by compare-and-set under FOR UPDATE, one transaction (20261117121000)',
    vocab_pay: 'points: a saved or practised word, limits and row in one step under a lock on the child, service_role only (20270102053000)',
    record_family_payment: 'family payment: bills FOR UPDATE in id order, one transaction, service_role only; a split made from old figures is refused (20261121130000, 20261231180000)',
    replace_finance_snapshots: 'month close: old figures superseded and new ones saved in one transaction, service_role only (20261231180000)',
    close_payroll_month_apply: 'payroll close in one transaction (20261117153000)',
    decide_tuition_reconciliation_item: 'tuition audit decision; moves money only via record_admin_payment (20261121100000)',
    approve_change_request: 'D4 approvals', change_approval_check: 'read', change_approval_status: 'D4 approvals', release_own_request: 'D4 approvals',
    economy_process: 'class economy: points ledger row and cash in one transaction, a handled request refused',
    tuition_bill_gaps: 'read (20261123090000)',
    attendance_proof_for_session: 'read: proof a child was in a lesson, asked as the caller before Absent / Excused is written (20261123100000)',
    attendance_evidence_gaps: 'read (admin; 20261123100000)',
    attendance_apply_evidence: 'register: marks Present where proof exists and no mark does, dry run first; never changes a mark a person made (admin / cron; 20261123100000)',
    // Not money:
    // C11 (R14-LI-AUTH Minor 1): approve_lesson_report unpinned, 4 Dec 2026. The lesson report page was its only caller (a
    // fallback for before the guard was pasted); 20261202160000 took it away from signed-in accounts and the page now calls
    // only approve_lesson_report_if_unchanged (below). Should a caller come back, it fails here as a new RPC to be read.
    approve_cefr_draft: 'no', discard_cefr_draft: 'no', approve_transcript_analysis: 'no',
    withdraw_transcript_approval: 'no', can_view_student: 'read', class_work_gallery: 'read', decide_work_share: 'no',
    request_work_share: 'no', withdraw_work_share: 'no', work_share_file: 'read', get_lesson_reports_for_student: 'read', speaking_journey_for_student: 'read',
    lesson_report_staff_can: 'read', lesson_highlights_child_lines: 'read', lesson_highlights_add_line_draft: 'no', learning_journey_evidence: 'read',
    get_lesson_review_quiz: 'read', submit_lesson_review: 'points', leaderboard_board: 'read', leaderboard_centre: 'read',
    leaderboard_json: 'read', leaderboard_period: 'read', leaderboard_tv_feed: 'read', points_manual_changes: 'read',
    student_points_history: 'read', student_points_summary: 'read', lesson_monitor_delete_report: 'no',
    lesson_monitor_my_classes: 'read', lesson_monitor_my_lessons: 'read', lesson_monitor_report_feedback: 'no', lesson_monitor_name_voice_group: 'no',
    lesson_monitor_voice_overview: 'read (admin only: voice groups, consent and model figures, no money; voice-admin.test.mjs)',
    lesson_monitor_set_class: 'no', lesson_monitor_set_targets: 'no', lesson_report_claim: 'queue', lesson_report_file: 'read',
    lesson_report_finish: 'queue', lesson_report_teacher_can: 'read', lesson_speaker_recording: 'read',
    lesson_speaker_roster: 'read', video_analysis_claim: 'queue', vocab_claim_daily_save: 'quota',
    vocab_release_daily_save: 'quota', vocab_saves_today: 'read',
    // Pinned 30 Nov 2026 (read before pinning; none touches money). The lesson hold (20261130190000):
    lesson_monitor_recording_states: 'read', lesson_monitor_hold: 'no (a hold on a recording)',
    lesson_monitor_start_now: 'no (releases the hold; may replace a lesson monitor report and set its run to failed)',
    // A Lark file the engine left out (20261130200000):
    recorder_lark_left_out_files: 'read', recorder_lark_file_decide: 'no (a teacher decides on a mic file)',
    recorder_lark_file_mark_deleted: 'no (service role: records that a mic file\'s audio was deleted)',
    // Voice roll call (20261130210000): reads of children, consent and voice figures, no money (voice-roll-call.test.mjs)
    lesson_voice_roll_call_roster: 'read', lesson_monitor_voice_print_status: 'read',
    // Daily voice reading (20261201170000): whether the lesson action shows and how many children had their turn; no money.
    lesson_voice_reading_today: 'read',
    // Lesson highlights (20261201180000): staff of the lesson approve or remove highlight cards for the reception TV; no money.
    lesson_highlights_decide: 'no (staff of the lesson approve or remove lesson highlight cards; 20261201180000)',
    // Admin > Fix it (20261208140000, 8 Dec 2026): read before pinning; none touches money. Consent is only ever
    // recorded as 'granted' from that page; a refused lesson goes back in the lesson monitor's queue.
    ops_consent_gaps: 'read (admin only: children without current lesson monitor consent)',
    ops_retry_refused: 'no (admin only: a refused lesson monitor run back to failed / rerun_requested)',
    ops_lark_tidy: 'no (admin only: a complete Lark track\'s leftover upload row to done; answers file paths)',
    ops_lark_resend: 'no (admin only: a Lark upload row back to uploading, its file records to the uploader)',
    ops_lark_retry: 'no (admin only: a failed Lark upload row back to uploaded)',
    ops_fix_note: 'no (admin only: one row in ops_fix_log)',
    ops_lark_hand_to_server: 'no (admin only: an unfinished Lark track to the lesson server\'s account, its row back to uploaded)',
    ops_schema_check: 'read (admin only: which migration files are in the database, from the catalog; 20261208180000)',
    ops_device_checkin: 'write (the classroom laptop app says its version: ops_device_checkins only, teachers and admins; 20261208190000)',
    ops_server_update_request: 'no (admin only: one ask in ops_server_updates for the lesson server to update itself between lessons; 20261208220000)',
    lesson_monitor_record_child_consent: 'no (admin only: a child\'s lesson monitor consent; Fix it sends granted only)',
    // The guarded lesson report approval (20261202130000): approve_lesson_report only if the approval is the one the page read; no money.
    set_lesson_child_taps: 'no (the teacher taps what a child did in the lesson, staff of the lesson only; 20270103000000)',
    approve_lesson_report_if_unchanged: 'no (approves a lesson report only if its approval is unchanged; 20261202130000)',
    // Pinned 5 Dec 2026 (read before pinning: STABLE, a child's own published reports, no money; 20261117152000).
    // Called by the assistant's get_progress_reports for a student or a family (chat/school-tools.ts READ_RPCS).
    get_my_published_reports: 'read',
    // Pinned 7 Dec 2026 (read before pinning: STABLE SECURITY INVOKER, the last chunk end per recording; no money; 20261207210000).
    recording_last_chunk_ends: 'read',
    // Bank transfers in and bills paid short, on Admin > Fix it (20261208230000, 8 Dec 2026; bank-inflow.test.mjs).
    // None writes money: a transfer becomes a payment only through smart-family-payment / record-payment with the
    // transfer's id as the key; bank_transfer_recorded only marks the transfer once that payment exists.
    bank_feed_status: 'read (admin only: whether SePay is connected and how many transfers wait)',
    bank_feed_make_key: 'no (admin only: a new code for SePay; only its hash is kept)',
    bank_transfer_recorded: 'no (admin only: marks a transfer recorded once the payments row with its id exists)',
    bank_transfer_set_aside: 'no (admin only: a transfer set aside as not school fees, or back)',
    bill_gap_answer: 'no (admin only: "they still owe it" for a bill paid short, in bill_gap_answers)',
    // Lesson reports to parents by Zalo (20261209200000, 9 Dec 2026): no money anywhere.
    zalo_reports_status: 'read (admin only: the Zalo connection, mode and counts; never the secrets)',
    zalo_reports_set_mode: 'no (admin only: off / test / live for Zalo lesson-report messages)',
    zalo_reports_save: 'no (admin only: Zalo app id, secret, template id, test number)',
    zalo_family_set: "no (admin only: a family's Zalo number and opt-out, families.zalo_phone)",
    zalo_report_send_again: 'no (admin only: a failed Zalo message back to waiting)',
    zalo_claim_refresh: 'no (service role: one Zalo token renewal at a time)',
    zalo_report_claim: 'no (service role: the Zalo messages to send now)',
    zalo_report_done: "no (service role: Zalo's answer for one message)",
    report_parent_link_token: "no (service role: a child's secret report link)",
    lesson_report_file_by_link: "read (service role: a report picture for a parent's secret link)",
    // Lesson reports reach parents as free phone alerts (20261209230000, 9 Dec 2026): no money anywhere.
    parent_link_seen: "write (anon, by a child's secret link: report_parent_links.last_seen_at only; says if this phone has alerts on)",
    parent_push_subscribe: "write (anon, by a child's secret link: one parent_push_subs row for this phone)",
    parent_push_unsubscribe: "write (anon, by a child's secret link: deletes this phone's parent_push_subs row)",
    parent_links_overview: 'read (admin only: every active child, their page, visits and phones with alerts)',
    parent_link_for_student: "no (admin only: a child's secret report page, made the first time)",
    report_parent_link_renew: "no (admin only: a child's new secret page; the old one's phones are dropped)",
    parent_push_claim: 'no (service role: the alerts to send now, with the phones)',
    parent_push_done: "no (service role: the push services' answer for one alert; drops phones that are gone)",
    // Approved lesson reports reach parents on Zalo by the school's free Zalo Bot (20261210180000, 10 Dec 2026): read
    // before pinning; no money anywhere.
    parent_link_zalo: "write (anon, by a child's secret link: makes the child's 8-digit Zalo code the first time; says the bot's name and how many Zalo are connected)",
    zalo_bot_status: 'read (admin only: the mode, each bot without its token, who wrote to a bot and which children they get)',
    zalo_bot_set_mode: 'no (admin only: off, test or on in the one settings row; expires what waited under the old mode)',
    zalo_bot_pilot: 'read (admin only: which classes may get Zalo messages, and how many of its children are connected)',
    zalo_bot_set_classes: 'no (admin only: the classes that may get Zalo messages, or every class)',
    parent_zalo_ask: "no (anon, by a child's secret link: notes a hashed one-time secret for that child, 60 an hour)",
    zalo_bot_invite: 'no (service role, from zalo-bot: a hashed one-time link for the chat that wrote)',
    parent_zalo_finish: 'no (anon, needs both one-time secrets: connects that one chat to that child and active siblings)',
    zalo_bot_save: "no (admin only: a bot's shown name and zalo.me link)",
    zalo_bot_set_test_chat: "no (admin only: which chat gets the owner's test messages)",
    zalo_bot_forget_chat: "no (admin only: one Zalo chat stops getting any child; its wrong-code lock is cleared)",
    zalo_bot_send_again: 'no (admin only: puts one failed or expired Zalo message back in the queue)',
    zalo_bot_message: 'no (service role, from zalo-bot: a person wrote to a bot; a right code connects the chat to the child and siblings)',
    zalo_bot_claim: 'no (service role: the Zalo messages to send now, with the chats)',
    zalo_bot_done: "no (service role: Zalo's answer for one message; marks chats Zalo will not deliver to)",
    zalo_bot_count: "no (service role: adds to a bot's count of messages this month)",
    // Parents sign up from the report link; class clips in a report (20261210170000, 10 Dec 2026): read before
    // pinning; no money anywhere.
    parent_signup_status: 'read (admin only: the sign-up setting: pin, link or off, and the phones per child)',
    parent_signup_set: 'no (admin only: changes that one setting row)',
    parent_links_for_students: "no (admin only: the secret report pages of the listed children, made where missing)",
    parent_pin_reset: "no (admin only: removes a family account's PIN row, so the family chooses a new one)",
    parent_link_allow_more: "no (admin only: room for two more browsers on a child's link, link mode)",
    parent_link_signup_look: "read (service role, from parent-link-signup: the link's child, the mode, whether this browser is known)",
    parent_link_signup_note: 'no (service role: notes the browser that signed up in report_link_devices)',
    parent_pin_try: 'no (service role: counts one PIN try on the family account, locks at five)',
    parent_pin_ok: 'no (service role: a right PIN starts the count again)',
    parent_pin_set: "no (service role: the family account's first PIN, a salted hash)",
    lesson_report_clip: "read (the child's family: where a class clip of the child's lesson is, consent checked)",
    lesson_report_clip_by_link: "read (service role: the same for a parent's secret link)",
    // Lesson packs: run sheet, paper from the school laptop, the teacher's Zalo (20261210200000, 10 Dec 2026): read
    // before pinning; no money anywhere.
    lesson_pack_days: "read (teachers and admin: the days' lessons with what happened to each pile of paper)",
    lesson_pack_data: "read (the lesson's teacher, assistants, admin: class list, last lesson's quiz with its answers, last slides)",
    lesson_pack_set_deck: "no (the lesson's teacher, assistants, admin: which lesson of the book this lesson is)",
    lesson_pack_print_claim: "no (the lesson's staff or an account that prints for every class: one laptop takes the pile)",
    lesson_pack_print_done: 'no (the same people: printed, nothing to print, skipped or failed, with the counts)',
    lesson_pack_zalo_card: "read (a teacher's own code for the bot, and whether their Zalo is connected)",
    lesson_pack_zalo_unlink: "no (a teacher disconnects their own Zalo)",
    lesson_pack_admin: 'read (admin only: the settings, who prints for every class, the count of messages to teachers)',
    lesson_pack_save_settings: 'no (admin only: the one settings row: off, ask first or automatic, minutes, copies)',
    lesson_pack_set_printer: 'no (admin only: an account that may print for every class)',
    lesson_pack_zalo_message: "no (service role, from zalo-bot: a teacher's 8-digit code connects their chat; STOP disconnects)",
    lesson_pack_claim_sends: "no (service role: the run-sheet and printed-or-not messages to send to teachers now)",
    lesson_pack_send_done: "no (service role: Zalo's answer for one message to a teacher)",
    // Calendar sync (20261212030000_calendar_feeds.sql, 11 Dec 2026): read before pinning; no money anywhere.
    calendar_feed_mine: "read (signed in: my own calendar link and my classes' links; makes none)",
    calendar_feed_get: "no (signed in: makes, replaces or stops my own calendar link, or a class's for its teacher or an admin)",
    calendar_feed_read: "no (service role, from calendar-feed: the lessons and homework dates one link shows; counts the read)",
    // The teacher's word on a review quiz (20261210230000_quiz_level.sql, 10 Dec 2026): read before pinning; no money.
    lesson_quiz_feel: "read (the class's teacher or admin: the quiz a lesson started with, and the word given on it)",
    lesson_quiz_feel_set: 'no (the class\'s teacher or admin: too easy, about right or too hard in lesson_quiz_feels, or taken back)',
    // Admin > Control center (20261210010000, 9 Dec 2026): read before pinning; no money anywhere.
    ops_db_vitals: 'read (admin only: the database\'s own figures: size, connections, last restart, recording now)',
    ops_server_command_request: 'no (admin only: one button press for the lesson server in ops_server_commands, refused while it works)',
    ops__control_busy: 'read (service role only, from ops-control: how many lessons record and Lark uploads move now)',
    // The database server's memory, kept every half hour (20261210140000, 10 Dec 2026): read before pinning; no money.
    ops_db_memory_note: 'no (service role only, from ops-db-memory: one memory reading into ops_db_memory_samples, 30 days kept)',
    ops_storage_backup_status: 'read (admin only: how many stored files have a backup copy, for Fix it)',
    ops_storage_backup_todo: 'read (service role only, from storage-backup: the stored files still to copy to the backup bucket)',
    // Speaking games (20261211100000_speak_games.sql, 11 Dec 2026): read before pinning. No money anywhere; the two
    // finish functions write class points only, through the ledger, capped inside the function.
    speak_state: "read (the child, their family, their teacher or admin, enrolled in that class: skill, coins, streak, today's limits)",
    speak_finish: "points (the same people: one home game's answers; point_transactions 'engagement', 5 a right answer, 40 a game, 100 a day, 900 seconds a day)",
    speak_spend: 'no (the same people: game coins for a power-up, never below zero; coins are not points and not money)',
    speak_class_finish: "points (the class's teacher or admin: a class game's results for enrolled children, the same caps and ledger)",
    speak_class_week: "read (a class's teacher or admin, or one enrolled child: who said how many things right this week)",
    // The games arcade (20261211130000_arcade_games.sql, 11 Dec 2026): read before pinning. No money and no points.
    // The same migration adds one refusal to speak_finish (a home game the teacher has not set), nothing it writes.
    arcade_assigned: "read (the child, their family, a teacher of one of the child's classes or admin: which games are set for the child's classes; no questions, no answers)",
    // Home Missions (20261211140000_arcade_missions.sql, 11 Dec 2026): read before pinning. No money and no points.
    arcade_mission: "read (the child or their family, the child in that class today, and only while the teacher's home assignment with a question set is open: that set's questions with their answers)",
    arcade_mission_finish: "no (the same people and the same open assignment: one finished game kept in arcade_mission_plays, held to 60 questions, 400 gems a question and 30 games a day; gems are not points and not money)",
    // Teach Pip (20261211110000_teach_pip.sql, 11 Dec 2026): read before pinning. No money anywhere; pip_close writes a
    // fixed few class points through the ledger, inside the games' daily cap, and only the edge function may call it.
    pip_home: "read (the child, their family, their teacher or admin, enrolled in that class: the child's talks; a result only once a teacher approved it)",
    pip_queue: "read (a class's teacher or admin: the class's talks with what was said and the model's draft)",
    pip_review: "no (a class's teacher or admin: which ideas the child explained and the note the child reads)",
    pip_set_enabled: 'no (admin only: the one switch row, Teach Pip on or off)',
    pip_close: "points (service role, from teach-pip: ends a talk; 10 'engagement' points once the child spoke three times, inside the games' 100 a day, paid once)",
    speak__enrolled: 'read (service role, from teach-pip: is this child in this class today)',
    // Lark mics, tick the drives and upload (20261211010000, 10 Dec 2026): read before pinning; no money anywhere.
    lark_raw_waits_for_recording: 'read (any signed-in account: answers true, so the page knows the server holds a mic sent before its recording is saved)',
    // "Before you start" on the roll call (20261211194000, 11 Dec 2026): read before pinning. STABLE, staff of the lesson
    // only; counts quiet pieces in the newest pieces of the teacher's and the room's track. No money, writes nothing.
    lesson_recording_live_check: "read (staff of the lesson: is the recorder running and are the teacher's mic and the room mic heard)",
    // The voice test set (20261211213000_voice_gold_set.sql, 11 Dec 2026): read before pinning. Admin only, no money and
    // no points; an answer is kept in voice_gold_labels and names nobody anywhere else (voice-gold-set.test.mjs).
    voice_gold_progress: 'read (admin only: how many turns are answered, agreed, disputed; numbers only)',
    voice_gold_next: 'read (admin only: the next turn this person may answer, with the class list; never another answer)',
    voice_gold_third_next: "read (admin only, someone who gave neither answer: a disputed turn and its two answers, not who gave them)",
    voice_gold_label: 'no (admin only: this person\'s answer for one turn, changeable only while it is the only one)',
    voice_gold_decide: 'no (admin only, someone who gave neither answer: the third look that settles a disputed turn)',
    // Backup rebuild-kit audit log (20261212041000_ops_rebuild_kit.sql, 12 Dec 2026): admin only, no money anywhere.
    ops_rebuild_kit_note: 'no (service role, from rebuild-kit: records an admin download of the disaster-recovery rebuild kit in ops_rebuild_kit_downloads)',
    // Parent Link Engagement Monitor (20261214013000_parent_engagement_monitor.sql, 14 Dec 2026): admin read-only, no money.
    parent_engagement_overview: 'read (admin only: parent report-link open counts and 7d/30d engagement summary)',
    // Pre-class homework check & 2h Zalo reminders (20261214020000_zalo_parent_reminders_and_broadcasts.sql, 14 Dec 2026): no money.
    zalo_preclass_settings_set: 'no (admin only: toggles automatic pre-class Zalo reminders and hours_before in zalo_preclass_settings)',
    zalo_preclass_queue_due: 'no (service role, from zalo-bot: queues due 2-hour pre-class Zalo reminders into zalo_preclass_sends)',
    // Teacher Zalo alerts for uploads arriving & lesson reports ready (20261214150000_zalo_teacher_upload_report_alerts.sql, 14 Dec 2026): no money.
    zalo_teacher_alerts_claim: 'no (service role, from zalo-bot: claims waiting teacher upload/report Zalo alerts with lesson context)',
    zalo_teacher_alerts_done: 'no (service role, from zalo-bot: records delivery outcome for one teacher Zalo alert)',
    // New homework on Zalo by the same bot (20261217004500_zalo_homework_notices.sql, 17 Dec 2026; added in 46c1ee75f): read before pinning; no money anywhere.
    zalo_homework_status: 'read (admin only: Zalo homework notice toggle, delay, counts and 30 recent rows)',
    zalo_homework_set: 'no (admin only: changes enabled / delay_minutes in zalo_homework_settings)',
    zalo_homework_send_again: 'no (admin only: puts one failed / expired / test_skipped zalo_homework_sends row back to waiting)',
    zalo_homework_claim: 'no (service role, from zalo-bot: claims waiting homework alerts grouped by child with connected Zalo chats)',
    zalo_homework_done: 'no (service role, from zalo-bot: records Zalo delivery outcome for one homework notice batch)',
    // Lesson changes and the evening reminder (20270102061000, 20270102062000, 2 Jan 2027): messages only, no money.
    parent_link_calendar: 'no (anyone holding the report link: makes or returns that one child\'s calendar link; no money)',
    lesson_notice_status: 'read (admin only: modes, phones by child, 30 recent messages)',
    lesson_notice_set: 'no (admin only: Off / Test / On of one kind of lesson message)',
    lesson_notice_test_phone: 'no (admin only: the one phone a test goes to)',
    lesson_notice_claim: 'no (service role, from parent-push and zalo-bot: hands out waiting lesson messages once)',
    lesson_notice_done: 'no (service role, from parent-push and zalo-bot: what happened to one lesson message)',
    // Google Drive encrypted backup setup from Admin > Fix it and Admin > Control center (20261221044000_gdrive_backup_admin_ui.sql, 17 Dec 2026): admin only, no money.
    ops_gdrive_backup_status: 'read (admin only: redacted Google Drive backup credential status; never secrets)',
    ops_gdrive_backup_save: 'no (admin only: saves or clears Google Drive backup credentials and age public key in ops_gdrive_backup_config)',
    // LLM API Control Center (20261221163000_llm_api_control_center.sql, 21 Dec 2026; 20261223030000_llm_error_visibility_and_lifecycle.sql, 23 Dec 2026): admin only, no money anywhere.
    llm_admin_set_task_config: 'no (admin only: sets active LLM provider, model, mode and fallback for a task in llm_task_configs; no money)',
    llm_admin_reset_task_config: 'no (admin only: resets one or all LLM task overrides in llm_task_configs; no money)',
    llm_admin_upsert_model: 'no (admin only: registers or updates an LLM model entry in llm_model_catalog; no money)',
    llm_admin_cost_summary: 'read (admin only: aggregates token and estimated USD cost metrics from llm_usage_events; no money)',
    llm_admin_model_lifecycle_status: 'read (admin only: STABLE read of llm_model_replacements, llm_model_catalog and llm_task_configs; no money)',
    // Public parent report link leaderboards (20261221043000_parent_link_leaderboard.sql, 21 Dec 2026): STABLE read-only, trimmed classmates (name, avatar, points via leaderboard_json p_full=false), no money.
    parent_link_classes: 'read (by a child\'s secret report link: STABLE read of enrolled classes for the leaderboard switcher; no money)',
    parent_link_leaderboard: 'read (by a child\'s secret report link: STABLE read of leaderboard_json with p_full=false; no money)',
  };
  const added = [...rpcs.keys()].filter((r) => !(r in PINNED_RPCS)).map((r) => `${r} (${[...rpcs.get(r)].join(', ')})`);
  const gone = Object.keys(PINNED_RPCS).filter((r) => !rpcs.has(r));
  ok(`no new RPC (${rpcs.size} called; read a new one, then pin it)`, added.length === 0, added);
  ok('no pinned RPC has gone', gone.length === 0, gone);
}

// --------------------------------------------------- 3. never from the browser
console.log('\n3. money tables the browser never writes');
{
  const NEVER_FROM_BROWSER = ['payments', 'payment_allocations', 'ledger_entries', 'ledger_accounts', 'payroll_lines', 'payroll_periods',
    'payroll_summaries', 'settlements', 'monthly_finance_snapshots', 'payment_deletions', 'payment_modifications', 'attendance', 'enrollments'];
  const hits = writes.filter((w) => w.file.startsWith('src/') && NEVER_FROM_BROWSER.includes(w.table)).map(key);
  ok(`no file under src/ writes ${NEVER_FROM_BROWSER.join(', ')} directly`, hits.length === 0, hits);
  const svc = [...src].filter(([f, t]) => f.startsWith('src/') && /SERVICE_ROLE|service_role_key|serviceRoleKey/i.test(t) && /createClient\(/.test(t)).map(([f]) => f);
  ok('no file under src/ builds a client with a service-role key', svc.length === 0, svc);
}

// ------------------------------------------------------- 4. recorded_payment
console.log('\n4. recorded_payment is written only by compare-and-set (or under a row lock)');
{
  const CAS_FILES = ['src/lib/recordedPaymentWrite.ts', 'supabase/functions/_lib/recorded-payment-write.ts'];
  const NEW_BILL_INSERT = 'supabase/functions/smart-family-payment/index.ts invoices insert';
  const offenders = [];
  for (const w of writes.filter((x) => x.table === 'invoices')) {
    if (CAS_FILES.includes(w.file) || key(w) === NEW_BILL_INSERT) continue;
    const text = src.get(w.file);
    // The payload: from the write call to its closing parenthesis.
    let depth = 0, i = text.indexOf('(', w.at), end = i;
    for (; end < text.length; end++) { if (text[end] === '(') depth++; else if (text[end] === ')' && --depth === 0) break; }
    if (/recorded_payment/.test(text.slice(i, end))) offenders.push(key(w));
  }
  ok('no invoices write payload outside the helper (and the new-bill insert) names recorded_payment', offenders.length === 0, offenders);
  ok('the helper is a compare-and-set: its updates filter on the value read', CAS_FILES.every((f) => /\.eq\(\s*["']recorded_payment["']/.test(src.get(f)) || /\.is\(\s*["']recorded_payment["']/.test(src.get(f))));
  // SQL: every SET recorded_payment in a migration, docs/sql or an owner script.
  const sqlFiles = [
    ...readdirSync(join(repo, 'supabase', 'migrations')).map((n) => `supabase/migrations/${n}`),
    ...readdirSync(join(repo, 'docs', 'sql')).map((n) => `docs/sql/${n}`),
    ...readdirSync(join(repo, 'scripts')).filter((n) => n.endsWith('.sql')).map((n) => `scripts/${n}`),
  ].filter((f) => f.endsWith('.sql'));
  const setters = sqlFiles.filter((f) => /\bSET\s+(?:[a-z_]+\s*=[^;]*?,\s*)*recorded_payment\s*=/i.test(readFileSync(join(repo, f), 'utf8').replace(/--[^\n]*/g, '')));
  const SQL_ALLOWED = {
    'supabase/migrations/20261107090000_ai_assisted_admin_actions.sql': 'ai_action_apply / undo: SELECT ... FOR UPDATE, then add',
    'docs/sql/ai_action_apply_undo.installed.sql': 'the same, as installed',
    // (scripts/CREDIT-past-unapplied-cash.sql was pinned here from a branch; it never reached main.)
    'supabase/migrations/20261117121000_record_admin_payment.sql': 'record_admin_payment: FOR UPDATE, then compare-and-set',
    'supabase/migrations/20261121090000_recorded_payment_guard.sql': 'record_admin_payment again, with hec.payment_writer set',
    'supabase/migrations/20261121130000_record_family_payment.sql': 'record_family_payment: bills FOR UPDATE in id order',
    'supabase/migrations/20261231180000_payments_in_one_step.sql': 'record_family_payment again, refusing a split made from old figures',
    'supabase/migrations/20261117150000_ai_action_payment_on_ledger.sql': 'ai_action_undo: bill FOR UPDATE, then take the payment off',
  };
  ok('SQL that sets recorded_payment: only the pinned files', setters.every((f) => f in SQL_ALLOWED) && Object.keys(SQL_ALLOWED).every((f) => setters.includes(f)), setters);
  const installed = readFileSync(join(repo, 'docs', 'sql', 'ai_action_apply_undo.installed.sql'), 'utf8');
  // apply records a payment through record_admin_payment; undo locks the bill (inv) once, then every
  // recorded_payment write is on that locked row.
  const undoWrites = [...installed.matchAll(/UPDATE public\.invoices\s+SET recorded_payment[\s\S]*?WHERE ([^;]*);/g)].map((m) => m[1]);
  ok('  the AI action reads the bill FOR UPDATE, and every recorded_payment write is on that locked row',
     /SELECT \* INTO inv FROM public\.invoices[^;]*FOR UPDATE/.test(installed) && undoWrites.length >= 1 && undoWrites.every((w) => /\bid = inv\.id\b/.test(w)), undoWrites);
  for (const f of ['supabase/migrations/20261117121000_record_admin_payment.sql', 'supabase/migrations/20261121090000_recorded_payment_guard.sql']) {
    const sql = readFileSync(join(repo, f), 'utf8');
    ok(`  ${f.split('/').pop()}: the bill write is a compare-and-set on the value read under FOR UPDATE`,
       /FOR UPDATE/.test(sql) && /coalesce\(i\.recorded_payment, 0\) = v_before/.test(sql));
  }
}

// ------------------------------------------------------- 5. invoices.status
console.log('\n5. invoices.status comes from the one rule');
{
  const statusWriters = new Set();
  for (const w of writes.filter((x) => x.table === 'invoices' && x.op !== 'delete')) {
    const text = src.get(w.file);
    if (/status/.test(text.slice(w.at, w.at + 400))) statusWriters.add(w.file);
  }
  // Files whose writes delegate the label to a callback/variable: the label module must be imported.
  const usesRule = (f) => /invoice-status(\.ts)?['"]|@\/lib\/invoiceStatus['"]|\.\/invoiceStatus['"]/.test(src.get(f));
  const without = [...statusWriters].filter((f) => !usesRule(f) && !f.includes('recorded-payment-write') && !f.includes('recordedPaymentWrite'));
  ok(`every file writing invoices.status imports the label rule (${[...statusWriters].length} files)`, without.length === 0, without);
  const ism = src.get('src/components/admin/InvoiceStatusManager.tsx');
  const offered = [...ism.matchAll(/<SelectItem value=\{?["']?([A-Za-z_]+)["']?\}?>/g)].map((m) => m[1]).filter((v) => v !== 'student');
  ok('  InvoiceStatusManager offers only "credit" (the one admin label) and "follow the payments" - never a hand-set paid / partial / issued',
     offered.length === 2 && offered.includes('credit') && offered.includes('FOLLOW') && /invoicePaidLabel\(/.test(ism), offered);
}

// ------------------------------------------------------- 6. browser pricing
console.log('\n6. no NEW browser pricing');
{
  // splitPayrollByClass / apportion (src/lib/finance/classPayroll.ts) are not pricers: they group
  // calculate-payroll's own per-session amounts by class and round them to whole dong that sum to
  // the function's total - the mapping the payroll rule allows. classPayFrom, the same grouping, was
  // never listed. Closed G-8 on 23 Nov 2026 (docs/evidence/D5-audit.md section 9).
  const PRICERS = ['sessionPayVnd', 'totalPayVnd', 'varianceCostVnd', 'rateOnDate', 'datedPayrollTotal'];
  const importers = [];
  for (const [file, text] of src) {
    if (!file.startsWith('src/') || file.startsWith('src/lib/')) continue;
    for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
      const names = m[1].split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean);
      const hit = names.filter((n) => PRICERS.includes(n));
      if (hit.length) importers.push(`${file}: ${hit.join(', ')}`);
    }
  }
  // Not payroll figures: the staff rate form shows what one lesson pays at the rate being typed, and which history row is in force.
  const FORM_PREVIEWS = ['src/components/admin/staff/PayRateFields.tsx: sessionPayVnd', 'src/components/admin/staff/PayRateHistory.tsx: rateOnDate'];
  const added = importers.filter((x) => !FORM_PREVIEWS.includes(x));
  ok('outside src/lib, no screen imports a pricing function (G-8 closed)', added.length === 0, added);
  const noPrice = ['src/components/admin/tabs/PayrollTab.tsx', 'src/pages/TeacherPayroll.tsx', 'src/components/teacher/TeacherPayrollCalendar.tsx',
    'src/components/admin/teacher/TeacherProfilePayroll.tsx', 'src/components/admin/AdminTuitionList.tsx'];
  ok('the screens already moved to the functions import no pricing function (PayrollTab, teacher payroll x3, AdminTuitionList)',
     noPrice.every((f) => src.has(f) && !importers.some((x) => x.startsWith(`${f}:`))), noPrice.filter((f) => !src.has(f)));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
