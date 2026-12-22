/**
 * tools/index.ts — Modular entry point for Layer 3 & Layer 4
 * (Zero-Trust Tool Bounds, Strict Input Validation, Timeouts, Idempotency & HITL Business Caps).
 *
 * Edge-compatible implementation: `supabase/functions/_lib/chat-tool-bounds.ts`
 * Any edit under `tools/` automatically triggers `.github/workflows/ai-eval-gate.yml`.
 */
export * from "../supabase/functions/_lib/chat-tool-bounds.ts";
