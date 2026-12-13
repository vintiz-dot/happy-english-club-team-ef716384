/**
 * game-tts Edge Function
 * ======================
 * Unified studio Text-to-Speech engine for all HEC arcade games, speaking games,
 * Midnight Guest / Case Files clues, and custom teacher-uploaded question sets.
 *
 * Input:
 *   Single: { text: string, pace?: "slow" | "normal" | "brisk" }
 *   Batch:  { texts: string[], pace?: "slow" | "normal" | "brisk" }  (up to 8 clips, for smooth prefetch)
 *
 * Output:
 *   Single: { url, hash, cached, provider, voice }
 *   Batch:  { clips: Record<string, { url, hash, cached, provider }>, voice }
 */
import { requireSpender, SIGNED_IN_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { serviceClient } from "../_lib/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_lib/rate-limit.ts";
import {
  ensureGameAudio,
  GAME_TTS_VOICE,
  gameTtsEnvFromDeno,
  normalizeGameSpeechText,
  normalizePace,
} from "../_lib/game-tts.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Signed-in users (students, families, teachers, admins). Generous request limit because
// cached clips cost nothing; uncached synthesis has its own tighter budget below.
const GATE: SpendGate = {
  name: "game-tts",
  roles: SIGNED_IN_ROLES,
  limit: 300,
  windowMs: 10 * 60_000,
};

const SYNTHESIS_LIMIT = 90;
const SYNTHESIS_WINDOW_MS = 10 * 60_000;
const MAX_BATCH = 8;

class SynthesisRateLimitError extends Error {
  resetAt: number;
  constructor(resetAt: number) {
    super("Rate limit exceeded");
    this.resetAt = resetAt;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pace = normalizePace((body as Record<string, unknown>).pace);
    const sb = serviceClient();
    const env = gameTtsEnvFromDeno();

    const enforceSynthBudget = () => {
      const rl = checkRateLimit(
        `game-tts:synth:${spender.userId}`,
        SYNTHESIS_LIMIT,
        SYNTHESIS_WINDOW_MS,
        "user",
      );
      if (rl.limited) throw new SynthesisRateLimitError(rl.resetAt);
    };

    // Batch prefetch mode (used when a question card opens or a custom set starts)
    if (Array.isArray((body as Record<string, unknown>).texts)) {
      const rawTexts = (body as { texts: unknown[] }).texts
        .filter((t): t is string => typeof t === "string")
        .map(normalizeGameSpeechText)
        .filter(Boolean);
      const unique = [...new Set(rawTexts)].slice(0, MAX_BATCH);
      const clips: Record<string, { url: string; hash: string; cached: boolean; provider: string }> = {};
      for (const text of unique) {
        const res = await ensureGameAudio(sb, text, pace, env, {
          beforeSynthesize: enforceSynthBudget,
        });
        clips[text] = res;
      }
      return new Response(JSON.stringify({ clips, voice: GAME_TTS_VOICE }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Single clip mode
    const clean = normalizeGameSpeechText(String((body as Record<string, unknown>).text || ""));
    if (!clean) {
      return new Response(JSON.stringify({ error: "text is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = await ensureGameAudio(sb, clean, pace, env, {
      beforeSynthesize: enforceSynthBudget,
    });
    return new Response(JSON.stringify({ ...result, voice: GAME_TTS_VOICE }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    if (err instanceof SynthesisRateLimitError) {
      return rateLimitResponse(err.resetAt, corsHeaders);
    }
    console.error("game-tts error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Game TTS failed", fallback: true }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
