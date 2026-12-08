/**
 * Admin > Fix it (owner, 8 Dec 2026: "i need every fix available through the app. a failed upload needs a reason and
 * a solution on the app").
 *
 * Every recent lesson with a problem, worst first: what happened, why, what to do, and one button. The rules are in
 * src/lib/ops/lessonHealth.ts (pure); the reads and calls in src/components/admin/fixit/data.ts. Every button is a
 * server function that checks everything again when pressed; none deletes audio or touches a transmitter. The one
 * that replaces a report asks first, because the old report and its voice answers go.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2, RefreshCw, Wrench } from "lucide-react";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonRows, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { actionResultWords, lessonHealth, type Issue, type IssueLevel } from "@/lib/ops/lessonHealth";
import {
  FIX_IT_DAYS, LESSONS_MIGRATION, SQL_EDITOR_URL, consentGaps, grantConsent, isMissingFunction, lessonsMigrationSql,
  readFixIt, retryRefused, startNow, type ConsentGap,
} from "@/components/admin/fixit/data";

const db = supabase as unknown;
const KEY = ["fix-it", "lessons"] as const;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

type Note = { ok: boolean; text: string };

const GROUPS: { level: IssueLevel; title: string; description: string }[] = [
  { level: "act", title: "Needs you", description: "Each of these is fixed by its button or by the step it names." },
  { level: "wait", title: "Waiting on the laptop or the server", description: "These carry on by themselves once the laptop or the server is back." },
  { level: "info", title: "For your information", description: "Nothing on this page can fix these; they explain what happened." },
];

export default function FixItTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => readFixIt(db, Date.now()), staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const health = useMemo(() => (q.data ? lessonHealth({ ...q.data, now: Date.now() }) : null), [q.data]);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [needsSql, setNeedsSql] = useState(false);
  const [remake, setRemake] = useState<Issue | null>(null);
  const [consentFor, setConsentFor] = useState<Issue | null>(null);

  const note = (key: string, n: Note) => setNotes((m) => ({ ...m, [key]: n }));
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const failedCall = (issue: Issue, e: unknown) => {
    if (isMissingFunction(e)) {
      setNeedsSql(true);
      note(issue.key, { ok: false, text: "This button needs a database update first: see the note at the top of the page." });
    } else {
      note(issue.key, { ok: false, text: errText(e) });
    }
  };

  const press = async (issue: Issue) => {
    const a = issue.action;
    if (!a) return;
    if (a.kind === "remake") { setRemake(issue); return; }
    if (a.kind === "consent") { setConsentFor(issue); return; }
    setBusy(issue.key);
    try {
      const j = a.kind === "retry_refused" ? await retryRefused(db, issue.recordingId) : await startNow(db, issue.recordingId, false);
      note(issue.key, actionResultWords(a.kind, j));
    } catch (e) {
      failedCall(issue, e);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const doRemake = async () => {
    const issue = remake;
    if (!issue) return;
    const j = await startNow(db, issue.recordingId, true); // a rejection keeps the dialog open and says so
    note(issue.key, actionResultWords("remake", j));
    refresh();
  };

  const issues = health?.issues ?? [];
  const working = health?.working ?? [];

  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow="Admin"
        title="Fix it"
        description={`Problems with lessons from the last ${FIX_IT_DAYS} days: what happened, why, and the button that fixes each. Nothing here deletes audio or touches a transmitter.`}
        actionsPlacement="title"
        actions={(
          <div className="flex">
            <Button variant="outline" size="sm" onClick={() => q.refetch()} disabled={q.isFetching} aria-busy={q.isFetching || undefined}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              {q.isFetching && !q.isLoading ? "Checking…" : "Check again"}
            </Button>
          </div>
        )}
      />

      {needsSql ? <MigrationNote /> : null}

      {q.isLoading ? (
        <SkeletonRows rows={4} label="Checking recent lessons" />
      ) : q.isError ? (
        <ErrorState title="The lessons could not be checked" body={errText(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} />
      ) : (
        <div className="space-y-10">
          {q.data?.failed.length ? (
            <p className="text-sm text-hec-ink-soft" role="status">
              Some checks could not be read ({q.data.failed.join(", ")}), so their problems are not listed. Press Check again.
            </p>
          ) : null}
          {!issues.length ? (
            <EmptyState icon={Wrench} title="Nothing needs fixing" body="Every lesson from the last two weeks has its report, or is on its way to one." />
          ) : null}
          {GROUPS.filter((g) => issues.some((i) => i.level === g.level)).map((g, gi) => {
            const list = issues.filter((i) => i.level === g.level);
            return (
              <Section key={g.level} title={g.title} description={g.description} divided={gi > 0}>
                <ul className="space-y-3">
                  {list.map((i) => (
                    <li key={i.key}>
                      <IssueCard issue={i} note={notes[i.key]} busy={busy === i.key} disabled={busy !== null} onPress={() => press(i)} />
                    </li>
                  ))}
                </ul>
              </Section>
            );
          })}
          {working.length ? (
            <Section title="Working now" description="Fine, just busy. No need to press anything.">
              <ul className="space-y-2">
                {working.map((w) => (
                  <li key={w.recordingId} className="text-sm"><span className="font-medium">{w.lesson}:</span> {w.text}</li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      )}

      <ConfirmDestructiveDialog
        open={!!remake}
        onOpenChange={(o) => { if (!o) setRemake(null); }}
        title={remake ? `Make the report for ${remake.lesson} again?` : "Make the report again?"}
        description="The old report is deleted, with any voice groups a teacher already named in it, and a new one is made with every mic. It usually takes up to two hours."
        keepLabel="Keep the old report"
        actionLabel="Make it again"
        busyLabel="Starting…"
        tone="confirm"
        onConfirm={doRemake}
      />
      {consentFor ? (
        <ConsentDialog
          issue={consentFor}
          onClose={() => setConsentFor(null)}
          onDone={(n) => { note(consentFor.key, n); setConsentFor(null); refresh(); }}
          onMissingSql={() => setNeedsSql(true)}
        />
      ) : null}
    </Page>
  );
}

function IssueCard({ issue, note, busy, disabled, onPress }: { issue: Issue; note?: Note; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Surface padding="sm" as="article" aria-label={`${issue.lesson}: ${issue.title}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-sm text-hec-ink-soft">
            <span className="font-medium text-foreground">{issue.lesson}</span>
            {issue.mic ? <StatusBadge tone="neutral" icon={null}>Mic {issue.mic}</StatusBadge> : null}
          </p>
          <h3 className="text-base font-semibold leading-snug">{issue.title}</h3>
          <p className="text-sm"><span className="text-hec-ink-soft">Why: </span>{issue.why}</p>
          <p className="text-sm"><span className="text-hec-ink-soft">What to do: </span>{issue.fix}</p>
          {note ? (
            <p role="status" className={`text-sm font-medium ${note.ok ? "text-emerald-700" : "text-red-700"}`}>{note.text}</p>
          ) : null}
        </div>
        {issue.action ? (
          <Button size="sm" className="shrink-0" onClick={onPress} disabled={disabled} aria-busy={busy || undefined}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Working…" : issue.action.label}
          </Button>
        ) : null}
      </div>
    </Surface>
  );
}

/** The new buttons' functions are not in the database yet: how to add them, without anyone's help. */
function MigrationNote() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await lessonsMigrationSql());
      setCopied("Copied. Paste it in the SQL editor and press Run, then come back and press the button again.");
    } catch (e) {
      setCopied(`Could not copy: ${errText(e)}`);
    }
  };
  return (
    <Surface tone="honey" padding="sm" className="mb-6" role="alert">
      <p className="font-medium">One database update is needed for this page's new buttons.</p>
      <p className="mt-1 text-sm">Copy the update, open the Supabase SQL editor, paste it and press Run. It only adds two functions; it changes nothing else. File: {LESSONS_MIGRATION}.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={copy}><Copy aria-hidden="true" className="h-4 w-4" />Copy SQL</Button>
        <Button size="sm" variant="outline" asChild>
          <a href={SQL_EDITOR_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open SQL editor</a>
        </Button>
      </div>
      {copied ? <p className="mt-2 text-sm" role="status">{copied}</p> : null}
    </Surface>
  );
}

const STATE_WORDS: Record<ConsentGap["state"], string> = {
  missing: "no consent on record",
  old_wording: "agreed to an older consent wording",
  withdrawn: "the parents WITHDREW consent earlier: tick only if they have agreed again",
};

function ConsentDialog({ issue, onClose, onDone, onMissingSql }: {
  issue: Issue; onClose: () => void; onDone: (n: Note) => void; onMissingSql: () => void;
}) {
  const gaps = useQuery({ queryKey: ["fix-it", "consent", issue.recordingId], queryFn: () => consentGaps(db, issue.recordingId), retry: false });
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [how, setHow] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const missingSql = gaps.isError && isMissingFunction(gaps.error);
  const list = gaps.data ?? [];
  const untickedLeft = list.length - ticked.size;

  const submit = async () => {
    setBusy(true);
    setProblem(null);
    try {
      for (const id of ticked) await grantConsent(db, id, how.trim());
      const j = await retryRefused(db, issue.recordingId);
      const words = actionResultWords("consent", j);
      if (words.ok) onDone({ ok: true, text: `Consent recorded for ${ticked.size} child${ticked.size === 1 ? "" : "ren"}. ${words.text}` });
      else { setProblem(words.text); gaps.refetch(); setTicked(new Set()); }
    } catch (e) {
      if (isMissingFunction(e)) onMissingSql();
      setProblem(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record consent: {issue.lesson}</DialogTitle>
          <DialogDescription>
            Tick only the children whose parents agreed to the lesson recording. Then the report is made again.
          </DialogDescription>
        </DialogHeader>
        {gaps.isLoading ? <SkeletonRows rows={3} label="Finding the children without consent" /> : null}
        {missingSql ? <p className="text-sm">This needs the database update named at the top of the page first. Close this and paste it.</p> : null}
        {gaps.isError && !missingSql ? <p className="text-sm text-red-700">{errText(gaps.error)}</p> : null}
        {gaps.data ? (
          list.length ? (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {list.map((g) => (
                <li key={g.studentId} className="flex items-start gap-3">
                  <Checkbox id={`fixit-consent-${g.studentId}`} checked={ticked.has(g.studentId)} disabled={busy}
                    onCheckedChange={(v) => setTicked((s) => { const n = new Set(s); if (v === true) n.add(g.studentId); else n.delete(g.studentId); return n; })} />
                  <Label htmlFor={`fixit-consent-${g.studentId}`} className="font-normal leading-snug">
                    <span className="font-medium">{g.name}</span>
                    <span className={`block text-xs ${g.state === "withdrawn" ? "text-red-700" : "text-hec-ink-soft"}`}>{STATE_WORDS[g.state]}</span>
                  </Label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Every child in this lesson has consent now. Press the button to make the report.</p>
          )
        ) : null}
        {list.length ? (
          <div className="space-y-1">
            <Label htmlFor="fixit-consent-how">How did the parents agree?</Label>
            <Input id="fixit-consent-how" value={how} onChange={(e) => setHow(e.target.value)} placeholder="For example: Zalo message, 8 Dec" disabled={busy} maxLength={300} />
          </div>
        ) : null}
        {list.length && ticked.size && untickedLeft > 0 ? (
          <p className="text-sm text-hec-ink-soft">{untickedLeft} child{untickedLeft === 1 ? " is" : "ren are"} not ticked, so the report still cannot be made for this lesson.</p>
        ) : null}
        {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} aria-busy={busy || undefined}
            disabled={busy || !gaps.data || (list.length > 0 && (ticked.size === 0 || !how.trim()))}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {list.length ? `Record consent (${ticked.size}) and make the report` : "Make the report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
