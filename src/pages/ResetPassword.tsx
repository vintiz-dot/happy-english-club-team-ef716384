import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ArrowRight, KeyRound, LinkIcon, TriangleAlert, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { authCopy } from "@/lib/copy/auth";
import { Disclosure } from "@/components/fx/Disclosure";
import { SuccessCheck } from "@/components/fx/SuccessCheck";
import { syncRouteMeta } from "@/lib/routeMeta";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authEn, authText } from "@/components/auth/BiLine";
import { describeAuthError, type AuthErrorWords } from "@/components/auth/authErrors";
import { accountChangeOf, accountNoticeOf, hasRecoveryParams, identityOf, shouldReadyFromSession, type ResetAccountChange, type ResetIdentity } from "@/components/auth/resetAccount";

const LINK_BUTTON = cn(
  "inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-left text-hec-small font-semibold text-hec-brass underline-offset-4 hover:underline",
  FOCUS,
);

const SUBMIT_DISABLED = "disabled:border disabled:border-hec-line disabled:bg-hec-sunken disabled:text-hec-ink-faint disabled:opacity-100";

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

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<AuthErrorWords | null>(null);
  const navigate = useNavigate();
  // Round 2: the checking state ends. The address may already say the link is bad; otherwise getSession's
  // answer (no session) plus a short grace, or a ceiling when no answer comes at all.
  const [urlError] = useState(linkErrorFromUrl);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [gaveUp, setGaveUp] = useState<"expired" | "slow" | null>(null);
  // Aurelia C2 (R5 Major 5): the account the session holds, as the session already holds it (no new call): the
  // page says whose password the form changes. null = not known (a session without an e-mail).
  const [account, setAccount] = useState<string | null>(null);
  // C3 (R6 Minor 2): the session came from a genuine recovery link, so it IS the link's account: one line names it,
  // and "Not your account?" is not offered (it cannot apply) unless the account changes while the form is open.
  const [fromRecovery, setFromRecovery] = useState(false);
  const [notYouOpen, setNotYouOpen] = useState(false);
  // C3 (QA-ENGINEERING-3 Minor 4): the account is kept in step with EVERY auth event, not only the first answer. A
  // different person (another tab signed in) or none (signed out) while the form is open is said here, and the typed
  // passwords are cleared, so a save never changes an account the page did not name.
  const identityRef = useRef<ResetIdentity | undefined>(undefined);
  const formOpenRef = useRef(false);
  /** The person the form opened for: the notice is said against them, and goes when they are back. */
  const openedAsRef = useRef<ResetIdentity | undefined>(undefined);
  const [accountChange, setAccountChange] = useState<ResetAccountChange | null>(null);
  // A31: only a real recovery flow (PASSWORD_RECOVERY event or recovery URL params) may open the reset form.
  const recoveryFlowRef = useRef(
    typeof window !== "undefined" && hasRecoveryParams(window.location.hash, window.location.search),
  );
  const doneRef = useRef<HTMLDivElement>(null);

  // Wait for Supabase to process the recovery token from the URL hash.
  // The onAuthStateChange listener in useAuth will fire a PASSWORD_RECOVERY
  // event and set the session, which means the user is authenticated and
  // can call updateUser.
  useEffect(() => {
    /** The session an event (or getSession) carries becomes the named account; a change while the form is open is said. */
    const take = (session: { user?: { id?: string | null; email?: string | null } | null } | null | undefined) => {
      const next = identityOf(session);
      const change = accountChangeOf(identityRef.current, next, formOpenRef.current);
      identityRef.current = next;
      setAccount(next?.email ?? null);
      if (change) {
        // Typed for the account named before: cleared.
        setPassword("");
        setConfirmPassword("");
        setFailure(null);
      }
      // Said against the person the form opened for; gone again when they are back.
      if (formOpenRef.current) setAccountChange(accountNoticeOf(openedAsRef.current, next));
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          recoveryFlowRef.current = true;
          setReady(true);
          setFromRecovery(true);
        }
        // C3: every event (SIGNED_IN, SIGNED_OUT, USER_UPDATED, TOKEN_REFRESHED, INITIAL_SESSION, PASSWORD_RECOVERY)
        // names the account its session holds; nothing else is called.
        take(session);
      },
    );

    // Also check if we already have a session from a recovery flow (e.g. PKCE
    // code exchange or recovery params consumed during client init).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        if (shouldReadyFromSession(true, recoveryFlowRef.current)) setReady(true);
        // An event that already named someone is the newer word; getSession only fills in when none has.
        if (!identityRef.current) take(data.session);
      }
      // Read only: the answer has come (with or without a session).
      setSessionChecked(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  // No session after getSession answered: a short grace, then the link is named as expired or used.
  useEffect(() => {
    if (ready || !sessionChecked || urlError) return;
    const t = window.setTimeout(() => setGaveUp((g) => g ?? "expired"), GRACE_MS);
    return () => window.clearTimeout(t);
  }, [ready, sessionChecked, urlError]);

  // No answer at all: stop showing a loader that promises a form, and say so plainly.
  useEffect(() => {
    if (ready || urlError) return;
    const t = window.setTimeout(() => setGaveUp((g) => g ?? "slow"), SLOW_MS);
    return () => window.clearTimeout(t);
  }, [ready, urlError]);

  useEffect(() => {
    syncRouteMeta({
      title: "Choose a new password",
      canonicalPath: "/auth/reset-password",
    });
  }, []);

  // After success the form unmounts: focus goes to the message, not to the page body.
  useEffect(() => {
    if (success) doneRef.current?.focus();
  }, [success]);

  // C3: while the form is on screen, a change of account is said (see `take` above).
  useEffect(() => {
    const open = ready && !success && !urlError;
    // The person on this device when the form opens is the one it names from then on.
    if (open && !formOpenRef.current) openedAsRef.current = identityRef.current;
    formOpenRef.current = open;
  }, [ready, success, urlError]);

  // Validation helpers
  const passwordValid = password.length >= 6;
  const passwordsMatch = password === confirmPassword;
  // No session on this device any more: there is no account to change, so nothing is sent (C3).
  const canSubmit = passwordValid && passwordsMatch && !loading && accountChange?.kind !== "signedOut";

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
  // C2 (R5 Major 5): a link the provider reported as failed (an `error` / `error_description` in the hash or the
  // query) is said as such WHATEVER session this device holds: a signed-in session never turns a failed link into
  // "Choose a new password" for that session's account.
  const linkState: "expired" | "slow" | null = urlError ? "expired" : ready ? null : gaveUp;
  if (linkState) {
    const expired = linkState === "expired";
    // Signed in here while the link failed: the sign-in page would only send them home, so the way on is said.
    const signedInHere = expired && ready;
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
          {signedInHere ? (
            <p className="text-hec-small text-hec-ink">
              {account
                ? <BiLine k="reset.expiredSignedIn" vars={{ email: account }} viClassName="text-hec-caption" />
                : <BiLine k="reset.expiredSignedInNoEmail" viClassName="text-hec-caption" />}
            </p>
          ) : null}
        </div>
        <div className="mt-8 space-y-3">
          {signedInHere ? (
            <Button type="button" onClick={() => navigate("/dashboard")} className="h-auto w-full whitespace-normal py-3">
              <BiLine k="reset.toHome" className="text-center" viClassName="text-hec-caption text-current font-normal" />
            </Button>
          ) : (
            <Button type="button" onClick={requestNewLink} className="h-auto w-full whitespace-normal py-3">
              <BiLine k="reset.requestNew" className="text-center" viClassName="text-hec-caption text-current font-normal" />
            </Button>
          )}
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
        {/* The reason is plain text; the way there is a link that looks like one, in the house link style (brass,
            underlined, 44 px), so a family with a school login and no email sees where to go (C5, R8 Minor 10). */}
        <div className="mt-8 flex items-start gap-3 border-t border-hec-line pt-6 text-hec-small text-hec-ink-soft">
          <KeyRound aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-brass" />
          <div className="min-w-0 space-y-1">
            <p><BiLine k="reset.expiredCard" viClassName="text-hec-caption" /></p>
            <Link to="/claim" className={cn(LINK_BUTTON, "-ml-1 underline")}>
              <BiLine k="reset.expiredCardLink" viClassName="text-hec-caption font-normal text-current" />
              {/* One arrow form app-wide (C10, R13 Minor 9): the icon the kit's TextLink draws, never a text glyph. */}
              <ArrowRight aria-hidden="true" className="ml-1 h-4 w-4 shrink-0" />
            </Link>
          </div>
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
          <SuccessCheck size={48} haptic />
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

      {/* C2 (R5 Major 5): whose password this changes, before the first field. The e-mail is the session's own; it
          wraps, never cut. C3 (R6 Minor 2): ONE line, so the submit stays in the first phone screen; the way out (this
          page signs nobody out) waits behind "Not your account?", which is offered only when the session did not come
          from this link, or the account changed while the form was open. */}
      <div className="mb-6 space-y-1">
        {accountChange ? (
          <div role="alert" className="mb-2 flex items-start gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
            {accountChange.kind === "signedOut"
              ? <BiLine k="reset.accountSignedOut" viClassName="text-hec-caption" />
              : accountChange.email
                ? <BiLine k="reset.accountChanged" vars={{ email: accountChange.email }} viClassName="text-hec-caption" />
                : <BiLine k="reset.accountChangedNoEmail" viClassName="text-hec-caption" />}
          </div>
        ) : null}
        {accountChange?.kind === "signedOut" ? null : (
          <p className="flex items-start gap-2 text-hec-small text-hec-ink">
            <UserRound aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />
            {account
              ? <BiLine k="reset.forAccountShort" vars={{ email: account }} viClassName="text-hec-caption" />
              : <BiLine k="reset.forThisDeviceShort" viClassName="text-hec-caption" />}
          </p>
        )}
        {!fromRecovery || accountChange ? (
          <div className="pl-5">
            <button type="button" aria-expanded={notYouOpen} aria-controls="reset-not-you" onClick={() => setNotYouOpen((o) => !o)}
              className={LINK_BUTTON}>
              <BiLine k="reset.notYouToggle" viClassName="text-hec-caption font-normal" />
            </button>
            <Disclosure id="reset-not-you" open={notYouOpen}>
              <div className="space-y-1 pb-1 pl-1">
                <p className="text-hec-caption text-hec-ink-soft">
                  <BiLine k="reset.notYouSteps" viClassName="text-hec-caption" />
                </p>
                <button type="button" onClick={() => navigate("/dashboard")} className={LINK_BUTTON}>
                  <BiLine k="reset.toHome" viClassName="text-hec-caption font-normal" />
                </button>
              </div>
            </Disclosure>
          </div>
        ) : null}
      </div>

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
              <span className="flex items-start gap-1.5 text-hec-leaf">
                <SuccessCheck size={16} disc={false} className="mt-1" />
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
