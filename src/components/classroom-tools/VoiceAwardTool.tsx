/**
 * Voice points: the classroom-tools card of the voice assistant (owner, 27 Nov 2026).
 *
 * Always on since 1 Dec 2026: the switch here is the person's choice for this
 * device (the same one as in the account menu); with a voiceprint, voice points
 * listens from the first tap until the app is closed, between lessons too. A
 * command is for the lesson running when it is said; with no lesson, nothing
 * happens. When two lessons run at once (an admin), the class is picked here
 * and kept for that lesson. The work itself lives in VoiceAwardContext (mounted
 * at the app root), so it keeps listening when this panel is closed; the voice
 * set-up dialog is the provider's too (openSetup()). A voice command saves
 * points to the children marked Present or Late in that lesson.
 */
import { useEffect } from "react";
import { Mic, Undo2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { pillClickStarts } from "@/lib/voiceAward/alwaysOn";
import { Hint, QuietButton, ToolCard } from "./studio/StudioKit";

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
  } = useVoiceAward();
  const level = useVoiceLevel();

  useEffect(() => {
    if (allowed && profileState === "unknown") void refreshProfile();
  }, [allowed, profileState, refreshProfile]);

  if (!allowed) return null;

  const problem = phase === "error";
  const ready = profileState === "ready";
  const listening = pref && pill.state === "listening";
  const canStart = pref && pillClickStarts(pill.state);
  const lessonLine = !pref
    ? null
    : needsClassPick
      ? "More than one lesson is running: pick the class for your commands."
      : session
        ? `Commands go to the lesson running now${classes.find((c) => c.id === classId) ? `: ${classes.find((c) => c.id === classId)?.name}` : ""}.`
        : "No lesson is running now. Commands work during a lesson.";

  return (
    <ToolCard
      icon={Mic}
      tone="lilac"
      title="Voice points"
      description="Say HEC, then who and how many points. Only children marked Present or Late in the lesson running now."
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
          {!ready && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              Set up your voice once on each device you use. Then voice points listens whenever the app is open.
            </p>
          )}
        </div>

        {pref && classes.length > 1 && (
          <label className="block text-hec-small">
            <span className="mb-1 block font-medium text-hec-ink">Which class?</span>
            <select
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
          <QuietButton size="md" onClick={openSetup}>
            <Mic className="h-4 w-4" aria-hidden /> {ready ? "Redo my voice set-up" : "Set up voice"}
          </QuietButton>
          <QuietButton size="md" onClick={undo} disabled={!listening}>
            <Undo2 className="h-4 w-4" aria-hidden /> Undo last
          </QuietButton>
        </div>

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
        Try: &ldquo;HEC add 20 points to Minh for speaking&rdquo;, &ldquo;HEC take away 5 from Lan&rdquo;, &ldquo;HEC yes&rdquo;,
        &ldquo;HEC cancel&rdquo;, &ldquo;HEC undo&rdquo;. Up to 100 points a command. Switch it off for this device in your account menu
        or here.
      </Hint>
    </ToolCard>
  );
}
