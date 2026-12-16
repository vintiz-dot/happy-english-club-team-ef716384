/**
 * Voice points: the classroom-tools card of the voice assistant (owner, 27 Nov 2026).
 *
 * Always on since 1 Dec 2026: the switch here is the person's choice for this
 * device (the same one as in the account menu); once it is on, voice points
 * listens from the first tap until the app is closed, between lessons too.
 * No voice set-up is needed since 10 Dec 2026 (the wake phrase is heard in any
 * voice; the set-up is an extra for microphones that are not the clip-on), and
 * the Talk button and the talk key start a command with no wake word. A
 * command is for the lesson running when it is said; with no lesson, nothing
 * happens. When two lessons run at once (an admin), the class is picked here
 * and kept for that lesson. The work itself lives in VoiceAwardContext (mounted
 * at the app root), so it keeps listening when this panel is closed; the voice
 * set-up dialog is the provider's too (openSetup()). A voice command saves
 * points to the children marked Present or Late in that lesson.
 */
import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, Undo2, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { pillClickStarts } from "@/lib/voiceAward/alwaysOn";
import { talkKeyLabel, talkKeyOk, talkKeyReachWords } from "@/lib/voiceAward/talkKey";
import { cardTitle } from "@/lib/voiceAward/flow";
import { ActionButton, Hint, QuietButton, ToolCard } from "./studio/StudioKit";

function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function VoiceAwardTool() {
  const {
    allowed,
    pref,
    phase,
    pill,
    statusLine,
    notice,
    noticeKind,
    nextLesson,
    classId,
    setClassId,
    classes,
    needsClassPick,
    session,
    profileState,
    commands,
    setPref,
    start,
    openSetup,
    undo,
    refreshProfile,
    talk: runTalk,
    cancelTalk,
    holdingTalk,
    beginHoldTalk,
    talkKey,
    setTalkKey,
    talkReach,
    setPickingTalkKey,
    listenMode,
    waiting,
    dropWaiting,
  } = useVoiceAward();
  const level = useVoiceLevel();
  // Picking a new talk key: the next key (or clicker button) pressed becomes it; Escape leaves it as it was.
  const [picking, setPicking] = useState(false);
  const [pickNote, setPickNote] = useState<string | null>(null);
  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setPicking(false);
        return;
      }
      if (!talkKeyOk(e.code)) {
        setPickNote("That key cannot be the talk key. Press another.");
        return;
      }
      setTalkKey(e.code);
      setPickNote(null);
      setPicking(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [picking, setTalkKey]);
  // While a new key is being picked, the laptop's app gives the old one back, so pressing it is seen here.
  useEffect(() => {
    setPickingTalkKey(picking);
    return () => setPickingTalkKey(false);
  }, [picking, setPickingTalkKey]);
  const reachWords = talkKey ? talkKeyReachWords(talkReach, talkKeyLabel(talkKey)) : null;

  useEffect(() => {
    if (allowed && profileState === "unknown") void refreshProfile();
  }, [allowed, profileState, refreshProfile]);

  if (!allowed) return null;

  const classSelectRef = useRef<HTMLSelectElement | null>(null);
  const problem = phase === "error" || noticeKind === "error";
  const ready = profileState === "ready";
  const listening = pref && pill.state === "listening";
  const canStart = pref && pillClickStarts(pill.state);
  const recordingNow = listening && phase === "recording";
  const busyNow = phase === "checking" || phase === "asking" || phase === "saving";
  const talkStarting = pref && !listening && pill.state === "starting";
  const talkDisabled = busyNow || talkStarting || (pref && !listening && !canStart);
  const talkLabel = recordingNow
    ? holdingTalk
      ? "Holding… release to send"
      : "Listening… tap when done"
    : phase === "saving"
      ? "Saving…"
      : phase === "checking" || phase === "asking"
        ? "Working…"
        : talkStarting
          ? "Starting mic…"
          : "Talk";
  const talk = () => {
    if (needsClassPick) classSelectRef.current?.focus();
    runTalk();
  };
  const onTalkPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || recordingNow || talkDisabled) return;
    if (needsClassPick) {
      classSelectRef.current?.focus();
      return;
    }
    beginHoldTalk();
  };
  const lessonLine = !pref
    ? null
    : needsClassPick
      ? "More than one lesson is running: pick the class for your commands."
      : session
        ? `Commands go to the lesson open now${classes.find((c) => c.id === classId) ? `: ${classes.find((c) => c.id === classId)?.name}` : ""}.`
        : nextLesson
          ? `Next lesson today: ${nextLesson.className} at ${nextLesson.startAt} (opens for points at ${nextLesson.opensAt}, 30 minutes before class).`
          : "No lesson is open for points right now. Commands work from 30 minutes before a lesson until the end of the day.";

  return (
    <ToolCard
      icon={Mic}
      tone="lilac"
      title="Voice points"
      description="Say HEC add, then how many points and who. Or press the talk key and just say it. Only children marked Present or Late in the lesson running now."
      action={
        <label className="flex min-h-hec-target items-center gap-2 text-hec-small font-medium text-hec-ink">
          <span>{pref ? "On" : "Off"}</span>
          <Switch checked={pref} onCheckedChange={(on) => setPref(on)} aria-label="Listen for HEC on this device" />
        </label>
      }
    >
      <div className="space-y-4">
        <div
          className={
            problem
              ? "rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint px-3 py-2 text-hec-small text-hec-danger"
              : "rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2 text-hec-small text-hec-ink"
          }
          aria-live="polite"
        >
          <p className="font-semibold">{statusLine}</p>
          {notice && <p className="mt-0.5">{notice}</p>}
          {lessonLine && <p className="mt-0.5 text-hec-caption text-hec-ink-soft">{lessonLine}</p>}
          {!pref && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              Switch it on once on each device you use. No voice set-up is needed. Then it listens whenever the app is open.
            </p>
          )}
          {listening && listenMode === "samples" && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              The listening model could not be loaded, so HEC is matched against your own voice samples for now. The talk key works as usual.
            </p>
          )}
          {listening && !ready && listenMode !== "key" && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              On your clip-on mic a command saves by itself. On any other microphone the card waits for your tap, unless you set up your voice.
            </p>
          )}
        </div>

        {pref && classes.length > 1 && (
          <label className="block text-hec-small">
            <span className="mb-1 block font-medium text-hec-ink">Which class?</span>
            <select
              ref={classSelectRef}
              value={needsClassPick ? "" : (classId ?? "")}
              onChange={(e) => setClassId(e.target.value || null)}
              className={`min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 py-2 text-hec-body text-hec-ink ${FOCUS}`}
            >
              <option value="">Pick the class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {listening && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken" aria-hidden>
            <div
              className="h-full rounded-full bg-hec-leaf transition-[width] duration-75"
              style={{ width: `${Math.round(level * 100)}%` }}
            />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {canStart && (
            <QuietButton size="md" onClick={start}>
              <Mic className="h-4 w-4" aria-hidden /> {pill.state === "other_window" ? "Listen in this window" : "Start listening"}
            </QuietButton>
          )}
          {pref && (
            recordingNow ? (
              <>
                <ActionButton
                  size="md"
                  className="w-auto"
                  onClick={talk}
                  aria-pressed={true}
                  aria-label="Talk: listening for your command, tap when done"
                  data-voice-talk-button
                  data-talk-phase={phase}
                >
                  <Mic className="h-4 w-4 animate-pulse" aria-hidden /> {talkLabel}
                </ActionButton>
                <QuietButton
                  size="md"
                  onClick={cancelTalk}
                  aria-label="Cancel Talk recording"
                  data-voice-talk-cancel
                >
                  <X className="h-4 w-4" aria-hidden /> Cancel
                </QuietButton>
              </>
            ) : (
              <QuietButton
                size="md"
                onPointerDown={onTalkPointerDown}
                onClick={talk}
                disabled={talkDisabled}
                aria-pressed={false}
                aria-label="Talk: tap or hold to say a command now, without HEC"
                data-voice-talk-button
                data-talk-phase={phase}
              >
                <Mic className="h-4 w-4" aria-hidden /> {talkLabel}
              </QuietButton>
            )
          )}
          <QuietButton size="md" onClick={openSetup}>
            <Mic className="h-4 w-4" aria-hidden /> {ready ? "Redo my voice set-up" : "Set up my voice (optional)"}
          </QuietButton>
          <QuietButton size="md" onClick={undo} disabled={!listening}>
            <Undo2 className="h-4 w-4" aria-hidden /> Undo last
          </QuietButton>
        </div>

        {pref && (
          <div className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink" {...(picking ? { "data-hec-picking-talk-key": "" } : {})}>
            <Keyboard className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
            {picking ? (
              <span role="status" aria-live="polite">
                {pickNote ?? "Press the key, or the clicker button, you want to use. Esc keeps the old one."}
              </span>
            ) : (
              <span>
                Talk key: <span className="font-semibold">{talkKey ? talkKeyLabel(talkKey) : "none"}</span>
                {talkKey ? ". Tap (or hold) it, say the command, let go." : "."}
              </span>
            )}
            {!picking && (
              <QuietButton size="sm" onClick={() => { setPickNote(null); setPicking(true); }}>
                Change
              </QuietButton>
            )}
            {!picking && talkKey && (
              <QuietButton size="sm" onClick={() => setTalkKey("")}>
                No talk key
              </QuietButton>
            )}
            {picking && (
              <QuietButton size="sm" onClick={() => setPicking(false)}>
                Keep the old one
              </QuietButton>
            )}
          </div>
        )}

        {pref && !picking && reachWords && (
          <p className="text-hec-small text-hec-ink-soft" data-talk-key-reach={talkReach}>
            {reachWords}
          </p>
        )}

        {waiting.length > 0 && (
          // Points said for a child the register has as absent or excused (11 Dec 2026): nothing is saved
          // until the register has the child in the lesson; then they are given by themselves.
          <div className="space-y-1 rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2" data-voice-waiting={waiting.length}>
            <p className="text-hec-small font-medium text-hec-ink">Waiting for the register</p>
            <ul className="space-y-1 text-hec-small text-hec-ink" aria-label="Points waiting for the register">
              {waiting.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-2">
                  <span>
                    {cardTitle(w)} <span className="text-hec-ink-soft">({w.studentName.trim().split(/\s+/)[0]} is marked {w.mark === "Excused" ? "excused" : "absent"})</span>
                  </span>
                  <QuietButton onClick={() => dropWaiting(w.id)} aria-label={`Drop ${cardTitle(w)}`}>
                    Drop
                  </QuietButton>
                </li>
              ))}
            </ul>
            <p className="text-hec-small text-hec-ink-soft">
              Mark the child present or late on the register and the points are given by themselves. Saving the register with the child still away drops them.
            </p>
          </div>
        )}

        {commands.length > 0 && (
          <ul className="space-y-1 text-hec-small text-hec-ink" aria-label="Last commands">
            {commands.map((c) => (
              <li key={c.id} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-hec-ink-soft">{timeOf(c.at)}</span>
                <span className={c.kind === "error" ? "text-hec-danger" : undefined}>
                  {c.kind === "error" ? "Problem: " : ""}
                  {c.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Hint>
        Try: &ldquo;HEC add 20 points to Minh for speaking&rdquo;, &ldquo;HEC take 5 from Lan&rdquo;, &ldquo;HEC yes&rdquo;,
        &ldquo;HEC cancel&rdquo;, &ldquo;HEC undo&rdquo;. Start with HEC and one of: add, give, take, plus, minus, award, remove, yes, no,
        undo, cancel. With the talk key or the Talk button, skip HEC. Up to 100 points a command. Switch it off for this device
        in your account menu or here.
      </Hint>
    </ToolCard>
  );
}
