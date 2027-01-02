/**
 * ClaimAccess (/claim) — the family redeems the code on their printed card
 * and chooses their own password.
 *
 * Public by necessity: whoever lands here is locked out, so there is no
 * session to check. All the hardening lives server-side in
 * redeem-access-code (hashed single-use expiring codes, per-code attempt
 * lock, IP rate limiting, uniform errors, staff accounts refused).
 *
 * This page deliberately reveals NOTHING before a valid code is presented —
 * no student name, no email, no hint about whether a code exists. On
 * success it signs the family straight in, because asking a locked-out
 * parent to now go and log in manually is where they would give up.
 *
 * Aurelia (AUTH): the plainest wording on the front door, three numbered
 * steps, a big code field, English with the Vietnamese beneath everywhere,
 * and every failure said in words with what to do next. The redemption call,
 * its checks and its limits are exactly as they were.
 *
 * Aurelia AUTH round 2: the page now READS the answer instead of passing its
 * sentence through. Every answer redeem-access-code can give is named (see
 * `ClaimFailure`), and a request that never reached the function, or came back
 * with no usable answer, is said as exactly that: never as "code not valid".
 * The calls, their arguments and their order are as before; the one addition
 * is router state on the navigation to /auth, so the sign-in page can say the
 * password IS saved and which login to use (lead's ruling 3).
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { authCopy, type AuthCopyKey } from "@/lib/copy/auth";
import { BRASS_LINK, SUBMIT_DISABLED } from "@/components/auth/recipes";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authEn, authText, type BiText } from "@/components/auth/BiLine";
import type { ClaimArrivalState } from "@/components/auth/claimArrival";
import { SuccessCheck } from "@/components/fx/SuccessCheck";
import { syncRouteMeta } from "@/lib/routeMeta";

const MIN_PASSWORD = 6;

/**
 * Every way a claim can fail, named. The server's answers (redeem-access-code/index.ts):
 *   400 "That code is not valid. It may have been used already or expired — ask the school for a new one."
 *       (deliberately ONE sentence for unknown, used, expired, revoked, locked after 5 tries, a staff account,
 *       a code shorter than 6 characters, and any internal failure; the page cannot and must not tell them apart)
 *   400 "Please choose a password of at least 6 characters."           (also the page's own local check)
 *   400 "Could not set that password. Please try another."              (code accepted, password refused; the try counts)
 *   429 "Rate limit exceeded. Please try again later." + retryAfter s   (_lib/rate-limit.ts: 10 tries per IP per 10 min)
 *   200 { success: true, email }                                        (the login address)
 * Anything else with a sentence is `unknown` (shown beneath a bilingual line). No answer at all is `unreachable`.
 */
type ClaimFailure =
  | { kind: "short" }
  | { kind: "mismatch" }
  | { kind: "code" }
  | { kind: "passwordRefused" }
  | { kind: "rateLimited"; seconds: number | null }
  | { kind: "unreachable" }
  | { kind: "unknown"; message: string }
  | { kind: "savedNotSignedIn" };

const SERVER_PASSWORD_REFUSED = "Could not set that password. Please try another.";
const SERVER_RATE_LIMITED = "Rate limit exceeded. Please try again later.";

function rateLimited(retryAfter: unknown): ClaimFailure {
  const n = typeof retryAfter === "number" ? retryAfter : typeof retryAfter === "string" && retryAfter.trim() !== "" ? Number(retryAfter.trim()) : NaN;
  const seconds = Number.isFinite(n) && n > 0 ? Math.max(1, Math.ceil(n)) : null;
  return { kind: "rateLimited", seconds };
}

/** A sentence the server answered with, matched exactly against the function's own sentences. */
function classifyServerSentence(sentence: string): ClaimFailure {
  if (sentence === authCopy["claim.error.code"].en) return { kind: "code" };
  if (sentence === authCopy["claim.error.short"].en) return { kind: "short" };
  if (sentence === SERVER_PASSWORD_REFUSED) return { kind: "passwordRefused" };
  if (sentence === SERVER_RATE_LIMITED || /^Too many requests right now\./i.test(sentence)) return rateLimited(null);
  return { kind: "unknown", message: sentence };
}

/**
 * Reads the error `functions.invoke` returned. What supabase-js (functions-js 2.75) lets the page tell apart:
 *   FunctionsFetchError  the request did not complete: offline, DNS, the connection dropped, a timeout or abort.
 *                        The page CANNOT tell whether the function received it (a dropped answer looks the same).
 *   FunctionsRelayError  Supabase's gateway answered that it could not reach the function.
 *   FunctionsHttpError   the function (or the gateway) answered non-2xx; `context` is the Response. With a JSON
 *                        body carrying `error`, that is the server's sentence. A 5xx page, a gateway error such
 *                        as BOOT_ERROR (`message`, no `error`) or an unreadable body is no usable answer.
 * Reading the body is the same single `context.json()` the page always did; nothing is sent.
 */
async function readRedeemFailure(fnErr: unknown): Promise<ClaimFailure> {
  const err = fnErr as { name?: unknown; context?: unknown } | null;
  const name = typeof err?.name === "string" ? err.name : "";
  if (name === "FunctionsFetchError" || name === "FunctionsRelayError") return { kind: "unreachable" };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { kind: "unreachable" };
  const context = err?.context as { status?: unknown; headers?: { get?: (name: string) => string | null }; json?: () => Promise<unknown> } | undefined;
  const status = typeof context?.status === "number" ? context.status : null;
  let body: { error?: unknown; retryAfter?: unknown } | null = null;
  try {
    const read = typeof context?.json === "function" ? await context.json() : null;
    body = read && typeof read === "object" ? (read as { error?: unknown; retryAfter?: unknown }) : null;
  } catch {
    body = null; // not JSON, or nothing came back
  }
  if (status === 429) {
    const headerRetry = typeof context?.headers?.get === "function" ? context.headers.get("Retry-After") : null;
    return rateLimited(body?.retryAfter ?? headerRetry);
  }
  const sentence = body && typeof body.error === "string" && body.error.trim() ? body.error : null;
  if (!sentence) return { kind: "unreachable" };
  return classifyServerSentence(sentence);
}

interface FailureWords {
  text: BiText;
  next: BiText | null;
  extra: BiText | null;
  detail: string | null;
  /** the field the failure belongs to; null = said for the whole form */
  field: "code" | "password" | "confirm" | null;
  tone: "error" | "notice";
}

function failureWords(f: ClaimFailure, lostEarlier: boolean): FailureWords {
  const base = { next: null, extra: null, detail: null, tone: "error" as const };
  switch (f.kind) {
    case "short":
      return { ...base, text: authText("claim.error.short"), field: "password" };
    case "mismatch":
      return { ...base, text: authText("claim.error.mismatch"), field: "confirm" };
    case "code":
      return {
        ...base,
        text: authText("claim.error.code"),
        next: authText("claim.error.next"),
        extra: lostEarlier ? authText("claim.error.codeAfterLost") : null,
        field: "code",
      };
    case "passwordRefused":
      return {
        ...base,
        text: authText("claim.error.passwordRefused"),
        next: authText("claim.error.passwordRefusedNext"),
        field: "password",
      };
    case "rateLimited": {
      const s = f.seconds;
      let text: BiText;
      if (s === null) {
        text = authText("claim.error.rateLimitedNoTime");
      } else if (s < 60) {
        text =
          s === 1
            ? authText("claim.error.rateLimitedOneSecond")
            : {
                en: authCopy["claim.error.rateLimitedSeconds"].en.replace("{seconds}", String(s)),
                vi: authCopy["claim.error.rateLimitedSeconds"].vi.replace("{seconds}", String(s)),
              };
      } else {
        const m = Math.ceil(s / 60);
        text =
          m === 1
            ? authText("claim.error.rateLimitedOne")
            : {
                en: authCopy["claim.error.rateLimited"].en.replace("{minutes}", String(m)),
                vi: authCopy["claim.error.rateLimited"].vi.replace("{minutes}", String(m)),
              };
      }
      return { ...base, text, next: authText("claim.error.rateLimitedNext"), field: null };
    }
    case "unreachable":
      return { ...base, text: authText("claim.error.unreachable"), next: authText("claim.error.unreachableNext"), field: null };
    case "unknown":
      return {
        ...base,
        text: authText("claim.error.unknown"),
        next: authText("claim.error.unknownNext"),
        detail: f.message,
        field: null,
      };
    case "savedNotSignedIn":
      return {
        ...base,
        tone: "notice",
        text: authText("claim.error.savedNotSignedIn"),
        next: authText("claim.error.savedNotSignedInNext"),
        field: null,
      };
  }
}

/** A step's label: the number drawn in a disc beside the words, so the three steps read at a glance on a phone. */
function StepLabel({ n, k }: { n: number; k: AuthCopyKey }) {
  return (
    <span className="flex items-start gap-3">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-hec-action text-hec-small font-semibold tabular-nums text-hec-on-action">
        {n}
      </span>
      <BiLine k={k} className="pt-0.5 text-hec-body font-semibold" viClassName="text-hec-small" />
    </span>
  );
}

/** The page's brass links (one recipe, round 3 Minor 12). */
const CLAIM_LINK = BRASS_LINK;

export default function ClaimAccess() {
  const navigate = useNavigate();
  const location = useLocation();
  // C1: the sign-in page's return destination, when it sent one (`?next=`, the agent-integration consent screen).
  // Checked by the same helper the sign-in page uses (a same-origin path only, never another site) and passed on to
  // every link back to sign-in; after a successful claim the parent lands there instead of the home page. With no
  // `?next=`, everything goes where it always went.
  // A value the helper refuses comes back as "/": that is no destination, so it is not carried and the claim ends on
  // the dashboard as before.
  const nextParam = new URLSearchParams(location.search).get("next");
  const checkedNext = nextParam ? oauthReturnPath(nextParam) : null;
  const oauthNext = checkedNext && checkedNext !== "/" ? checkedNext : null;
  const nextSearch = oauthNext ? `?next=${encodeURIComponent(oauthNext)}` : "";
  const signInTo = { pathname: "/auth", search: nextSearch };
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  // C1 (A4): which step a successful claim is on, said apart from every failure: the code is being checked and the
  // password saved, then (the function said yes) the sign-in. Presentation only.
  const [phase, setPhase] = useState<"saving" | "signingIn">("saving");
  const [failure, setFailure] = useState<ClaimFailure | null>(null);
  // An earlier try in this visit got no answer: it may have gone through and used the code.
  const lostEarlier = useRef(false);
  // Round 3 (R2-AUTH Minor 2): the login the answer returned once the password was saved, so the "saved, not signed
  // in" link can hand it to the sign-in page (router state, as the signInErr branch does; never the URL).
  const savedEmail = useRef<string | null>(null);

  useEffect(() => {
    syncRouteMeta({
      title: "Use access card",
      description: "Redeem your printed Happy English Club access card and set your password.",
      canonicalPath: "/claim",
    });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailure(null);

    if (password.length < MIN_PASSWORD) {
      setFailure({ kind: "short" });
      return;
    }
    if (password !== confirm) {
      setFailure({ kind: "mismatch" });
      return;
    }

    setBusy(true);
    setPhase("saving");
    // True once the function has answered that the password is set.
    let saved = false;
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("redeem-access-code", {
        body: { code, new_password: password },
      });

      // invoke() reports a generic "non-2xx"; the real (deliberately uniform)
      // message is in the body. No usable body = the server was not reached.
      if (fnErr) {
        const read = await readRedeemFailure(fnErr);
        if (read.kind === "unreachable") lostEarlier.current = true;
        setFailure(read);
        return;
      }
      if (data?.success === false) {
        setFailure(typeof data.error === "string" && data.error ? classifyServerSentence(data.error) : { kind: "unreachable" });
        return;
      }
      saved = data?.success === true;
      savedEmail.current = saved && typeof data?.email === "string" && data.email ? data.email : null;
      if (saved) setPhase("signingIn");

      // Sign them straight in — a locked-out parent should not have to
      // remember what to do next.
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password,
      });
      if (signInErr) {
        // The password is set (when the function said so); the sign-in page says that, in both
        // languages, and fills in the login the answer returned. Router state, never the URL.
        const state: ClaimArrivalState = {
          claimArrival: { saved, email: typeof data?.email === "string" && data.email ? data.email : null },
        };
        navigate(signInTo, { state });
        return;
      }

      // C1 (A4): success said as what happened (saved AND signed in), in both languages.
      toast.success(authCopy["toast.allSet"].en, { description: authCopy["toast.allSet"].vi });
      navigate(oauthNext ?? "/dashboard");
    } catch {
      // Nothing here throws on a normal answer. After the function said the password is set, the truth is
      // "saved, not signed in"; before that, no usable answer came back.
      if (saved) {
        setFailure({ kind: "savedNotSignedIn" });
      } else {
        lostEarlier.current = true;
        setFailure({ kind: "unreachable" });
      }
    } finally {
      setBusy(false);
    }
  };

  const words = failure ? failureWords(failure, lostEarlier.current) : null;
  const codeError = words?.field === "code" ? words : null;
  const passwordError = words?.field === "password" ? words : null;
  // The confirm field: the submitted mismatch, else live feedback once both are typed out (as on Reset).
  const liveMismatch = confirm.length > 0 && confirm.length >= password.length && confirm !== password;
  const confirmError: BiText | null =
    words?.field === "confirm" ? words.text : liveMismatch ? authText("claim.mismatchLive") : null;
  const confirmMatches = confirm.length > 0 && confirm === password && password.length >= MIN_PASSWORD;
  const formWords = words && words.field === null ? words : null;

  /** Typing in a field clears the failure tied to it (a mismatch also clears from the first password);
   *  a form-level failure stays until the next try. */
  const clearFor = (field: "code" | "password" | "confirm") => {
    if (!words) return;
    if (words.field === field || (field === "password" && words.field === "confirm")) setFailure(null);
  };

  return (
    <AuthFrame width="md">
      <AuthHeading
        title={<BiLine k="claim.title" viClassName="mt-1 font-sans text-hec-small" />}
        sub={<BiLine k="claim.sub" viClassName="text-hec-caption" />}
      />

      <form onSubmit={submit} className="space-y-8">
        <AuthField
          id="code"
          label={<StepLabel n={1} k="claim.code" />}
          helper={<BiLine k="claim.codeHelp" viClassName="text-hec-caption" />}
          error={codeError ? codeError.text : null}
          errorNext={codeError ? codeError.next : null}
          errorExtra={codeError ? codeError.extra : null}
        >
          {(describedBy, invalid) => (
            <Input
              id="code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                clearFor("code");
              }}
              placeholder="XXXXX-XXXXX"
              data-code=""
              className="min-h-14 text-center font-mono text-hec-h2 tracking-widest"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
            />
          )}
        </AuthField>
        {/* Round 3 (R2-AUTH Minor 10): "your earlier try may have gone through, try signing in first" now has its way
            there, right under it. The sign-in page then says to use the login printed on the card. */}
        {codeError?.extra ? (
          <p className="-mt-4">
            <Link
              to={signInTo}
              state={{ claimArrival: { saved: false, email: null } } satisfies ClaimArrivalState}
              className={cn(CLAIM_LINK, "underline")}
            >
              <BiLine k="claim.signInNow" viClassName="text-hec-caption font-normal text-hec-brass" />
            </Link>
          </p>
        ) : null}

        <AuthField
          id="password"
          label={<StepLabel n={2} k="claim.password" />}
          helper={<BiLine k="claim.passwordRule8" viClassName="text-hec-caption" />}
          error={passwordError ? passwordError.text : null}
          errorNext={passwordError ? passwordError.next : null}
        >
          {(describedBy, invalid) => (
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFor("password");
              }}
              autoComplete="new-password"
              className="min-h-12"
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
            />
          )}
        </AuthField>

        <AuthField
          id="confirm"
          label={<StepLabel n={3} k="claim.confirm" />}
          error={confirmError}
          helper={
            confirmMatches ? (
              <span className="flex items-start gap-1.5 text-hec-leaf">
                <SuccessCheck size={16} disc={false} className="mt-1" />
                <BiLine k="claim.matchLive" viClassName="text-hec-caption text-hec-leaf" />
              </span>
            ) : undefined
          }
        >
          {(describedBy, invalid) => (
            <PasswordInput
              id="confirm"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                clearFor("confirm");
              }}
              autoComplete="new-password"
              className="min-h-12"
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
            />
          )}
        </AuthField>

        {formWords ? (
          <FormAlert
            tone={formWords.tone}
            text={formWords.text}
            next={formWords.next}
            extra={formWords.extra}
            detail={formWords.detail}
            action={
              failure?.kind === "unreachable" ? (
                <Button type="submit" variant="outline" disabled={busy} className="h-auto whitespace-normal py-2">
                  <RefreshCw aria-hidden="true" />
                  <BiLine k="claim.error.retry" className="text-left" viClassName="text-hec-caption font-normal" />
                </Button>
              ) : failure?.kind === "savedNotSignedIn" ? (
                <Link
                  to={signInTo}
                  // the password is saved: the sign-in page says so and fills in the login (Minor 2)
                  state={{ claimArrival: { saved: true, email: savedEmail.current } } satisfies ClaimArrivalState}
                  className={cn(CLAIM_LINK, "px-1 underline")}
                >
                  <BiLine k="claim.signIn" viClassName="text-hec-caption font-normal text-hec-brass" />
                </Link>
              ) : null
            }
          />
        ) : null}

        <Button
          type="submit"
          disabled={busy || !code.trim() || !password || !confirm}
          // one stable name (the step is announced once, by the status region below, not again as a new name)
          aria-label={authEn("claim.submit")}
          aria-busy={busy || undefined}
          className={cn("h-auto min-h-12 w-full whitespace-normal py-3", SUBMIT_DISABLED)}
        >
          <BiLine
            k={busy ? (phase === "signingIn" ? "claim.signingIn" : "claim.busy") : "claim.submit"}
            className="text-center"
            viClassName="text-hec-caption text-current font-normal"
          />
        </Button>
        {/* C1 (A4): each step of a claim that is going well is announced, apart from the failures above (which are
            alerts in their own fields): "Setting up", then "Password saved. Signing you in". Always mounted, so a
            screen reader hears the change. */}
        <p role="status" aria-live="polite" className="sr-only">
          {busy ? <BiLine k={phase === "signingIn" ? "claim.signingIn" : "claim.busy"} /> : null}
        </p>

        <p className="flex items-start gap-2 text-hec-caption text-hec-ink-soft">
          <ShieldCheck aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
          <BiLine k="claim.private" viClassName="text-hec-caption" />
        </p>
      </form>

      <div className="mt-8 space-y-4 border-t border-hec-line pt-6 text-hec-small text-hec-ink-soft">
        <p>
          <BiLine k="claim.lostCard" viClassName="text-hec-caption" />
        </p>
        <p className="flex flex-wrap items-center gap-x-2">
          <BiLine k="claim.already" viClassName="text-hec-caption" />
          <Link to={signInTo} className={cn(CLAIM_LINK, "px-1 underline")}>
            <BiLine k="claim.signIn" viClassName="text-hec-caption font-normal text-hec-brass" />
          </Link>
        </p>
      </div>
    </AuthFrame>
  );
}
