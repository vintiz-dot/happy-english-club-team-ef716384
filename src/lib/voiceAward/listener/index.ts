/**
 * The on-device listener of the voice points assistant (see ../listenerApi.ts for the
 * contract and the profile type). Browser only: the pure parts (engine,
 * calibrate, dtw, fbank, ...) are in their own files and are tested in node by
 * scripts/pgtest/voice-listener.test.mjs.
 *
 * Sound starts only after a tap: the caller passes the page's AudioContext,
 * made and resumed inside one (src/lib/voiceAward/device.ts). Always on
 * (1 Dec 2026): the listener keeps its engine and the voice model while the
 * microphone comes and goes (an iPhone takes it away on a call or a locked
 * screen; another part of the app may need it), so getting it back is quick.
 */
import type { CaptureStats, ListenerEvents, ListenerHandle, MicOpenOptions, VoiceprintProfile } from "../listenerApi";
import type { ListenerModule } from "../listenerApi";
import { setCaptureAudioSession } from "../device";
import { isAppSpeaking } from "../ttsActivity";
import { MicError, openMic, startContinuousRecording, type Mic } from "./capture";
import { buildProfileCore } from "./calibrate";
import { sameMicLabel } from "./closeMic";
import { ListenerEngine } from "./engine";
import { getEmbedService } from "./embedClient";
import type { SpotService } from "../kws/kwsClient";
import type { SpotFeed } from "../kws/stream";
import { getPinkySpotService } from "@/lib/pinky/voskSpotter";
import {
  adaptiveSilenceFrames,
  getActiveLiveRoster,
  getLiveWordsSnapshot,
} from "@/lib/pinky/liveHear";
import { deleteProfile, loadProfile, loadProfileStatus, saveProfile } from "./profileStore";

const pct = (f: number) => Math.round(f * 100);

async function embedderWithProgress(report: (text: string) => void) {
  let last = -1;
  return getEmbedService((f) => {
    const p = pct(f);
    if (p !== last) { last = p; report(`Downloading voice model ${p}%`); }
  });
}

async function buildProfile(
  userId: string,
  reading: Float32Array,
  wakeSamples: Float32Array[],
  micLabel: string | null,
  onProgress?: (fraction: number) => void,
) {
  // The model download is the first 0-30% of the bar when it is not cached yet.
  const embedder = await getEmbedService((f) => onProgress?.(f * 0.3));
  return buildProfileCore(userId, reading, wakeSamples, micLabel, embedder, (f) => onProgress?.(0.3 + f * 0.7));
}

export const VOICE_CHECK_STOPPED = "The voice check stopped working. Trying again.";

function abortError(): Error {
  return new MicError("aborted", "Stopped.");
}

/**
 * The phrase spotter for a listener: the page's one worker, started again when it has stopped.
 * A new worker knows nothing of what the old one heard, so its first piece is marked fresh.
 */
function spotFeed(first: SpotService): SpotFeed {
  let cur = first;
  return {
    async accept(samples, at, fresh) {
      let f = fresh;
      if (!cur.alive()) {
        cur = await getPinkySpotService();
        f = true;
      }
      return cur.accept(samples, at, f);
    },
  };
}

async function startListener(
  profile: VoiceprintProfile | null,
  events: ListenerEvents,
  opts: MicOpenOptions = {},
): Promise<ListenerHandle> {
  const signal = opts.signal;
  if (signal?.aborted) throw abortError();
  events.onState("loading", "Starting the microphone");
  setCaptureAudioSession(true);
  // Open the microphone first, inside the tap that asked for it (the model may take a while).
  let mic: Mic | null = await openMic(opts);
  let engine: ListenerEngine | null = null;
  let stopped = false;
  const wire = (m: Mic) => {
    m.onSamples = (s) => engine?.push(s);
    m.onTrack = (st) => {
      if (!stopped) events.onTrack?.(st);
    };
  };
  const teardown = () => {
    if (stopped) return;
    stopped = true;
    engine?.stop();
    mic?.close(); // stops the track and disconnects; the page's AudioContext stays
    mic = null;
  };
  // Aborting while the model loads releases the mic at once (the download itself carries on and is cached).
  let onAbort: (() => void) | null = null;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => { teardown(); reject(abortError()); };
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
  aborted.catch(() => undefined);
  let mode: NonNullable<ListenerHandle["mode"]> = "phrase";
  try {
    // The phrase spotter (10 Dec 2026): 6 MB from the app's own address, once. When it cannot load,
    // a teacher with a voiceprint is still heard through their own "HEC" samples, and the talk key works.
    let lastPct = -1;
    const spotter = await Promise.race([
      getPinkySpotService((f) => {
        const p = pct(f);
        if (p !== lastPct) { lastPct = p; events.onState("loading", `Downloading the listening model ${p}%`); }
      }).catch(() => null),
      aborted,
    ]);
    if (stopped) throw abortError();
    if (!spotter) mode = profile ? "samples" : "key";
    // The speaker model (26.5 MB) only for a teacher who has a voiceprint to compare with.
    const embedder = profile
      ? await Promise.race([embedderWithProgress((text) => events.onState("loading", text)), aborted])
      : null;
    if (stopped) throw abortError();
    engine = new ListenerEngine(profile, events, {
      ...(embedder ? { embed: (w: Float32Array) => embedder.embed(w).catch(() => { throw new Error(VOICE_CHECK_STOPPED); }) } : {}),
      ...(spotter ? { spot: spotFeed(spotter) } : {}),
      closeMic: () => {
        const label = mic?.label ?? null;
        return { on: !!opts.isCloseMic?.(label), sameMicAsProfile: !!profile && sameMicLabel(label, profile.micLabel) };
      },
      appSpeaking: () => isAppSpeaking(),
      endSilenceFrames: () => {
        const words = getLiveWordsSnapshot().text;
        return words.trim() ? adaptiveSilenceFrames(words, getActiveLiveRoster()) : null;
      },
    });
  } catch (e) {
    teardown();
    throw e;
  } finally {
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  }
  const eng = engine;
  if (mic) wire(mic);
  const ctx = opts.ctx ?? null;
  // restartMic runs one at a time (review 1 Dec 2026: two at once opened two microphones, both fed
  // the engine and the first was never closed, so the browser's microphone light stayed on after Off).
  let restarting: Promise<void> | null = null;
  // Goes up when the microphone is let go (releaseMic, stop): a microphone still being opened is then closed.
  let releases = 0;
  const openAgain = async (deviceId: string | undefined, rel: number) => {
    if (stopped || rel !== releases) throw abortError();
    const old = mic;
    mic = null;
    old?.close(); // an iPhone opens one capture at a time: the old one goes first
    const m = await openMic({ ctx: opts.ctx, deviceId: deviceId ?? opts.deviceId, timeoutMs: opts.timeoutMs, onWaitingFocus: opts.onWaitingFocus, channelFor: opts.channelFor });
    if (stopped || rel !== releases) {
      m.close();
      throw abortError();
    }
    mic = m;
    wire(m);
    if (!sameMicLabel(old?.label ?? null, m.label)) eng.forgetLevels();
    // A new microphone is listened to: forget a half-heard command, and end a pause it was in.
    eng.resync();
    eng.resume();
  };
  return {
    stop() {
      releases++;
      teardown();
    },
    pause() { eng.pause(); },
    updateProfile(p: VoiceprintProfile) { eng.updateProfile(p); },
    talk(by) { return mic ? eng.talk(by) : "busy"; },
    cancelTalk() { return mic ? eng.cancelTalk() : false; },
    setHolding(holding) { eng.setHolding(holding); },
    releaseHold() { return mic ? eng.releaseHold() : "idle"; },
    finishOrCancelTalk() { return mic ? eng.finishOrCancelTalk() : "idle"; },
    heard() { return eng.heard(); },
    mode,
    resume() { eng.resume(); },
    releaseMic() {
      releases++;
      const m = mic;
      mic = null;
      m?.close();
    },
    restartMic(o?: { deviceId?: string }) {
      const before = restarting;
      const rel = releases;
      const p: Promise<void> = (async () => {
        if (before) await before.catch(() => undefined);
        await openAgain(o?.deviceId, rel);
      })();
      restarting = p;
      const clear = () => {
        if (restarting === p) restarting = null;
      };
      p.then(clear, clear);
      return p;
    },
    stats(): CaptureStats {
      const busy = !!restarting;
      if (mic) return { ...mic.stats(), restarting: busy };
      return { trackState: null, trackMuted: false, contextState: ctx ? ctx.state : null, sinceAudioMs: Number.POSITIVE_INFINITY, label: null, restarting: busy };
    },
  };
}

const startRecording: ListenerModule["startRecording"] = (opts) => startContinuousRecording(opts ?? {});

export const listener: ListenerModule = {
  loadProfile,
  loadProfileStatus,
  saveProfile,
  deleteProfile,
  startRecording,
  buildProfile,
  startListener,
};

export { loadProfile, loadProfileStatus, saveProfile, deleteProfile, buildProfile, startListener, startRecording };
export { MicError } from "./capture";
/** Starts downloading the listening model ahead of time (when voice points is switched on). */
export function preloadPhraseModel(): Promise<void> {
  return getPinkySpotService().then(() => undefined);
}
/** Starts downloading the model ahead of time (e.g. when the enrolment dialog opens). */
export function preloadVoiceModel(onProgress?: (fraction: number) => void): Promise<void> {
  return getEmbedService(onProgress).then(() => undefined);
}
