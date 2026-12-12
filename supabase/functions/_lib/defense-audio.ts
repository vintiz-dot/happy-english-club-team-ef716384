/**
 * defense-audio — server-generated MP3 audio for Defend My Level listening items.
 *
 * Replaces client-side `window.speechSynthesis` (which varied across browsers and
 * devices) with consistent, studio-clear neural TTS MP3 files stored in the
 * private `defense-audio` bucket and signed per active question.
 */
import { fileStoreEnvFromDeno, signedReadUrls } from "./file-store.ts";

export const DEFENSE_AUDIO_BUCKET = "defense-audio";
const AUDIO_VERSION = "v1";

const FEMALE_VOICES = [
  "en-GB-SoniaNeural",
  "en-US-AvaMultilingualNeural",
  "en-GB-LibbyNeural",
] as const;

const MALE_VOICES = [
  "en-GB-RyanNeural",
  "en-US-AndrewMultilingualNeural",
  "en-GB-ThomasNeural",
] as const;

const FEMALE_NAMES = new Set([
  "anna", "amy", "bella", "claire", "clara", "ella", "emily", "emma", "grace",
  "hannah", "helen", "jane", "jenny", "kate", "lan", "lily", "linh", "lisa",
  "lucy", "mai", "mary", "maya", "mia", "miss", "mom", "mother", "mrs", "ms",
  "mum", "nina", "olivia", "rachel", "rose", "sara", "sarah", "sophia", "sue",
  "woman", "girl",
]);

const MALE_NAMES = new Set([
  "adam", "alex", "ben", "bill", "bob", "boy", "dad", "dan", "david", "father",
  "harry", "henry", "jack", "james", "john", "josh", "leo", "liam", "luke",
  "man", "mark", "max", "mike", "minh", "mr", "nam", "nick", "noah", "oliver",
  "paul", "peter", "sam", "tim", "tom", "will",
]);

export interface ScriptLine {
  speaker: string;
  text: string;
}

export interface TtsEnv {
  azureKey?: string | null;
  azureRegion?: string | null;
  openAiKey?: string | null;
  fetch?: typeof fetch;
}

export function ttsEnvFromDeno(): TtsEnv {
  // deno-lint-ignore no-explicit-any
  const env = (globalThis as any).Deno?.env;
  return {
    azureKey: env?.get("azure_key") ?? null,
    azureRegion: env?.get("AZURE_SPEECH_REGION") || "southeastasia",
    openAiKey: env?.get("OPENAI_API_KEY") ?? null,
  };
}

/** Normalize transcript text before hashing or speaking. */
export function speakableScriptText(text: string): string {
  return text.replace(/_{2,}/g, " ... ").replace(/[→⟶]/g, ", ").replace(/\s+/g, " ").trim();
}

/** Parse a script written as `Tom: ... Anna: ...` or plain narrator prose. */
export function parseScriptLines(script: string): ScriptLine[] {
  const parts = String(script || "")
    .split(/\n+|(?=\b[A-Z][a-zA-Z]{1,15}:\s)/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lines = parts
    .map((p) => {
      const m = /^([A-Z][a-zA-Z]{1,15}):\s*(.+)$/s.exec(p);
      return m ? { speaker: m[1], text: speakableScriptText(m[2]) } : { speaker: "Narrator", text: speakableScriptText(p) };
    })
    .filter((l) => l.text.length > 0);
  if (lines.length) return lines;
  const fallback = speakableScriptText(String(script || ""));
  return fallback ? [{ speaker: "Narrator", text: fallback }] : [];
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Assign consistent, distinct neural voices per speaker across lines. */
export function assignSpeakerVoices(lines: ScriptLine[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  let femaleIdx = 0;
  let maleIdx = 0;
  let neutralIdx = 0;

  for (const { speaker } of lines) {
    if (out.has(speaker)) continue;
    const key = speaker.toLowerCase();
    let voice: string;
    if (key === "narrator") {
      voice = FEMALE_VOICES[0];
    } else if (FEMALE_NAMES.has(key)) {
      voice = FEMALE_VOICES[femaleIdx % FEMALE_VOICES.length];
      femaleIdx++;
    } else if (MALE_NAMES.has(key)) {
      voice = MALE_VOICES[maleIdx % MALE_VOICES.length];
      maleIdx++;
    } else {
      const combined = [
        FEMALE_VOICES[0],
        MALE_VOICES[0],
        FEMALE_VOICES[1],
        MALE_VOICES[1],
        FEMALE_VOICES[2],
        MALE_VOICES[2],
      ];
      voice = combined.find((v) => !used.has(v)) ?? combined[neutralIdx % combined.length];
      neutralIdx++;
    }
    used.add(voice);
    out.set(speaker, voice);
  }
  return out;
}

/** Build Azure Neural TTS SSML for single narrator or multi-speaker dialogue. */
export function buildDefenseSsml(script: string): string {
  const lines = parseScriptLines(script);
  const voices = assignSpeakerVoices(lines);
  const body = lines
    .map((line, i) => {
      const rawVoice = voices.get(line.speaker) ?? FEMALE_VOICES[0];
      const safeVoice = /^[A-Za-z0-9:-]{2,80}$/.test(rawVoice) ? rawVoice : FEMALE_VOICES[0];
      const pause = i > 0 ? `<break time="380ms"/>` : "";
      return `${pause}<voice name="${safeVoice}"><prosody rate="-8%">${escapeXml(line.text)}</prosody></voice>`;
    })
    .join("");
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">${body}</speak>`;
}

/** Deterministic content hash so any edit to `audio_script` triggers regeneration. */
export async function scriptAudioHash(script: string): Promise<string> {
  const normalized = parseScriptLines(script).map((l) => `${l.speaker}:${l.text}`).join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${AUDIO_VERSION}:${normalized}`));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

/** Synthesize MP3 audio via Azure Neural TTS (primary) or OpenAI TTS (fallback). */
export async function synthesizeDefenseAudio(
  script: string,
  env: TtsEnv,
): Promise<{ bytes: Uint8Array; provider: "azure" | "openai" }> {
  const f = env.fetch ?? fetch;
  const lines = parseScriptLines(script);
  if (!lines.length) throw new Error("Listening script is empty");

  if (env.azureKey) {
    const region = (env.azureRegion || "southeastasia").trim();
    const ssml = buildDefenseSsml(script);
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
      console.warn(`defense-audio: Azure TTS ${res.status}: ${errText.slice(0, 200)}`);
      if (!env.openAiKey) {
        throw new Error(`Azure TTS failed (${res.status})`);
      }
    }
  }

  if (env.openAiKey) {
    const plain = lines
      .map((l) => (l.speaker === "Narrator" ? l.text : l.text))
      .join(" ... ");
    const res = await f("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.openAiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice: "alloy",
        input: plain,
        response_format: "mp3",
        speed: 0.94,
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

  throw new Error("Neither azure_key nor OPENAI_API_KEY is configured for listening audio");
}

export async function ensureItemAudio(
  sb: any,
  item: { id: string; skill: string; audio_script: string | null; audio_path?: string | null; audio_hash?: string | null },
  env: TtsEnv,
  opts: { force?: boolean } = {},
): Promise<{ audio_path: string | null; audio_hash: string | null; generated: boolean }> {
  if (item.skill !== "listening" || !item.audio_script?.trim()) {
    return { audio_path: null, audio_hash: null, generated: false };
  }
  const hash = await scriptAudioHash(item.audio_script);
  if (!opts.force && item.audio_path && item.audio_hash === hash) {
    return { audio_path: item.audio_path, audio_hash: hash, generated: false };
  }

  const { bytes } = await synthesizeDefenseAudio(item.audio_script, env);
  const path = `items/${item.id}/${hash.slice(0, 16)}.mp3`;
  const { error: upErr } = await sb.storage
    .from(DEFENSE_AUDIO_BUCKET)
    .upload(path, bytes, { contentType: "audio/mpeg", upsert: true });
  if (upErr) throw new Error(`defense-audio upload failed: ${upErr.message}`);

  const now = new Date().toISOString();
  const { error: dbErr } = await sb
    .from("defense_items")
    .update({ audio_path: path, audio_hash: hash, audio_generated_at: now })
    .eq("id", item.id);
  if (dbErr) console.error("defense-audio: DB metadata update failed:", dbErr.message);

  if (item.audio_path && item.audio_path !== path) {
    await sb.storage.from(DEFENSE_AUDIO_BUCKET).remove([item.audio_path]).catch(() => {});
  }
  return { audio_path: path, audio_hash: hash, generated: true };
}

export async function clearItemAudio(
  sb: any,
  item: { id: string; audio_path?: string | null },
): Promise<void> {
  if (item.audio_path) {
    await sb.storage.from(DEFENSE_AUDIO_BUCKET).remove([item.audio_path]).catch(() => {});
  }
  try {
    await sb
      .from("defense_items")
      .update({ audio_path: null, audio_hash: null, audio_generated_at: null })
      .eq("id", item.id);
  } catch { /* ignore if migration not yet applied */ }
}

export async function signDefenseAudioUrls(
  sb: any,
  items: Array<{ audio_path?: string | null }>,
  seconds = 1800,
): Promise<Record<string, string>> {
  const paths = items.map((it) => it.audio_path).filter((p): p is string => !!p);
  if (!paths.length) return {};
  try {
    return await signedReadUrls(sb, fileStoreEnvFromDeno(), DEFENSE_AUDIO_BUCKET, paths, seconds);
  } catch (e) {
    console.warn("defense-audio: signing failed:", e instanceof Error ? e.message : e);
    return {};
  }
}
