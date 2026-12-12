/**
 * QuestionBankPanel — Defend My Level's question bank (owner, 5 Dec 2026).
 *
 * The adaptive test asks only questions a teacher has checked. Here staff:
 *   - see how full the bank is, per level and skill, and whether the test is
 *     ready at each level (until it is, a child gets the old staged test);
 *   - have the assistant draft questions, then check each: Approve, Edit or
 *     Retire. Approving a draft makes it count at once while its level has
 *     few checked questions; after that it is asked unscored first (a trial)
 *     until 30 children have answered it;
 *   - (admins) re-measure every difficulty from the answers so far, which also
 *     says how often the test agrees with standardized results.
 * Every write goes through cefr-defense (bank_* actions), which checks the caller.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Sparkles, Plus, Check, Pencil, Archive, RotateCcw, Ruler, Volume2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, StatusBadge, Surface } from "@/components/aurelia";
import { cn } from "@/lib/utils";

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"];
const SKILLS = ["grammar", "vocabulary", "reading", "listening", "writing"];
const SKILL_LABEL: Record<string, string> = { grammar: "Grammar", vocabulary: "Vocabulary", reading: "Reading", listening: "Listening", writing: "Writing" };
const VIEWS: Array<{ key: string; label: string }> = [
  { key: "draft", label: "To check" },
  { key: "needs_review", label: "Needs a look" },
  { key: "live", label: "Checked (counts)" },
  { key: "pretest", label: "On trial (unscored)" },
  { key: "retired", label: "Retired" },
];

const invoke = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("cefr-defense", { body });
  if (error) {
    let detail = error.message;
    try { const b = await (error as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* keep */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

interface Draft {
  id?: string;
  kind: "mcq" | "writing";
  skill: string;
  cefr_level: string;
  prompt: string;
  passage: string;
  audio_script: string;
  options: string[];
  correct_index: number;
  explanation: string;
  expected_words: string;
}

const blank = (skill = "grammar", level = "A2"): Draft => ({
  kind: skill === "writing" ? "writing" : "mcq", skill, cefr_level: level, prompt: "", passage: "", audio_script: "",
  options: ["", "", "", ""], correct_index: 0, explanation: "", expected_words: "",
});
const fromItem = (it: any): Draft => ({
  id: it.id, kind: it.kind, skill: it.skill, cefr_level: it.cefr_level, prompt: it.prompt ?? "", passage: it.passage ?? "",
  audio_script: it.audio_script ?? "", options: Array.isArray(it.options) ? it.options.map(String) : ["", "", "", ""],
  correct_index: it.correct_index ?? 0, explanation: it.explanation ?? "", expected_words: it.expected_words ? String(it.expected_words) : "",
});

function ItemEditor({ draft, onCancel, onSaved }: { draft: Draft; onCancel: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(draft);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const save = useMutation({
    mutationFn: () => invoke({
      action: "bank_save",
      ...(d.id ? { id: d.id } : {}),
      item: { ...d, kind: d.skill === "writing" ? "writing" : "mcq", expected_words: d.expected_words ? Number(d.expected_words) : null },
    }),
    onSuccess: (res: any) => {
      if (res?.audio_error) {
        toast.warning(d.id ? "Question saved, but audio was not generated" : "Question added, but audio was not generated", {
          description: res.audio_error,
        });
      } else {
        toast.success(d.id ? "Question saved" : "Question added to the drafts");
      }
      onSaved();
    },
    onError: (e: any) => toast.error("Not saved", { description: e.message }),
  });
  const writing = d.skill === "writing";
  return (
    <div className="space-y-3 rounded-hec-md border border-hec-brass/40 p-3">
      <div className="flex flex-wrap gap-2">
        <Select value={d.cefr_level} onValueChange={(v) => set({ cefr_level: v })}>
          <SelectTrigger aria-label="Level" className="min-h-hec-target w-28"><SelectValue /></SelectTrigger>
          <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={d.skill} onValueChange={(v) => set({ skill: v, kind: v === "writing" ? "writing" : "mcq" })} disabled={!!d.id}>
          <SelectTrigger aria-label="Skill" className="min-h-hec-target w-36"><SelectValue /></SelectTrigger>
          <SelectContent>{SKILLS.map((k) => <SelectItem key={k} value={k}>{SKILL_LABEL[k]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {d.skill === "reading" && (
        <label className="block space-y-1 text-hec-small text-hec-ink">Passage
          <Textarea value={d.passage} onChange={(e) => set({ passage: e.target.value })} className="min-h-[90px]" />
        </label>
      )}
      {d.skill === "listening" && (
        <label className="block space-y-1 text-hec-small text-hec-ink">What the child hears (read aloud by the device; write two speakers as "Tom: ... Anna: ...")
          <Textarea value={d.audio_script} onChange={(e) => set({ audio_script: e.target.value })} className="min-h-[90px]" />
        </label>
      )}
      <label className="block space-y-1 text-hec-small text-hec-ink">{writing ? "Writing task" : "Question"}
        <Textarea value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} className="min-h-[60px]" />
      </label>
      {writing ? (
        <label className="block space-y-1 text-hec-small text-hec-ink">Words expected
          <Input type="number" min={5} max={400} value={d.expected_words} onChange={(e) => set({ expected_words: e.target.value })} className="min-h-hec-target w-28" />
        </label>
      ) : (
        <fieldset className="space-y-1.5">
          <legend className="text-hec-small text-hec-ink">Answers (tick the right one)</legend>
          {d.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name={`key-${d.id ?? "new"}`}
                aria-label={`Answer ${i + 1} is right`}
                checked={d.correct_index === i}
                onChange={() => set({ correct_index: i })}
                className="h-4 w-4"
              />
              <Input value={o} onChange={(e) => set({ options: d.options.map((x, j) => (j === i ? e.target.value : x)) })} className="min-h-hec-target" aria-label={`Answer ${i + 1}`} />
            </div>
          ))}
          <label className="block space-y-1 pt-1 text-hec-small text-hec-ink">Why it is right (staff only)
            <Input value={d.explanation} onChange={(e) => set({ explanation: e.target.value })} className="min-h-hec-target" />
          </label>
        </fieldset>
      )}
      {d.id ? (
        <p className="text-hec-caption text-hec-ink-soft">Changing a checked question makes it a new one: it is asked unscored again until children have answered it.</p>
      ) : null}
      <div className="flex gap-2">
        <Button className="min-h-hec-target" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save
        </Button>
        <Button variant="outline" className="min-h-hec-target" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function ItemCard({ it, selected, onSelect, onEdit, onDecide, onGenerateAudio, busy, generatingAudio }: {
  it: any; selected: boolean; onSelect: (v: boolean) => void; onEdit: () => void;
  onDecide: (d: "approve" | "retire" | "restore") => void;
  onGenerateAudio: () => void;
  busy: boolean;
  generatingAudio: boolean;
}) {
  return (
    <li className="space-y-2 rounded-hec-md border border-hec-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Checkbox checked={selected} onCheckedChange={(v) => onSelect(!!v)} aria-label="Select this question" />
        <StatusBadge tone="neutral">{it.cefr_level}</StatusBadge>
        <span className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">{SKILL_LABEL[it.skill] ?? it.skill}</span>
        {it.source === "ai_draft" ? <span className="text-hec-caption text-hec-ink-soft">drafted by the assistant</span> : null}
        {it.needs_review ? <StatusBadge tone="danger">Needs a look: stronger children get it wrong more often</StatusBadge> : null}
        {it.status !== "draft" && it.kind === "mcq" ? (
          <span className="text-hec-caption tabular-nums text-hec-ink-soft">
            difficulty {Number(it.difficulty).toFixed(2)} · {it.calibration_n} answers{it.calibration_n < 30 ? " (from its level so far)" : ""}
          </span>
        ) : null}
      </div>
      {it.passage ? <p className="whitespace-pre-line rounded-hec-sm bg-hec-sunken p-2 text-hec-small text-hec-ink">{it.passage}</p> : null}
      {it.audio_script ? (
        <div className="space-y-2 rounded-hec-sm bg-hec-sunken p-2 text-hec-small text-hec-ink">
          <p className="whitespace-pre-line italic">{it.audio_script}</p>
          {it.skill === "listening" && (
            <div className="flex flex-wrap items-center gap-2">
              {it.audio_url ? (
                <audio controls preload="none" src={it.audio_url} className="h-9 max-w-full" />
              ) : (
                <span className="text-hec-caption text-hec-ink-soft">No generated audio file yet</span>
              )}
              <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy || generatingAudio} onClick={onGenerateAudio}>
                {generatingAudio ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : it.audio_url ? <RefreshCw className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {it.audio_url && it.audio_ready ? "Regenerate audio" : "Generate audio"}
              </Button>
            </div>
          )}
        </div>
      ) : null}
      <p className="text-hec-body font-medium text-hec-ink">{it.prompt}</p>
      {Array.isArray(it.options) ? (
        <ol className="grid gap-1 sm:grid-cols-2">
          {it.options.map((o: string, i: number) => (
            <li key={i} className={cn("rounded-hec-sm border px-2 py-1 text-hec-small", i === it.correct_index ? "border-hec-success font-semibold text-hec-ink" : "border-hec-line text-hec-ink-soft")}>
              {i === it.correct_index ? "✓ " : ""}{o}
            </li>
          ))}
        </ol>
      ) : it.expected_words ? <p className="text-hec-caption text-hec-ink-soft">about {it.expected_words} words</p> : null}
      {it.explanation ? <p className="text-hec-caption text-hec-ink-soft">{it.explanation}</p> : null}
      <div className="flex flex-wrap gap-2">
        {(it.status === "draft" || it.needs_review) && (
          <Button size="sm" className="min-h-hec-target" disabled={busy} onClick={() => onDecide("approve")}>
            <Check className="h-4 w-4" />{it.needs_review ? "Keep it" : "Approve"}
          </Button>
        )}
        {it.status !== "retired" && (
          <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy} onClick={onEdit}><Pencil className="h-4 w-4" />Edit</Button>
        )}
        {it.status !== "retired" ? (
          <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy} onClick={() => onDecide("retire")}><Archive className="h-4 w-4" />Retire</Button>
        ) : (
          <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy} onClick={() => onDecide("restore")}><RotateCcw className="h-4 w-4" />Back to drafts</Button>
        )}
      </div>
    </li>
  );
}

export function QuestionBankPanel({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [view, setView] = useState("draft");
  const [level, setLevel] = useState("all");
  const [skill, setSkill] = useState("all");
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draftLevel, setDraftLevel] = useState("A2");
  const [draftSkill, setDraftSkill] = useState("grammar");
  const [draftCount, setDraftCount] = useState("5");

  const key = ["defense-bank", view, level, skill, offset];
  const { data, isLoading, error, refetch, isFetching } = useQuery<any>({
    queryKey: key,
    queryFn: () => invoke({ action: "bank_list", status: view, ...(level !== "all" ? { level } : {}), ...(skill !== "all" ? { skill } : {}), offset }),
  });
  const refresh = () => { setSelected(new Set()); qc.invalidateQueries({ queryKey: ["defense-bank"] }); };

  const decide = useMutation({
    mutationFn: (v: { ids: string[]; decision: "approve" | "retire" | "restore" }) => invoke({ action: "bank_review", ...v }),
    onSuccess: (d, v) => {
      toast.success(`${d.changed} question${d.changed === 1 ? "" : "s"} ${v.decision === "approve" ? "approved" : v.decision === "retire" ? "retired" : "back in the drafts"}`);
      refresh();
    },
    onError: (e: any) => toast.error("Not changed", { description: e.message }),
  });
  const draft = useMutation({
    mutationFn: () => invoke({ action: "bank_draft", level: draftLevel, skill: draftSkill, count: Number(draftCount) }),
    onSuccess: (d) => {
      toast.success(`${d.drafted} drafted for you to check${d.refused ? ` (${d.refused} failed the checks and were dropped)` : ""}`);
      setView("draft"); setOffset(0); refresh();
    },
    onError: (e: any) => toast.error("The assistant didn't draft any", { description: e.message }),
  });
  const calibrate = useMutation({
    mutationFn: () => invoke({ action: "bank_calibrate" }),
    onSuccess: (d) => {
      const s = d.summary;
      toast.success(`${s.items_updated} difficulties re-measured`, {
        description: `${s.promoted} trial questions now count, ${s.flagged} need a look.${s.agreement?.compared ? ` Against standardized results: ${s.agreement.exact}/${s.agreement.compared} the same level, ${s.agreement.within_one} within one.` : ""}`,
      });
      refresh();
    },
    onError: (e: any) => toast.error("Not re-measured", { description: e.message }),
  });

  const [generatingItemId, setGeneratingItemId] = useState<string | null>(null);
  const [batchAudioProgress, setBatchAudioProgress] = useState<string | null>(null);

  const generateItemAudio = useMutation({
    mutationFn: (id: string) => invoke({ action: "bank_generate_audio", id, force: true }),
    onMutate: (id) => setGeneratingItemId(id),
    onSuccess: () => { toast.success("Listening audio ready"); refresh(); },
    onError: (e: any) => toast.error("Could not generate audio", { description: e.message }),
    onSettled: () => setGeneratingItemId(null),
  });

  const generateMissingAudio = async () => {
    setBatchAudioProgress("Generating audio…");
    let totalGenerated = 0;
    try {
      for (let round = 0; round < 20; round++) {
        const res = await invoke({ action: "bank_generate_audio", limit: 10 });
        totalGenerated += Number(res.generated || 0);
        if (res.error && !res.generated) throw new Error(res.error);
        const rem = Number(res.remaining || 0);
        if (rem <= 0 || Number(res.generated || 0) === 0) {
          toast.success(
            totalGenerated
              ? `Generated audio for ${totalGenerated} listening question${totalGenerated === 1 ? "" : "s"}`
              : "All listening questions already have audio",
          );
          break;
        }
        setBatchAudioProgress(`Generated ${totalGenerated} (${rem} left)…`);
      }
      refresh();
    } catch (e: any) {
      toast.error("Audio generation stopped", { description: e.message });
      if (totalGenerated > 0) refresh();
    } finally {
      setBatchAudioProgress(null);
    }
  };

  const items: any[] = data?.items ?? [];
  const coverage = data?.coverage ?? {};
  const ready = data?.ready ?? {};
  const missingAudioCount = Number(data?.missing_audio_count ?? 0);
  const cell = (l: string, k: string) => coverage[l]?.[k] ?? { live: 0, pretest: 0, draft: 0 };
  const lastRun = data?.last_run;

  return (
    <Surface padding="md" className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Question bank</h2>
        <p className="text-hec-small text-hec-ink-soft">
          The adaptive test asks only questions a teacher has checked. A level is ready when the bank holds 60 checked questions in all and at least 8 at or next to that level; until then a child defending it gets the old three-stage test.
        </p>
      </div>

      {error ? (
        <ErrorState title="The question bank did not load" body={(error as Error).message} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-hec-caption">
            <thead>
              <tr className="text-left text-hec-ink-soft">
                <th className="py-1 font-medium">Level</th>
                {SKILLS.map((k) => <th key={k} className="font-medium">{SKILL_LABEL[k]}</th>)}
                <th className="font-medium">Test</th>
              </tr>
            </thead>
            <tbody>
              {LEVELS.map((l) => (
                <tr key={l} className="border-t border-hec-line text-hec-ink">
                  <td className="py-1 font-semibold">{l}</td>
                  {SKILLS.map((k) => {
                    const c = cell(l, k);
                    return (
                      <td key={k} className="tabular-nums" title={`${c.live} checked, ${c.pretest} on trial, ${c.draft} to check`}>
                        <span className="font-semibold">{c.live}</span>
                        <span className="text-hec-ink-soft"> · {c.pretest} · {c.draft}</span>
                      </td>
                    );
                  })}
                  <td>{isLoading ? "…" : ready[l] ? <StatusBadge tone="success">Adaptive</StatusBadge> : <span className="text-hec-ink-soft">Staged</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="pt-1 text-hec-caption text-hec-ink-soft">Each cell: checked · on trial · to check.</p>
          {missingAudioCount > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3">
              <p className="text-hec-small text-hec-ink">
                {missingAudioCount === 1
                  ? "1 listening question still needs a generated audio file so every browser sounds the same."
                  : `${missingAudioCount} listening questions still need generated audio files so every browser sounds the same.`}
              </p>
              <Button size="sm" variant="outline" className="min-h-hec-target" disabled={!!batchAudioProgress} onClick={() => { void generateMissingAudio(); }}>
                {batchAudioProgress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
                {batchAudioProgress ?? "Generate missing audio"}
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2 rounded-hec-md border border-hec-line p-3">
        <div className="space-y-1">
          <p className="text-hec-small font-medium text-hec-ink">Draft questions with the assistant</p>
          <div className="flex flex-wrap gap-2">
            <Select value={draftLevel} onValueChange={setDraftLevel}>
              <SelectTrigger aria-label="Level to draft" className="min-h-hec-target w-28"><SelectValue /></SelectTrigger>
              <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={draftSkill} onValueChange={setDraftSkill}>
              <SelectTrigger aria-label="Skill to draft" className="min-h-hec-target w-36"><SelectValue /></SelectTrigger>
              <SelectContent>{SKILLS.map((k) => <SelectItem key={k} value={k}>{SKILL_LABEL[k]}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={draftCount} onValueChange={setDraftCount}>
              <SelectTrigger aria-label="How many" className="min-h-hec-target w-20"><SelectValue /></SelectTrigger>
              <SelectContent>{["5", "10"].map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
            </Select>
            <Button className="min-h-hec-target" disabled={draft.isPending} onClick={() => draft.mutate()}>
              {draft.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Draft
            </Button>
          </div>
        </div>
        <Button variant="outline" className="min-h-hec-target" onClick={() => setEditing(blank(draftSkill, draftLevel))}><Plus className="h-4 w-4" />Write one myself</Button>
        {isAdmin && (
          <div className="ml-auto space-y-1 text-right">
            <Button variant="outline" className="min-h-hec-target" disabled={calibrate.isPending} onClick={() => calibrate.mutate()}>
              {calibrate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ruler className="h-4 w-4" />}Re-measure difficulty
            </Button>
            {lastRun ? (
              <p className="text-hec-caption text-hec-ink-soft">
                Last: {new Date(lastRun.created_at).toLocaleDateString("en-GB")}, {lastRun.items_updated} re-measured
                {lastRun.agreement?.compared ? `, ${lastRun.agreement.exact}/${lastRun.agreement.compared} match standardized results` : ""}
              </p>
            ) : <p className="text-hec-caption text-hec-ink-soft">Each test also re-measures its own questions.</p>}
          </div>
        )}
      </div>

      {editing && !editing.id && <ItemEditor draft={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}

      <div className="flex flex-wrap items-center gap-2">
        {VIEWS.map((v) => (
          <Button key={v.key} size="sm" variant={view === v.key ? "default" : "outline"} aria-pressed={view === v.key} className="min-h-hec-target"
            onClick={() => { setView(v.key); setOffset(0); setSelected(new Set()); }}>
            {v.label}
          </Button>
        ))}
        <Select value={level} onValueChange={(v) => { setLevel(v); setOffset(0); }}>
          <SelectTrigger aria-label="Filter by level" className="min-h-hec-target w-28"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All levels</SelectItem>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={skill} onValueChange={(v) => { setSkill(v); setOffset(0); }}>
          <SelectTrigger aria-label="Filter by skill" className="min-h-hec-target w-36"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All skills</SelectItem>{SKILLS.map((k) => <SelectItem key={k} value={k}>{SKILL_LABEL[k]}</SelectItem>)}</SelectContent>
        </Select>
        {/* A page of drafts read through is approved in one go: tick the page, untick any that need work. */}
        {items.length > 1 && (
          <Button size="sm" variant="outline" className="min-h-hec-target"
            onClick={() => setSelected(items.every((it) => selected.has(it.id)) ? new Set() : new Set(items.map((it) => it.id)))}>
            {items.every((it) => selected.has(it.id)) ? "Clear the ticks" : `Tick all ${items.length} on this page`}
          </Button>
        )}
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-hec-md bg-hec-sunken p-2">
          <span className="text-hec-small text-hec-ink">{selected.size} selected</span>
          {(view === "draft" || view === "needs_review") && (
            <Button size="sm" className="min-h-hec-target" disabled={decide.isPending} onClick={() => decide.mutate({ ids: [...selected], decision: "approve" })}>Approve selected</Button>
          )}
          {view !== "retired" ? (
            <Button size="sm" variant="outline" className="min-h-hec-target" disabled={decide.isPending} onClick={() => decide.mutate({ ids: [...selected], decision: "retire" })}>Retire selected</Button>
          ) : null}
        </div>
      )}

      {isLoading ? (
        <p className="flex items-center gap-2 text-hec-small text-hec-ink-soft"><Loader2 className="h-4 w-4 animate-spin" />Loading questions…</p>
      ) : !items.length ? (
        <p className="text-hec-small text-hec-ink-soft">Nothing here{level !== "all" || skill !== "all" ? " for these filters" : ""}.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((it) =>
            editing?.id === it.id ? (
              <li key={it.id}><ItemEditor draft={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} /></li>
            ) : (
              <ItemCard
                key={it.id}
                it={it}
                selected={selected.has(it.id)}
                onSelect={(v) => setSelected((s) => { const n = new Set(s); if (v) n.add(it.id); else n.delete(it.id); return n; })}
                onEdit={() => setEditing(fromItem(it))}
                onDecide={(d) => decide.mutate({ ids: [it.id], decision: d })}
                onGenerateAudio={() => generateItemAudio.mutate(it.id)}
                busy={decide.isPending}
                generatingAudio={generateItemAudio.isPending && generatingItemId === it.id}
              />
            ),
          )}
        </ul>
      )}
      {(offset > 0 || items.length === 50) && (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="min-h-hec-target" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button>
          <Button variant="outline" size="sm" className="min-h-hec-target" disabled={items.length < 50} onClick={() => setOffset(offset + 50)}>Next</Button>
        </div>
      )}
    </Surface>
  );
}
