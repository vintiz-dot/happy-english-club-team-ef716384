// smart-dictation Edge Function
// Proxies requests to OpenAI gpt-4o-mini for ESL pronunciation correction.
// The OPENAI_API_KEY must be set in Supabase Dashboard → Edge Functions → Secrets.

import { requireSpender, type SpendGate } from "../_lib/ai-gate.ts";
import { DICTATION_CHARS, textRefused, WORD_CHARS } from "../_lib/text-limit.ts";
import { LlmKeyMissingError, runLlmText } from "../_lib/llm-router.ts";

// A signed-in account holding a role, and no more than 40 calls per
// account in each window: OpenAI gpt-4o-mini per dictated sentence.
const GATE: SpendGate = { name: "smart-dictation", limit: 40, windowMs: 5 * 60_000 };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Who is asking, before anything is read or spent (audit F-02).
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  try {
    const { rawText, targetLanguage } = await req.json();
    const refused = textRefused({ rawText: [rawText, DICTATION_CHARS], targetLanguage: [targetLanguage, WORD_CHARS] }, corsHeaders);
    if (refused) return refused;

    if (!rawText || typeof rawText !== "string") {
      return new Response(
        JSON.stringify({ error: "rawText is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Vietnamese mode — return as-is, no AI needed
    if (targetLanguage !== "en") {
      return new Response(
        JSON.stringify({ correctedText: rawText }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const systemPrompt =
      "You are a supportive ESL teacher. A 7-year-old Vietnamese student learning English just spoke the following text. " +
      "1. Correct any obvious 'Viet-glish' phonetic mispronunciations. " +
      "2. Fix the grammar and spelling to a standard CEFR A1/A2 level while keeping their original meaning intact. " +
      "3. Output ONLY the corrected English sentence.";

    try {
      const res = await runLlmText({
        task: "smart-dictation",
        defaults: {
          provider: "openai",
          modelId: "gpt-4o-mini",
          mode: "instant",
          temperature: 0.3,
          maxTokens: 400,
        },
        system: systemPrompt,
        userContent: rawText,
        temperature: 0.3,
        maxTokens: 400,
      });
      return new Response(
        JSON.stringify({ correctedText: res.text.trim() || rawText }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (err) {
      if (err instanceof LlmKeyMissingError) {
        console.error(`${err.message} in edge function secrets.`);
        return new Response(
          JSON.stringify({ correctedText: rawText, warning: "AI polishing unavailable" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("smart-dictation LLM error:", err);
      return new Response(
        JSON.stringify({ correctedText: rawText, warning: "AI polishing failed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error) {
    console.error("smart-dictation error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
