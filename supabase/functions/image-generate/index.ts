/**
 * image-generate Edge Function
 * Uses OpenAI DALL·E 3 to generate a vocabulary illustration.
 * Returns { imageUrl: string } with OpenAI's temporary URL.
 */
import { requireSpender, STAFF_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import {
  generateImageWithGeminiStandin,
  isGeminiStandinEnabled,
  LlmKeyMissingError,
  recordLlmUsage,
  resolveTaskConfig,
  StandinDailyLimitError,
} from "../_lib/llm-router.ts";

// A signed-in account holding the teacher or admin role, and no more than 10 calls per
// account in each window: DALL-E 3, the dearest call here; staff only.
const GATE: SpendGate = { name: "image-generate", roles: STAFF_ROLES, limit: 10, windowMs: 10 * 60_000 };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

export function buildPrompt(word: string): string {
  return `A simple, clear, colorful illustration of '${word}' on a plain white background, suitable for children learning English. No text, no labels.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Who is asking, before anything is read or spent (audit F-02).
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  try {
    const { word } = await req.json();
    if (!word || typeof word !== "string") {
      return new Response(JSON.stringify({ error: "word is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (isGeminiStandinEnabled()) {
      try {
        const gem = await generateImageWithGeminiStandin({
          taskKey: "image-generate",
          prompt: buildPrompt(word.trim()),
        });
        return new Response(JSON.stringify({ imageUrl: gem.dataUrl }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        if (err instanceof StandinDailyLimitError) {
          return new Response(JSON.stringify({ error: err.message }), {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (err instanceof LlmKeyMissingError) {
          return new Response(JSON.stringify({ error: "GEMINI_API_KEY not configured" }), {
            status: 503,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        console.error("Gemini image generation error", err);
        return new Response(JSON.stringify({ error: "Image generation failed" }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "OPENAI_API_KEY not configured" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const imgCfg = await resolveTaskConfig("image-generate", {
      provider: "openai",
      modelId: "dall-e-3",
      mode: "balanced",
    });
    const imgModel = imgCfg.hasOverride && imgCfg.provider === "openai" ? imgCfg.modelId : "dall-e-3";
    const t0 = Date.now();
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: imgModel,
        prompt: buildPrompt(word.trim()),
        n: 1,
        size: "1024x1024",
        ...(imgModel === "dall-e-3" && imgCfg.mode === "deep" ? { quality: "hd" } : {}),
      }),
    });

    if (!r.ok) {
      const text = await r.text();
      console.error("OpenAI image error", r.status, text);
      return new Response(
        // The vendor's own text stays in the log, not in the answer (audit F-13).
        JSON.stringify({ error: "OpenAI image generation failed" }),
        {
          status: r.status >= 500 ? 502 : r.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const data = await r.json();
    const imageUrl = data?.data?.[0]?.url;
    recordLlmUsage({
      taskKey: "image-generate",
      provider: "openai",
      modelId: imgModel,
      mode: imgCfg.mode,
      imagesCount: 1,
      latencyMs: Date.now() - t0,
      status: imageUrl ? "ok" : "error",
    });
    if (!imageUrl) {
      return new Response(
        JSON.stringify({ error: "No image URL returned from OpenAI" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    return new Response(JSON.stringify({ imageUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("image-generate fatal", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
