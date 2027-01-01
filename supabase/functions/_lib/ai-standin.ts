/**
 * The one switch of the temporary AI stand-in, in a file of its own: a function that only needs to know whether it is
 * on does not import the router, and so is not handed every AI key by our own server (edge_main_index.ts).
 */
/**
 * True ONLY when `AI_STANDIN=gemini` is explicitly set.
 * Off by default: unset or any other value preserves 100% of existing behaviour.
 */
export function isGeminiStandinEnabled(): boolean {
  return ((globalThis as any).Deno?.env?.get("AI_STANDIN") ?? "").trim().toLowerCase() === "gemini";
}
