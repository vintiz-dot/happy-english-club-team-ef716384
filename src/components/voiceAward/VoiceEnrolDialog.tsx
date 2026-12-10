/**
 * Sets up the teacher's voiceprint for the voice points assistant (owner, 27 Nov 2026).
 *
 *   Step 1: read a short passage aloud (about 30 seconds): the voiceprint.
 *   Step 2: say "HEC" five times: the wake word.
 *   Then the engine builds the profile on this device and says how good it is.
 *
 * iPhone (1 Dec 2026): the microphone is opened ONCE, inside the Start tap,
 * with the page's AudioContext, and the reading and the five "HEC" samples are
 * cut out of that one recording. Opening it again for every 1.5 s sample lost
 * the word on a phone, and a home-screen app may ask for permission every time.
 * The microphone's name comes from the recording itself. While the dialog is
 * open, voice points stands aside (a microphone claim).
 *
 * The voiceprint stays on this device (IndexedDB, keyed by the teacher); it
 * is never uploaded. The WeSpeaker credit (CC BY 4.0) must stay visible here.
 * The provider owns this dialog (openSetup()), so a closing menu cannot unmount it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";
import {
  VOICEPRINT_MODEL_CREDIT,
  type ContinuousRecording,
  type EnrolmentQuality,
  type ListenerModule,
} from "@/lib/voiceAward/listenerApi";
import { claimMic } from "@/lib/voiceAward/micClaims";
import { teacherSideFor } from "@/lib/voiceAward/teacherSide";
import { ensureVoiceContext, persistVoiceStorage, voiceSupportProblem } from "@/lib/voiceAward/device";

/** An original classroom passage, about 120 words: roughly 30 seconds read aloud at a calm pace. */
export const ENROL_PASSAGE =
  "Good morning, everyone. Please find your seat and take out your books. Today we are going to learn about animals and the places where they live. " +
  "Some animals live in the forest, some live in the ocean, and some live on a farm. First, we will listen to a short story. Then you will talk to your partner and tell them about your favourite animal. " +
  "Remember to speak clearly and use full sentences. If you do not know a word, ask me, and I will help you. After that, we will play a game, and the team with the most points will win a small prize. " +
  "Well done, everyone. Let us begin.";

const RATE = 16000;
const READ_MIN_S = 20;
const READ_MAX_S = 40;
const WAKE_COUNT = 5;
const WAKE_SAMPLES = Math.round(1.5 * RATE);
/** A little before the press, for a teacher who starts "HEC" as they tap. */
const WAKE_PRE_ROLL = Math.round(0.1 * RATE);
/** The one recording keeps at most 5 minutes (listener/capture.ts); after that a "HEC" sample cannot be cut out of it. */
const TOO_LONG = "This recording has reached its 5-minute limit. Press Start again to record again.";

type Step = "intro" | "reading" | "wake" | "building" | "done";
type Range = [number, number];

const importListener = async () => (await import("@/lib/voiceAward/listener")) as unknown as ListenerModule;

export function VoiceEnrolDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth();
  const { profileState, refreshProfile, setPref, forgetVoice } = useVoiceAward();
  const [mod, setMod] = useState<ListenerModule | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [micLabel, setMicLabel] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("intro");
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState(false);
  const [wakeBusy, setWakeBusy] = useState(false);
  const [readRange, setReadRange] = useState<Range | null>(null);
  const [wake, setWake] = useState<Range[]>([]);
  const [progress, setProgress] = useState(0);
  const [quality, setQuality] = useState<EnrolmentQuality | null>(null);
  const [busy, setBusy] = useState(false);
  const [support, setSupport] = useState<string | null>(null);
  const recRef = useRef<ContinuousRecording | null>(null);
  const readStart = useRef(0);
  const meterRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const wakeTimer = useRef<number | null>(null);
  /** Goes up when a recording is stopped, so a start still on its way is dropped. */
  const recToken = useRef(0);

  const stopTimers = useCallback(() => {
    if (meterRef.current !== null) window.clearInterval(meterRef.current);
    if (tickRef.current !== null) window.clearInterval(tickRef.current);
    if (wakeTimer.current !== null) window.clearInterval(wakeTimer.current);
    meterRef.current = null;
    tickRef.current = null;
    wakeTimer.current = null;
  }, []);

  /** Stops the one recording (the microphone is let go; what was recorded stays readable). */
  const stopRecording = useCallback(() => {
    stopTimers();
    recToken.current++;
    const r = recRef.current;
    recRef.current = null;
    try {
      r?.stop();
    } catch {
      /* already stopped */
    }
    setRecording(false);
    setWakeBusy(false);
    setLevel(0);
    return r;
  }, [stopTimers]);

  const listDevices = useCallback(async (label: string | null) => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all.filter((d) => d.kind === "audioinput");
      setDevices(inputs);
      const byLabel = label ? inputs.find((d) => d.label === label) : undefined;
      if (byLabel) setDeviceId(byLabel.deviceId);
      else setDeviceId((cur) => cur || inputs[0]?.deviceId || "");
    } catch {
      /* the default microphone is used */
    }
  }, []);

  // Open: stand voice points aside, load the engine, list the microphones (names only once allowed).
  useEffect(() => {
    if (!open) return;
    const release = claimMic("voice-setup", { exclusive: true });
    setStep("intro");
    setError(null);
    setReadRange(null);
    setWake([]);
    setQuality(null);
    setElapsed(0);
    setMicLabel(null);
    setSupport(voiceSupportProblem());
    void (async () => {
      try {
        setMod(await importListener());
      } catch {
        setError("The voice engine could not be loaded. Check the connection and try again.");
      }
      await listDevices(null);
    })();
    return () => {
      stopRecording();
      release();
    };
  }, [open, listDevices, stopRecording]);

  /* ------------------------------------------------------------ step 1 */
  const finishReading = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    if (tickRef.current !== null) window.clearInterval(tickRef.current);
    tickRef.current = null;
    setReadRange([readStart.current, rec.now()]);
    setStep("wake");
  }, []);

  const startReading = () => {
    setError(null);
    setElapsed(0);
    // Inside the tap, before anything is awaited: this is what lets an iPhone start the sound.
    const ctx = ensureVoiceContext();
    stopRecording();
    const token = recToken.current;
    void (async () => {
      try {
        const m = mod ?? (await importListener());
        if (!mod) setMod(m);
        setStep("reading");
        // 7 Dec 2026: on a two-channel kit, the set-up hears the teacher's side only (as the listener will).
        const rec = await m.startRecording({ ctx, deviceId: deviceId || undefined, channelFor: teacherSideFor(user?.id ?? null) });
        if (token !== recToken.current) {
          rec.stop(); // "Start again" or the dialog closed meanwhile
          return;
        }
        recRef.current = rec;
        readStart.current = rec.now();
        setMicLabel(rec.label);
        setRecording(true);
        void listDevices(rec.label);
        const t0 = rec.now();
        meterRef.current = window.setInterval(() => setLevel(Math.min(1, rec.level())), 70);
        tickRef.current = window.setInterval(() => {
          const s = (rec.now() - t0) / RATE;
          setElapsed(s);
          if (s >= READ_MAX_S) finishReading();
        }, 200);
      } catch (e) {
        if (token !== recToken.current) return;
        stopRecording();
        setStep("intro");
        setError(e instanceof Error ? e.message : "The microphone could not be started.");
      }
    })();
  };

  /* ------------------------------------------------------------ step 2 */
  const recordWake = () => {
    const rec = recRef.current;
    if (!rec || wakeBusy || wake.length >= WAKE_COUNT) return;
    if (rec.full()) {
      setError(TOO_LONG);
      return;
    }
    setError(null);
    const floor = readRange ? readRange[1] : 0;
    const from = Math.max(floor, rec.now() - WAKE_PRE_ROLL);
    setWakeBusy(true);
    // Counted in samples, not on the clock: the 1.5 s are 1.5 s of sound that really arrived.
    wakeTimer.current = window.setInterval(() => {
      const r = recRef.current;
      if (!r) return;
      if (r.now() - from < WAKE_SAMPLES + WAKE_PRE_ROLL && r.full()) {
        // The recording filled up before this "HEC" was long enough: it would be cut short.
        if (wakeTimer.current !== null) window.clearInterval(wakeTimer.current);
        wakeTimer.current = null;
        setWakeBusy(false);
        setError(TOO_LONG);
        return;
      }
      if (r.now() - from >= WAKE_SAMPLES + WAKE_PRE_ROLL) {
        if (wakeTimer.current !== null) window.clearInterval(wakeTimer.current);
        wakeTimer.current = null;
        const to = r.now();
        setWake((w) => [...w, [from, to] as Range].slice(0, WAKE_COUNT));
        setWakeBusy(false);
      }
    }, 50);
  };

  /* ------------------------------------------------------------ build */
  const build = async () => {
    const rec = recRef.current;
    if (!mod || !user || !rec || !readRange) return;
    const reading = rec.slice(readRange[0], readRange[1]);
    const samples = wake.map(([a, b]) => rec.slice(a, b));
    const label = rec.label || micLabel;
    stopRecording(); // the microphone is let go before the long part
    setStep("building");
    setProgress(0);
    setError(null);
    setBusy(true);
    try {
      const { profile, quality: q } = await mod.buildProfile(user.id, reading, samples, label, setProgress);
      setQuality(q);
      if (profile) {
        await mod.saveProfile(profile);
        // Ask the browser to keep it (Safari clears unused storage after 7 days).
        void persistVoiceStorage();
        await refreshProfile();
        setPref(true); // listening starts when this dialog closes
      }
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The voice could not be set up.");
      setStep("intro");
      setReadRange(null);
      setWake([]);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      if (!(await forgetVoice())) throw new Error("not deleted");
      setQuality({ ok: true, message: "Your voiceprint was deleted from this device." });
      setStep("done");
    } catch {
      setError("The voiceprint could not be deleted. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    stopRecording();
    setStep("intro");
    setReadRange(null);
    setWake([]);
    setQuality(null);
    setError(null);
  };

  const meter = (
    <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken" aria-hidden>
      <div className="h-full rounded-full bg-hec-leaf transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Set up your voice</DialogTitle>
          <DialogDescription>
            Optional: voice points hears HEC without it. With a voiceprint, a command also saves by itself on a microphone that is
            not your clip-on. It stays on this device and is never uploaded; it only lets the assistant ignore other voices.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <label className="block">
            <span className="mb-1 block font-medium">Microphone</span>
            <select
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              disabled={recording || step !== "intro"}
              className="w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 py-2 min-h-hec-target"
            >
              {devices.length === 0 && <option value="">Default microphone</option>}
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-hec-caption text-hec-ink-soft">
              {micLabel ? `Recording with: ${micLabel}` : "Use the microphone you will use in class."}
            </span>
          </label>

          {(step === "reading" || step === "wake") && meter}

          {support && (
            <p role="alert" className="rounded-hec-md bg-hec-warn-tint px-3 py-2 text-hec-ink">
              {support}
            </p>
          )}

          {step === "intro" && (
            <div className="space-y-3">
              {profileState === "ready" && (
                <p className="rounded-hec-md bg-hec-sunken px-3 py-2">A voiceprint is already saved on this device. Recording again replaces it.</p>
              )}
              {profileState === "outdated" && (
                <p className="rounded-hec-md bg-hec-sunken px-3 py-2">
                  Your voiceprint was made with the old microphone settings. Please record it again.
                </p>
              )}
              <p>Step 1 of 2: read this aloud in your normal teacher voice, for about 30 seconds.</p>
              <p className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-base leading-relaxed">{ENROL_PASSAGE}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={startReading} disabled={busy || !!support}>
                  <Mic className="mr-2 h-4 w-4" aria-hidden /> Start reading
                </Button>
                {(profileState === "ready" || profileState === "outdated") && (
                  <Button variant="outline" onClick={remove} disabled={busy}>
                    <Trash2 className="mr-2 h-4 w-4" aria-hidden /> Delete my voiceprint
                  </Button>
                )}
              </div>
            </div>
          )}

          {step === "reading" && (
            <div className="space-y-3">
              <p className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-base leading-relaxed">{ENROL_PASSAGE}</p>
              <p className="tabular-nums" aria-live="off">
                {recording ? `Recording ${Math.floor(elapsed)} s` : "Starting the microphone…"}
                {recording && elapsed < READ_MIN_S ? ` (keep going to ${READ_MIN_S} s)` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={finishReading} disabled={!recording || elapsed < READ_MIN_S}>
                  Done reading
                </Button>
                <Button variant="outline" onClick={restart}>
                  Start again
                </Button>
              </div>
            </div>
          )}

          {step === "wake" && (
            <div className="space-y-3">
              <p>
                Step 2 of 2: press the button, then say <strong>&ldquo;HEC&rdquo;</strong> once, clearly. It stops by itself. Do it {WAKE_COUNT} times
                ({wake.length} of {WAKE_COUNT} done).
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={recordWake} disabled={!recording || wakeBusy || wake.length >= WAKE_COUNT || busy}>
                  <Mic className="mr-2 h-4 w-4" aria-hidden /> {wakeBusy ? "Say HEC now…" : `Record HEC ${Math.min(wake.length + 1, WAKE_COUNT)}`}
                </Button>
                <Button variant="outline" onClick={() => setWake((w) => w.slice(0, -1))} disabled={wakeBusy || wake.length === 0}>
                  Redo the last one
                </Button>
                <Button variant="outline" onClick={restart}>
                  Start again
                </Button>
              </div>
              {wake.length >= WAKE_COUNT && (
                <Button onClick={build} disabled={busy || wakeBusy}>
                  Build my voiceprint
                </Button>
              )}
            </div>
          )}

          {step === "building" && (
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Building your voiceprint on this device&hellip;
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="text-hec-caption text-hec-ink-soft">The first time, a voice model is downloaded once and kept on this device.</p>
            </div>
          )}

          {step === "done" && quality && (
            <div className="space-y-3">
              <p className={quality.ok ? "rounded-hec-md bg-hec-leaf-tint px-3 py-2 text-hec-ink" : "rounded-hec-md bg-hec-warn-tint px-3 py-2 text-hec-ink"}>
                {quality.message}
              </p>
              {quality.ok && profileState === "ready" && (
                <p className="text-hec-caption text-hec-ink-soft">
                  Voice points now listens for HEC whenever the app is open on this device. You can switch it off in your account menu.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={restart}>
                  Do it again
                </Button>
                <Button onClick={() => onOpenChange(false)}>Close</Button>
              </div>
            </div>
          )}

          {error && <p role="alert" className="rounded-hec-md bg-hec-danger-tint px-3 py-2 text-hec-danger">{error}</p>}

          <p className="border-t border-hec-line pt-3 text-hec-caption text-hec-ink-soft">{VOICEPRINT_MODEL_CREDIT}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
