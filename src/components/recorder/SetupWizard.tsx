/**
 * One-time microphone setup, per browser. The teacher picks "My microphone"
 * (lapel receiver) and "Room microphone" (Anker S500), hears both on live
 * meters, records 10 seconds and plays it back, and the choice is saved on
 * this laptop and on the server (labels and hashes, never device ids).
 *
 * Labels only suggest; the meters and the playback decide. The engine's swap
 * measurement turns into "It looks like these are the other way round".
 *
 * 10 Dec 2026 (owner, a lesson already running: "it's the boya that's preventing
 * me from setting up the mic"): once two microphones are chosen and open, nothing
 * here holds the teacher up. The two-transmitter check and the test recording are
 * offered, never required: skipped, the receiver is saved as one mic (both sides
 * recorded together, worklet.ts) and the save says what was skipped.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Mic, RefreshCw, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import {
  batteryLine, browserCheck, describeInputs, errorView, pairProblems, suggestRoles, swapWarning, trackName, uploadSpeedLine,
  type StatusLine,
} from "@/lib/recorderUi";
import { PHONE_TEACHER, type DeviceProfile, type InputDevice, type Level, type SwapMeasurement, type TrackRole } from "@/lib/recorder";
import { useRecorderDeps } from "./RecorderDeps";
import type { Probe, ProbeResult } from "./engine";
import { HelpPanels } from "./HelpPanels";
import { LevelMeter, Notice, Status } from "./pieces";
import { TwoChannelCheck, type TwoChannelDraft, type TwoChannelOutcome } from "./TwoChannelCheck";
import { DEFAULT_STUDENT_MIC, looksLikeTwoChannelKit, sideName } from "@/lib/recorder";

const STEPS = ["Before you start", "Choose the microphones", "Check the levels", "Test recording", "Internet", "Save"] as const;
const TEST_SECONDS = 10;

function errOf(e: unknown) {
  const code = (e as any)?.code ?? "internal";
  return errorView(code, (e as any)?.refusal ?? null);
}

export function SetupWizard({ userId, onDone, onCancel }: { userId: string; onDone: (p: DeviceProfile) => void; onCancel?: () => void }) {
  const { engine, client } = useRecorderDeps();
  const [step, setStep] = useState(0);
  const [inputs, setInputs] = useState<InputDevice[] | null>(null);
  const [permErr, setPermErr] = useState<ReturnType<typeof errOf> | null>(null);
  const [busy, setBusy] = useState(false);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  // 22 Nov 2026: the teacher's voice is recorded on the phone page; this laptop records the room only.
  const [phoneTeacher, setPhoneTeacher] = useState(false);
  const [battery, setBattery] = useState<StatusLine | null>(null);
  const probe = useRef<Probe | null>(null);
  const [probeErr, setProbeErr] = useState<ReturnType<typeof errOf> | null>(null);
  const [levels, setLevels] = useState<{ teacher: Level; room: Level } | null>(null);
  const [swap, setSwap] = useState<SwapMeasurement | null>(null);
  const [notHonoured, setNotHonoured] = useState<Record<TrackRole, string[]> | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // 7 Dec 2026: a two-transmitter receiver (BOYA): the teacher's side and the students' side (twoChannel.ts).
  const saved = useMemo(() => engine.loadProfile(userId), [engine, userId]);
  const [twoCh, setTwoCh] = useState<boolean>(() => !!saved?.twoChannel);
  const [twoTouched, setTwoTouched] = useState(false);
  const [draft, setDraft] = useState<TwoChannelDraft>(() => ({
    teacherChannel: saved?.twoChannel?.teacherChannel ?? 0, confirmed: false,
    studentMic: saved?.twoChannel?.studentMic ?? DEFAULT_STUDENT_MIC, larkToo: saved?.twoChannel?.larkToo ?? false,
  }));
  const [probeObj, setProbeObj] = useState<Probe | null>(null);
  /** The last opened probe got two separate sides (kept after the microphones close for the later steps). */
  const [twoSidesOk, setTwoSidesOk] = useState(false);
  /** How the which-side check last ended, and whether a receiver was opened for it: saved with the set-up. */
  const [twoOutcome, setTwoOutcome] = useState<TwoChannelOutcome | null>(null);
  const [twoOpened, setTwoOpened] = useState<"two" | "one" | null>(null);

  const browser = useMemo(() => browserCheck(engine.userAgent()), [engine]);
  useEffect(() => { engine.battery().then((b) => setBattery(batteryLine(b))).catch(() => {}); }, [engine]);
  // Move focus to the step heading so keyboard and screen-reader users follow along.
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  const refresh = useCallback(async () => {
    const list = await engine.listInputs();
    setInputs(list);
    return list;
  }, [engine]);

  useEffect(() => engine.watchDevices((list) => setInputs(list)), [engine]);

  const allow = async () => {
    setBusy(true); setPermErr(null);
    try {
      await engine.requestPermission();
      const list = await refresh();
      const s = suggestRoles(list);
      setTeacherId((v) => v ?? s.teacher);
      setRoomId((v) => v ?? s.room);
      setStep(1);
    } catch (e: any) {
      setPermErr(e?.name === "NotAllowedError" || e?.code === "permission_denied" ? errorView("permission_denied") : errOf(e));
    } finally { setBusy(false); }
  };

  // Both microphones stay open while steps 2-3 show (moving between them does
  // not reopen); a new pair or "Try again" reopens; leaving closes them.
  const listening = step === 2 || step === 3;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!listening || !teacherId || !roomId) return;
    let cancelled = false;
    let mine: Probe | null = null;
    setProbeErr(null); setLevels(null); setSwap(null); setProbeObj(null);
    engine.openProbe({ teacher: teacherId, room: roomId, twoChannel: twoCh && !phoneTeacher }).then((p) => {
      if (cancelled) { void p.close(); return; }
      mine = p; probe.current = p; setProbeObj(p); setTwoSidesOk(!!p.twoSides);
      if (twoCh && !phoneTeacher) setTwoOpened(p.twoSides ? "two" : "one");
      setNotHonoured(p.notHonoured);
      p.onLevel(setLevels);
    }).catch((e) => { if (!cancelled) setProbeErr(errOf(e)); });
    const iv = setInterval(() => { if (mine) setSwap(mine.swapSoFar()); }, 1000);
    return () => {
      cancelled = true; clearInterval(iv);
      if (mine) { if (probe.current === mine) probe.current = null; void mine.close().catch(() => {}); }
      setProbeObj(null);
    };
  }, [listening, teacherId, roomId, engine, attempt, twoCh, phoneTeacher]);
  const openProbe = () => setAttempt((n) => n + 1);
  const closeProbe = async () => {
    const p = probe.current; probe.current = null; setProbeObj(null);
    if (p) await p.close().catch(() => {});
  };

  const swapRoles = () => {
    setResult(null);
    setTeacherId(roomId); setRoomId(teacherId);
  };

  const runTest = async () => {
    if (!probe.current) return;
    setResult(null); setRecording(0);
    try {
      const r = await probe.current.record(TEST_SECONDS, (s) => setRecording(s));
      setResult(r); setSwap(r.swap.verdict === "not_enough_speech" ? probe.current?.swapSoFar() ?? r.swap : r.swap);
    } catch (e) { setProbeErr(errOf(e)); }
    finally { setRecording(null); }
  };

  const rows = useMemo(() => describeInputs(inputs ?? []), [inputs]);
  // A receiver whose name looks like a two-transmitter kit ticks the box once; the teacher's own choice wins.
  const teacherLabel = rows.find((r) => r.device.deviceId === teacherId)?.device.label ?? "";
  useEffect(() => { if (!twoTouched && !saved?.twoChannel && looksLikeTwoChannelKit(teacherLabel)) setTwoCh(true); }, [teacherLabel, twoTouched, saved]);
  const problems = inputs && !phoneTeacher ? pairProblems(inputs, teacherId, roomId) : [];
  const warning = swapWarning(swap);
  const connection = (navigator as any)?.connection as { downlink?: number } | undefined;

  const save = async () => {
    const t = rows.find((r) => r.device.deviceId === teacherId)?.device;
    const r = rows.find((x) => x.device.deviceId === roomId)?.device;
    if (!t || !r) return;
    setBusy(true); setSaveErr(null);
    const profile: DeviceProfile = {
      version: 1, installId: engine.getInstallId(), userId,
      teacher: { deviceId: t.deviceId, groupId: t.groupId, label: t.label },
      room: { deviceId: r.deviceId, groupId: r.groupId, label: r.label },
      checks: {
        swap_verdict: swap?.verdict ?? null, swap_median_db: swap?.medianTeacherMinusRoomDb ?? null,
        test_recorded: !!result, not_honoured: notHonoured ?? {}, browser: browser.name,
        upload_mbps: null, upload_measured: "at the first lesson",
        // 10 Dec 2026: how the two-mic check went (numbers and words only), so a check that did not pass on the
        // real receiver can be read from the server instead of guessed at.
        ...(twoCh || twoTouched ? { two_channel_check: { ticked: twoCh, by_name: looksLikeTwoChannelKit(t.label), receiver: twoOpened, verdict: twoOutcome?.verdict ?? null, gap_db: twoOutcome?.gapDb ?? null, how: twoOutcome?.how ?? null, saved_as: twoReady ? "two" : "one" } } : {}),
      },
      verifiedAt: new Date().toISOString(),
      ...(twoReady ? { twoChannel: { teacherChannel: draft.teacherChannel, studentMic: draft.studentMic, larkToo: draft.larkToo, checkedAt: new Date().toISOString() } } : {}),
    };
    engine.saveProfile(profile);
    try {
      const id = await engine.saveProfileToServer(client, profile);
      const withId = { ...profile, serverId: id };
      engine.saveProfile(withId);
      await closeProbe();
      onDone(withId);
    } catch (e: any) {
      setSaveErr("Saved on this laptop, but the school server did not answer. The recorder will still work; try saving again when the internet is back.");
    } finally { setBusy(false); }
  };

  const savePhone = async () => {
    const r = rows.find((x) => x.device.deviceId === roomId)?.device;
    if (!r) return;
    setBusy(true); setSaveErr(null);
    const profile: DeviceProfile = {
      version: 1, installId: engine.getInstallId(), userId, teacherOnPhone: true,
      teacher: { deviceId: PHONE_TEACHER.deviceId, groupId: PHONE_TEACHER.groupId, label: PHONE_TEACHER.label },
      room: { deviceId: r.deviceId, groupId: r.groupId, label: r.label },
      checks: { teacher_on_phone: true, browser: browser.name, test_recorded: false },
      verifiedAt: new Date().toISOString(),
    };
    engine.saveProfile(profile);
    try {
      const id = await engine.saveProfileToServer(client, profile);
      const withId = { ...profile, serverId: id };
      engine.saveProfile(withId);
      await closeProbe();
      onDone(withId);
    } catch {
      setSaveErr("Saved on this laptop, but the school server did not answer. The recorder will still work; try saving again when the internet is back.");
    } finally { setBusy(false); }
  };

  // The two-channel kit is ready once the receiver sends two sides and the teacher's side is known.
  const twoReady = twoCh && !phoneTeacher && twoSidesOk && draft.confirmed;
  /** "Two mics" is ticked but the side is not known: the set-up goes on and is saved as one mic. Never a stop. */
  const twoSkipped = twoCh && !phoneTeacher && !twoReady;
  // Only what recording cannot do without holds Next: two different microphones (step 1) that open (step 2).
  const canNext = step === 0 ? false : step === 1 ? problems.length === 0 && !phoneTeacher : step === 2 ? !!levels && !probeErr : true;

  return (
    <section aria-labelledby="wiz-h" className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm text-hec-ink-soft">Step {step + 1} of {STEPS.length}</p>
        <h2 id="wiz-h" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold outline-none">{STEPS[step]}</h2>
        <Progress value={((step + 1) / STEPS.length) * 100} aria-label={`Setup step ${step + 1} of ${STEPS.length}`} className="h-2" />
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <p className="text-base">You do this once on this laptop. It takes about five minutes. You need:</p>
          <ul className="list-disc pl-6 space-y-1 text-base">
            <li>your clip-on lapel microphone and its small USB receiver,</li>
            <li>the round Anker PowerConf S500 and its USB cable.</li>
          </ul>
          {browser.message ? <Notice tone="warn" title={`You are using ${browser.name}`}>{browser.message}</Notice> : <Status line={{ tone: "ok", text: `${browser.name} works for recording.` }} />}
          {battery ? <Status line={battery} /> : null}
          <HelpPanels only={["lapel", "s500", "ankerApp", "windows"]} />
          {permErr ? (
            <Notice tone={permErr.tone} title={permErr.title} role="alert">{permErr.body}</Notice>
          ) : null}
          <Button size="lg" className="min-h-12 w-full sm:w-auto text-base" onClick={allow} disabled={busy}>
            {busy ? <Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> : <Mic className="h-5 w-5 mr-2" aria-hidden />}
            Allow the microphones and continue
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-5">
          <p className="text-base">The list shows every microphone this laptop can hear. We guessed from the names; check them.</p>
          <Label htmlFor="phone-teacher" className="flex items-start gap-3 rounded-hec-lg border border-hec-line p-3 min-h-12 cursor-pointer has-[:checked]:border-hec-brass has-[:checked]:bg-hec-sunken">
            <input id="phone-teacher" type="checkbox" className="mt-1 h-5 w-5" checked={phoneTeacher} onChange={(e) => setPhoneTeacher(e.target.checked)} />
            <span className="space-y-1">
              <span className="block text-base font-medium">My microphone is my phone</span>
              <span className="block text-sm text-hec-ink-soft">This laptop records only the room microphone. During the lesson, open Class recorder, Phone microphone (<a href="/teacher/recorder/phone" target="_blank" rel="noopener" className="break-all text-hec-brass underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">/teacher/recorder/phone</a>) on your phone, signed in as you, and press Join.</span>
            </span>
          </Label>
          {(phoneTeacher ? ["room"] : ["teacher", "room"] as TrackRole[]).map((role) => (
            <fieldset key={role} className="space-y-2">
              <legend className="font-semibold text-lg mb-1">{role === "teacher" ? "Which is your microphone (the lapel)?" : "Which is the room microphone (the S500)?"}</legend>
              <RadioGroup value={(role === "teacher" ? teacherId : roomId) ?? ""} onValueChange={(v) => (role === "teacher" ? setTeacherId(v) : setRoomId(v))} className="space-y-2">
                {rows.map((r) => {
                  const id = `${role}-${r.device.deviceId}`;
                  return (
                    <Label key={id} htmlFor={id} className="flex items-start gap-3 rounded-hec-lg border border-hec-line p-3 min-h-12 cursor-pointer has-[:checked]:border-hec-brass has-[:checked]:bg-hec-sunken">
                      <RadioGroupItem id={id} value={r.device.deviceId} className="mt-1" />
                      <span className="space-y-1 min-w-0">
                        <span className="block text-base font-medium break-words">{r.device.label || "Unnamed microphone"}</span>
                        <span className="flex flex-wrap gap-1.5">
                          {r.s500 ? <Badge variant="secondary">Looks like the Anker S500</Badge> : null}
                          {r.hint === "teacher" ? <Badge variant="secondary">Looks like a lapel receiver</Badge> : null}
                          {r.bluetooth ? <Badge variant="outline" className="border-hec-danger text-hec-ink">Bluetooth - use USB instead</Badge> : null}
                          {r.builtIn ? <Badge variant="outline">The laptop's own microphone</Badge> : null}
                        </span>
                      </span>
                    </Label>
                  );
                })}
              </RadioGroup>
            </fieldset>
          ))}
          {!phoneTeacher ? (
            <Label htmlFor="two-channel" className="flex items-start gap-3 rounded-hec-lg border border-hec-line p-3 min-h-12 cursor-pointer has-[:checked]:border-hec-brass has-[:checked]:bg-hec-sunken">
              <input id="two-channel" type="checkbox" className="mt-1 h-5 w-5" checked={twoCh}
                onChange={(e) => { setTwoTouched(true); setTwoCh(e.target.checked); setDraft((d) => ({ ...d, confirmed: false })); }} />
              <span className="space-y-1">
                <span className="block text-base font-medium">My receiver has two mics: mine, and one the students pass around</span>
                <span className="block text-sm text-hec-ink-soft">For a two-transmitter kit such as BOYA. Your side is recorded as My microphone; the other side is recorded as the students' mic and added to the lesson after class.</span>
              </span>
            </Label>
          ) : null}
          {rows.length < (phoneTeacher ? 1 : 2) ? (
            <Notice tone="warn" title="Fewer than two microphones found">Plug in both by USB, wait five seconds, then press Look again.</Notice>
          ) : null}
          {problems.length ? (
            <div className="space-y-1" role="status">{problems.map((p) => <Status key={p} line={{ tone: "warn", text: p }} />)}</div>
          ) : null}
          <Button variant="outline" className="min-h-11" onClick={() => void refresh()}><RefreshCw className="h-4 w-4 mr-2" aria-hidden /> Look again</Button>
          {phoneTeacher ? (
            <div className="space-y-2">
              <Button size="lg" className="min-h-12 w-full sm:w-auto text-base" disabled={busy || !roomId || !rows.some((x) => x.device.deviceId === roomId)} onClick={() => void savePhone()}>
                {busy ? <Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> : null}
                Save: room microphone here, my voice on my phone
              </Button>
              {saveErr ? <Notice tone="warn" title="Not saved on the server">{saveErr}</Notice> : null}
            </div>
          ) : null}
          <HelpPanels only={["s500"]} />
        </div>
      )}

      {(step === 2 || step === 3) && probeErr ? (
        <Notice tone={probeErr.tone} title={probeErr.title} role="alert" action={<Button className="min-h-11" onClick={() => void openProbe()}>{probeErr.actionLabel ?? "Try again"}</Button>}>{probeErr.body}</Notice>
      ) : null}

      {step === 2 && !probeErr && (
        <div className="space-y-5">
          <p className="text-base">Wear the lapel microphone and speak normally for a few seconds, as if you were teaching. <strong>My microphone</strong> should move more than <strong>Room microphone</strong>. Then clap near the S500: Room microphone should jump.</p>
          <div className="space-y-4 rounded-hec-lg border border-hec-line p-4">
            <LevelMeter label={trackName("teacher")} level={levels?.teacher ?? null} device={rows.find((r) => r.device.deviceId === teacherId)?.device.label} />
            <LevelMeter label={trackName("room")} level={levels?.room ?? null} device={rows.find((r) => r.device.deviceId === roomId)?.device.label} />
          </div>
          {!levels ? <Status line={{ tone: "info", text: "Opening the microphones..." }} live /> : null}
          {twoCh && !phoneTeacher ? (
            <TwoChannelCheck probe={probeObj} draft={draft} onChange={setDraft} onRetry={() => void openProbe()} onOutcome={setTwoOutcome} />
          ) : null}
          {warning ? (
            <Notice tone="warn" title={warning} role="alert" action={<Button variant="outline" className="min-h-11" onClick={() => void swapRoles()}><ArrowLeftRight className="h-4 w-4 mr-2" aria-hidden /> Swap them</Button>}>
              The room microphone was louder while you spoke. If the lapel is on your collar, press Swap them.
            </Notice>
          ) : swap?.verdict === "looks_right" ? <Status line={{ tone: "ok", text: "The microphones are the right way round." }} live /> : null}
          {notHonoured && (notHonoured.teacher.length || notHonoured.room.length) ? (
            <Notice tone="info" title="The browser kept some sound settings">Recording works. This is noted with every recording.</Notice>
          ) : null}
        </div>
      )}

      {step === 3 && !probeErr && (
        <div className="space-y-5">
          <p className="text-base">Press the button and talk for {TEST_SECONDS} seconds. Then listen to both. Your voice should be clear on My microphone; the room should sound like the room.</p>
          {!result && recording === null ? <p data-skip-test className="text-sm text-hec-ink-soft">No time now? Press Next: the recorder works without this test, and its screen shows both microphones moving during the lesson.</p> : null}
          <Button size="lg" className="min-h-12 text-base" onClick={() => void runTest()} disabled={recording !== null || !levels}>
            {recording !== null ? <><Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> Recording... {Math.ceil(TEST_SECONDS - recording)} s</> : <><Mic className="h-5 w-5 mr-2" aria-hidden /> {result ? "Record again" : `Record ${TEST_SECONDS} seconds`}</>}
          </Button>
          {recording !== null ? <Progress value={(recording / TEST_SECONDS) * 100} aria-label="Test recording progress" className="h-2" /> : null}
          {result ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["teacher", "room"] as TrackRole[]).map((role) => (
                <div key={role} className="rounded-hec-lg border border-hec-line p-4 space-y-2">
                  <p className="font-semibold">{trackName(role)}</p>
                  <audio controls src={result[role].url} className="w-full" aria-label={`Play the ${trackName(role)} test`} />
                  {result[role].peakDb < -50 ? <Status line={{ tone: "warn", text: "Very quiet - is it switched on?" }} /> : null}
                </div>
              ))}
              {result.student ? (
                <div className="rounded-hec-lg border border-hec-line p-4 space-y-2">
                  <p className="font-semibold">Students' mic (mic {draft.studentMic})</p>
                  <audio controls src={result.student.url} className="w-full" aria-label="Play the students' mic test" />
                  <p className="text-sm text-hec-ink-soft">Quiet unless someone spoke into it: that is right.</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {result && warning ? (
            <Notice tone="warn" title={warning} role="alert" action={<Button variant="outline" className="min-h-11" onClick={() => void swapRoles()}><ArrowLeftRight className="h-4 w-4 mr-2" aria-hidden /> Swap them</Button>} />
          ) : null}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <p className="text-base">Recordings are saved to the school's server in small pieces while you teach.</p>
          <Status line={uploadSpeedLine(null)} />
          <p className="text-sm text-hec-ink-soft">
            There is no test file to send: the server only accepts audio from a real lesson. During your first lesson the screen shows the measured speed.
            {connection?.downlink ? ` The browser's own guess for this connection is about ${connection.downlink} Mbit/s.` : ""}
          </p>
          <Status line={{ tone: "info", text: "If the internet drops, recording continues and the pieces wait on this laptop." }} />
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="rounded-hec-lg border border-hec-line p-4 space-y-2">
            <p><span className="text-hec-ink-soft">My microphone:</span> <span className="font-medium break-words">{rows.find((r) => r.device.deviceId === teacherId)?.device.label}</span></p>
            <p><span className="text-hec-ink-soft">Room microphone:</span> <span className="font-medium break-words">{rows.find((r) => r.device.deviceId === roomId)?.device.label}</span></p>
            {twoReady ? (
              <p><span className="text-hec-ink-soft">Two mics on one receiver:</span> <span className="font-medium">you on the {sideName(draft.teacherChannel)} side, the students' mic on the other, added as mic {draft.studentMic}{draft.larkToo ? " (Lark mics too)" : ""}</span></p>
            ) : twoSkipped ? (
              <p data-one-mic><span className="text-hec-ink-soft">Two mics on one receiver:</span> <span className="font-medium">saved as one mic for now, both sides recorded together. To keep the students' mic apart, run this microphone check again when you have a minute.</span></p>
            ) : null}
          </div>
          {battery?.tone === "warn" ? <Status line={battery} /> : null}
          {browser.message ? <Status line={{ tone: "warn", text: browser.message }} /> : null}
          {saveErr ? <Notice tone="warn" title="Saved on this laptop only" role="alert">{saveErr}</Notice> : null}
          <Button size="lg" className="min-h-12 text-base w-full sm:w-auto" onClick={() => void save()} disabled={busy}>
            {busy ? <Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> : null} Save and finish
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-3 pt-2 border-t border-hec-line">
        {step > 0 ? (
          <Button variant="outline" className="min-h-11" onClick={() => setStep((s) => s - 1)}><ArrowLeft className="h-4 w-4 mr-2" aria-hidden /> Back</Button>
        ) : onCancel ? (
          <Button variant="ghost" className="min-h-11" onClick={onCancel}>Cancel</Button>
        ) : null}
        {step > 0 && step < STEPS.length - 1 ? (
          <Button className="min-h-11 ml-auto" onClick={() => setStep((s) => s + 1)} disabled={!canNext}>Next <ArrowRight className="h-4 w-4 ml-2" aria-hidden /></Button>
        ) : null}
      </div>
    </section>
  );
}
