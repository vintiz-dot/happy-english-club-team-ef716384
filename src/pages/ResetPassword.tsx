import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authEn, authText, type BiText } from "@/components/auth/BiLine";
import { describeAuthError, type AuthErrorWords } from "@/components/auth/authErrors";

const LINK_BUTTON = cn(
  "inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-left text-hec-small font-semibold text-hec-brass underline-offset-4 hover:underline",
  FOCUS,
);

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<AuthErrorWords | null>(null);
  const navigate = useNavigate();

  // Wait for Supabase to process the recovery token from the URL hash.
  // The onAuthStateChange listener in useAuth will fire a PASSWORD_RECOVERY
  // event and set the session, which means the user is authenticated and
  // can call updateUser.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event) => {
        if (event === "PASSWORD_RECOVERY") {
          setReady(true);
        }
      },
    );

    // Also check if we already have a session (e.g. page refresh after
    // the recovery token was consumed).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setReady(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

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
      toast.success("Password updated successfully!");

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

  // ---- Loading state while Supabase processes the recovery token ----
  if (!ready) {
    return (
      <AuthFrame>
        <div role="status" aria-live="polite">
          <AuthHeading
            title={<BiLine k="reset.checking" viClassName="mt-2 font-sans text-hec-body" />}
            sub={<BiLine k="reset.checkingHelp" viClassName="text-hec-small" />}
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
        <div className="mt-6">
          <button type="button" onClick={() => navigate("/auth")} className={LINK_BUTTON}>
            <BiLine k="reset.requestNew" viClassName="text-hec-caption font-normal" />
          </button>
        </div>
      </AuthFrame>
    );
  }

  // ---- Success state ----
  if (success) {
    return (
      <AuthFrame>
        <div role="status" aria-live="polite" className="space-y-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-leaf/30 bg-hec-leaf-tint">
            <CheckCircle aria-hidden="true" className="h-6 w-6 text-hec-leaf" />
          </span>
          <AuthHeading
            title={<BiLine k="reset.doneTitle" viClassName="mt-2 font-sans text-hec-body" />}
            sub={<BiLine k="reset.doneBody" viClassName="text-hec-small" />}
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

  // ---- Main form ----
  return (
    <AuthFrame>
      <AuthHeading
        title={<BiLine k="reset.title" viClassName="mt-2 font-sans text-hec-body" />}
        sub={<BiLine k="reset.sub" viClassName="text-hec-small" />}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* New password */}
        <AuthField
          id="new-password"
          label={<BiLine k="reset.new" viClassName="text-hec-caption" />}
          helper={<BiLine k="field.passwordRule6" viClassName="text-hec-caption" />}
        >
          {(describedBy) => (
            <>
              <PasswordInput
                id="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
                        className={`h-1 flex-1 rounded-full transition-colors duration-hec-hover ease-hec ${
                          password.length >= i * 3
                            ? password.length >= 10
                              ? "bg-hec-leaf"
                              : password.length >= 8
                                ? "bg-hec-warn"
                                : "bg-hec-danger-fill"
                            : "bg-hec-sunken"
                        }`}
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
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
        <Button type="submit" disabled={!canSubmit} className="h-auto w-full whitespace-normal py-3">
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
