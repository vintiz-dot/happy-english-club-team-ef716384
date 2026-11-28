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
 */
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { KeyRound, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { authCopy } from "@/lib/copy/auth";
import { AuthFrame, AuthHeading } from "@/components/auth/AuthFrame";
import { AuthField, FormAlert, PasswordInput } from "@/components/auth/AuthField";
import { BiLine, authText, type BiText } from "@/components/auth/BiLine";

const MIN_PASSWORD = 8;

/**
 * The words for an error the page set, in both languages, and what to do next. The two local checks and
 * the uniform "code not valid" sentence are matched exactly; any other message from the server is shown
 * as it came, with the plain next step beneath.
 */
function claimErrorWords(error: string): { text: BiText; next: BiText | null; field: "code" | "password" | null } {
  if (error === authCopy["claim.error.short"].en) return { text: authText("claim.error.short"), next: null, field: "password" };
  if (error === authCopy["claim.error.mismatch"].en) return { text: authText("claim.error.mismatch"), next: null, field: "password" };
  if (error === authCopy["claim.error.code"].en) return { text: authText("claim.error.code"), next: authText("claim.error.next"), field: "code" };
  return { text: { en: error, vi: "" }, next: authText("claim.error.next"), field: null };
}

export default function ClaimAccess() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD) {
      setError(`Please choose a password of at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("redeem-access-code", {
        body: { code, new_password: password },
      });

      // invoke() reports a generic "non-2xx"; the real (deliberately uniform)
      // message is in the body.
      if (fnErr) {
        let detail = "That code is not valid. It may have been used already or expired — ask the school for a new one.";
        try {
          const b = await (fnErr as any).context?.json?.();
          if (b?.error) detail = b.error;
        } catch { /* keep the uniform message */ }
        throw new Error(detail);
      }
      if (data?.success === false) throw new Error(data.error);

      // Sign them straight in — a locked-out parent should not have to
      // remember what to do next.
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password,
      });
      if (signInErr) {
        toast.success("Password set — please sign in with your new password.");
        navigate("/auth");
        return;
      }

      toast.success("You're all set!");
      navigate("/dashboard");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const words = error ? claimErrorWords(error) : null;
  const codeError = words?.field === "code";
  const passwordError = words?.field === "password";

  return (
    <AuthFrame width="md">
      <span
        aria-hidden="true"
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-hec-lg border border-hec-line bg-hec-sunken"
      >
        <KeyRound className="h-6 w-6 text-hec-brass" />
      </span>
      <AuthHeading
        title={<BiLine k="claim.title" viClassName="mt-2 font-sans text-hec-body" />}
        sub={<BiLine k="claim.sub" viClassName="text-hec-small" />}
      />

      <form onSubmit={submit} className="space-y-6">
        <AuthField
          id="code"
          label={<BiLine k="claim.code" className="text-hec-body" viClassName="text-hec-small" />}
          helper={<BiLine k="claim.codeHelp" viClassName="text-hec-caption" />}
        >
          {(describedBy) => (
            <Input
              id="code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="XXXXX-XXXXX"
              className="min-h-14 text-center font-mono text-hec-h2 tracking-widest"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              aria-describedby={describedBy}
              aria-invalid={codeError || undefined}
            />
          )}
        </AuthField>

        <AuthField
          id="password"
          label={<BiLine k="claim.password" className="text-hec-body" viClassName="text-hec-small" />}
          helper={<BiLine k="claim.passwordRule8" viClassName="text-hec-caption" />}
        >
          {(describedBy) => (
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`At least ${MIN_PASSWORD} characters`}
              autoComplete="new-password"
              className="min-h-12"
              aria-describedby={describedBy}
              aria-invalid={passwordError || undefined}
            />
          )}
        </AuthField>

        <AuthField id="confirm" label={<BiLine k="claim.confirm" className="text-hec-body" viClassName="text-hec-small" />}>
          {(describedBy) => (
            <PasswordInput
              id="confirm"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="min-h-12"
              aria-describedby={describedBy}
              aria-invalid={passwordError || undefined}
            />
          )}
        </AuthField>

        {words && <FormAlert tone="error" text={words.text} next={words.next} />}

        <Button
          type="submit"
          disabled={busy || !code.trim() || !password || !confirm}
          className="h-auto min-h-12 w-full whitespace-normal py-3"
        >
          <BiLine
            k={busy ? "claim.busy" : "claim.submit"}
            className="text-center"
            viClassName="text-hec-caption text-current font-normal"
          />
        </Button>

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
          <Link
            to="/auth"
            className={cn(
              "inline-flex min-h-hec-target items-center rounded-hec-sm px-1 font-semibold text-hec-brass underline underline-offset-4",
              FOCUS,
            )}
          >
            <BiLine k="claim.signIn" viClassName="text-hec-caption font-normal text-hec-brass" />
          </Link>
        </p>
      </div>
    </AuthFrame>
  );
}
