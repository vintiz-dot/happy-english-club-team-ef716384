import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Ban, CheckCircle2, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { callFn, manageSession } from "@/components/admin/session-guard/api";
import { requestApproval } from "@/components/admin/approvals/api";
import { approvalErrorText } from "@/lib/approvals";
import { ConfirmTick, ReasonField, TypedDateField } from "@/components/admin/session-guard/Fields";
import {
  bulkAckProblem,
  bulkAckReady,
  bulkRowIndex,
  bulkCounts,
  buildBulkConfirm,
  checkReason,
  cleanReason,
  describeEvidence,
  emptyAck,
  errorText,
  isSessionRelatedQuery,
  longDate,
  normaliseBulkPreview,
  normaliseBulkResult,
  OUTCOME_UNKNOWN_TEXT,
  REASON_MIN,
  UNKNOWN_OUTCOME_CODES,
  type BulkAck,
  type BulkPreview,
  type BulkResult,
  type BulkRow,
  type GuardErrorBody,
} from "@/lib/sessionGuard";

const hm = (t?: string) => (t ? t.slice(0, 5) : "");
const ALL = "all";

/**
 * Bulk cancel, in two steps (bulk-cancel-sessions `preview` then `confirm`).
 *
 * Lessons with no evidence go in one batch under one reason. Lessons with
 * evidence that they took place are listed SEPARATELY, unchecked, and each
 * needs its own tick, its own reason and (strong evidence) its own typed
 * date: there is no "apply to all" for them. Nothing is assumed done: the
 * result lists every lesson's outcome.
 */
export function BulkSessionDelete() {
  const qc = useQueryClient();
  const [classId, setClassId] = useState(ALL);
  const [teacherId, setTeacherId] = useState(ALL);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [batchReason, setBatchReason] = useState("");
  const [acks, setAcks] = useState<Record<string, BulkAck>>({});
  const [result, setResult] = useState<BulkResult | null>(null);
  const [error, setError] = useState<GuardErrorBody | null>(null);
  /** Which step the error came from: a confirm without a clear answer may have changed lessons. */
  const [errorStep, setErrorStep] = useState<"preview" | "confirm" | null>(null);
  /** The checked rows, kept after the confirm so every result line can name its lesson. */
  const [rowsById, setRowsById] = useState<Record<string, BulkRow>>({});
  /** D4 step 4: the one request the server offers for a batch that needs a second administrator. */
  const [offer, setOffer] = useState<ApprovalOffer | null>(null);
  const inFlight = useRef(false);

  // Round 3 (review check h): a failed read is said under the picker, never an empty list.
  const { data: classes, isError: classesError, refetch: refetchClasses, isFetching: classesFetching } = useQuery({
    // Shared only with readers of the same select (active classes, id and name).
    queryKey: ["classes", "active-names"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").eq("is_active", true).order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: teachers } = useQuery({
    queryKey: ["teachers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("teachers").select("id, full_name").eq("is_active", true).order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const className = (id?: string) => classes?.find((c) => c.id === id)?.name ?? "Class";
  const criteria = () => ({
    date_from: fromDate,
    date_to: toDate,
    class_id: classId !== ALL ? classId : undefined,
    teacher_id: teacherId !== ALL ? teacherId : undefined,
  });

  const reset = () => {
    setPreview(null);
    setResult(null);
    setError(null);
    setErrorStep(null);
    setBatchReason("");
    setAcks({});
    setOffer(null);
  };

  const handlePreview = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setErrorStep(null);
    setResult(null);
    setBusy("preview");
    try {
      const res = await callFn("bulk-cancel-sessions", { step: "preview", ...criteria() });
      if (!res.ok) {
        setPreview(null);
        setError(res.error);
        setErrorStep("preview");
        return;
      }
      const p = normaliseBulkPreview(res.data);
      setPreview(p);
      setRowsById(bulkRowIndex(p));
      setAcks({});
      setBatchReason("");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const handleConfirm = async () => {
    if (!preview || inFlight.current) return;
    const body = buildBulkConfirm(preview, acks);
    if (body.items.length + body.held_items.length === 0) return;
    inFlight.current = true;
    setError(null);
    setErrorStep(null);
    setOffer(null);
    setBusy("confirm");
    try {
      const res = await callFn("bulk-cancel-sessions", {
        step: "confirm",
        batch_id: preview.batch_id,
        reason: cleanReason(batchReason),
        items: body.items,
        ...(body.include_held ? { include_held: true, held_items: body.held_items } : {}),
        ...criteria(),
      });
      void qc.invalidateQueries({ predicate: (q) => isSessionRelatedQuery(q.queryKey) });
      if (!res.ok) {
        // Nothing is assumed done: the error stays on screen. A confirm without a
        // clear answer is said to be unknown, and the preview is dropped so the
        // same tokens are not sent again: the admin checks the range afresh.
        setError(res.error);
        setErrorStep("confirm");
        if (UNKNOWN_OUTCOME_CODES.has(res.error.code)) setPreview(null);
        setOffer(approvalOfferOf(res.error));
        return;
      }
      setOffer(approvalOfferOf(res.data));
      setResult(normaliseBulkResult(res.data));
      setPreview(null);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const setAck = (id: string, patch: Partial<BulkAck>) => setAcks((a) => ({ ...a, [id]: { ...emptyAck(), ...a[id], ...patch } }));

  const counts = preview ? bulkCounts(preview) : null;
  const body = preview ? buildBulkConfirm(preview, acks) : null;
  const goCount = body ? body.items.length + body.held_items.length : 0;
  const includedNotReady = preview ? preview.needs_ack.filter((r) => acks[r.id]?.included && !bulkAckReady(r, acks[r.id])).length : 0;
  const reasonOk = checkReason(batchReason).ok;
  const canGo = !!preview && goCount > 0 && reasonOk && includedNotReady === 0 && busy === null;
  const datesOk = !!fromDate && !!toDate && fromDate <= toDate;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
          Bulk Session Cancel
        </CardTitle>
        <CardDescription>
          Check a date range first, then cancel. Lessons that look like they were taught are listed separately and need you to look at each one.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!result && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bulk-class">Class (optional)</Label>
              <Select value={classId} onValueChange={(v) => { setClassId(v); reset(); }}>
                <SelectTrigger id="bulk-class" className="min-h-11">
                  <SelectValue placeholder="All classes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All classes</SelectItem>
                  {classes?.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {classesError ? (
                <p role="alert" className="flex flex-wrap items-center gap-x-2 text-hec-small text-hec-danger">
                  <span>The classes could not be loaded; only "All classes" can be chosen.</span>
                  <Button
                    type="button"
                    variant="link"
                    className="min-h-hec-target px-0"
                    disabled={classesFetching}
                    onClick={() => { void refetchClasses(); }}
                  >
                    {classesFetching ? "Trying again..." : "Try again"}
                  </Button>
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-teacher">Teacher (optional)</Label>
              <Select value={teacherId} onValueChange={(v) => { setTeacherId(v); reset(); }}>
                <SelectTrigger id="bulk-teacher" className="min-h-11">
                  <SelectValue placeholder="All teachers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All teachers</SelectItem>
                  {teachers?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="from-date">From date</Label>
              <Input id="from-date" type="date" className="min-h-11" value={fromDate} onChange={(e) => { setFromDate(e.target.value); reset(); }} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="to-date">To date</Label>
              <Input id="to-date" type="date" className="min-h-11" value={toDate} onChange={(e) => { setToDate(e.target.value); reset(); }} aria-describedby="bulk-range-help" />
            </div>
            <p id="bulk-range-help" className="text-hec-caption text-hec-ink-soft sm:col-span-2">
              Both dates are required, at most 62 days apart. Lessons already cancelled are not listed.
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="space-y-1 rounded-hec-lg border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {errorStep === "confirm" && UNKNOWN_OUTCOME_CODES.has(error.code) ? "Not confirmed" : "Nothing was changed by this step"}
            </p>
            <p className="break-words">
              {errorStep === "confirm" && UNKNOWN_OUTCOME_CODES.has(error.code)
                ? `${OUTCOME_UNKNOWN_TEXT} For a batch: check these lessons again; any already cancelled are no longer listed.`
                : errorText(error.code, error.message)}
            </p>
            <p className="text-hec-caption text-hec-ink-soft">Code: {error.code}</p>
            {offer && <SendBatchForApproval offer={offer} />}
          </div>
        )}

        {busy === "preview" && (
          <div role="status" className="space-y-3" aria-live="polite">
            <span className="sr-only">Checking the lessons in this range...</span>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}

        {preview && counts && busy !== "preview" && (
          <div className="space-y-5">
            <p className="text-hec-small" role="status">
              <strong>{counts.plain + counts.needsAck + counts.refused + counts.failed}</strong> lessons checked:{" "}
              {counts.plain} with nothing recorded, {counts.needsAck} with evidence they took place, {counts.refused} that cannot be cancelled here
              {counts.failed ? `, ${counts.failed} that could not be checked` : ""}.
            </p>

            {/* Plain lessons */}
            <section aria-labelledby="bulk-plain-h" className="space-y-2">
              <h3 id="bulk-plain-h" className="text-hec-small font-semibold">
                Nothing recorded ({counts.plain})
              </h3>
              {counts.plain === 0 ? (
                <p className="text-hec-small text-hec-ink-soft">No lessons in this group.</p>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-hec-lg border border-hec-line p-2 text-hec-small">
                  {preview.plain.map((r) => (
                    <li key={r.id} className="break-words px-1 py-1">
                      {longDate(r.date)}, {hm(r.start_time)}-{hm(r.end_time)} - {className(r.class_id)}
                      {r.status ? <span className="text-hec-ink-soft"> ({r.status})</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Evidence lessons */}
            {counts.needsAck > 0 && (
              <section aria-labelledby="bulk-ack-h" className="space-y-3">
                <h3 id="bulk-ack-h" className="text-hec-small font-semibold">
                  Evidence they took place ({counts.needsAck}) - not included unless you tick them
                </h3>
                <p className="text-hec-small text-hec-ink-soft">
                  Each lesson here needs its own tick and its own reason. Strong evidence also needs its date typed.
                </p>
                <ul className="space-y-3">
                  {preview.needs_ack.map((r) => (
                    <AckRow key={r.id} row={r} ack={acks[r.id] ?? emptyAck()} className={className(r.class_id)} disabled={busy === "confirm"} onChange={(p) => setAck(r.id, p)} />
                  ))}
                </ul>
              </section>
            )}

            {/* Refused */}
            {(counts.refused > 0 || counts.failed > 0) && (
              <section aria-labelledby="bulk-refused-h" className="space-y-2">
                <h3 id="bulk-refused-h" className="text-hec-small font-semibold">
                  Cannot be cancelled here ({counts.refused + counts.failed})
                </h3>
                <ul className="space-y-1 text-hec-small">
                  {preview.refused.map((r) => (
                    <li key={r.id} className="break-words rounded-hec-md border border-hec-line p-2">
                      {longDate(r.date)}, {hm(r.start_time)} - {className(r.class_id)}: {errorText(r.refuse_code)}
                    </li>
                  ))}
                  {preview.preview_failed.map((f) => (
                    <li key={f.id} className="break-words rounded-hec-md border border-hec-line p-2">
                      A lesson could not be checked: {errorText(f.code)} (code: {f.code})
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ReasonField
              label="Reason for this batch (required)"
              help={`Applies to the lessons with nothing recorded. At least ${REASON_MIN} characters; stock phrases are not accepted.`}
              value={batchReason}
              onChange={setBatchReason}
              min={REASON_MIN}
              disabled={busy === "confirm"}
            />

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="outline" size="lg" className="min-h-12 w-full sm:w-auto sm:min-w-44" onClick={reset} disabled={busy === "confirm"}>
                Keep all lessons
              </Button>
              <Button
                variant="destructive"
                size="lg"
                className="min-h-12 w-full sm:w-auto"
                disabled={!canGo}
                aria-describedby="bulk-go-help"
                onClick={() => void handleConfirm()}
              >
                {busy === "confirm" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Ban aria-hidden="true" />}
                {busy === "confirm" ? "Cancelling..." : goCount === 1 ? "Cancel 1 lesson" : `Cancel ${goCount} lessons`}
              </Button>
            </div>
            <p id="bulk-go-help" className="text-hec-caption text-hec-ink-soft">
              {goCount === 0
                ? "No lesson is selected to cancel."
                : !reasonOk
                  ? "Write the batch reason to enable the button."
                  : includedNotReady > 0
                    ? `${includedNotReady} ticked ${includedNotReady === 1 ? "lesson still needs" : "lessons still need"} a reason, a confirmation or a date.`
                    : "Ready. Each lesson is checked again by the server before it is cancelled."}
            </p>
          </div>
        )}

        {result && offer && <SendBatchForApproval offer={offer} />}
        {result && (
          <BulkResultView
            result={result}
            rows={rowsById}
            className={className}
            onAgain={reset}
            onRefreshed={() => void qc.invalidateQueries({ predicate: (q) => isSessionRelatedQuery(q.queryKey) })}
          />
        )}

        {!preview && !result && (
          <Button size="lg" className="min-h-12 w-full sm:w-auto" onClick={() => handlePreview()} disabled={!datesOk || busy !== null}>
            {busy === "preview" ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Check these lessons
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function AckRow({ row, ack, className, disabled, onChange }: { row: BulkRow; ack: BulkAck; className: string; disabled?: boolean; onChange: (p: Partial<BulkAck>) => void }) {
  const items = row.evidence?.items ?? [];
  const problem = bulkAckProblem(row, ack);
  const needsCorrection = !!(row.requires as any)?.correction_reason;
  const min = Number((row.requires as any)?.reason_min ?? REASON_MIN);
  const strong = row.level === "STRONG";
  return (
    <li className="space-y-3 rounded-hec-lg border border-hec-line p-3">
      <div className="flex min-h-11 items-start gap-3">
        <Checkbox
          id={`inc-${row.id}`}
          className="mt-0.5 h-5 w-5"
          checked={ack.included}
          disabled={disabled}
          onCheckedChange={(v) => onChange({ included: v === true })}
        />
        <Label htmlFor={`inc-${row.id}`} className="cursor-pointer text-hec-small font-normal leading-snug break-words">
          <span className="font-medium">
            {longDate(row.date)}, {hm(row.start_time)}-{hm(row.end_time)} - {className}
          </span>{" "}
          <Badge variant="outline" className="ml-1 align-middle">{strong ? "Strong evidence" : "Some evidence"}</Badge>
          <span className="block text-hec-ink-soft">Include this lesson in the cancellation</span>
        </Label>
      </div>
      {items.length > 0 && (
        <ul className="list-disc space-y-1 pl-9 text-hec-small text-hec-ink-soft" aria-label="Evidence for this lesson">
          {items.map((i, k) => (
            <li key={`${i.type}-${k}`} className="break-words">
              {describeEvidence(i)}
            </li>
          ))}
        </ul>
      )}
      {row.settled_any && <p className="pl-9 text-hec-small">This lesson is already billed or paid: a correction reason is needed.</p>}
      {row.review_required && <p className="pl-9 text-hec-small font-medium">This one goes to review.</p>}
      {ack.included && (
        <div className="space-y-4 pl-0 sm:pl-9">
          <ReasonField label="Reason for this lesson (required)" value={ack.reason} onChange={(v) => onChange({ reason: v })} min={min} disabled={disabled} />
          {needsCorrection && (
            <ReasonField
              label="Correction reason (required)"
              help="Billed, paid or closed payroll: explain what is being corrected."
              value={ack.correctionReason}
              onChange={(v) => onChange({ correctionReason: v })}
              min={min}
              disabled={disabled}
            />
          )}
          <ConfirmTick checked={ack.confirm} onChange={(v) => onChange({ confirm: v })} disabled={disabled}>
            I have looked at the evidence and this lesson did not take place.
          </ConfirmTick>
          {strong && <TypedDateField lessonDate={row.date} value={ack.typedDate} onChange={(v) => onChange({ typedDate: v })} disabled={disabled} />}
          {problem && (
            <p role="status" className="text-hec-caption text-hec-ink-soft">
              {problem}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

type RetryState = Record<string, { busy: boolean; ok?: boolean; code?: string }>;

export function BulkResultView({
  result,
  rows,
  className,
  onAgain,
  againLabel = "Start another check",
  onRefreshed,
}: {
  result: BulkResult;
  rows: Record<string, BulkRow>;
  className: (id?: string) => string;
  onAgain: () => void;
  againLabel?: string;
  onRefreshed: () => void;
}) {
  const [retry, setRetry] = useState<RetryState>({});
  const busyIds = useRef(new Set<string>());
  /** "12 Nov 2026, 09:00 - Starters 2", or "A lesson" when the preview did not list it. */
  const lesson = (id: string) => {
    const r = rows[id];
    return r ? `${longDate(r.date)}, ${hm(r.start_time)} - ${className(r.class_id)}` : "A lesson";
  };
  const reviewCount = result.done.filter((d) => d.review_required).length;
  const allRetried = result.tuitionRetry.length > 0 && result.tuitionRetry.every((t) => retry[t.id]?.ok);

  // The contract's retry: manage-session refresh-tuition with the lesson's override id.
  const retryOne = async (id: string, overrideId: string) => {
    if (busyIds.current.has(id)) return;
    busyIds.current.add(id);
    setRetry((s) => ({ ...s, [id]: { busy: true } }));
    const res = await manageSession<{ tuition?: { status?: string } }>("refresh-tuition", { override_id: overrideId });
    busyIds.current.delete(id);
    const ok = res.ok && res.data?.tuition?.status === "refreshed";
    setRetry((s) => ({ ...s, [id]: { busy: false, ok, code: res.ok ? (ok ? undefined : "not_refreshed") : res.error.code } }));
    onRefreshed();
  };

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 text-hec-small" role="status">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>
          <strong>{result.done.length}</strong> {result.done.length === 1 ? "lesson was" : "lessons were"} cancelled.
          {result.refused.length ? ` ${result.refused.length} ${result.refused.length === 1 ? "was" : "were"} refused and left as they are.` : ""}
          {result.notAttempted.length ? ` ${result.notAttempted.length} ${result.notAttempted.length === 1 ? "was" : "were"} not attempted and left as they are.` : ""}
          {result.leftAlone ? ` ${result.leftAlone} with evidence ${result.leftAlone === 1 ? "was" : "were"} not included and left as they are.` : ""}
        </span>
      </p>
      {result.stopped && (
        <div role="alert" className="rounded-hec-lg border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
          <p className="font-semibold">The batch stopped part-way.</p>
          <p className="break-words">
            {errorText(result.stopped.code, result.stopped.message)} The lessons listed as cancelled below stay cancelled; the ones listed as not attempted were not changed.
          </p>
        </div>
      )}
      {(result.tuitionFailed.length > 0 || result.tuitionRetry.length > 0) && (
        <div role="alert" className="space-y-2 rounded-hec-lg border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
          {allRetried ? (
            <p className="font-semibold">The retry recalculated the bills of every lesson listed below.</p>
          ) : (
            <>
              <p className="font-semibold">
                {result.tuitionFailed.length > 0
                  ? `${result.tuitionFailed.length} ${result.tuitionFailed.length === 1 ? "bill was" : "bills were"} not recalculated.`
                  : "Some bills were not confirmed as recalculated."}
              </p>
              <p>Until they are, those families may be shown a bill that still includes a cancelled lesson.</p>
            </>
          )}
          {result.tuitionRetry.length > 0 ? (
            <ul className="space-y-2">
              {result.tuitionRetry.map((t) => {
                const st = retry[t.id];
                return (
                  <li key={t.id} className="flex flex-col gap-2 rounded-hec-md border border-hec-line bg-hec-surface p-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 break-words">
                      {lesson(t.id)}
                      {st?.ok ? <span className="block text-hec-caption font-medium">Bills refreshed.</span> : null}
                      {st && !st.busy && !st.ok ? <span className="block text-hec-caption font-medium">Retry failed: {errorText(st.code)}</span> : null}
                    </span>
                    {!st?.ok && (
                      <Button
                        variant="outline"
                        className="min-h-11 shrink-0 border-hec-danger text-hec-ink hover:bg-hec-danger-tint hover:text-hec-ink [&_svg]:text-hec-danger"
                        disabled={!!st?.busy}
                        onClick={() => retryOne(t.id, t.override_id)}
                      >
                        {st?.busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
                        Retry the bill refresh
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>The server did not say which lessons these bills belong to. Open Tuition and recalculate those families.</p>
          )}
        </div>
      )}
      <ResultList id="bulk-res-done" title={`Cancelled (${result.done.length})`} items={result.done.map((d) => ({ id: d.id, text: lesson(d.id), note: d.review_required ? "Recorded for review" : undefined }))} />
      <ResultList id="bulk-res-refused" title={`Refused - not changed (${result.refused.length})`} items={result.refused.map((r) => ({ id: r.id, text: lesson(r.id), note: `${errorText(r.code)} (code: ${r.code ?? "unknown"})` }))} />
      <ResultList id="bulk-res-not" title={`Not attempted - not changed (${result.notAttempted.length})`} items={result.notAttempted.map((r) => ({ id: r.id, text: lesson(r.id), note: r.code ? `code: ${r.code}` : undefined }))} />
      {result.done.length > 0 && (
        <p className="text-hec-caption text-hec-ink-soft">
          {reviewCount > 0 ? `${reviewCount} ${reviewCount === 1 ? "is" : "are"} recorded for review. ` : ""}
          Every cancellation is recorded with your name and reason.
        </p>
      )}
      <Button size="lg" className="min-h-12 w-full sm:w-auto" onClick={onAgain}>
        {againLabel}
      </Button>
    </div>
  );
}

/** What bulk-cancel-sessions offers for a batch that needs a second administrator (its `approval`). */
export interface ApprovalOffer { rpc: "cancel_sessions_checked_bulk"; params: Record<string, unknown>; count: number }

// eslint-disable-next-line react-refresh/only-export-components
export function approvalOfferOf(body: any): ApprovalOffer | null {
  const a = body?.approval;
  if (!a || a.one_request !== true || a.rpc !== "cancel_sessions_checked_bulk" || !a.params || !Array.isArray(a.params.items) || a.params.items.length === 0) return null;
  return { rpc: "cancel_sessions_checked_bulk", params: a.params, count: a.params.items.length };
}

/**
 * D4 step 4 (review M-1): one request for the lessons of the batch that need a
 * second administrator, sent as the server listed them (ids, tokens, reasons).
 * Nothing is cancelled until another administrator approves it; the approval
 * then cancels them all at once and works out their bills.
 */
export function SendBatchForApproval({ offer }: { offer: ApprovalOffer }) {
  const [state, setState] = useState<{ busy: boolean; sent?: boolean; error?: string }>({ busy: false });
  const send = async () => {
    if (state.busy || state.sent) return;
    setState({ busy: true });
    const r = await requestApproval("session", offer.rpc, offer.params, null);
    setState("error" in r ? { busy: false, error: approvalErrorText(r.error.code, r.error.detail) } : { busy: false, sent: true });
  };
  return (
    <div role="status" className="space-y-2 rounded-hec-lg border border-hec-line bg-hec-sunken p-3 text-hec-small">
      {state.sent ? (
        <p>Sent: {offer.count} {offer.count === 1 ? "lesson waits" : "lessons wait"}, unchanged, until another administrator approves them in Automation, Approvals.</p>
      ) : (
        <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={state.busy} onClick={() => send()}>
          {state.busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Send {offer.count === 1 ? "this lesson" : `these ${offer.count} lessons`} for approval
        </Button>
      )}
      {state.error && <p role="alert" className="break-words">{state.error}</p>}
    </div>
  );
}

function ResultList({ id, title, items }: { id: string; title: string; items: Array<{ id: string; text: string; note?: string }> }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby={id} className="space-y-1">
      <h3 id={id} className="text-hec-small font-semibold">
        {title}
      </h3>
      <ul className="max-h-64 space-y-1 overflow-y-auto text-hec-small">
        {items.map((it) => (
          <li key={it.id} className="break-words rounded-hec-md border border-hec-line p-2">
            {it.text}
            {it.note ? <span className="block text-hec-caption text-hec-ink-soft">{it.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

