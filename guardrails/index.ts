/**
 * guardrails/index.ts — Modular entry point for Layer 5
 * (Inbound Obfuscation Stripping, Delimiter Wrapping, Prompt Injection Classifier & Outbound PII Masking).
 *
 * Edge-compatible implementation: `supabase/functions/_lib/chat-guardrails.ts`
 * Any edit under `guardrails/` automatically triggers `.github/workflows/ai-eval-gate.yml`.
 */
export * from "../supabase/functions/_lib/chat-guardrails.ts";
