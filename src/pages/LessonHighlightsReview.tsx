import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Hourglass, Info, Sparkles, Tv, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { ErrorState, NAME, Page, PageHeader, Section, SkeletonText, StatusBadge, TextLink } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { useLessonInfo } from "@/hooks/useLessonReport";
import { getAvatarUrl } from "@/lib/avatars";
import { givenName } from "@/lib/givenName";
import { cn } from "@/lib/utils";
import {
  classFigures, countCards, decisionSummary, earliestApprovedMs, fillInPanel, fillInResult, hanoiToday, headerTitle, isDropped, isMissingHighlights,
  onTvSentence, orderCards, planDecision, pollMs, primaryAction, pruneDropped, readDecision, refusalWords, runView, tagLine,
  tvWindow, whyLines,
  type CardRow, type RunRow,
} from "@/lib/lessonHighlights";

const db = supabase as any;

interface Kid { student_id: string; full_name: string; avatar_url: string | null }

/**
 * /teacher/lesson-highlights/:sessionId - the lesson's staff check the AI's highlight cards and show them on the
 * reception TV with one tap (docs/LESSON_HIGHLIGHTS_BUILD.md, WP2). Everything is read as the caller: the lesson's
 * staff see its run and cards, anyone else sees nothing (RLS). A card is the child's own words; this page never
 * edits them. Wording and decisions live in src/lib/lessonHighlights.ts.
 *
 * The database only moves a card draft -> approved | removed and approved <-> removed, never back to draft. So while a
 * card is a draft, x and Undo are this page's own state and "Show all on TV" sends both lists in one call; once a
 * card is approved or removed, x and Undo go through lesson_highlights_decide one card at a time.
 */
export default function LessonHighlightsReview() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const qc = useQueryClient();
  const lesson = useLessonInfo(sessionId);

  // The two queries poll by each other's cache, not by each other's variable: a reference both ways makes their types circular.
  const runKey = ["lesson-highlights", sessionId, "run"];
  const cardsKey = ["lesson-highlights", sessionId, "cards"];
  const run = useQuery<RunRow | null>({
    queryKey: runKey,
    enabled: !!sessionId,
    retry: false,
    queryFn: async (): Promise<RunRow | null> => {
      const { data, error } = await db.from("lesson_highlight_runs").select("status, reason, moments, stats").eq("session_id", sessionId).maybeSingle();
      if (error) throw error;
      return (data ?? null) as RunRow | null;
    },
    // No run row yet: ask again only for a lesson of today with no card (pollMs). A past lesson with no run never polls.
    refetchInterval: (q: any) => (q.state.error ? false
      : pollMs(q.state.data ?? null, qc.getQueryData<CardRow[]>(cardsKey)?.length ?? 0, lesson.data?.date, hanoiToday(Date.now())) || false),
  });
  const cards = useQuery<CardRow[]>({
    queryKey: cardsKey,
    enabled: !!sessionId,
    retry: false,
    queryFn: async (): Promise<CardRow[]> => {
      const { data, error } = await db.from("lesson_highlight_cards")
        .select("id, student_id, quote_en, quote_vi, tag, tag_word, source, why, status, show_until, t_start_ms, decided_at")
        .eq("session_id", sessionId);
      if (error) throw error;
      return (data ?? []) as CardRow[];
    },
    // While the run is live or judging the drafts are still arriving.
    refetchInterval: (q: any) => (q.state.error || qc.getQueryState(runKey)?.error ? false
      : pollMs(qc.getQueryData<RunRow | null>(runKey) ?? null, q.state.data?.length ?? 0, lesson.data?.date, hanoiToday(Date.now())) || false),
  });
  const roster = useQuery({
    queryKey: ["lesson-highlights", sessionId, "roster"],
    enabled: !!sessionId,
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<Kid[]> => {
      const { data, error } = await db.rpc("lesson_speaker_roster", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return (data ?? []) as Kid[];
    },
  });

  // Who was in the lesson (Present or Late): the children a highlight is drafted for.
  const present = useQuery({
    queryKey: ["lesson-highlights", sessionId, "present"],
    enabled: !!sessionId,
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await db.from("attendance").select("student_id, status").eq("session_id", sessionId);
      if (error) throw error;
      return ((data ?? []) as { student_id: string; status: string }[])
        .filter((a) => a.status === "Present" || a.status === "Late").map((a) => a.student_id);
    },
  });
  // A draft for each child present with no card yet, from the lines the teacher tied to them (the judge's fill-in).
  const fill = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("lesson-highlights-judge", {
        body: { session_id: sessionId, final: true, mode: "fill" },
      });
      if (error) {
        let body: unknown = null;
        try { body = await (error as any).context?.json?.(); } catch { /* not JSON */ }
        return fillInResult(body ?? { error: error.message });
      }
      return fillInResult(data);
    },
    onSuccess: async (r) => {
      if (r.tone === "success") toast.success(r.text); else if (r.tone === "info") toast.info(r.text); else toast.error(r.text);
      await Promise.all([cards.refetch(), run.refetch()]);
    },
    onError: () => toast.error("That did not work. Nothing was changed."),
  });

  // The CHILDREN whose draft the teacher has dropped but not yet sent (a judge rerun gives a child's draft a new id).
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  // A card the server refused, with why (kept for this visit only: the card itself is saved as removed).
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busyCard, setBusyCard] = useState<string | null>(null);

  const kids = useMemo(() => new Map((roster.data ?? []).map((k) => [k.student_id, k])), [roster.data]);
  const nameOf = (id: string) => givenName(kids.get(id)?.full_name) || "A child";
  const list = useMemo(() => orderCards(cards.data ?? [], nameOf), [cards.data, kids]); // eslint-disable-line react-hooks/exhaustive-deps

  const missing = isMissingHighlights(run.error as any) || isMissingHighlights(cards.error as any);
  const L = lesson.data;
  const now = Date.now();
  const win = L ? tvWindow(L.date, L.end_time, now) : null;
  const counts = countCards(list);
  const view = runView(run.data ?? null, counts);
  const figures = classFigures(run.data ?? null);
  const action = primaryAction(list, dropped);
  const namesReady = roster.isSuccess;
  const fillPanel = present.isSuccess && cards.isSuccess
    ? fillInPanel(present.data, (cards.data ?? []).map((c) => c.student_id)) : null;
  const approvedAtMs = earliestApprovedMs(list);
  const tvSentence = onTvSentence(win, {
    showUntil: list.find((c) => c.status === "approved")?.show_until, todayIso: hanoiToday(now), approvedAtMs,
  });

  const decide = useMutation({
    mutationFn: async (v: { approve: string[]; remove: string[] }) => {
      const { data, error } = await db.rpc("lesson_highlights_decide", { p_session: sessionId, p_approve: v.approve, p_remove: v.remove });
      if (error) throw error;
      return readDecision(data);
    },
  });

  const send = async (approve: string[], remove: string[]): Promise<boolean> => {
    try {
      const r = await decide.mutateAsync({ approve, remove });
      // An earlier refusal is cleared for every card sent again; a new one is recorded.
      setRefused((prev) => {
        const next = { ...prev };
        for (const id of [...approve, ...remove]) delete next[id];
        for (const x of r.refusedCards) next[x.card_id] = x.reason;
        return next;
      });
      const fresh = await cards.refetch();
      if (fresh.data) setDropped((prev) => pruneDropped(fresh.data!, prev));
      if (r.refused > 0) toast.warning(decisionSummary(r)); else toast.success(decisionSummary(r));
      return true;
    } catch (e: any) {
      toast.error("That did not go through. Nothing was changed.", { description: String(e?.message ?? "").slice(0, 160) || undefined });
      return false;
    }
  };

  // Plan from the server's own cards, read just now: a card someone else removed meanwhile is never approved again.
  const showAll = async () => {
    const fresh = await cards.refetch();
    if (!fresh.data) { toast.error("The highlights could not be read. Nothing was changed."); return; }
    const { approve, remove } = planDecision(fresh.data, dropped);
    if (approve.length + remove.length === 0) { toast.info("Nothing left to decide."); return; }
    await send(approve, remove);
  };

  const toggle = async (c: CardRow) => {
    if (c.status === "draft") {
      setDropped((prev) => { const n = new Set(prev); if (n.has(c.student_id)) n.delete(c.student_id); else n.add(c.student_id); return n; });
      return;
    }
    setBusyCard(c.id);
    await send(c.status === "removed" ? [c.id] : [], c.status === "approved" ? [c.id] : []);
    setBusyCard(null);
  };

  const title = L ? headerTitle(L.class_name, L.date, L.start_time, hanoiToday(now)) : "Lesson highlights";
  const loading = lesson.isLoading || run.isLoading || cards.isLoading;

  let body: JSX.Element;
  if (missing) {
    body = (
      <div role="status" className="flex items-start gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink">
        <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />
        <div className="space-y-1">
          <p className="font-medium">Lesson highlights are not switched on yet.</p>
          <p className="text-hec-ink-soft">Nothing is wrong with your lesson. The office is still setting this up; it will appear here when it is ready.</p>
          <p className="text-hec-ink-soft">Tính năng điểm nhấn buổi học chưa được bật. Khi sẵn sàng, nó sẽ hiện ở đây.</p>
        </div>
      </div>
    );
  } else if (lesson.isError || run.isError || cards.isError) {
    body = (
      <ErrorState title="The highlights could not be loaded" body="Nothing was changed. Nothing is on the TV because of this."
        onRetry={() => { void lesson.refetch(); void run.refetch(); void cards.refetch(); }}
        retrying={lesson.isFetching || run.isFetching || cards.isFetching} />
    );
  } else if (loading) {
    body = <div className="space-y-6"><SkeletonText heading lines={2} label="Loading the highlights" /><SkeletonText lines={4} /></div>;
  } else if (!L) {
    // Another class's teacher reads nothing: the lesson is not theirs to see.
    body = (
      <p className="border-t border-hec-line pt-6 text-hec-small text-hec-ink-soft">
        This lesson was not found, or it is not one of yours.
      </p>
    );
  } else {
    body = (
      <>
        <div role="status" aria-live="polite" aria-busy={view.kind === "live" || view.kind === "judging" || undefined}
          className={cn("flex items-start gap-3 rounded-hec-md border p-4 text-hec-small text-hec-ink",
            view.tone === "danger" ? "border-hec-danger/30 bg-hec-danger-tint" : "border-hec-line bg-hec-sunken")}>
          {(view.kind === "live" || view.kind === "judging") && <Hourglass aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />}
          <div className="space-y-1">
            <p className="font-medium">{view.title}</p>
            {view.body && <p>{view.body}</p>}
            {view.detail && (
              <details className="text-hec-ink-soft">
                <summary className="cursor-pointer">Details</summary>
                <p className="mt-1 break-words">{view.detail}</p>
              </details>
            )}
          </div>
        </div>

        {list.length > 0 && roster.isError && (
          <ErrorState className="mb-0" title="The children's names could not be loaded"
            body="Without names you cannot tell whose card is whose, so showing them on the TV is switched off until they load."
            onRetry={() => void roster.refetch()} retrying={roster.isFetching} />
        )}

        {list.length > 0 && (
          <Section title="Star sentences" as="h2" size="md"
            description="Each child's own words. Take off any you would not put on the TV, then show the rest.">
            <ul className="space-y-4">
              {list.map((c) => {
                const kid = kids.get(c.student_id);
                const name = nameOf(c.student_id);
                const drop = isDropped(c, dropped);
                const tag = tagLine(c.tag, c.tag_word);
                const why = whyLines(c.why);
                const refusal = refused[c.id] ? refusalWords(refused[c.id]) : null;
                const busy = busyCard === c.id || decide.isPending;
                return (
                  <li key={c.id} className={cn("rounded-hec-lg border p-4 sm:p-5", drop ? "border-hec-line bg-hec-sunken" : "border-hec-line bg-hec-paper")}>
                    <div className={cn("flex items-start gap-4", drop && "opacity-60")}>
                      {kid?.avatar_url
                        ? <img src={getAvatarUrl(kid.avatar_url) || undefined} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />
                        : <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-2xl font-bold text-hec-ink">{name.slice(0, 1)}</span>}
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink")} title={kid?.full_name}>{name}</p>
                        <p className={cn(NAME, "text-xl leading-snug text-hec-ink", drop && "line-through decoration-hec-ink-soft")}>&ldquo;{c.quote_en}&rdquo;</p>
                        {c.quote_vi ? <p className={cn(NAME, "text-hec-body text-hec-ink-soft")}>{c.quote_vi}</p> : null}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <StatusBadge tone="brass" icon={null} nowrap={false}>{tag.en}</StatusBadge>
                          <span className="text-hec-small text-hec-ink-soft">{tag.vi}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {c.status === "approved" && <StatusBadge tone="success" icon={Tv}>On the TV list</StatusBadge>}
                      {c.status === "removed" && <StatusBadge tone="neutral" icon={null}>Removed</StatusBadge>}
                      {c.status === "draft" && !drop && <StatusBadge tone="neutral" icon={null}>Will be shown</StatusBadge>}
                      {c.status === "draft" && drop && <StatusBadge tone="neutral" icon={null}>Dropped</StatusBadge>}
                      <Button type="button" variant="outline" size="sm" className="ml-auto min-h-hec-target"
                        disabled={busy} aria-busy={busyCard === c.id || undefined}
                        aria-label={`${drop ? "Undo" : "Remove"}: ${name}'s card`}
                        onClick={() => void toggle(c)}>
                        {drop ? <Undo2 aria-hidden="true" className="h-4 w-4" /> : <X aria-hidden="true" className="h-4 w-4" />}
                        {drop ? "Undo" : "Remove"}
                      </Button>
                    </div>

                    {refusal && (
                      <p role="alert" className="mt-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
                        {refusal.en}<span className="mt-1 block text-hec-ink-soft">{refusal.vi}</span>
                      </p>
                    )}

                    {why.length > 0 && (
                      <details className="mt-3 text-hec-small text-hec-ink-soft">
                        <summary className="cursor-pointer min-h-hec-target py-2">Why this one (staff only)</summary>
                        <dl className="mt-1 space-y-1">
                          {why.map((w) => (
                            <div key={w.key} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                              <dt className="font-medium text-hec-ink sm:w-40 sm:shrink-0">{w.label}</dt>
                              <dd className="min-w-0 break-words">{w.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        {fillPanel && (
          <div className="flex flex-col gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink sm:flex-row sm:items-start">
            <Sparkles aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">{fillPanel.title}</p>
              <p className="text-hec-ink-soft">{fillPanel.titleVi}</p>
              <p className="text-hec-ink-soft">{fillPanel.body}</p>
            </div>
            <Button type="button" variant="outline" className="min-h-hec-target shrink-0"
              disabled={fill.isPending} aria-busy={fill.isPending || undefined} onClick={() => fill.mutate()}>
              {fill.isPending ? "Looking…" : fillPanel.button}
            </Button>
          </div>
        )}

        {figures.length > 0 && list.length > 0 && (
          <p className="text-hec-small text-hec-ink-soft">Our class today: {figures.join(", ")}. These class figures go on the TV with the sentences; no child's own figures do.</p>
        )}

        {counts.approved > 0 && (
          <div role="status" className="flex items-start gap-3 rounded-hec-md border border-hec-leaf/30 bg-hec-leaf-tint p-4 text-hec-small text-hec-ink">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" />
            <div className="space-y-1">
              <p className="font-medium">{tvSentence.en}</p>
              <p className="text-hec-ink-soft">{tvSentence.vi}</p>
            </div>
          </div>
        )}

        {list.length > 0 && (counts.draft > 0 || counts.approved + counts.removed === 0) && (
          // The one primary button stays in reach on a phone.
          <div className="sticky bottom-0 z-10 -mx-4 border-t border-hec-line bg-hec-paper px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0">
            <Button type="button" size="lg" className="min-h-hec-target w-full whitespace-normal sm:w-auto"
              disabled={action.disabled || decide.isPending || !namesReady || cards.isFetching} aria-busy={decide.isPending || undefined}
              onClick={() => void showAll()}>
              <Tv aria-hidden="true" className="h-5 w-5" />
              {decide.isPending ? "Sending…" : action.label}
            </Button>
            <p className="mt-1 text-hec-small text-hec-ink-soft">{action.labelVi}. {action.hint}</p>
          </div>
        )}
      </>
    );
  }

  return (
    <Layout title="Lesson highlights">
      <Page variant="reading" className="max-w-3xl">
        <div className="space-y-4">
          <TextLink to={`/teacher/lesson-report/${sessionId}`}>
            <span className="inline-flex items-center gap-1"><ArrowLeft aria-hidden="true" className="h-4 w-4" /> Lesson report</span>
          </TextLink>
          <PageHeader title={title}
            description="The sentences the children said in English today. You decide what the reception TV shows." />
        </div>
        {body}
      </Page>
    </Layout>
  );
}
