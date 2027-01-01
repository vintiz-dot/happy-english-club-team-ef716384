/**
 * Pinky — the classroom-tools control center of the voice and classroom assistant.
 *
 * Reads the assistant name, wake phrase, and app name exclusively from
 * `PINKY_CONFIG` (`@/lib/pinky/brand`). Supports English and Vietnamese, always-on
 * wake listening, Talk button & F9 / wireless clicker push-to-talk, typed/chip
 * Ask Pinky commands, classroom Mic Check, optional teacher voiceprint setup,
 * and automatic holding of points for Absent/Excused students until marked Present/Late.
 */
import { useEffect, useRef, useState } from "react";
import { Activity, Globe, Keyboard, Loader2, Mic, Send, Sparkles, Undo2, Volume2, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { runPinkyMicCheck, type MicCheckReport } from "@/lib/pinky/micCheck";
import { updatePinkyPrefs, usePinkyPrefs } from "@/lib/pinky/prefs";
import { submitPinkyInstruction, usePinkyUiState } from "@/lib/pinky/state";
import { pillClickStarts } from "@/lib/voiceAward/alwaysOn";
import { cardTitle } from "@/lib/voiceAward/flow";
import { talkKeyLabel, talkKeyOk, talkKeyReachWords } from "@/lib/voiceAward/talkKey";
import { ActionButton, Hint, QuietButton, ToolCard } from "./studio/StudioKit";

function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function VoiceAwardTool() {
  const { user } = useAuth();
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
    wrongMic,
    waiting,
    dropWaiting,
  } = useVoiceAward();
  const level = useVoiceLevel();
  const prefs = usePinkyPrefs();
  const pinkyUi = usePinkyUiState();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const vi = prefs.lang === "vi";

  const [askInput, setAskInput] = useState("");
  const [micCheckBusy, setMicCheckBusy] = useState(false);
  const [micCheckPrompt, setMicCheckPrompt] = useState<string | null>(null);
  const [micCheckLevel, setMicCheckLevel] = useState(0);
  const [micCheckReport, setMicCheckReport] = useState<MicCheckReport | null>(null);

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
        setPickNote(
          vi
            ? "Phím này không thể dùng làm phím nói. Hãy bấm phím khác."
            : "That key cannot be the talk key. Press another.",
        );
        return;
      }
      setTalkKey(e.code);
      setPickNote(null);
      setPicking(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [picking, setTalkKey, vi]);

  // While a new key is being picked, the laptop's app gives the old one back, so pressing it is seen here.
  useEffect(() => {
    setPickingTalkKey(picking);
    return () => setPickingTalkKey(false);
  }, [picking, setPickingTalkKey]);
  const reachWords = talkKey ? talkKeyReachWords(talkReach, talkKeyLabel(talkKey)) : null;

  useEffect(() => {
    if (allowed && profileState === "unknown") void refreshProfile();
  }, [allowed, profileState, refreshProfile]);

  const classSelectRef = useRef<HTMLSelectElement | null>(null);

  if (!allowed) return null;

  const problem = phase === "error" || noticeKind === "error";
  const ready = profileState === "ready";
  const listening = pref && pill.state === "listening";
  const canStart = pref && pillClickStarts(pill.state);
  const recordingNow = listening && phase === "recording";
  const busyNow = phase === "checking" || phase === "asking" || phase === "saving" || pinkyUi.askBusy;
  const talkStarting = pref && !listening && pill.state === "starting";
  const talkDisabled = busyNow || talkStarting || (pref && !listening && !canStart);
  const talkLabel = recordingNow
    ? holdingTalk
      ? vi
        ? "Đang giữ… thả để gửi"
        : "Holding… release to send"
      : vi
        ? "Đang nghe… bấm khi xong"
        : "Listening… tap when done"
    : phase === "saving"
      ? vi
        ? "Đang lưu…"
        : "Saving…"
      : phase === "checking" || phase === "asking" || pinkyUi.askBusy
        ? copy.workingOnIt
        : talkStarting
          ? vi
            ? "Đang bật micro…"
            : "Starting mic…"
          : vi
            ? "Nói ngay"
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

  const onAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = askInput.trim();
    if (!trimmed || pinkyUi.askBusy) return;
    setAskInput("");
    await submitPinkyInstruction(trimmed);
  };

  const startMicCheck = async () => {
    if (micCheckBusy) return;
    setMicCheckBusy(true);
    setMicCheckReport(null);
    try {
      const report = await runPinkyMicCheck({
        userId: user?.id ?? null,
        lang: prefs.lang,
        onPhase: (_p, prompt) => setMicCheckPrompt(prompt),
        onLevel: (lv) => setMicCheckLevel(lv),
      });
      setMicCheckReport(report);
    } catch (err) {
      setMicCheckReport({
        verdict: "not_ready",
        roomDb: -60,
        voiceDb: -60,
        snrDb: 0,
        heardText: "",
        wakeMatched: false,
        micLabel: null,
        summary: err instanceof Error ? err.message : "Microphone check could not run.",
      });
    } finally {
      setMicCheckBusy(false);
      setMicCheckPrompt(null);
      setMicCheckLevel(0);
    }
  };

  const lessonLine = !pref
    ? null
    : needsClassPick
      ? vi
        ? "Có nhiều buổi học đang mở: hãy chọn lớp cho lệnh của thầy cô."
        : "More than one lesson is running: pick the class for your commands."
      : session
        ? vi
          ? `Lệnh cộng điểm áp dụng cho buổi học đang mở${classes.find((c) => c.id === classId) ? `: ${classes.find((c) => c.id === classId)?.name}` : ""}.`
          : `Commands go to the lesson open now${classes.find((c) => c.id === classId) ? `: ${classes.find((c) => c.id === classId)?.name}` : ""}.`
        : nextLesson
          ? vi
            ? `Buổi tiếp theo hôm nay: ${nextLesson.className} lúc ${nextLesson.startAt} (mở cộng điểm từ ${nextLesson.opensAt}, trước giờ học 10 phút).`
            : `Next lesson today: ${nextLesson.className} at ${nextLesson.startAt} (opens for points at ${nextLesson.opensAt}, 10 minutes before class).`
          : vi
            ? `Chưa có buổi học nào đang mở để cộng điểm. Tuy nhiên thầy cô vẫn có thể gọi “${copy.wakeDisplay}” để hẹn giờ, bật nhạc, mở trang hoặc đặt câu hỏi trong ${copy.appName}.`
            : `No lesson is open for points right now. You can still say “${copy.wakeDisplay}” for timers, music, navigation, or questions in ${copy.appName}.`;

  const exampleChips = vi
    ? [
        "Hẹn giờ 3 phút",
        "Chọn ngẫu nhiên một bạn",
        "Bật nhạc nhẹ",
        "Bạn nào nhiều điểm nhất tháng này?",
      ]
    : [
        "Start a 3 minute timer",
        "Pick a student",
        "Play calm music",
        "Who are you and what can you do?",
      ];

  return (
    <ToolCard
      icon={Mic}
      tone="lilac"
      title={copy.sectionTitle}
      description={copy.sayWakeHint}
      action={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => updatePinkyPrefs({ lang: vi ? "en" : "vi" })}
            className={`inline-flex min-h-9 items-center gap-1 rounded-full border border-hec-line-strong bg-hec-raised px-3 text-hec-caption font-semibold text-hec-ink hover:bg-hec-sunken ${FOCUS}`}
            aria-label="Toggle assistant language"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden />
            {prefs.lang.toUpperCase()}
          </button>
          <label className="flex min-h-hec-target items-center gap-2 text-hec-small font-medium text-hec-ink">
            <span>{pref ? (vi ? "Bật" : "On") : vi ? "Tắt" : "Off"}</span>
            <Switch
              checked={pref}
              onCheckedChange={(on) => setPref(on)}
              aria-label={copy.listeningForWake}
            />
          </label>
        </div>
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
              {vi
                ? `Bật một lần trên thiết bị này. Không cần cài mẫu giọng trước — ${copy.assistantName} sẽ nghe “${copy.wakePhrase}” mỗi khi mở ${copy.appName}.`
                : `Switch it on once on each device you use. No voice set-up is needed — ${copy.assistantName} listens for “${copy.wakePhrase}” whenever ${copy.appName} is open.`}
            </p>
          )}
          {wrongMic && (
            <p data-voice-wrong-mic className="mt-0.5 font-medium text-hec-danger">
              {vi
                ? `Đang nghe bằng “${wrongMic.used}”, không phải “${wrongMic.wanted}”. Hãy cắm lại micro của thầy cô.`
                : `Listening with “${wrongMic.used}”, not “${wrongMic.wanted}”. Plug your microphone back in.`}
            </p>
          )}
          {listening && listenMode === "samples" && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              {vi
                ? `Mô hình nghe từ đánh thức chưa tải được, tạm dùng mẫu giọng của thầy cô. Phím nói vẫn hoạt động bình thường.`
                : `The wake model could not be loaded, so ${copy.assistantName} is matching against your saved voice samples for now. The talk key works as usual.`}
            </p>
          )}
          {listening && !ready && listenMode !== "key" && (
            <p className="mt-0.5 text-hec-caption text-hec-ink-soft">
              {vi
                ? "Với micro cài áo của giáo viên, lệnh tự động lưu. Với micro khác, thẻ xác nhận sẽ chờ thầy cô bấm hoặc cài mẫu giọng."
                : "On your clip-on mic a command saves by itself. On any other microphone the card waits for your tap, unless you set up your voice."}
            </p>
          )}
        </div>

        {/* Inline Ask Pinky command & question box */}
        <form onSubmit={(e) => void onAskSubmit(e)} className="space-y-2 rounded-hec-md border border-hec-line bg-hec-raised p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
            <input
              type="text"
              value={askInput}
              onChange={(e) => setAskInput(e.target.value)}
              placeholder={copy.barPlaceholderWide}
              aria-label={copy.barTitle}
              disabled={pinkyUi.askBusy}
              className={`min-w-0 flex-1 rounded-hec-sm border border-hec-line-strong bg-hec-surface px-3 py-1.5 text-hec-small text-hec-ink placeholder:text-hec-ink-soft ${FOCUS}`}
            />
            <QuietButton size="sm" type="submit" disabled={!askInput.trim() || pinkyUi.askBusy}>
              {pinkyUi.askBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
              {vi ? "Gửi" : "Ask"}
            </QuietButton>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {exampleChips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={pinkyUi.askBusy}
                onClick={() => void submitPinkyInstruction(chip)}
                className={`rounded-full border border-hec-line bg-hec-sunken px-2.5 py-1 text-hec-caption text-hec-ink hover:bg-hec-surface ${FOCUS}`}
              >
                {chip}
              </button>
            ))}
          </div>
        </form>

        {pref && classes.length > 1 && (
          <label className="block text-hec-small">
            <span className="mb-1 block font-medium text-hec-ink">{vi ? "Chọn lớp:" : "Which class?"}</span>
            <select
              ref={classSelectRef}
              value={needsClassPick ? "" : (classId ?? "")}
              onChange={(e) => setClassId(e.target.value || null)}
              className={`min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 py-2 text-hec-body text-hec-ink ${FOCUS}`}
            >
              <option value="">{vi ? "Chọn lớp học" : "Pick the class"}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {(listening || micCheckBusy) && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken" aria-hidden>
            <div
              className="h-full w-full origin-left rounded-full bg-hec-leaf transition-transform duration-hec-press ease-hec"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, micCheckBusy ? micCheckLevel : level))})` }}
            />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {canStart && (
            <QuietButton size="md" onClick={start}>
              <Mic className="h-4 w-4" aria-hidden />{" "}
              {pill.state === "other_window"
                ? vi
                  ? "Nghe trong cửa sổ này"
                  : "Listen in this window"
                : vi
                  ? "Bắt đầu nghe"
                  : "Start listening"}
            </QuietButton>
          )}
          {pref &&
            (recordingNow ? (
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
                  <Mic className="h-4 w-4" aria-hidden /> {talkLabel}
                </ActionButton>
                <QuietButton
                  size="md"
                  onClick={cancelTalk}
                  aria-label="Cancel Talk recording"
                  data-voice-talk-cancel
                >
                  <X className="h-4 w-4" aria-hidden /> {vi ? "Hủy" : "Cancel"}
                </QuietButton>
              </>
            ) : (
              <QuietButton
                size="md"
                onPointerDown={onTalkPointerDown}
                onClick={talk}
                disabled={talkDisabled}
                aria-pressed={false}
                aria-label={`Talk: tap or hold to speak to ${copy.assistantName} without saying ${copy.wakeDisplay}`}
                data-voice-talk-button
                data-talk-phase={phase}
              >
                <Mic className="h-4 w-4" aria-hidden /> {talkLabel}
              </QuietButton>
            ))}
          <QuietButton size="md" onClick={openSetup}>
            <Mic className="h-4 w-4" aria-hidden />{" "}
            {ready
              ? vi
                ? "Thu lại mẫu giọng"
                : "Redo my voice set-up"
              : vi
                ? "Cài mẫu giọng (tùy chọn)"
                : "Set up my voice (optional)"}
          </QuietButton>
          <QuietButton size="md" onClick={() => void startMicCheck()} disabled={micCheckBusy}>
            <Activity className="h-4 w-4" aria-hidden />{" "}
            {micCheckBusy ? (vi ? "Đang kiểm tra micro…" : "Checking mic…") : vi ? "Kiểm tra micro" : "Check mic"}
          </QuietButton>
          <QuietButton size="md" onClick={undo} disabled={!listening}>
            <Undo2 className="h-4 w-4" aria-hidden /> {vi ? "Hoàn tác" : "Undo last"}
          </QuietButton>
        </div>

        {(micCheckPrompt || micCheckReport) && (
          <div
            className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2 text-hec-small text-hec-ink"
            role="status"
            aria-live="polite"
          >
            {micCheckPrompt && <p className="font-medium">{micCheckPrompt}</p>}
            {micCheckReport && (
              <p className={micCheckReport.verdict === "not_ready" ? "text-hec-danger" : undefined}>
                {micCheckReport.summary}
              </p>
            )}
          </div>
        )}

        {/* Pinky behavior switches */}
        <div className="grid grid-cols-1 gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small sm:grid-cols-2">
          <label className="flex items-center justify-between gap-2">
            <span>{vi ? "Thực hiện ngay không hỏi lại" : "Do commands straight away"}</span>
            <Switch
              checked={prefs.autoDo}
              onCheckedChange={(v) => updatePinkyPrefs({ autoDo: v })}
              aria-label="Do commands straight away"
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-hec-ink-soft" aria-hidden />
              {vi ? `${copy.assistantName} đọc to câu trả lời` : `${copy.assistantName} spoken replies`}
            </span>
            <Switch
              checked={prefs.speakReplies}
              onCheckedChange={(v) => updatePinkyPrefs({ speakReplies: v })}
              aria-label={`${copy.assistantName} spoken replies`}
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>{vi ? "Lọc ồn lớp học (RNNoise)" : "Classroom noise cleaning"}</span>
            <Switch
              checked={prefs.noiseClean}
              onCheckedChange={(v) => updatePinkyPrefs({ noiseClean: v })}
              aria-label="Classroom noise cleaning"
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>{vi ? `Hiện thanh hỏi ${copy.assistantName}` : `Floating Ask ${copy.assistantName} bar`}</span>
            <Switch
              checked={prefs.barOpen}
              onCheckedChange={(v) => updatePinkyPrefs({ barOpen: v })}
              aria-label={`Floating Ask ${copy.assistantName} bar`}
            />
          </label>
        </div>

        {pref && (
          <div className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink" {...(picking ? { "data-hec-picking-talk-key": "" } : {})}>
            <Keyboard className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
            {picking ? (
              <span role="status" aria-live="polite">
                {pickNote ??
                  (vi
                    ? "Bấm phím hoặc nút bút trình chiếu thầy cô muốn dùng. Bấm Esc để giữ phím cũ."
                    : "Press the key, or the clicker button, you want to use. Esc keeps the old one.")}
              </span>
            ) : (
              <span>
                {vi ? "Phím nói:" : "Talk key:"}{" "}
                <span className="font-semibold">{talkKey ? talkKeyLabel(talkKey) : vi ? "không dùng" : "none"}</span>
                {talkKey
                  ? vi
                    ? ". Bấm (hoặc giữ), nói lệnh cho " + copy.assistantName + ", rồi thả ra."
                    : ". Tap (or hold) it, say the command, let go."
                  : "."}
              </span>
            )}
            {!picking && (
              <QuietButton size="sm" onClick={() => { setPickNote(null); setPicking(true); }}>
                {vi ? "Đổi phím" : "Change"}
              </QuietButton>
            )}
            {!picking && talkKey && (
              <QuietButton size="sm" onClick={() => setTalkKey("")}>
                {vi ? "Bỏ phím nói" : "No talk key"}
              </QuietButton>
            )}
            {picking && (
              <QuietButton size="sm" onClick={() => setPicking(false)}>
                {vi ? "Giữ phím cũ" : "Keep the old one"}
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
        {vi ? (
          <>
            Thử nói: &ldquo;{copy.wakeDisplay}, cộng 20 điểm nói cho Minh&rdquo;, &ldquo;{copy.wakeDisplay}, trừ 5 điểm của Lan&rdquo;,
            &ldquo;{copy.wakeDisplay}, hẹn giờ 3 phút&rdquo;, &ldquo;{copy.wakeDisplay}, chọn ngẫu nhiên một bạn&rdquo;, &ldquo;{copy.wakeDisplay}, hoàn tác&rdquo;.
            Khi bấm phím nói hoặc nút Nói ngay thì không cần nói &ldquo;{copy.wakeDisplay}&rdquo;.
          </>
        ) : (
          <>
            Try: &ldquo;{copy.wakeDisplay}, give Minh 20 points for speaking&rdquo;, &ldquo;{copy.wakeDisplay}, take 5 from Lan&rdquo;,
            &ldquo;{copy.wakeDisplay}, start a 3 minute timer&rdquo;, &ldquo;{copy.wakeDisplay}, pick a student&rdquo;, &ldquo;{copy.wakeDisplay}, undo&rdquo;.
            With the talk key or Talk button, skip &ldquo;{copy.wakeDisplay}&rdquo;.
          </>
        )}
      </Hint>
    </ToolCard>
  );
}
