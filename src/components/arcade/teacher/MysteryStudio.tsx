/**
 * Mystery Case Studio — Evidence-backed topic & higher-order thinking mystery builder for primary ELA/ESL.
 *
 * Lets teachers customize EVERY aspect of a classroom mystery (curriculum topic, language focus, Bloom's
 * higher-order thinking goal, atmosphere theme, GTA-style 4-Act intro, suspects, masked clues, decisive
 * contradiction, and Claim-Evidence-Reasoning reflection frame) with live automated fairness validation.
 *
 * Zero emoji; plain English; saves directly into the teacher's Question Sets so it plays in Case Files
 * and The Midnight Guest immediately.
 */
import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Compass, Plus, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { FOCUS } from "@/components/aurelia/shared";
import { BADGE_NEUTRAL, BADGE_WARN, BUTTON_BRASS, BUTTON_QUIET, BUTTON_SECONDARY, CARD } from "@/components/student/nova/ivory";
import type { CustomGameConfig } from "@/lib/arcade/customTemplate";
import {
  BLOOM_GOALS,
  MYSTERY_THEMES,
  TOPIC_BLUEPRINTS,
  cloneBlueprint,
  validateBlueprint,
  type BloomLevel,
  type BlueprintEvidence,
  type BlueprintSuspect,
  type MysteryBlueprint,
  type MysteryThemeId,
} from "@/lib/arcade/mysteryStudio";
import type { EvidenceKind } from "@/lib/arcade/casefiles/types";
import type { Question } from "@/lib/arcade/types";
import { cn } from "@/lib/utils";

const FIELD = cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 py-2 text-hec-small text-hec-ink", FOCUS);
const LABEL = "block text-hec-small font-medium text-hec-ink";

export interface MysteryStudioProps {
  canSave: boolean;
  onSave: (set: { id?: string; title: string; questions: Question[]; custom?: Record<string, unknown> | null }) => Promise<void>;
  onClose: () => void;
}

const EVIDENCE_KINDS: readonly { id: EvidenceKind; label: string }[] = [
  { id: "note", label: "Note" },
  { id: "log", label: "Time Log" },
  { id: "witness", label: "Witness" },
  { id: "photo", label: "Scene Photo" },
  { id: "letter", label: "Letter" },
  { id: "bill", label: "Receipt" },
];

export function MysteryStudio({ canSave, onSave, onClose }: MysteryStudioProps) {
  const [bp, setBp] = useState<MysteryBlueprint>(() => cloneBlueprint(TOPIC_BLUEPRINTS[0]));
  const [tab, setTab] = useState<"topic" | "story" | "suspects" | "clues" | "cer">("topic");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  const issues = useMemo(() => validateBlueprint(bp, 2), [bp]);
  const fair = issues.length === 0;
  const bloomMeta = BLOOM_GOALS.find((g) => g.id === bp.bloomLevel) ?? BLOOM_GOALS[0];

  const loadTemplate = (id: string) => {
    const found = TOPIC_BLUEPRINTS.find((b) => b.id === id);
    if (!found) return;
    setBp(cloneBlueprint(found));
    setStatus(`Loaded "${found.title}" starter blueprint. Customize any field below.`);
  };

  const updateSuspect = (idx: number, patch: Partial<BlueprintSuspect>) => {
    setBp((cur) => {
      const next = cur.suspects.map((s, i) => {
        if (patch.isCulprit === true) {
          return i === idx ? { ...s, ...patch, isCulprit: true } : { ...s, isCulprit: false };
        }
        return i === idx ? { ...s, ...patch } : s;
      });
      return { ...cur, suspects: next };
    });
  };

  const addSuspect = () => {
    if (bp.suspects.length >= 6) return;
    const n = bp.suspects.length + 1;
    const id = `s${Date.now().toString(36).slice(-4)}`;
    setBp((cur) => ({
      ...cur,
      suspects: [
        ...cur.suspects,
        {
          id,
          name: `Helper ${n}`,
          role: "class helper",
          about: "Helps out after lessons.",
          link: "Was near the hallway today.",
          motive: "Wanted to check the display.",
          publicAlibi: "I stayed in the courtyard.",
          interrogationQ: "Who saw you outside?",
          interrogationA: "Two classmates saw me by the bench.",
          isCulprit: false,
        },
      ],
      evidence: [
        ...cur.evidence,
        {
          id: `ev-${id}`,
          title: `Helper ${n} Witness Note`,
          kind: "witness",
          batch: 2,
          lines: [`Two classmates saw Helper ${n} in the courtyard.`],
          gist: `Helper ${n} was in the courtyard.`,
          clearsSuspectId: id,
          supportsAccusation: false,
        },
      ],
    }));
  };

  const removeSuspect = (idx: number) => {
    if (bp.suspects.length <= 3) return;
    const removed = bp.suspects[idx];
    setBp((cur) => {
      const nextSus = cur.suspects.filter((_, i) => i !== idx);
      if (!nextSus.some((s) => s.isCulprit)) nextSus[0] = { ...nextSus[0], isCulprit: true };
      const nextEv = cur.evidence.map((e) =>
        e.clearsSuspectId === removed.id ? { ...e, clearsSuspectId: undefined } : e,
      );
      return { ...cur, suspects: nextSus, evidence: nextEv };
    });
  };

  const updateEvidence = (idx: number, patch: Partial<BlueprintEvidence>) => {
    setBp((cur) => ({
      ...cur,
      evidence: cur.evidence.map((e, i) => {
        if (i !== idx) return e;
        const merged = { ...e, ...patch };
        // Keep clearing clues separate from accusing proof automatically
        if (merged.clearsSuspectId) merged.supportsAccusation = false;
        return merged;
      }),
    }));
  };

  const addEvidence = () => {
    if (bp.evidence.length >= 10) return;
    const id = `ev-${Date.now().toString(36).slice(-4)}`;
    setBp((cur) => ({
      ...cur,
      evidence: [
        ...cur.evidence,
        {
          id,
          title: "New Sealed Clue",
          kind: "note",
          batch: 1,
          lines: ["A short factual clue for students to inspect."],
          gist: "Shows a helpful fact.",
          supportsAccusation: true,
        },
      ],
    }));
  };

  const removeEvidence = (idx: number) => {
    if (bp.evidence.length <= 3) return;
    setBp((cur) => ({
      ...cur,
      evidence: cur.evidence.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async () => {
    if (!fair) return;
    setSaving(true);
    setStatus("");
    try {
      const custom: CustomGameConfig = {
        version: 1,
        setup: {
          modeId: "case_files",
          gameTitle: bp.title,
          storyTagline: bp.tagline,
          setting: bp.setting,
          storyTone: bp.allowMurderCover ? "murder" : "thriller",
          blackoutTitle: bp.brief[0] || bp.title,
          blackoutLine: bp.brief.slice(1).join(" ") || bp.mission,
          goalTitle: bp.mission,
          introActs: bp.introActs,
          readAloud: true,
          winHeadline: bp.caught,
          loseHeadline: bp.escaped,
        },
        mysteryBlueprint: bp,
      };
      const questions = bp.starterQuestions?.length
        ? bp.starterQuestions
        : TOPIC_BLUEPRINTS[0].starterQuestions ?? [];
      await onSave({
        title: `${bp.title} (${bp.topic.split(":")[0].trim()})`.slice(0, 120),
        questions,
        custom: custom as unknown as Record<string, unknown>,
      });
      setStatus(
        canSave
          ? "Saved! Pick this set in Case Files or The Midnight Guest to play your custom mystery."
          : "Ready to play on this visit!",
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not save this mystery set.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn(CARD, "space-y-5 border-2 border-hec-line-strong")} data-mystery-studio>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-hec-small font-semibold uppercase tracking-wider text-hec-ink-soft">
            Evidence-backed primary ELA / ESL authoring studio
          </p>
          <h3 className="font-display text-hec-h3 font-medium text-hec-ink">
            Custom Mystery Case Builder
          </h3>
          <p className="mt-1 max-w-3xl text-hec-small text-hec-ink-soft">
            Start from any curriculum blueprint below, then customize the topic, theme, 4-Act intro, suspects, masked clues, and higher-order thinking prompt. Every case is checked for fairness before you play.
          </p>
        </div>
        <button type="button" className={BUTTON_QUIET} onClick={onClose}>Close studio</button>
      </div>

      {/* Starter curriculum blueprints */}
      <div className="space-y-2">
        <p className="text-hec-small font-medium text-hec-ink">1. Choose a curriculum starter blueprint (or remix one)</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {TOPIC_BLUEPRINTS.map((item) => {
            const active = bp.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => loadTemplate(item.id)}
                className={cn(
                  "rounded-hec-md border p-3 text-left transition",
                  active
                    ? "border-hec-ink bg-hec-sunken shadow-sm"
                    : "border-hec-line bg-hec-raised hover:border-hec-line-strong",
                  FOCUS,
                )}
              >
                <span className="block text-xs font-semibold uppercase tracking-wide text-hec-ink-soft">
                  {MYSTERY_THEMES.find((t) => t.id === item.themeId)?.name}
                </span>
                <span className="mt-0.5 block text-hec-small font-semibold text-hec-ink">{item.title}</span>
                <span className="mt-1 block text-xs text-hec-ink-soft">{item.topic}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-2 border-y border-hec-line py-2" role="tablist" aria-label="Mystery Studio sections">
        {(
          [
            ["topic", "Topic & Thinking Goal"],
            ["story", "Theme & 4-Act Intro"],
            ["suspects", `Suspects (${bp.suspects.length})`],
            ["clues", `Masked Clues & Lie (${bp.evidence.length})`],
            ["cer", "Claim-Evidence-Reasoning"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-hec-small font-medium transition",
              tab === id ? "bg-hec-ink text-hec-paper" : "bg-hec-sunken text-hec-ink hover:bg-hec-line",
              FOCUS,
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Topic & Higher-Order Thinking */}
      {tab === "topic" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="ms-topic">Curriculum topic</label>
            <input id="ms-topic" className={cn(FIELD, "mt-1")} value={bp.topic} onChange={(e) => setBp({ ...bp, topic: e.target.value })} />
          </div>
          <div>
            <label className={LABEL} htmlFor="ms-lang">Target ESL / ELA language focus</label>
            <input id="ms-lang" className={cn(FIELD, "mt-1")} value={bp.languageFocus} onChange={(e) => setBp({ ...bp, languageFocus: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <p className={LABEL}>Higher-order thinking goal (Bloom's taxonomy)</p>
            <div className="mt-1.5 grid gap-2 md:grid-cols-3">
              {BLOOM_GOALS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() =>
                    setBp({
                      ...bp,
                      bloomLevel: g.id as BloomLevel,
                      cerPrompt: g.defaultCerPrompt,
                      cerFrame: g.defaultCerFrame,
                    })
                  }
                  className={cn(
                    "rounded-hec-md border p-3 text-left transition",
                    bp.bloomLevel === g.id ? "border-hec-ink bg-hec-sunken" : "border-hec-line bg-hec-raised",
                    FOCUS,
                  )}
                >
                  <span className="flex items-center gap-1.5 text-hec-small font-semibold text-hec-ink">
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {g.label}
                  </span>
                  <span className="mt-1 block text-xs text-hec-ink-soft">{g.teacherNote}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="md:col-span-2 flex items-center gap-3 rounded-hec-md border border-hec-line bg-hec-sunken/60 p-3">
            <input
              id="ms-murder"
              type="checkbox"
              checked={bp.allowMurderCover}
              onChange={(e) => setBp({ ...bp, allowMurderCover: e.target.checked })}
              className="h-4 w-4"
            />
            <label htmlFor="ms-murder" className="text-hec-small text-hec-ink">
              Allow optional "murder mystery" story toggle for our oldest classes only (automatically stays a harmless missing-item mystery for all primary classes).
            </label>
          </div>
        </div>
      )}

      {/* Tab 2: Theme & 4-Act GTA-Style Intro */}
      {tab === "story" && (
        <div className="space-y-4">
          <div>
            <p className={LABEL}>Visual atmosphere theme</p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {MYSTERY_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBp({ ...bp, themeId: t.id as MysteryThemeId })}
                  className={cn(
                    "rounded-hec-md border p-2.5 text-left transition",
                    bp.themeId === t.id ? "border-hec-ink bg-hec-sunken" : "border-hec-line bg-hec-raised",
                    FOCUS,
                  )}
                >
                  <span className="flex items-center gap-1.5 text-hec-small font-semibold text-hec-ink">
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-hec-ink-soft">{t.atmosphere}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="ms-title">Case title</label>
              <input id="ms-title" className={cn(FIELD, "mt-1")} value={bp.title} onChange={(e) => setBp({ ...bp, title: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="ms-setting">Setting & time</label>
              <input id="ms-setting" className={cn(FIELD, "mt-1")} value={bp.setting} onChange={(e) => setBp({ ...bp, setting: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="ms-tagline">Trailer tagline</label>
              <input id="ms-tagline" className={cn(FIELD, "mt-1")} value={bp.tagline} onChange={(e) => setBp({ ...bp, tagline: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="ms-mission">Detective mission (1 short sentence)</label>
              <input id="ms-mission" className={cn(FIELD, "mt-1")} value={bp.mission} onChange={(e) => setBp({ ...bp, mission: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <p className={LABEL}>4-Act Cinematic Intro Narration (read aloud in our studio voice while clues stay masked)</p>
            {([0, 1, 2, 3] as const).map((i) => (
              <div key={i}>
                <label className="text-xs font-medium text-hec-ink-soft" htmlFor={`ms-act-${i}`}>
                  Act {i + 1}: {["Scene & tension", "What disappeared", "Masked suspects & locks", "Listen closely mission"][i]}
                </label>
                <input
                  id={`ms-act-${i}`}
                  className={cn(FIELD, "mt-0.5")}
                  value={bp.introActs[i]}
                  onChange={(e) => {
                    const next: [string, string, string, string] = [...bp.introActs] as [string, string, string, string];
                    next[i] = e.target.value;
                    setBp({ ...bp, introActs: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Suspects */}
      {tab === "suspects" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-hec-small text-hec-ink-soft">
              Keep 3 to 6 suspects. Mark exactly one as the culprit; every other suspect needs one clearing clue in the next tab.
            </p>
            <button type="button" className={BUTTON_SECONDARY} disabled={bp.suspects.length >= 6} onClick={addSuspect}>
              <Plus className="h-4 w-4" aria-hidden="true" />Add suspect
            </button>
          </div>
          <div className="space-y-3">
            {bp.suspects.map((s, idx) => (
              <div key={s.id} className="rounded-hec-md border border-hec-line bg-hec-raised p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-hec-small font-semibold text-hec-ink">
                      <input
                        type="radio"
                        name="mystery-culprit"
                        checked={s.isCulprit}
                        onChange={() => updateSuspect(idx, { isCulprit: true })}
                      />
                      {s.isCulprit ? "Culprit" : "Innocent suspect"}
                    </label>
                  </div>
                  {bp.suspects.length > 3 && (
                    <button type="button" className={BUTTON_QUIET} onClick={() => removeSuspect(idx)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-2 md:grid-cols-3">
                  <input className={FIELD} aria-label="Suspect name" placeholder="Name" value={s.name} onChange={(e) => updateSuspect(idx, { name: e.target.value })} />
                  <input className={FIELD} aria-label="Suspect role" placeholder="Role (e.g. librarian)" value={s.role} onChange={(e) => updateSuspect(idx, { role: e.target.value })} />
                  <input className={FIELD} aria-label="Possible motive" placeholder="Possible motive" value={s.motive} onChange={(e) => updateSuspect(idx, { motive: e.target.value })} />
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  <input className={FIELD} aria-label="Public alibi" placeholder="Public alibi statement" value={s.publicAlibi} onChange={(e) => updateSuspect(idx, { publicAlibi: e.target.value })} />
                  <input className={FIELD} aria-label="Interrogation answer" placeholder="Answer when questioned" value={s.interrogationA} onChange={(e) => updateSuspect(idx, { interrogationA: e.target.value })} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Masked Clues & Contradiction */}
      {tab === "clues" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-hec-small text-hec-ink-soft">
              Batch 0 lies open at the scene; Batches 1 and 2 stay masked behind locks until teams answer questions to earn leads.
            </p>
            <button type="button" className={BUTTON_SECONDARY} disabled={bp.evidence.length >= 10} onClick={addEvidence}>
              <Plus className="h-4 w-4" aria-hidden="true" />Add clue
            </button>
          </div>
          <div className="space-y-2.5">
            {bp.evidence.map((ev, idx) => (
              <div key={ev.id} className="rounded-hec-md border border-hec-line bg-hec-raised p-3 space-y-2">
                <div className="grid gap-2 md:grid-cols-4">
                  <input className={FIELD} aria-label="Clue title" placeholder="Masked card title" value={ev.title} onChange={(e) => updateEvidence(idx, { title: e.target.value })} />
                  <select className={FIELD} aria-label="Clue type" value={ev.kind} onChange={(e) => updateEvidence(idx, { kind: e.target.value as EvidenceKind })}>
                    {EVIDENCE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                  <select className={FIELD} aria-label="Release timing" value={ev.batch} onChange={(e) => updateEvidence(idx, { batch: Number(e.target.value) as 0 | 1 | 2 })}>
                    <option value={0}>At the scene (open first)</option>
                    <option value={1}>Sealed Batch 1 (locked)</option>
                    <option value={2}>Twist Batch 2 (mid-game)</option>
                  </select>
                  <select
                    className={FIELD}
                    aria-label="What this clue proves"
                    value={ev.clearsSuspectId ?? (ev.supportsAccusation ? "__support__" : "")}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "__support__") updateEvidence(idx, { clearsSuspectId: undefined, supportsAccusation: true });
                      else if (!v) updateEvidence(idx, { clearsSuspectId: undefined, supportsAccusation: false });
                      else updateEvidence(idx, { clearsSuspectId: v, supportsAccusation: false });
                    }}
                  >
                    <option value="__support__">Supports accusation against culprit</option>
                    <option value="">Red herring / background clue</option>
                    {bp.suspects.filter((s) => !s.isCulprit).map((s) => (
                      <option key={s.id} value={s.id}>Clears {s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  <input
                    className={FIELD}
                    aria-label="Clue text"
                    placeholder="What the evidence card reads"
                    value={ev.lines[0] ?? ""}
                    onChange={(e) => updateEvidence(idx, { lines: [e.target.value] })}
                  />
                  <div className="flex gap-2">
                    <input
                      className={FIELD}
                      aria-label="Short takeaway"
                      placeholder="Short takeaway shown after reading"
                      value={ev.gist}
                      onChange={(e) => updateEvidence(idx, { gist: e.target.value })}
                    />
                    {bp.evidence.length > 3 && (
                      <button type="button" className={BUTTON_QUIET} onClick={() => removeEvidence(idx)} aria-label="Remove clue">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Decisive Contradiction */}
          <div className="rounded-hec-md border border-hec-line-strong bg-hec-sunken/70 p-3 space-y-2">
            <p className="text-hec-small font-semibold text-hec-ink">Decisive contradiction (breaks the culprit's alibi)</p>
            <div className="grid gap-2 md:grid-cols-2">
              <select
                className={FIELD}
                aria-label="Which culprit line is a lie"
                value={bp.contradiction.statementKind}
                onChange={(e) => setBp({ ...bp, contradiction: { ...bp.contradiction, statementKind: e.target.value as "public" | "interview" } })}
              >
                <option value="public">Contradicts culprit's public alibi</option>
                <option value="interview">Contradicts culprit's interview answer</option>
              </select>
              <select
                className={FIELD}
                aria-label="Which clue proves the lie"
                value={bp.contradiction.evidenceId}
                onChange={(e) => setBp({ ...bp, contradiction: { ...bp.contradiction, evidenceId: e.target.value } })}
              >
                {bp.evidence.filter((e) => !e.clearsSuspectId).map((e) => (
                  <option key={e.id} value={e.id}>Proved false by: {e.title}</option>
                ))}
              </select>
            </div>
            <input
              className={FIELD}
              aria-label="Why it proves a lie"
              placeholder="Explain why this clue breaks the culprit's alibi"
              value={bp.contradiction.why}
              onChange={(e) => setBp({ ...bp, contradiction: { ...bp.contradiction, why: e.target.value } })}
            />
          </div>
        </div>
      )}

      {/* Tab 5: Claim-Evidence-Reasoning (CER) */}
      {tab === "cer" && (
        <div className="space-y-3">
          <p className="text-hec-small text-hec-ink-soft">
            Research shows students gain deepest conceptual understanding when they explain <em>why</em> evidence supports their claim in their own words ({bloomMeta.thinkingVerb}).
          </p>
          <div>
            <label className={LABEL} htmlFor="ms-cer-prompt">Higher-order discussion question (shown on case debrief)</label>
            <input id="ms-cer-prompt" className={cn(FIELD, "mt-1")} value={bp.cerPrompt} onChange={(e) => setBp({ ...bp, cerPrompt: e.target.value })} />
          </div>
          <div>
            <label className={LABEL} htmlFor="ms-cer-frame">Spoken Claim-Evidence-Reasoning sentence frame</label>
            <input id="ms-cer-frame" className={cn(FIELD, "mt-1")} value={bp.cerFrame} onChange={(e) => setBp({ ...bp, cerFrame: e.target.value })} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="ms-say-frame">Accusation frame (keep ___ gap)</label>
              <input id="ms-say-frame" className={cn(FIELD, "mt-1")} value={bp.sayFrame} onChange={(e) => setBp({ ...bp, sayFrame: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="ms-say-ans">Solo sentence build (keep {"{name}"} placeholder)</label>
              <input id="ms-say-ans" className={cn(FIELD, "mt-1")} value={bp.sayAnswer} onChange={(e) => setBp({ ...bp, sayAnswer: e.target.value })} />
            </div>
          </div>
        </div>
      )}

      {/* Live Fairness Validator & Save */}
      <div className="rounded-hec-md border border-hec-line-strong bg-hec-sunken/80 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {fair ? (
              <span className={cn(BADGE_NEUTRAL, "inline-flex items-center gap-1.5")}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Fair case ready to play
              </span>
            ) : (
              <span className={cn(BADGE_WARN, "inline-flex items-center gap-1.5")}>
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                {issues.length} fairness check{issues.length === 1 ? "" : "s"} to fix
              </span>
            )}
            <span className="text-xs text-hec-ink-soft">
              <BookOpen className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              {bp.topic} · {bloomMeta.label.split("(")[0].trim()}
            </span>
          </div>
          <button type="button" className={BUTTON_BRASS} disabled={!fair || saving} onClick={() => void handleSave()} data-mystery-studio-save>
            {saving ? "Saving..." : "Save custom mystery set"}
          </button>
        </div>
        {!fair && (
          <ul className="list-disc pl-5 text-xs text-hec-ink">
            {issues.slice(0, 5).map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
        {status && <p role="status" className="text-hec-small font-medium text-hec-ink">{status}</p>}
      </div>
    </div>
  );
}
