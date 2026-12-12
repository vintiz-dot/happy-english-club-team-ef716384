import { useEffect, useMemo, useState } from "react";
import { Check, Mic } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMicMap } from "@/hooks/useMicMap";
import { byMic, isMic, MAX_PER_MIC, micCounts, micFull, setSeat, shownMics, type Mic as MicN, type Seating } from "@/lib/micMap";
import { suggestionSummary } from "@/lib/micBoardSuggest";

/**
 * Who sits at which Lark mic. Nothing is carried over from earlier lessons (children change seats every
 * lesson). After class, once the lesson's report exists, each child's mic is suggested from where their voice
 * was heard (src/lib/micBoardSuggest.ts), marked as a guess, for the teacher to check and confirm. The
 * teacher taps a mic under each child and confirms (about 10 seconds). Skipping
 * is fine: a child with no seat is searched for in the whole class. Never
 * blocks recording.
 *
 * `afterClass` (owner, 30 Nov 2026): the same board on "Add Lark mics", after the lesson, named the seating
 * chart. Shown as set in class, or set there when it was not: the lesson monitor counts a seat saved after the
 * lesson for the whole lesson (multimic.seats_in_lesson).
 */
/**
 * Taps not yet confirmed are kept on this device for the lesson (owner, 9 Dec 2026, Mars: the chart set in class was
 * asked for again at the Lark upload). A reload, another tab or the after-class board starts from them.
 */
const draftKey = (sessionId: string) => `hec-mic-draft:${sessionId}`;
function readDraft(sessionId: string): Seating {
  try {
    const v = JSON.parse(window.localStorage.getItem(draftKey(sessionId)) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).filter(([, m]) => m === null || isMic(m))) as Seating;
  } catch { return {}; }
}
function writeDraft(sessionId: string, taps: Seating | null) {
  try {
    if (taps && Object.keys(taps).length) window.localStorage.setItem(draftKey(sessionId), JSON.stringify(taps));
    else window.localStorage.removeItem(draftKey(sessionId));
  } catch { /* private window: the taps stay on screen only */ }
}

export function MicMapBoard({ sessionId, classId, afterClass = false, onSaved }: { sessionId: string; classId?: string; afterClass?: boolean; onSaved?: () => void }) {
  const map = useMicMap(sessionId, classId);
  const [draft, setDraft] = useState<Seating>({});
  // The teacher's own taps (kept on this device until confirmed); they win over a suggestion.
  const [taps, setTaps] = useState<Seating>(() => readDraft(sessionId));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState(false);

  const ids = useMemo(() => map.kids.map((k) => k.student_id), [map.kids]);
  // Start the draft from what was confirmed, else from last lesson's seating; keep what the teacher already tapped.
  useEffect(() => {
    setDraft((d) => Object.fromEntries(ids.map((id) => [id, id in d ? d[id] : id in taps ? taps[id] : (map.current[id] ?? map.suggested[id] ?? null)])));
  }, [ids, map.current, map.suggested]); // eslint-disable-line react-hooks/exhaustive-deps

  if (map.unavailable || map.loading || !ids.length) return null;
  const name = (id: string) => map.kids.find((k) => k.student_id === id)?.full_name ?? "a child";

  if (map.confirmed && !editing) {
    const g = byMic(ids, map.current);
    return (
      <section aria-labelledby="mm-h" className="space-y-2 rounded-hec-lg border border-hec-line p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 id="mm-h" className="text-lg font-semibold flex items-center gap-2"><Mic className="h-5 w-5" aria-hidden /> {afterClass ? "Seating chart" : "Mic map"}</h3>
          <Button variant="outline" className="min-h-11" onClick={() => setEditing(true)}>Change</Button>
        </div>
        {afterClass ? <p className="text-sm text-hec-ink-soft">Who sat at which Lark mic in this lesson. Change it if it is wrong: what you save now counts for the whole lesson.</p> : null}
        <ul className="text-sm text-hec-ink-soft space-y-0.5">
          {shownMics(Object.values(map.current)).map((m) => <li key={m} className="break-words">Mic {m}: {g.mics[m].map(name).join(", ") || "nobody"}</li>)}
          {g.unseated.length ? <li className="break-words">No mic: {g.unseated.map(name).join(", ")}</li> : null}
        </ul>
      </section>
    );
  }
  if (skipped && !editing) {
    return <p className="text-sm text-hec-ink-soft">{afterClass ? "Seating chart skipped." : "Mic map skipped."} <button type="button" className="underline min-h-11" onClick={() => setSkipped(false)}>Set it now</button></p>;
  }

  // On a re-confirm only the children whose mic changed get a new row.
  const changed: Seating = Object.fromEntries(Object.entries(draft).filter(([id, m]) => m && map.current[id] !== m));
  const confirm = async () => {
    const rows = editing ? changed : draft;
    if (!Object.values(rows).some((m) => !!m)) { toast.message("Tap a mic for at least one child first."); return; }
    setBusy(true);
    const err = await map.confirm(rows);
    setBusy(false);
    if (err) { toast.error(`${afterClass ? "Seating chart" : "Mic map"} not saved: ${err}`); return; }
    writeDraft(sessionId, null);
    setTaps({});
    setEditing(false);
    toast.success(afterClass ? "Seating chart saved for this lesson." : "Mic map saved for this lesson. The Lark upload uses it.");
    onSaved?.();
  };
  const tap = (id: string, m: MicN) => {
    const next = setSeat(draft, id, m);
    setDraft(next);
    if (!editing) { const t = { ...taps, [id]: next[id] }; setTaps(t); writeDraft(sessionId, t); }
  };

  // Labels only while nothing is confirmed for this lesson and the draft still holds the suggestion.
  const showSuggestion = (id: string) => !editing && !map.confirmed && !(id in taps) && !!map.suggestions[id]?.mic && draft[id] === map.suggestions[id].mic;
  const tappedEarlier = !editing && !map.confirmed && Object.values(taps).some((m) => !!m);
  const choices = shownMics([...Object.values(draft), ...Object.values(map.current)]);
  const counts = micCounts(draft);
  const sum = !editing && !map.confirmed ? suggestionSummary(map.suggestions) : null;

  return (
    <section aria-labelledby="mm-h" className="space-y-3 rounded-hec-lg border border-hec-line p-3">
      <h3 id="mm-h" className="text-lg font-semibold flex items-center gap-2"><Mic className="h-5 w-5" aria-hidden /> {afterClass ? (editing ? "Seating chart" : "Seating chart: not set in class") : "Mic map"}</h3>
      <p className="text-sm text-hec-ink-soft">{afterClass
        ? "Tap the Lark mic each child sat at during the lesson, then confirm. It counts for the whole lesson and helps the lesson monitor tell the children apart. Children you leave without a mic are still found."
        : "Tap the mic each child is sitting at, then confirm. Children you leave without a mic are still found."}</p>
      {tappedEarlier ? (
        <p className="text-sm text-hec-ink" data-board-draft>Filled in from the seats you tapped earlier on this computer. Check them, then press Confirm to save.</p>
      ) : null}
      {sum && sum.guesses ? (
        <p className="text-sm text-hec-ink" data-board-suggested>
          Filled in from the voices heard in this lesson: <strong>{sum.guesses} {sum.guesses === 1 ? "guess" : "guesses"} to check</strong>{sum.none ? `, ${sum.none} not heard clearly enough to place` : ""}. Change any that are wrong, then confirm.
        </p>
      ) : null}
      <ul className="space-y-2">
        {map.kids.map((k) => (
          <li key={k.student_id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-32 break-words">
              <span className="font-medium">{k.full_name}</span>
              {showSuggestion(k.student_id) ? (
                <span className={cn("block text-xs", map.suggestions[k.student_id].guess ? "text-hec-warn" : "text-hec-ink-soft")}
                  data-seat-source={map.suggestions[k.student_id].source}>
                  {map.suggestions[k.student_id].guess ? "Guess: " : ""}{map.suggestions[k.student_id].why}
                </span>
              ) : null}
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label={`Mic for ${k.full_name}`}>
              {choices.map((m) => {
                const selected = draft[k.student_id] === m;
                const full = micFull(draft, m, k.student_id);
                const disabled = full && !selected;
                const count = counts[m] ?? 0;
                return (
                  <button key={m} type="button" aria-pressed={selected} disabled={disabled}
                    aria-label={disabled ? `Mic ${m} (full, ${count}/${MAX_PER_MIC})` : selected ? `Mic ${m} (selected)` : `Mic ${m}`}
                    onClick={() => tap(k.student_id, m)}
                    className={cn("min-h-12 min-w-12 px-2 py-1 rounded-xl border-2 text-lg font-semibold touch-manipulation select-none flex flex-col items-center justify-center",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : disabled
                          ? "border-hec-line bg-hec-sunken text-hec-ink-faint cursor-not-allowed opacity-60"
                          : "border-border bg-card hover:bg-muted")}>
                    <span>{m}</span>
                    {disabled ? <span className="text-hec-caption font-medium tabular-nums text-hec-ink-faint">{count}/{MAX_PER_MIC}</span> : null}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button className="flex-1 min-h-12 text-base" disabled={busy || (editing && !Object.keys(changed).length)} onClick={() => void confirm()}>
          <Check className="h-5 w-5 mr-2" aria-hidden /> {editing ? "Save changes" : "Confirm"}
        </Button>
        <Button variant="outline" className="min-h-12" onClick={() => (editing ? setEditing(false) : setSkipped(true))}>{editing ? "Cancel" : "Skip"}</Button>
      </div>
    </section>
  );
}

/** "Moved to mic N": one tap on a child inserts a seat row at now. Rendered by the who's-speaking panel. */
export function MovedToMic({ sessionId, classId, childId, childName }: { sessionId: string; classId?: string; childId: string; childName: string }) {
  const map = useMicMap(sessionId, classId);
  const [busy, setBusy] = useState(false);
  if (map.unavailable) return null;
  const now = map.current[childId];
  const counts = micCounts(map.current);
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`${childName} moved to mic`}>
      <span className="text-sm text-hec-ink-soft">{childName} moved to mic</span>
      {shownMics().map((m) => {
        const isHere = now === m;
        const full = micFull(map.current, m, childId);
        const count = counts[m] ?? 0;
        const disabled = busy || isHere || (full && !isHere);
        return (
          <Button key={m} variant={isHere ? "default" : "outline"} className="min-h-11 min-w-11 px-3 gap-1" disabled={disabled}
            aria-label={full && !isHere ? `Mic ${m} (full, ${count}/${MAX_PER_MIC})` : `Mic ${m}`}
            onClick={async () => {
              if (micFull(map.current, m, childId) && !isHere) {
                toast.error(`Mic ${m} is full (${count}/${MAX_PER_MIC})`);
                return;
              }
              setBusy(true);
              const e = await map.moveTo(childId, m as MicN);
              setBusy(false);
              if (e) toast.error(`Not saved: ${e}`); else toast.success(`${childName} is at mic ${m}`);
            }}>
            <span>{m}</span>
            {full && !isHere ? <span className="text-hec-caption text-hec-ink-faint tabular-nums">{count}/{MAX_PER_MIC}</span> : null}
          </Button>
        );
      })}
    </div>
  );
}
