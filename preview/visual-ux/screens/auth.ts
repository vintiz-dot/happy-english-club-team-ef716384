// Signed-out screens: sign-in, reset password, claim a card, a parent's video link, reception feedback,
// an unknown path. No session; nothing typed here is stored or sent.
//   auth        &admins=1|0 (the background admin check: 0 shows the "System setup required" notice)
//               &login=ok|bad (every sign-in, sign-up and reset answer)
//   auth-reset  &recovery=1|0 (0: the recovery event never arrives, the "checking your link" state stays)
//               &login=ok|bad (the password change)
//   claim       &claim=ok|bad|locked|refused|unknown|nonet|down (redeem-access-code's answer: 200, 400 uniform failure, 429 rate
//               limit, password refused, an unknown sentence, no connection, a 503 with no readable body); &login=bad with
//               claim=ok is "saved but not signed in"
//   parent-videos  &link=ok|bad (bad: parent-video-page answers 404); state=empty: no approved video yet
//   feedback    the insert answers like any write
//   not-found   /this-page-does-not-exist
// C1 AUTH-HOME:
//   auth, claim  &next=/oauth/consent?client=preview  the return destination: the access-card link on /auth carries it
//               to /claim, every "Sign in" on /claim carries it back, and a successful claim lands there. Anything not a
//               same-origin path (&next=https://example.invalid, &next=//x) is refused by oauthReturnPath and not carried.
//   claim       &claim=ok: "Setting up..." while the code is checked (400 ms), then "Password saved. Signing you in..."
//               for as long as the fake sign-in takes, then
//               the toast "Your password is saved and you are signed in."; &claim=nonet / down say the server was not
//               reached (Try again); &claim=bad says the code is not valid: three different sentences (A4).
//   every screen of this file shows the one school mark (the gold HEC logo, no white disc) beside the name.
// C2 LI-AUTH (R5 Major 5, Minor 15):
//   auth-reset  the form names the account the session holds: "You are signed in as preview@example.invalid. The new
//               password is for this account.", "Not your account? ..." and "Go to my home page".
//               &error=access_denied&error_code=otp_expired&error_description=... (the provider's failed link, in the
//               query as PKCE reports it; the preview keeps the query, not a hash): the expired state and NEVER the form,
//               whatever the session; none of the address's text is shown. With the default recovery (a session arrives
//               after 600 ms) it adds "This device is signed in as preview@example.invalid ..." and "Go to my home page";
//               with &recovery=0 (no session) it offers "Request a new link".
//   feedback    the school's lockup, the question as a label above the field, stacked EN/VI on Send and the errors;
//               Send with an empty message marks the field invalid and says why in English and Vietnamese.
// C3 LI (R6 Minors 2, 8; QA-ENGINEERING-3 Minor 4):
//   auth-reset  the recovery arrives as PASSWORD_RECOVERY, so ONE line names the account above the fields ("For
//               preview@example.invalid" + VI) and "Not your account?" is not offered; the Update password button is in
//               the first 390 x 844 screen. A failed link in the PHONE FRAME needs its query URL-encoded inside q:
//               /phone.html?w=390&h=844&q=screen%3Dauth-reset%26recovery%3D0%26error%3Daccess_denied%26error_code%3Dotp_expired
//               (unencoded, the &error= parts go to the frame, not the page, and the capture shows the form).
//               The account changing while the form is open cannot be shown here: the fake auth client sends no
//               SIGNED_IN for another user (docs/project-aurelia/status/C3-LI.md, Needs the lead).
//   feedback    "I am a..." starts with nothing chosen; Send with a message and no choice asks "Please choose who you
//               are" in English and Vietnamese, the four choices outlined in red, and sends nothing.
import { STATE, day, param } from "../helpers";
import type { ScreenDef } from "./types";

const GENERIC = "That code is not valid. It may have been used already or expired — ask the school for a new one.";

export const AUTH_SCREENS: Record<string, ScreenDef> = {
  auth: {
    role: "none",
    path: "/auth",
    build: () => ({
      functions: {
        // manage-admin-users { action: "checkAdmins" } -> { hasAdmins } (supabase/functions/manage-admin-users/index.ts:40)
        "manage-admin-users": (body: any) => {
          if (body?.action === "checkAdmins") return { data: { hasAdmins: param("admins") !== "0" }, error: null };
          if (body?.action === "bootstrap") return { data: { error: "The preview does not create accounts." }, error: null };
          return { httpError: [403, { error: "Admin only" }] };
        },
      },
    }),
  },
  "auth-reset": { role: "none", path: "/auth/reset-password", build: () => ({}) },
  claim: {
    role: "none",
    path: "/claim",
    build: () => ({
      functions: {
        // { success, email } on 200; { success:false, error } with 400 (uniform); 429 { error, retryAfter } from _lib/rate-limit.ts
        "redeem-access-code": () => {
          const c = param("claim") ?? "ok";
          if (c === "bad") return { httpError: [400, { success: false, error: GENERIC }] };
          if (c === "locked") return { httpError: [429, { error: "Rate limit exceeded. Please try again later.", retryAfter: 540 }] };
          if (c === "refused") return { httpError: [400, { success: false, error: "Could not set that password. Please try another." }] };
          if (c === "unknown") return { httpError: [400, { error: "Something new" }] };
          // the request never completed (offline, dropped connection)
          if (c === "nonet") return { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function" } };
          // the gateway answered with a page that is not JSON
          if (c === "down") return { rawError: { name: "FunctionsHttpError", message: "Edge Function returned a non-2xx status code", context: { status: 503, json: async () => { throw new Error("not json"); } } } };
          return { data: { success: true, email: "family-preview@example.invalid" }, error: null, delay: 400 };
        },
      },
    }),
  },
  "parent-videos": {
    role: "none",
    path: "/watch/preview-token-not-real",
    build: () => ({
      functions: {
        // parent-video-page: { student: { name }, videos: [{ id, title, date, url, grade, feedback }] }; 404 for a bad link
        "parent-video-page": () => {
          if (param("link") === "bad") return { httpError: [404, { error: "Not found" }] };
          if (STATE === "empty") return { data: { student: { name: "Lê Minh Khôi" }, videos: [] }, error: null };
          return {
            data: {
              student: { name: "Lê Minh Khôi" },
              videos: [
                { id: "pv-1", title: "My favourite animal", date: day(-3), url: "about:blank#video-1", grade: "A-", feedback: "Khôi spoke clearly and told us three facts about elephants. Next time, look at the camera a little more." },
                { id: "pv-2", title: "Say hello to your class", date: day(-17), url: "about:blank#video-2", grade: null, feedback: null },
              ],
            },
            error: null,
          };
        },
      },
    }),
  },
  feedback: { role: "none", path: "/feedback", build: () => ({}) },
  "not-found": { role: "none", path: "/this-page-does-not-exist", build: () => ({}) },
};
