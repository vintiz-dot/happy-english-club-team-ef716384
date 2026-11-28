import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CheckCircle, KeyRound, LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { authCopy } from "@/lib/copy/auth";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authEn, authText } from "@/components/auth/BiLine";
import { describeAuthError, type AuthErrorWords } from "@/components/auth/authErrors";
import { ChangePassword } from "@/components/auth/ChangePassword";
import { LINK_BUTTON, SUBMIT_DISABLED } from "@/components/auth/recipes";

/**
 * How long the page waits for the recovery after Supabase has answered `getSession` without a session.
 * getSession waits for the client to finish reading the link (the recovery session is made while it
 * initialises), so by then a good link has already produced a session or the PASSWORD_RECOVERY event; the
 * grace only covers a slow tab delivering that event. If getSession never answers, the page stops waiting
 * at SLOW_MS and says it is slow (not that the link expired: that it cannot know).
 */
const GRACE_MS = 2000;
const SLOW_MS = 10000;

/**
 * Supabase reports a bad recovery link in the address it sends the browser back to: in the hash for the
 * implicit flow (`#error=access_denied&error_code=otp_expired&error_description=...`), in the query for
 * PKCE. Read once on arrival; nothing is sent. Only THAT the link came back with an error is kept: the
 * address is written by whoever made the link, so none of its text is ever shown on this page (anyone can
 * send a parent a link to the school's own site with a sentence of their choosing in `error_description`).
 */
function linkErrorFromUrl(): { present: true } | null {
  if (typeof window === "undefined") return null;
  const sources = [window.location.hash, window.location.search];
  for (const raw of sources) {
    if (!raw) continue;
    const p = new URLSearchParams(raw.replace(/^[#?]/, ""));
    const error = p.get("error");
    const code = p.get("error_code");
    const description = p.get("error_description");
    if (error || code || description) return { present: true };
  }
  return null;
}

/**
 * Round 3 (R2-AUTH item 14, lead's ruling G2): is this session a RECOVERY session, made by a reset link?
 *
 * Before, ANY session opened the new-password form, so on a shared phone signed in as account A, opening a link meant
 * for account B (or simply this address) offered to change A's password with no word about whose it was. Supabase
 * writes how a session was made into its access token's `amr` claim ("password" for a sign-in, "recovery" for a reset
 * link), so the token the page already holds says which it is. Nothing is called and nothing is sent: the payload is
 * only read here, to choose what the page shows (the server still decides whether `updateUser` is allowed).
 * A recovery claim older than RECOVERY_FRESH_S (the link's own lifetime is an hour) is treated as an ordinary session.
 *
 * Why not the PASSWORD_RECOVERY event alone: this page is lazy-loaded, and the client handles the link (and fires
 * that event, and clears the address) as the app starts, often before this page's listener exists; that is why the
 * page has always also asked getSession. The event still counts when the page does see it.
 */
const RECOVERY_FRESH_S = 60 * 60;
function isRecoverySession(accessToken: string | undefined | null, nowS: number): boolean {
  if (!accessToken) return false;
  try {
    const part = accessToken.split(".")[1];
    if (!part) return false;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const payload = JSON.parse(json) as { amr?: Array<{ method?: string; timestamp?: number }> };
    return (payload.amr ?? []).some(
      (a) => a?.method === "recovery" && typeof a.timestamp === "number" && nowS - a.timestamp <= RECOVERY_FRESH_S,
    );
  } catch {
    return false;
  }
}

/** "Account · Tài khoản", then the login itself: whose password this page is about (round 3). */
function AccountLine({ email, className }: { email: string; className?: string }) {
  return (
    <p className={cn("text-hec-small text-hec-ink", className)}>
      <span className="block text-hec-caption font-medium text-hec-ink-soft">
        {authEn("reset.account")}
        <span lang="vi" className="font-normal"> · {authCopy["reset.account"].vi}</span>
      </span>
      <span className="block break-all font-mono">{email}</span>
    </p>
  );
}

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  // ready = this is a recovery session (the event, or a recovery token): the form may open
  const [ready, setReady] = useState(false);
  // the PASSWORD_RECOVERY event itself was seen on this visit (it outranks an error in the address)
  const [recoveryEvent, setRecoveryEvent] = useState(false);
  // a session that a reset link did NOT make: the person is simply signed in (round 3, G2)
  const [signedIn, setSignedIn] = useState(false);
  // whose password this page would change, named above the form (round 3)
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [failure, setFailure] = useState<AuthErrorWords | null>(null);
  const navigate = useNavigate();
  // Round 2: the checking state ends. The address may already say the link is bad; otherwise getSession's
  // answer (no session) plus a short grace, or a ceiling when no answer comes at all.
  const [urlError] = useState(linkErrorFromUrl);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [gaveUp, setGaveUp] = useState<"expired" | "slow" | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // Wait for Supabase to process the recovery token from the URL hash.
  // The onAuthStateChange listener in useAuth will fire a PASSWORD_RECOVERY
  // event and set the session, which means the user is authenticated and
  // can call updateUser.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          setReady(true);
          setRecoveryEvent(true);
          setSignedIn(false);
          setAccountEmail(session?.user?.email ?? null);
        }
      },
    );

    // Also check if we already have a session (e.g. page refresh after
    // the recovery token was consumed). Round 3 (G2): only a RECOVERY session opens the form; an ordinary one means
    // the person is signed in and is sent to Change password instead.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setAccountEmail(data.session.user?.email ?? null);
        if (isRecoverySession(data.session.access_token, Math.floor(Date.now() / 1000))) setReady(true);
        else setSignedIn(true);
      }
      // Read only: the answer has come (with or without a session).
      setSessionChecked(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  // No session after getSession answered: a short grace, then the link is named as expired or used.
  useEffect(() => {
    if (ready || signedIn || !sessionChecked || urlError) return;
    const t = window.setTimeout(() => setGaveUp((g) => g ?? "expired"), GRACE_MS);
    return () => window.clearTimeout(t);
  }, [ready, signedIn, sessionChecked, urlError]);

  // No answer at all: stop showing a loader that promises a form, and say so plainly.
  useEffect(() => {
    if (ready || signedIn || urlError) return;
    const t = window.setTimeout(() => setGaveUp((g) => g ?? "slow"), SLOW_MS);
    return () => window.clearTimeout(t);
  }, [ready, signedIn, urlError]);

  // After success the form unmounts: focus goes to the message, not to the page body.
  useEffect(() => {
    if (success) doneRef.current?.focus();
  }, [success]);

  // Validation helpers
  const passwordValid = password.length >= 6;
  const passwordsMatch = password === confirmPassword;
  const canSubmit = passwordValid && passwordsMatch && !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setFailure(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setSuccess(true);
      toast.success("Password updated successfully!", { description: authCopy["toast.passwordUpdated"].vi });

      // Redirect to dashboard after a brief moment
      setTimeout(() => {
        navigate("/dashboard", { replace: true });
      }, 2000);
    } catch (error: any) {
      // Said in place, under the form, with the message the call returned.
      setFailure(describeAuthError(error.message || "Failed to update password"));
    } finally {
      setLoading(false);
    }
  };

  /** The existing forgot-password path: the sign-in page, opened in its "Reset your password" state. */
  const requestNewLink = () => navigate("/auth", { state: { mode: "forgot" } });

  // ---- The link cannot be used: said by name, with one way on ----
  // Round 3 (G2): an address that carries an error is that link's answer, so it wins over a session that is already
  // there (an earlier recovery, or an ordinary sign-in); only the recovery event of THIS visit outranks it.
  const linkState: "expired" | "slow" | null = recoveryEvent
    ? null
    : urlError
      ? "expired"
      : ready || signedIn
        ? null
        : gaveUp;
  if (linkState) {
    const expired = linkState === "expired";
    return (
      <AuthFrame>
        <div role="alert" className="space-y-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-sunken">
            <LinkIcon aria-hidden="true" className="h-6 w-6 text-hec-ink-soft" />
          </span>
          <AuthHeading
            title={<BiLine k={expired ? "reset.expiredTitle" : "reset.slowTitle"} viClassName="mt-1 font-sans text-hec-small" />}
            sub={<BiLine k={expired ? "reset.expiredBody" : "reset.slowBody"} viClassName="text-hec-caption" />}
          />
        </div>
        <div className="mt-8 space-y-3">
          <Button type="button" onClick={requestNewLink} className="h-auto w-full whitespace-normal py-3">
            <BiLine k="reset.requestNew" className="text-center" viClassName="text-hec-caption text-current font-normal" />
          </Button>
          {!expired ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.reload()}
              className="h-auto w-full whitespace-normal py-3"
            >
              <BiLine k="reset.reload" className="text-center" viClassName="text-hec-caption font-normal" />
            </Button>
          ) : null}
        </div>
        <div className="mt-8 border-t border-hec-line pt-6">
          <Link
            to="/claim"
            className={cn("flex min-h-hec-target items-start gap-3 rounded-hec-sm text-hec-small text-hec-ink-soft", FOCUS)}
          >
            <KeyRound aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-brass" />
            <BiLine k="reset.expiredCard" viClassName="text-hec-caption" />
          </Link>
        </div>
      </AuthFrame>
    );
  }

  // ---- Signed in, but not by a reset link (round 3, G2): not this page's form ----
  // The person is simply signed in (or the session is not a fresh recovery). Their password is changed where the app
  // already changes it: Change password, in the account menu (the round button at the top right), which is also
  // offered right here. This page names the account so nobody changes the wrong one on a shared phone.
  if (signedIn && !ready && !success) {
    return (
      <AuthFrame>
        <div role="status" className="space-y-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-sunken">
            <KeyRound aria-hidden="true" className="h-6 w-6 text-hec-ink-soft" />
          </span>
          <AuthHeading
            title={<BiLine k="reset.signedInTitle" viClassName="mt-1 font-sans text-hec-small" />}
            sub={<BiLine k="reset.signedInBody" viClassName="text-hec-caption" />}
          />
          {accountEmail ? <AccountLine email={accountEmail} /> : null}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {/* the app's own Change password (the same dialog the account menu opens) */}
          <ChangePassword />
          <Button type="button" variant="outline" onClick={() => navigate("/dashboard", { replace: true })} className="h-auto whitespace-normal py-2">
            <BiLine k="reset.toHome" className="text-center" viClassName="text-hec-caption font-normal" />
          </Button>
        </div>
      </AuthFrame>
    );
  }

  // ---- Loading state while Supabase processes the recovery token (bounded: see above) ----
  if (!ready) {
    return (
      <AuthFrame>
        <div role="status" aria-live="polite">
          <AuthHeading
            title={<BiLine k="reset.checking" viClassName="mt-1 font-sans text-hec-small" />}
            sub={<BiLine k="reset.checkingHelp" viClassName="text-hec-caption" />}
          />
        </div>
        {/* The form's shape, so nothing jumps when the link is confirmed. */}
        <div aria-hidden="true" className="space-y-6">
          <div className="space-y-2">
            <span className="hec-skeleton block h-4 w-1/3 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-11 rounded-hec-md bg-hec-sunken" />
          </div>
          <div className="space-y-2">
            <span className="hec-skeleton block h-4 w-2/5 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-11 rounded-hec-md bg-hec-sunken" />
          </div>
          <span className="hec-skeleton block h-12 rounded-hec-md bg-hec-sunken" />
        </div>
      </AuthFrame>
    );
  }

  // ---- Success state ----
  if (success) {
    return (
      <AuthFrame>
        <div ref={doneRef} tabIndex={-1} role="status" aria-live="polite" className="space-y-4 outline-none">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-leaf/30 bg-hec-leaf-tint">
            <CheckCircle aria-hidden="true" className="h-6 w-6 text-hec-leaf" />
          </span>
          <AuthHeading
            title={<BiLine k="reset.doneTitle" viClassName="mt-1 font-sans text-hec-small" />}
            sub={<BiLine k="reset.doneBody" viClassName="text-hec-caption" />}
          />
        </div>
      </AuthFrame>
    );
  }

  const strengthKey =
    password.length < 6
      ? "reset.strength.short"
      : password.length < 8
        ? "reset.strength.fair"
        : password.length < 10
          ? "reset.strength.good"
          : "reset.strength.strong";
  // Danger only for "Too short"; "Fair" is a caution, not a failure (it meets the rule).
  const strengthFill = password.length < 6 ? "bg-hec-danger-fill" : password.length < 8 ? "bg-hec-warn" : "bg-hec-leaf";

  // ---- Main form ----
  return (
    <AuthFrame>
      <AuthHeading
        title={<BiLine k="reset.title" viClassName="mt-1 font-sans text-hec-small" />}
        sub={<BiLine k="reset.sub" viClassName="text-hec-caption" />}
      />

      {/* Whose password this changes (round 3, R2-AUTH item 14): the account the reset link signed in. */}
      {accountEmail ? <AccountLine email={accountEmail} className="mb-6" /> : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* New password: no placeholder (dots in an empty field read as a saved password); the rule beneath. */}
        <AuthField
          id="new-password"
          label={<BiLine k="reset.new" viClassName="text-hec-caption" />}
          helper={<BiLine k="field.passwordRule6" viClassName="text-hec-caption" />}
        >
          {(describedBy) => (
            <>
              <PasswordInput
                id="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (failure) setFailure(null);
                }}
                required
                minLength={6}
                autoFocus
                autoComplete="new-password"
                aria-describedby={describedBy ? `${describedBy} new-password-strength` : "new-password-strength"}
              />
              {/* Strength indicator: the bars and the word, never colour alone */}
              {password.length > 0 && (
                <div id="new-password-strength" className="flex items-center gap-2">
                  <div aria-hidden="true" className="flex flex-1 gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={cn(
                          "h-1 flex-1 rounded-full transition-colors duration-hec-hover ease-hec",
                          password.length >= i * 3 ? strengthFill : "bg-hec-sunken",
                        )}
                      />
                    ))}
                  </div>
                  <span className="shrink-0 text-right text-hec-caption text-hec-ink-soft">
                    <span className="sr-only">{authEn("reset.strengthLabel")}: </span>
                    <BiLine k={strengthKey} viClassName="text-hec-caption" />
                  </span>
                </div>
              )}
            </>
          )}
        </AuthField>

        {/* Confirm password */}
        <AuthField
          id="confirm-password"
          label={<BiLine k="reset.confirm" viClassName="text-hec-caption" />}
          error={confirmPassword.length > 0 && !passwordsMatch ? authText("reset.mismatch") : null}
          helper={
            confirmPassword.length > 0 && passwordsMatch && passwordValid ? (
              <span className="flex items-start gap-1 text-hec-leaf">
                <CheckCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
                <BiLine k="reset.match" viClassName="text-hec-caption text-hec-leaf" />
              </span>
            ) : undefined
          }
        >
          {(describedBy, invalid) => (
            <PasswordInput
              id="confirm-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (failure) setFailure(null);
              }}
              required
              minLength={6}
              autoComplete="new-password"
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              className={confirmPassword.length > 0 && passwordsMatch ? "border-hec-leaf" : undefined}
            />
          )}
        </AuthField>

        {failure && (
          <FormAlert
            tone="error"
            text={failure.text}
            next={failure.next ?? authText("reset.failedNext")}
            detail={failure.detail}
          />
        )}

        {/* Submit */}
        <Button type="submit" disabled={!canSubmit} className={cn("h-auto w-full whitespace-normal py-3", SUBMIT_DISABLED)}>
          <BiLine
            k={loading ? "reset.busy" : "reset.submit"}
            className="text-center"
            viClassName="text-hec-caption text-current font-normal"
          />
        </Button>
      </form>

      {/* Back to login link */}
      <div className="mt-6 flex justify-center">
        <button type="button" onClick={() => navigate("/auth")} className={LINK_BUTTON}>
          <BiLine k="back.toSignIn" className="text-center" viClassName="text-hec-caption font-normal" />
        </button>
      </div>
    </AuthFrame>
  );
};

export default ResetPassword;
