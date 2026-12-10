/**
 * The microphone check for a two-transmitter receiver (owner, 7 Dec 2026: BOYA, one transmitter on the teacher,
 * one passed among the children). Shown in the setup wizard's "Check the levels" step when the teacher said their
 * receiver carries two mics.
 *
 * One job: find which side of the receiver is the teacher's. Both sides move live on two meters; "Speak now"
 * listens for 4 seconds while the teacher talks into their own transmitter and lights up the side that moved
 * (twoChannel.decideSide). Swap is always one tap away. The side, the mic number the students' side is sent as,
 * and whether Lark mics are used too are saved with the microphone set-up on this laptop.
 *
 * If the receiver sends one channel, or the same sound on both sides (mono/mix mode), it says so and how to fix
 * it; nothing is guessed.
 *
 * 10 Dec 2026 (owner, mid-lesson: "it's the boya that's preventing me from setting up the mic"): this check never
 * holds the set-up up. Every state says, calmly, that the teacher can go on: the receiver is then recorded as one
 * mic, both sides together. And the side is also found with nothing pressed: while the teacher talks and one side
 * alone moves, that side is taken (twoChannel.sideFromLive); "Speak now" and Swap stay for the unclear cases.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Loader2, Mic, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { decideSide, sideFromLive, sideName, otherChannel, STUDENT_MICS, type SideVerdict, type SideWindow, type TwoChannelSetup } from "@/lib/recorder";
import type { Probe, SideLevels } from "./engine";
import { LevelMeter, Notice, Status } from "./pieces";

export const LISTEN_SECONDS = 4;
/** The live meters report about 11 times a second: this many of them (about 4 s) are looked at for the side. */
const LIVE_WINDOWS = 45;

/** How the check ended, kept with the saved set-up so a failed check can be read afterwards (never audio). */
export interface TwoChannelOutcome { verdict: SideVerdict["kind"]; gapDb: number | null; how: "speak" | "live" | "swap" }

/** What happens when the check is not finished: said in every state, so nobody is left stuck. */
export const GO_ON_AS_ONE = "You can press Next without this. The receiver is then recorded as one mic, both sides together, so your voice is kept whichever transmitter you wear.";

export interface TwoChannelDraft {
  teacherChannel: 0 | 1;
  /** The teacher confirmed the side (Speak now found it, or they chose it after a look at the meters). */
  confirmed: boolean;
  studentMic: TwoChannelSetup["studentMic"];
  larkToo: boolean;
}

function verdictLine(v: SideVerdict): { tone: "ok" | "warn"; text: string } {
  switch (v.kind) {
    case "side": return { tone: "ok", text: Number.isFinite(v.gapDb) ? `Found you: the ${sideName(v.teacherChannel)} side (${v.gapDb} dB louder).` : `Found you: the ${sideName(v.teacherChannel)} side (the other side is silent).` };
    case "same": return { tone: "warn", text: "Both sides carried the same sound, so the receiver is mixing the two mics. To keep them apart, set it to stereo and try again." };
    case "too_quiet": return { tone: "warn", text: "Not enough speech heard. Hold your mic close, talk for the whole 4 seconds, and try again. If neither side moves, check the transmitter is switched on and not muted." };
    case "unclear": return { tone: "warn", text: `Both sides moved about the same (${v.gapDb} dB apart). Put the students' mic down away from you and try again.` };
  }
}

export function TwoChannelCheck({ probe, draft, onChange, onRetry, onOutcome }: {
  probe: Probe | null;
  draft: TwoChannelDraft;
  onChange: (d: TwoChannelDraft) => void;
  /** Reopen the microphones (after the receiver was switched to stereo). */
  onRetry: () => void;
  /** How the last try ended (kept with the saved set-up). */
  onOutcome?: (o: TwoChannelOutcome) => void;
}) {
  const [sides, setSides] = useState<SideLevels | null>(null);
  const [sameRun, setSameRun] = useState(0);
  const [listening, setListening] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<SideVerdict | null>(null);
  const live = useRef<HTMLParagraphElement>(null);
  // The newest props, for the meters' callback (it is wired once per opened receiver).
  const now = useRef({ draft, onChange, onOutcome, listening });
  now.current = { draft, onChange, onOutcome, listening };
  const recent = useRef<SideWindow[]>([]);

  useEffect(() => {
    if (!probe?.onSides) return;
    recent.current = [];
    return probe.onSides((l) => {
      setSides(l);
      setSameRun((n) => (l.same ? n + 1 : 0));
      // Nothing pressed: the teacher talks, one side alone moves, and that side is theirs.
      const c = now.current;
      if (c.draft.confirmed || c.listening !== null) { recent.current = []; return; }
      recent.current.push({ leftDb: l.left.rmsDb, rightDb: l.right.rmsDb });
      if (recent.current.length > LIVE_WINDOWS) recent.current.shift();
      const found = sideFromLive(recent.current);
      if (found === null) return;
      const v = decideSide(recent.current);
      recent.current = [];
      setVerdict(v);
      c.onOutcome?.({ verdict: "side", gapDb: v.kind === "side" && Number.isFinite(v.gapDb) ? v.gapDb : null, how: "live" });
      c.onChange({ ...c.draft, teacherChannel: found, confirmed: true });
    });
  }, [probe]);

  // The probe's own meters, swap check and test clip follow the chosen side; before it is known they hear both
  // sides together, which is what a set-up saved without this check records.
  useEffect(() => { probe?.setTeacherSide?.(draft.confirmed ? draft.teacherChannel : null); }, [probe, draft.teacherChannel, draft.confirmed]);

  if (!probe) return <Status line={{ tone: "info", text: "Opening the receiver..." }} live />;

  if (!probe.twoSides) {
    return (
      <Notice tone="info" title="This receiver sends one channel, so it is recorded as one mic"
        action={<Button variant="outline" className="min-h-11" onClick={onRetry}><RefreshCw className="h-4 w-4 mr-2" aria-hidden /> Try again</Button>}>
        You can press Next: recording works. To keep the students' mic apart later, set the receiver to stereo (split)
        mode (on most BOYA receivers the mode button or the BOYA app), unplug it, plug it back in, and press Try again.
      </Notice>
    );
  }

  const mono = sameRun >= 20; // about a second of identical sides while there is sound
  const speakNow = async () => {
    setVerdict(null); setListening(0);
    try {
      const got = await probe.listenSides!(LISTEN_SECONDS, (s) => setListening(s));
      const v = got.blocks && got.sameBlocks / got.blocks > 0.9 ? ({ kind: "same" } as SideVerdict) : decideSide(got.windows);
      setVerdict(v);
      onOutcome?.({ verdict: v.kind, gapDb: (v.kind === "side" || v.kind === "unclear") && Number.isFinite(v.gapDb) ? v.gapDb : null, how: "speak" });
      if (v.kind === "side") onChange({ ...draft, teacherChannel: v.teacherChannel, confirmed: true });
    } finally { setListening(null); }
  };
  const swap = () => {
    setVerdict(null);
    onOutcome?.({ verdict: "side", gapDb: null, how: "swap" });
    onChange({ ...draft, teacherChannel: otherChannel(draft.teacherChannel), confirmed: true });
  };

  const meter = (c: 0 | 1) => {
    const mine = draft.teacherChannel === c;
    const lv = c === 0 ? sides?.left ?? null : sides?.right ?? null;
    return (
      <div
        key={c}
        data-side={sideName(c)}
        className={cn(
          "rounded-hec-lg border p-4 space-y-2 motion-safe:transition-[border-color,background-color,box-shadow] motion-safe:duration-200",
          mine ? "border-hec-brass bg-hec-sunken shadow-sm" : "border-hec-line",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm uppercase tracking-wide text-hec-ink-soft">{sideName(c)} side</span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-semibold", mine ? "bg-hec-brass-fill text-hec-on-brass" : "bg-hec-sunken text-hec-ink")}>
            {mine ? "You" : "Students"}
          </span>
        </div>
        <LevelMeter label={mine ? "My microphone" : `Students' mic (mic ${draft.studentMic})`} level={lv} />
      </div>
    );
  };

  return (
    <section aria-labelledby="two-h" className="space-y-4 rounded-hec-lg border border-hec-line p-4">
      <div className="space-y-1">
        <h3 id="two-h" className="text-lg font-semibold">Which side is you?</h3>
        <p className="text-base">Clip your mic on, leave the students' mic on the table away from you, and talk. The side that moves is you; it is usually found by itself. If not, press Speak now and talk for {LISTEN_SECONDS} seconds.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{meter(0)}{meter(1)}</div>
      {mono && verdict?.kind !== "same" ? <Status line={{ tone: "warn", text: "Both sides show the same sound: the receiver is mixing the two mics. To keep them apart, set it to stereo (split) mode." }} live /> : null}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" className="min-h-12 text-base" onClick={() => void speakNow()} disabled={listening !== null}>
          {listening !== null
            ? <><Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> Listening... {Math.ceil(LISTEN_SECONDS - listening)} s</>
            : <><Mic className="h-5 w-5 mr-2" aria-hidden /> {draft.confirmed ? "Speak now again" : "Speak now"}</>}
        </Button>
        <Button variant="outline" className="min-h-12" onClick={swap} disabled={listening !== null}>
          <ArrowLeftRight className="h-4 w-4 mr-2" aria-hidden /> Swap sides
        </Button>
      </div>
      {listening !== null ? <Progress value={(listening / LISTEN_SECONDS) * 100} aria-label="Listening" className="h-2" /> : null}
      <p ref={live} aria-live="polite" className="sr-only">{verdict ? verdictLine(verdict).text : ""}</p>
      {verdict ? <Status line={verdictLine(verdict)} /> : draft.confirmed ? <Status line={{ tone: "ok", text: `You are on the ${sideName(draft.teacherChannel)} side.` }} /> : null}
      {!draft.confirmed ? <p data-go-on className="text-sm text-hec-ink-soft">{GO_ON_AS_ONE}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-hec-line">
        <div className="space-y-1">
          <Label htmlFor="two-mic" className="text-base font-medium">The students' mic counts as</Label>
          <select
            id="two-mic"
            className="min-h-11 w-full rounded-md border border-hec-line bg-background px-3 text-base"
            value={draft.studentMic}
            onChange={(e) => onChange({ ...draft, studentMic: Number(e.target.value) as TwoChannelDraft["studentMic"] })}
          >
            {STUDENT_MICS.map((n) => <option key={n} value={n}>Mic {n}</option>)}
          </select>
          <p className="text-sm text-hec-ink-soft">It is sent after class like a Lark mic with this number. Lark transmitters are 1 to 4, so it is 5 or more.</p>
        </div>
        <Label htmlFor="two-lark" className="flex items-start gap-3 rounded-hec-lg border border-hec-line p-3 min-h-12 cursor-pointer has-[:checked]:border-hec-brass">
          <input id="two-lark" type="checkbox" className="mt-1 h-5 w-5" checked={draft.larkToo} onChange={(e) => onChange({ ...draft, larkToo: e.target.checked })} />
          <span className="space-y-1">
            <span className="block text-base font-medium">We also use Lark mics in this room</span>
            <span className="block text-sm text-hec-ink-soft">Then the report waits for them as now. Off: the report starts as soon as the students' mic is up.</span>
          </span>
        </Label>
      </div>
    </section>
  );
}
