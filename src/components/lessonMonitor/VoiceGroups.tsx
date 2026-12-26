import { useState } from "react";
import { Check, Loader2, Play, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { mmss, type ViewLine } from "@/lib/lessonMonitor";
import {
  VOICE_WORDING, groupsToName, linesOf, tappedIn, type GroupHint, type GroupRow, type GroupSpan, type LineVoice, type VoiceAnswer,
} from "@/lib/lessonMonitorVoices";
import { useNameVoiceGroup, type VoiceGroupRow } from "@/hooks/useLessonMonitor";
import { groupQuickYes, isRollCallGroup, waitWords } from "@/lib/voiceRollCall";

/**
 * "Voices in this lesson": the teacher names each voice group once (a child,
 * several voices, themself, or don't know). Every line of the group then
 * carries that name, and a named child with voiceprint consent becomes better
 * known to the voice engine (the lesson monitor server). The computer's suggestion is a question; nothing is
 * named until the teacher answers.
 *
 * A group made by the voice roll call or a daily reading (kind 'roll_call' / 'reading', 20261201170000) carries the
 * child the teacher TAPPED, not a guess: "Tapped as <child>", and why a reading waits. It follows the lesson report's
 * rule (quickYes): a filled one-tap "Yes" only for a reading nothing points away from; any other such group offers an
 * outline "Yes" once the teacher has played it (with no audio left, the tapped child is in the list instead). A
 * reading the lesson monitor named by itself says "Learned by itself". A group the mic-first rule named (kind 'mic_first',
 * 20261223110000: the child's own mic carried it and the child's own voice of this lesson agreed) says "Named by the child's
 * own mic and voice"; "Not this child" (any other answer) takes it back. Ordinary voice groups are as they were.
 */
export function VoiceGroups({ reportId, rows, voices, lines, kids, nameOf, play, hints, spans }: {
  reportId: string;
  rows: GroupRow[];
  voices: LineVoice[];
  lines: ViewLine[];
  kids: { id: string; name: string }[];
  nameOf: (id: string) => string;
  /** Absent when the lesson's audio is gone: the times are shown without a play button. */
  play?: (t: number, until?: number) => void;
  /** Where each group can be heard (body.voice.groups[].spans), so a group with no transcript line can still be listened to. */
  spans?: Map<string, GroupSpan[]>;
  /** The Lark engine's per-group mic and the children the mic board seated there (groupHints); older reports: none. */
  hints?: Map<string, GroupHint>;
}) {
  const name = useNameVoiceGroup();
  const [busy, setBusy] = useState<string | null>(null);
  // The groups the teacher has played here: a roll call or a doubtful reading offers "Yes" only after that.
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => new Set());
  const playOf = (group: string) => (play ? (t: number, until?: number) => {
    setPlayed((s) => (s.has(group) ? s : new Set(s).add(group)));
    play(t, until);
  } : undefined);
  const answer = async (group: string, a: VoiceAnswer | null, childId?: string) => {
    setBusy(group);
    try {
      await name.mutateAsync({ reportId, group, answer: a, childId });
    } catch (e) {
      toast.error(`Not saved: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };
  const open = rows.filter((r) => !r.answer).length;

  return (
    <section className="rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 space-y-3" aria-label="Voices in this lesson">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium text-hec-body text-hec-ink">Voices in this lesson</h3>
        <span className="text-hec-caption text-hec-ink-soft">{open ? `${open} to name` : "all named"}</span>
      </div>
      <p className="text-hec-small text-hec-ink-soft">{VOICE_WORDING.intro}</p>
      <p className="text-hec-caption text-hec-ink-faint">{VOICE_WORDING.groupMayMix}</p>
      <ul className="space-y-3">
        {groupsToName(rows).map((g) => {
          const idx = linesOf(voices, g.group_key);
          const tapped = tappedIn(voices, g.group_key);
          const hint = g.suggested_student ?? tapped;
          const done = g.answer !== null;
          const h = hints?.get(g.group_key);
          const seated = (h?.seated ?? []).filter((k) => k !== hint);
          const row = g as VoiceGroupRow;
          const fromRollCall = isRollCallGroup(row);
          // Ordinary groups keep their filled "Yes"; a roll call part or a reading follows the report's rule.
          const quick = !fromRollCall || groupQuickYes(row);
          // Something of the group can be played here: its moments, or a line of it.
          const audible = !!play && ((spans?.get(g.group_key) ?? []).length > 0 || idx.some((i) => !!lines[i]));
          const yes = hint && (quick || (audible && played.has(g.group_key))) ? hint : null;
          // The suggested child stays out of "Another child…" while "Yes" offers them or will once played; with
          // nothing to play, a doubtful group has no "Yes", so the child is in the list.
          const held = hint && (yes || audible) ? hint : null;
          const hear = playOf(g.group_key);
          return (
            <li key={g.group_key} className={cn("rounded-hec-md border p-3 space-y-2", done ? "border-hec-line bg-hec-sunken" : "border-hec-line-strong")}
              data-voice-group={g.group_key}>
              <div className="flex flex-wrap items-center gap-2 text-hec-small">
                <span className="font-medium text-hec-ink">Voice {g.group_key.slice(1)}</span>
                <span className="text-hec-ink-soft tabular-nums">{Math.round(g.seconds)} s, {g.line_count} line{g.line_count === 1 ? "" : "s"}</span>
                {done ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-hec-sm bg-hec-leaf-tint px-2 py-0.5 text-hec-caption text-hec-leaf">
                      <Check className="h-3 w-3" aria-hidden />
                      {g.answer === "child" && g.student_id ? nameOf(g.student_id)
                        : g.answer === "several" ? VOICE_WORDING.several : g.answer === "teacher" ? VOICE_WORDING.teacher : VOICE_WORDING.unknown}
                    </span>
                    {row.answer_source === "auto" ? (
                      <span className="text-hec-caption text-hec-ink-soft">
                        {row.kind === "mic_first" ? "Named by the child's own mic and voice" : "Learned by itself"}
                      </span>
                    ) : null}
                  </>
                ) : g.suggested_student ? (
                  <span className="rounded-hec-sm bg-hec-brass/10 px-2 py-0.5 text-hec-caption text-hec-ink">
                    {fromRollCall ? `Tapped as ${nameOf(g.suggested_student)}` : VOICE_WORDING.suggestion(nameOf(g.suggested_student))}
                  </span>
                ) : (
                  <span className="text-hec-caption text-hec-ink-faint">{VOICE_WORDING.notSure}</span>
                )}
              </div>
              {fromRollCall && !done ? (
                <p className="text-hec-caption text-hec-ink-soft" data-group-why={g.group_key}>
                  {row.kind === "reading" ? waitWords(row.wait_reason, hint ? nameOf(hint) : "this child")
                    : row.wait_reason ? `From the voice roll call. ${waitWords(row.wait_reason, hint ? nameOf(hint) : "this child")}`
                    : "From the voice roll call."}
                  {quick || yes ? "" : audible ? " Listen first: Yes appears once you have played it." : " Nothing to play: choose the child in the list only if you are sure."}
                </p>
              ) : null}
              {(spans?.get(g.group_key) ?? []).length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-small" data-group-spans={g.group_key}>
                  {(spans?.get(g.group_key) ?? []).map((sp, n) => hear ? (
                    <button key={n} type="button" onClick={() => hear(sp.a, sp.e)} aria-label={`Play ${n + 1}, ${mmss(sp.a)}`}
                      className="inline-flex items-center gap-0.5 tabular-nums text-hec-brass hover:underline">
                      <Play className="h-3 w-3" aria-hidden />Play {n + 1} <span className="text-hec-ink-soft">({mmss(sp.a)})</span>
                    </button>
                  ) : <span key={n} className="tabular-nums text-hec-ink-soft">{mmss(sp.a)}</span>)}
                </div>
              )}
              <ul className="space-y-0.5">
                {idx.map((i) => lines[i] && (
                  <li key={i} className="flex items-baseline gap-2 text-hec-small text-hec-ink">
                    {hear ? (
                      <button type="button" onClick={() => hear(lines[i].t)} aria-label={`Play ${mmss(lines[i].t)}`}
                        className="inline-flex shrink-0 items-center gap-0.5 tabular-nums text-hec-brass hover:underline">
                        <Play className="h-3 w-3" aria-hidden />{mmss(lines[i].t)}
                      </button>
                    ) : <span className="shrink-0 tabular-nums text-hec-ink-soft">{mmss(lines[i].t)}</span>}
                    <span className="min-w-0 break-words">{lines[i].text}</span>
                  </li>
                ))}
              </ul>
              {tapped && !done && !(fromRollCall && tapped === hint) && <p className="text-hec-caption text-hec-ink-faint">{VOICE_WORDING.tapped} ({nameOf(tapped)})</p>}
              {h?.enrol && !done && <p className="text-hec-caption text-hec-ink-faint">{VOICE_WORDING.voiceCard}</p>}
              {!done && h?.mic && seated.length > 0 && (
                <div className="flex flex-wrap items-center gap-2" data-seated-at={h.mic}>
                  <span className="text-hec-caption text-hec-ink-soft">{VOICE_WORDING.seatedAt(h.mic, h.seatedBy)}</span>
                  {seated.map((k) => (
                    <Button key={k} type="button" variant="secondary" size="sm" disabled={!!busy} onClick={() => void answer(g.group_key, "child", k)}>
                      {nameOf(k)}
                    </Button>
                  ))}
                </div>
              )}
              {done ? (
                <Button type="button" variant="outline" size="sm" disabled={busy === g.group_key} onClick={() => void answer(g.group_key, null)}>
                  <Undo2 className="h-4 w-4 mr-1" aria-hidden /> Change
                </Button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {busy === g.group_key && <Loader2 className="h-4 w-4 animate-spin text-hec-ink-soft" aria-label="Saving" />}
                  {yes && (
                    <Button type="button" size="sm" variant={quick ? "default" : "outline"} disabled={!!busy} onClick={() => void answer(g.group_key, "child", yes)}>
                      Yes, {nameOf(yes)}
                    </Button>
                  )}
                  <label className="inline-flex items-center gap-1 text-hec-small text-hec-ink">
                    <span className="sr-only">Another child</span>
                    <select className="min-h-9 rounded-hec-sm border border-hec-line bg-hec-surface px-2 text-hec-small"
                      value="" disabled={!!busy} onChange={(e) => e.target.value && void answer(g.group_key, "child", e.target.value)}>
                      <option value="">{held ? "Another child…" : seated.length ? VOICE_WORDING.someoneElse : "Which child…"}</option>
                      {kids.filter((k) => k.id !== held).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                    </select>
                  </label>
                  <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => void answer(g.group_key, "several")}>{VOICE_WORDING.several}</Button>
                  <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => void answer(g.group_key, "teacher")}>{VOICE_WORDING.teacher}</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={!!busy} onClick={() => void answer(g.group_key, "unknown")}>{VOICE_WORDING.unknown}</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
