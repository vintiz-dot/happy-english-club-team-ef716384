/**
 * Admin > Fix it, the "fast Lark upload" line (8 Dec 2026). SKY 1's Lark mics paused at 0 of 56 parts with "Could
 * not get upload keys": the file service could not get Cloudflare's short-lived keys that let the HEC Classroom app
 * send each transmitter file straight to storage (rclone). The page now sends the file its own, slower way when
 * that happens, so nothing stops; this line says whether the fast way works, why not, and what to do.
 * Pure: the Worker's /healthz?keys=1 answer in, plain words out.
 */
export type KeysState = "ok" | "local" | "refused" | "not_set_up";
export interface KeysCheck { state: KeysState; reason?: string }
export interface KeysWords { level: "ok" | "info" | "act"; title: string; why: string; fix: string | null }

const NEW_TOKEN =
  "In Cloudflare: R2, Manage API tokens, Create Account API token, Object Read & Write on the hec-files bucket. " +
  "Then in Workers & Pages, hec-files, Settings, Variables and Secrets: put the Token value in R2_PARENT_TOKEN and the " +
  "Access Key ID in R2_PARENT_KEY_ID (both as Secret), and press Deploy. Then press Check again here.";

export function keysWords(k: KeysCheck | null): KeysWords | null {
  if (!k) return null;
  switch (k.state) {
    case "ok":
      return { level: "ok", title: "Fast Lark upload ready", why: "Cloudflare gives the app its upload keys.", fix: null };
    case "local":
      return {
        level: "info",
        title: "Fast Lark upload: keys made by the file service",
        why: `Cloudflare's key service refused (${k.reason ?? "no reason given"}), so the file service makes the keys itself. If those are refused too, each file still goes up the slower way.`,
        fix: `Nothing is stuck. To use Cloudflare's own keys again: ${NEW_TOKEN}`,
      };
    case "refused":
      return {
        level: "act",
        title: "Fast Lark upload is off",
        why: `The file service could not get upload keys (${k.reason ?? "no reason given"}). Lark mics still upload, the slower way.`,
        fix: NEW_TOKEN,
      };
    case "not_set_up":
      return {
        level: "info",
        title: "Fast Lark upload is not set up",
        why: "Lark mics upload the slower way, through the page.",
        fix: `To turn it on: ${NEW_TOKEN}`,
      };
  }
}
