import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarOff, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { callFn } from "@/components/admin/session-guard/api";
import { BulkResultView, SendBatchForApproval, approvalOfferOf, type ApprovalOffer } from "@/components/admin/BulkSessionDelete";
import {
  OUTCOME_UNKNOWN_TEXT, UNKNOWN_OUTCOME_CODES, bulkRowIndex, errorText, isSessionRelatedQuery, longDate, normaliseBulkPreview,
  normaliseBulkResult, type BulkPreview, type BulkResult, type BulkRow,
} from "@/lib/sessionGuard";
import {
  CLOSED_DAYS_KEY, closeDays, closedReason, closedRuns, draftProblem, openDays, readClosedDays, runDates, splitForClosing,
  type ClosedRun, type Draft,
} from "@/lib/closedDays";
import { dayjs, nowBangkok } from "@/lib/date";

const EMPTY: Draft = { from: "", to: "", name_vi: "", name_en: "" };
const hm = (t?: string) => (t ? t.slice(0, 5) : "");
const message = (e: unknown) => String((e as { message?: string } | null)?.message ?? e);

/**
 * Closed days (docs/agents/calendar-sync.md). Closing a day marks it on every calendar and stops the timetable from
 * making lessons there. Its lessons are looked up first (bulk-cancel-sessions `preview`, which changes nothing) and are
 * cancelled only by the button that says so, through the same checked cancel as everywhere else. A lesson that took
 * place, or is already billed or paid, is listed and left alone. No message goes to any parent from here.
 */
export function ClosedDaysCard() {
  const qc = useQueryClient();
  const today = nowBangkok().format("YYYY-MM-DD");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [rows, setRows] = useState<Record<string, BulkRow>>({});
  const [result, setResult] = useState<BulkResult | null>(null);
  const [offer, setOffer] = useState<ApprovalOffer | null>(null);
  const [busy, setBusy] = useState<"check" | "close" | "cancel" | "open" | null>(null);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);
  const [saved, setSaved] = useState("");
  /** An existing closure being renamed or checked again: its dates stay as they are. */
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const inFlight = useRef(false);

  const until = dayjs(today).add(731, "day").format("YYYY-MM-DD");
  const list = useQuery({ queryKey: [CLOSED_DAYS_KEY, "admin", today], queryFn: () => readClosedDays(today, until) });
  const { data: classes } = useQuery({
    queryKey: ["classes", "active-names"],
    queryFn: async () => {
      const { data, error: e } = await supabase.from("classes").select("id, name").eq("is_active", true).order("name");
      if (e) throw e;
      return data;
    },
  });
  const className = (id?: string) => classes?.find((c) => c.id === id)?.name ?? "Class";
  const lessonText = (r: BulkRow) => `${longDate(r.date)}, ${hm(r.start_time)} - ${className(r.class_id)}`;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: [CLOSED_DAYS_KEY] });
    void qc.invalidateQueries({ predicate: (q) => isSessionRelatedQuery(q.queryKey) });
  };
  const clearAnswers = () => { setPreview(null); setResult(null); setOffer(null); setError(null); setSaved(""); setOpening(null); };
  const change = (patch: Partial<Draft>) => { setDraft((d) => ({ ...d, ...patch })); clearAnswers(); };
  const startAgain = () => { clearAnswers(); setDraft(EMPTY); setEditing(false); };

  const once = async (what: NonNullable<typeof busy>, work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(what);
    setError(null);
    try { await work(); } finally { inFlight.current = false; setBusy(null); }
  };

  const check = () => once("check", async () => {
    setSaved("");
    setResult(null);
    const res = await callFn("bulk-cancel-sessions", { step: "preview", date_from: draft.from, date_to: draft.to });
    if (!res.ok) { setPreview(null); setError({ title: "The lessons could not be checked. Nothing was changed.", text: errorText(res.error.code, res.error.message) }); return; }
    const p = normaliseBulkPreview(res.data);
    setPreview(p);
    setRows(bulkRowIndex(p));
  });

  const plan = splitForClosing(preview);
  const toCancel = plan.cancel;
  const leftAlone = [
    ...plan.leave.map((l) => ({ id: l.row.id, text: `${lessonText(l.row)}: ${l.why ?? errorText(l.code)}` })),
    ...(preview?.preview_failed ?? []).map((f) => ({ id: f.id, text: `A lesson: could not be checked (${errorText(f.code)})` })),
  ];

  /** The day is closed first, so nothing makes a lesson there while the others are being cancelled. */
  const close = (cancel: boolean) => once(cancel ? "cancel" : "close", async () => {
    if (!preview) return;
    const run: Draft = { ...draft, name_vi: draft.name_vi.trim(), name_en: draft.name_en.trim() };
    try { await closeDays(run); } catch (e) { setError({ title: "The day was not closed. Nothing was changed.", text: message(e) }); return; }
    setSaved(`${runDates(run)} ${run.from === run.to ? "is" : "are"} closed: ${run.name_en}.`);
    if (cancel && toCancel.length > 0) {
      const res = await callFn("bulk-cancel-sessions", {
        step: "confirm", batch_id: preview.batch_id, reason: closedReason(run), date_from: run.from, date_to: run.to,
        items: toCancel.map((r) => ({ id: r.id, token: r.token })),
      });
      setOffer(approvalOfferOf(res.ok ? res.data : res.error));
      if (!res.ok) {
        const unknown = UNKNOWN_OUTCOME_CODES.has(res.error.code);
        setError({
          title: unknown ? "It is not known which lessons were cancelled." : "The lessons were not cancelled.",
          text: unknown ? `${OUTCOME_UNKNOWN_TEXT} Check these days again: lessons already cancelled are no longer listed.` : errorText(res.error.code, res.error.message),
        });
      } else setResult(normaliseBulkResult(res.data));
    }
    setPreview(null);
    refresh();
  });

  const open = (run: ClosedRun, lessonsAgain: boolean) => once("open", async () => {
    try { await openDays(run.from, run.to, lessonsAgain); } catch (e) { setError({ title: "The day was not opened.", text: message(e) }); return; }
    setOpening(null);
    setSaved(`${runDates(run)} ${run.days === 1 ? "is" : "are"} open again. ${lessonsAgain ? "The timetable adds the lessons it had left out at its next daily run." : "No lesson was added."} Cancelled lessons stay cancelled.`);
    refresh();
  });

  const problem = draftProblem(draft, today);
  const runs = closedRuns(list.data ?? []);
  const field = "min-h-11";

  return (
    <div className="space-y-5">
      <section aria-labelledby="closed-list-h" className="space-y-2">
        <h3 id="closed-list-h" className="text-hec-small font-semibold text-hec-ink">Days closed from today on</h3>
        {list.isLoading ? <SkeletonRows rows={2} figure={false} label="Loading the closed days" /> : list.isError ? (
          <ErrorState title="The closed days could not be loaded" body="Nothing was changed." onRetry={() => { void list.refetch(); }} retrying={list.isFetching} />
        ) : runs.length === 0 ? <p className="text-hec-small text-hec-ink-soft">None yet.</p> : (
          <ul className="space-y-2">
            {runs.map((run) => (
              <li key={run.from} className="space-y-3 rounded-hec-md border border-hec-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-hec-body font-semibold text-hec-ink">{run.name_vi}</p>
                    <p className="break-words text-hec-small text-hec-ink-soft">{run.name_en} <span className="tabular-nums">({runDates(run)})</span></p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className={field} disabled={busy !== null}
                      onClick={() => { clearAnswers(); setDraft({ from: run.from, to: run.to, name_vi: run.name_vi, name_en: run.name_en }); setEditing(true); }}>
                      Rename or check lessons
                    </Button>
                    <Button variant="outline" className={field} disabled={busy !== null} aria-expanded={opening === run.from}
                      onClick={() => setOpening((o) => (o === run.from ? null : run.from))}>
                      Open again
                    </Button>
                  </div>
                </div>
                {opening === run.from ? (
                  <div className="space-y-3 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink">
                    <p>Cancelled lessons stay cancelled. May the timetable add the lessons it left out because of this closure?</p>
                    <div className="flex flex-wrap gap-2">
                      <Button className={field} disabled={busy !== null} onClick={() => open(run, false)}>Open, add no lessons</Button>
                      <Button variant="outline" className={field} disabled={busy !== null} onClick={() => open(run, true)}>Open and add those lessons</Button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!problem) void check(); }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-hec-small font-semibold text-hec-ink">{editing ? `Closed: ${runDates(draft)}` : "Close a day"}</h3>
          {editing ? <Button type="button" variant="link" className="min-h-11 px-0" disabled={busy !== null} onClick={startAgain}>Close another day instead</Button> : null}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="closed-from">First day</Label>
            <Input id="closed-from" type="date" min={today} className={field} value={draft.from} disabled={busy !== null || editing}
              onChange={(e) => change({ from: e.target.value, to: !draft.to || draft.to < e.target.value ? e.target.value : draft.to })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="closed-to">Last day</Label>
            <Input id="closed-to" type="date" min={draft.from || today} className={field} value={draft.to} disabled={busy !== null || editing} onChange={(e) => change({ to: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="closed-vi">Name in Vietnamese</Label>
            <Input id="closed-vi" lang="vi" maxLength={80} placeholder="Tết Nguyên đán" className={field} value={draft.name_vi} disabled={busy !== null} onChange={(e) => change({ name_vi: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="closed-en">Name in English</Label>
            <Input id="closed-en" maxLength={80} placeholder="Lunar New Year" className={field} value={draft.name_en} disabled={busy !== null} onChange={(e) => change({ name_en: e.target.value })} />
          </div>
        </div>
        <p id="closed-help" className="text-hec-caption text-hec-ink-soft">
          {problem || "Next you see the lessons on these days. Nothing changes until you choose."} Families see the day in their calendar; no message is sent.
        </p>
        {!preview && !result ? (
          <Button type="submit" size="lg" className="min-h-12 w-full sm:w-auto" disabled={!!problem || busy !== null} aria-describedby="closed-help">
            {busy === "check" ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {busy === "check" ? "Checking the lessons..." : "Check the lessons on these days"}
          </Button>
        ) : null}
      </form>

      {saved ? <p role="status" className="rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint p-3 text-hec-small text-hec-ink">{saved}</p> : null}
      {error ? (
        <div role="alert" className="space-y-1 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />{error.title}</p>
          <p className="break-words">{error.text}</p>
        </div>
      ) : null}
      {offer ? <SendBatchForApproval offer={offer} /> : null}

      {preview ? (
        <div className="space-y-4">
          <LessonList id="closed-cancel-h" title={`Lessons on these days (${toCancel.length})`} empty="There are no lessons to cancel on these days."
            items={toCancel.map((r) => ({ id: r.id, text: lessonText(r) }))} />
          {leftAlone.length > 0 ? (
            <LessonList id="closed-alone-h" title={`Left as they are (${leftAlone.length})`} empty="" items={leftAlone} />
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button variant="ghost" size="lg" className="min-h-12" disabled={busy !== null} onClick={clearAnswers}>Go back</Button>
            <Button variant={toCancel.length ? "outline" : "default"} size="lg" className="min-h-12" disabled={busy !== null} onClick={() => close(false)}>
              {busy === "close" ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {toCancel.length ? "Close, keep the lessons" : editing ? "Save" : "Close these days"}
            </Button>
            {toCancel.length > 0 ? (
              <Button variant="destructive" size="lg" className="min-h-12" disabled={busy !== null} onClick={() => close(true)}>
                {busy === "cancel" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CalendarOff aria-hidden="true" />}
                {busy === "cancel" ? "Cancelling..." : `Close and cancel ${toCancel.length} ${toCancel.length === 1 ? "lesson" : "lessons"}`}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {result ? <BulkResultView result={result} rows={rows} className={className} onAgain={startAgain} againLabel="Done" onRefreshed={refresh} /> : null}
    </div>
  );
}

function LessonList({ id, title, items, empty }: { id: string; title: string; items: Array<{ id: string; text: string }>; empty: string }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h4 id={id} className="text-hec-small font-semibold text-hec-ink">{title}</h4>
      {items.length === 0 ? <p className="text-hec-small text-hec-ink-soft">{empty}</p> : (
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-hec-md border border-hec-line p-2 text-hec-small text-hec-ink">
          {items.map((it) => <li key={it.id} className="break-words px-1 py-1">{it.text}</li>)}
        </ul>
      )}
    </section>
  );
}
