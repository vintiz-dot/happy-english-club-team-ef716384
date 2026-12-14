/**
 * game-tts — unified, content-addressed server-side Text-to-Speech engine for ALL HEC games.
 *
 * Guarantees ONE consistent studio-clear voice across every browser, device, classroom laptop,
 * and custom teacher-uploaded question set — replacing inconsistent browser `speechSynthesis`.
 *
 * Audio clips are cached permanently by SHA-256(version, voice, pace, text) inside the existing
 * private `defense-audio` storage bucket under `game-tts/v1/<pace>/<hash>.mp3`, so custom
 * uploaded content synthesizes once and replays instantaneously at zero extra TTS cost.
 */
import { fileStoreEnvFromDeno, signedReadUrls } from "./file-store.ts";

export const GAME_TTS_BUCKET = "defense-audio";
export const GAME_TTS_VERSION = "v1";
export const GAME_TTS_VOICE = "en-US-AvaMultilingualNeural";
export const GAME_TTS_OPENAI_VOICE = "nova";
export const GAME_TTS_MAX_CHARS = 480;

export type GameTtsPace = "slow" | "normal" | "brisk";

export interface GameTtsEnv {
  cloudRunUrl?: string | null;
  workerSecret?: string | null;
  googleTtsApiKey?: string | null;
  azureKey?: string | null;
  azureRegion?: string | null;
  openAiKey?: string | null;
  fetch?: typeof fetch;
}

export function gameTtsEnvFromDeno(): GameTtsEnv {
  // deno-lint-ignore no-explicit-any
  const env = (globalThis as any).Deno?.env;
  return {
    cloudRunUrl: env?.get("CLOUD_RUN_WORKER_URL") ?? null,
    workerSecret: env?.get("HEC_WORKER_SECRET") ?? null,
    googleTtsApiKey: env?.get("GOOGLE_TTS_API_KEY") ?? null,
    azureKey: env?.get("azure_key") ?? null,
    azureRegion: env?.get("AZURE_SPEECH_REGION") || "southeastasia",
    openAiKey: env?.get("OPENAI_API_KEY") ?? null,
  };
}

export function normalizePace(pace: unknown): GameTtsPace {
  if (pace === "slow" || pace === "brisk") return pace;
  return "normal";
}

/** Normalize game prompts, blanks, arrows, and custom sheet text into clean speakable prose. */
export function normalizeGameSpeechText(raw: string): string {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/_{2,}/g, " ... ")
    .replace(/\s*[→⟶]\s*/g, ", ")
    .replace(/\s\/\s/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, GAME_TTS_MAX_CHARS);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function azureRateFor(pace: GameTtsPace): string {
  if (pace === "slow") return "-22%";
  if (pace === "brisk") return "+0%";
  return "-8%";
}

function openAiSpeedFor(pace: GameTtsPace): number {
  if (pace === "slow") return 0.8;
  if (pace === "brisk") return 1.02;
  return 0.94;
}

/** Build Azure Neural TTS SSML pinned to ONE consistent studio voice across every game. */
export function buildGameTtsSsml(text: string, pace: GameTtsPace = "normal"): string {
  const clean = normalizeGameSpeechText(text);
  const rate = azureRateFor(pace);
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">` +
    `<voice name="${GAME_TTS_VOICE}">` +
    `<prosody rate="${rate}" pitch="+0%">${escapeXml(clean)}</prosody>` +
    `</voice></speak>`
  );
}

/** Deterministic content hash for permanent MP3 caching across standard & custom uploaded content. */
export async function gameSpeechHash(text: string, pace: GameTtsPace = "normal"): Promise<string> {
  const clean = normalizeGameSpeechText(text);
  const key = `${GAME_TTS_VERSION}:${GAME_TTS_VOICE}:${pace}:${clean}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

export async function gameSpeechPath(text: string, pace: GameTtsPace = "normal"): Promise<{ path: string; hash: string; clean: string }> {
  const clean = normalizeGameSpeechText(text);
  const hash = await gameSpeechHash(clean, pace);
  return {
    path: `game-tts/${GAME_TTS_VERSION}/${pace}/${hash}.mp3`,
    hash,
    clean,
  };
}

function googleSpeakingRateFor(pace: GameTtsPace): number {
  if (pace === "slow") return 0.82;
  if (pace === "brisk") return 1.06;
  return 0.94;
}

const VI_CHAR_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Synthesize consistent MP3 audio via Google Cloud TTS (primary), Azure Neural TTS, or OpenAI TTS (fallback). */
export async function synthesizeGameSpeech(
  text: string,
  pace: GameTtsPace,
  env: GameTtsEnv,
): Promise<{ bytes: Uint8Array; provider: "google" | "azure" | "openai" }> {
  const clean = normalizeGameSpeechText(text);
  if (!clean) throw new Error("Speech text is empty");
  const f = env.fetch ?? fetch;

  // 1a. Primary: Google Cloud TTS via Cloud Run worker (keyless GCP auth)
  if (env.cloudRunUrl && env.workerSecret) {
    try {
      const base = env.cloudRunUrl.replace(/\/+$/, "");
      const res = await f(`${base}/v1/tts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": env.workerSecret,
        },
        body: JSON.stringify({ text: clean, pace, format: "mp3" }),
      });
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength > 0) {
          const prov = (res.headers.get("x-tts-provider") || "").toLowerCase();
          return { bytes, provider: prov.includes("openai") ? "openai" : "google" };
        }
      } else {
        console.warn(`game-tts: Cloud Run Google TTS HTTP ${res.status}`);
      }
    } catch (e) {
      console.warn("game-tts: Cloud Run Google TTS error:", e instanceof Error ? e.message : e);
    }
  }

  // 1b. Primary: direct Google Cloud TTS REST API when GOOGLE_TTS_API_KEY is configured
  if (env.googleTtsApiKey) {
    try {
      const isVi = VI_CHAR_RE.test(clean);
      const res = await f(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(env.googleTtsApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            input: { text: clean },
            voice: {
              languageCode: isVi ? "vi-VN" : "en-US",
              name: isVi ? "vi-VN-Neural2-A" : "en-US-Neural2-F",
            },
            audioConfig: {
              audioEncoding: "MP3",
              speakingRate: googleSpeakingRateFor(pace),
            },
          }),
        },
      );
      if (res.ok) {
        const j = await res.json().catch(() => ({}));
        if (typeof j?.audioContent === "string" && j.audioContent.length > 0) {
          const bytes = decodeBase64Bytes(j.audioContent);
          if (bytes.byteLength > 0) return { bytes, provider: "google" };
        }
      } else {
        const errText = await res.text().catch(() => "");
        console.warn(`game-tts: Google TTS ${res.status}: ${errText.slice(0, 200)}`);
      }
    } catch (e) {
      console.warn("game-tts: Google TTS error:", e instanceof Error ? e.message : e);
    }
  }

  // 2. Legacy Azure Neural TTS if configured
  if (env.azureKey) {
    const region = (env.azureRegion || "southeastasia").trim();
    const ssml = buildGameTtsSsml(clean, pace);
    const res = await f(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": env.azureKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
        "User-Agent": "happy-class-mate",
      },
      body: ssml,
    });
    if (res.ok) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > 0) return { bytes, provider: "azure" };
    } else {
      const errText = await res.text().catch(() => "");
      console.warn(`game-tts: Azure TTS ${res.status}: ${errText.slice(0, 200)}`);
      if (!env.openAiKey) {
        throw new Error(`Azure TTS failed (${res.status})`);
      }
    }
  }

  // 3. Fallback: OpenAI neural TTS
  if (env.openAiKey) {
    const res = await f("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.openAiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice: GAME_TTS_OPENAI_VOICE,
        input: clean,
        response_format: "mp3",
        speed: openAiSpeedFor(pace),
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenAI TTS failed (${res.status}): ${errText.slice(0, 200)}`);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.byteLength) throw new Error("OpenAI TTS returned empty audio");
    return { bytes, provider: "openai" };
  }

  throw new Error("Neither Google Cloud TTS, azure_key, nor OPENAI_API_KEY is configured for game TTS");
}

export interface EnsureGameAudioResult {
  url: string;
  hash: string;
  cached: boolean;
  provider: "cache" | "google" | "azure" | "openai";
}

/**
 * Look up a cached game MP3 by content hash; if missing (e.g. brand-new custom uploaded content),
 * synthesize it once in the unified studio voice, store it permanently, and return a signed URL.
 */
export async function ensureGameAudio(
  sb: any,
  text: string,
  pace: GameTtsPace,
  env: GameTtsEnv,
  opts: {
    signSeconds?: number;
    beforeSynthesize?: () => void;
  } = {},
): Promise<EnsureGameAudioResult> {
  const { path, hash, clean } = await gameSpeechPath(text, pace);
  if (!clean) throw new Error("Speech text is empty");
  const signSeconds = opts.signSeconds ?? 3600;

  // 1. Check permanent cache first (zero TTS cost for already-generated standard or custom clips)
  const existingUrl = await signExistingPath(sb, path, signSeconds);
  if (existingUrl) {
    return { url: existingUrl, hash, cached: true, provider: "cache" };
  }

  // 2. Cache miss: enforce synthesis rate guard if provided, synthesize once, and cache permanently
  opts.beforeSynthesize?.();
  const { bytes, provider } = await synthesizeGameSpeech(clean, pace, env);
  const { error: upErr } = await sb.storage
    .from(GAME_TTS_BUCKET)
    .upload(path, bytes, {
      contentType: "audio/mpeg",
      cacheControl: "31536000",
      upsert: true,
    });
  if (upErr) {
    throw new Error(`game-tts cache upload failed: ${upErr.message}`);
  }

  const signed = await signExistingPath(sb, path, signSeconds);
  if (!signed) {
    throw new Error("game-tts could not sign newly cached clip");
  }
  return { url: signed, hash, cached: false, provider };
}

async function signExistingPath(sb: any, path: string, seconds: number): Promise<string | null> {
  // Check R2/Supabase via signedReadUrls first if the helper is usable, else direct storage sign.
  try {
    const dir = path.slice(0, path.lastIndexOf("/"));
    const file = path.slice(path.lastIndexOf("/") + 1);
    const { data: listed, error: listErr } = await sb.storage
      .from(GAME_TTS_BUCKET)
      .list(dir, { limit: 1, search: file });
    if (listErr || !Array.isArray(listed) || !listed.some((o: { name?: string }) => o.name === file)) {
      return null;
    }
    const urls = await signedReadUrls(sb, fileStoreEnvFromDeno(), GAME_TTS_BUCKET, [path], seconds);
    if (urls[path]) return urls[path];
  } catch {
    // Fall through to direct createSignedUrl
  }
  try {
    const { data, error } = await sb.storage.from(GAME_TTS_BUCKET).createSignedUrl(path, seconds);
    if (!error && data?.signedUrl) return data.signedUrl;
  } catch {
    // Not present yet
  }
  return null;
}
