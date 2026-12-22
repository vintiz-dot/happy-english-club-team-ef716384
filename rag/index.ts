/**
 * rag/index.ts — Modular entry point for Layer 2 (Hybrid RAG Pipeline with Citation & Confidence Gating).
 *
 * Canonical knowledge base corpus: `rag/hec-knowledge-base.v1.yaml`
 * Edge-compatible implementation:  `supabase/functions/_lib/chat-rag.ts`
 * Any edit under `rag/` automatically triggers `.github/workflows/ai-eval-gate.yml`.
 */
export * from "../supabase/functions/_lib/chat-rag.ts";
