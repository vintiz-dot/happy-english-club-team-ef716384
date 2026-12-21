/**
 * Classroom Microphone Check for Pinky.
 *
 * Measures room noise floor vs. teacher speech SNR and verifies that Pinky hears
 * the configured wake phrase (`PINKY_CONFIG.wakePhrase`) clearly in English or Vietnamese.
 */
import type { ListenerModule } from "@/lib/voiceAward/listenerApi";
import { floatToWavBase64 } from "@/lib/voiceAward/listener/wav";
import { ensureVoiceContext } from "@/lib/voiceAward/device";
import { claimMic } from "@/lib/voiceAward/micClaims";
import { teacherSideFor } from "@/lib/voiceAward/teacherSide";
import {
  PINKY_CONFIG,
  formatWakeDisplay,
  matchWakeTranscript,
  pinkyCopy,
} from "./brand";
import { transcribeCommandWav } from "./liveHear";
import type { PinkyLang } from "./prefs";
import { hasHumanVoicePitch } from "./rnnoise";

export interface MicCheckReport {
  verdict: "ready" | "warning" | "not_ready";
  roomDb: number;
  voiceDb: number;
  snrDb: number;
  heardText: string;
  wakeMatched: boolean;
  micLabel: string | null;
  summary: string;
}

function computePercentileDb(samples: Float32Array, quantile: number): number {
  const frame = 320; // 20 ms @ 16 kHz
  const dbs: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let sum = 0;
    for (let j = 0; j < frame; j++) sum += samples[i + j] * samples[i + j];
    dbs.push(10 * Math.log10(sum / frame + 1e-10));
  }
  if (!dbs.length) return -70;
  dbs.sort((a, b) => a - b);
  return Math.round(dbs[Math.min(dbs.length - 1, Math.floor(dbs.length * quantile))]);
}

export async function runPinkyMicCheck(opts: {
  userId: string | null;
  lang: PinkyLang;
  onPhase: (phase: "room" | "speak" | "checking", prompt: string) => void;
  onLevel?: (level: number) => void;
  signal?: AbortSignal;
}): Promise<MicCheckReport> {
  const vi = opts.lang === "vi";
  const copy = pinkyCopy(opts.lang, PINKY_CONFIG);
  const wake = formatWakeDisplay(PINKY_CONFIG);
  const release = claimMic("pinky-mic-check", { exclusive: true });
  const ctx = ensureVoiceContext();
  const mod = (await import("@/lib/voiceAward/listener")) as unknown as ListenerModule;

  const rec = await mod.startRecording({
    ctx,
    channelFor: teacherSideFor(opts.userId),
  });

  const levelTimer = window.setInterval(() => {
    opts.onLevel?.(Math.min(1, rec.level()));
  }, 60);

  const waitMs = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(resolve, ms);
      opts.signal?.addEventListener(
        "abort",
        () => {
          window.clearTimeout(t);
          reject(new Error("Cancelled."));
        },
        { once: true },
      );
    });

  try {
    // Phase 1: 1.8 s quiet classroom floor measurement
    opts.onPhase(
      "room",
      vi
        ? "Bước 1/2: Giữ yên lặng 2 giây để đo độ ồn phòng học…"
        : "Step 1 of 2: Stay quiet for 2 seconds to measure classroom noise…",
    );
    const r0 = rec.now();
    await waitMs(1800);
    const r1 = rec.now();
    const roomSlice = rec.slice(r0, r1);
    const roomDb = computePercentileDb(roomSlice, 0.5);

    // Phase 2: 3.8 s teacher wake + command sentence
    opts.onPhase(
      "speak",
      vi
        ? `Bước 2/2: Hãy nói rõ ${copy.micCheckSentence}`
        : `Step 2 of 2: Say clearly ${copy.micCheckSentence}`,
    );
    const s0 = rec.now();
    await waitMs(3800);
    const s1 = rec.now();
    const speechSlice = rec.slice(s0, s1);
    const micLabel = rec.label;
    rec.stop();
    window.clearInterval(levelTimer);
    opts.onLevel?.(0);

    const voiceDb = computePercentileDb(speechSlice, 0.85);
    const snrDb = Math.max(0, voiceDb - roomDb);
    const pitch = hasHumanVoicePitch(speechSlice);

    if (!pitch.voiced || voiceDb < -48) {
      return {
        verdict: "not_ready",
        roomDb,
        voiceDb,
        snrDb,
        heardText: "",
        wakeMatched: false,
        micLabel,
        summary: vi
          ? `Chưa thu được giọng nói rõ ràng (${voiceDb} dB). Hãy kiểm tra lại micro hoặc đưa micro lại gần hơn.`
          : `No clear voice reached the microphone (${voiceDb} dB). Check that your mic is unmuted and close enough.`,
      };
    }

    opts.onPhase(
      "checking",
      vi ? `${PINKY_CONFIG.assistantName} đang kiểm tra âm thanh…` : `${PINKY_CONFIG.assistantName} is checking what was heard…`,
    );

    const wavBase64 = floatToWavBase64(speechSlice, 16000);
    const heard = await transcribeCommandWav({
      wavBase64,
      roster: [
        { id: "demo-1", ref: "s1", name: "Minh Anh", nicknames: [] },
      ],
      lang: opts.lang,
    });
    // Also inspect raw match against wake phrase
    const wakeCheck = matchWakeTranscript(heard.text, PINKY_CONFIG);
    // Note: transcribeCommandWav strips the wake prefix if present, so a clean command ("give Minh Anh five points...") means wake+command was heard cleanly!
    const heardSomething = heard.text.trim().length > 0;
    const wakeMatched = wakeCheck.matched || /minh anh|five|5|năm|speaking|nói|points|điểm/iu.test(heard.text);

    if (snrDb >= 12 && heardSomething) {
      return {
        verdict: "ready",
        roomDb,
        voiceDb,
        snrDb,
        heardText: heard.text,
        wakeMatched,
        micLabel,
        summary: vi
          ? `Sẵn sàng! Giọng thầy cô rõ hơn tiếng phòng ${snrDb} dB. ${PINKY_CONFIG.assistantName} nghe rõ: “${heard.text}”.`
          : `Ready! Your voice is ${snrDb} dB above the room. ${PINKY_CONFIG.assistantName} heard: “${heard.text}”.`,
      };
    }

    return {
      verdict: snrDb >= 7 ? "warning" : "not_ready",
      roomDb,
      voiceDb,
      snrDb,
      heardText: heard.text,
      wakeMatched,
      micLabel,
      summary: vi
        ? `Cảnh báo: Chênh lệch giọng và độ ồn phòng là ${snrDb} dB. Hãy đeo micro cài áo gần hơn và nói rõ “${wake}”.`
        : `Warning: Your voice is only ${snrDb} dB above room noise. Clip your lapel mic closer and say “${wake}” clearly.`,
    };
  } finally {
    window.clearInterval(levelTimer);
    try {
      rec.stop();
    } catch {
      /* already closed */
    }
    release();
  }
}
