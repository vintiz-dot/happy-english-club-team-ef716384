/**
 * Change password, from the account menu (the shell's header and UserMenu render the trigger).
 *
 * C1 AUTH-HOME: the dialog speaks like the rest of the front door: English with the Vietnamese beneath on the title,
 * the instruction, the labels, the rule, every failure and its next step, and the success toast; failures are said in
 * place, tied to their field (they were English-only toasts that vanished). The call is exactly as before:
 * `supabase.auth.updateUser({ password })` for the signed-in account, with the same two local checks first (the two
 * entries match; at least 6 characters, the rule this dialog always had: A17, owner's decision). The trigger button
 * is unchanged, because it sits in the shell's header.
 */
import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { authCopy } from "@/lib/copy/auth";
import { AuthField, FormAlert, PasswordInput } from "./AuthField";
import { BiLine, authText, type BiText } from "./BiLine";
import { describeAuthError, type AuthErrorWords } from "./authErrors";

const MIN_PASSWORD = 6;

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // what the last try said, in place: a local check tied to its field, or the service's answer for the form
  const [fieldError, setFieldError] = useState<{ field: "new" | "confirm"; text: BiText } | null>(null);
  const [failure, setFailure] = useState<AuthErrorWords | null>(null);
  // Which try the dialog is showing: closing it starts afresh, so a late answer to a try made before the close never
  // writes its error or busy state into the reopened dialog (it is said as a toast instead).
  const attempt = useRef(0);

  const reset = () => {
    attempt.current++;
    setNewPassword("");
    setConfirmPassword("");
    setFieldError(null);
    setFailure(null);
    setLoading(false);
  };

  const handleChangePassword = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFieldError(null);
    setFailure(null);

    if (newPassword !== confirmPassword) {
      setFieldError({ field: "confirm", text: authText("claim.error.mismatch") });
      return;
    }

    if (newPassword.length < MIN_PASSWORD) {
      setFieldError({ field: "new", text: authText("error.passwordShort") });
      return;
    }

    const mine = ++attempt.current;
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      // Said whether or not the dialog is still open: the password HAS changed.
      toast.success(authCopy["toast.passwordChanged"].en, { description: authCopy["toast.passwordChanged"].vi });
      if (attempt.current === mine) {
        setOpen(false);
        reset();
      }
    } catch (error: any) {
      const words = describeAuthError(error?.message || "Failed to change password");
      if (attempt.current === mine) setFailure(words);
      // the dialog was closed before the answer came: the failure is still said, once, as a toast
      else toast.error(words.text.en, { description: words.text.vi });
    } finally {
      if (attempt.current === mine) setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        {/* C2 (R5 Minor 14): sentence case like its dialog; the Vietnamese in the tooltip (the button has room for one line). */}
        <Button variant="outline" size="sm" aria-label={authCopy["change.title"].en}
          title={`${authCopy["change.title"].en} · ${authCopy["change.title"].vi}`}>
          <KeyRound className="h-4 w-4 sm:mr-2" aria-hidden="true" />
          <span className="hidden sm:inline">{authCopy["change.title"].en}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <BiLine k="change.title" viClassName="mt-1 font-sans text-hec-small" />
          </DialogTitle>
          <DialogDescription>
            <BiLine k="change.sub" viClassName="text-hec-caption" />
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleChangePassword} className="space-y-6">
          <AuthField
            id="change-new-password"
            label={<BiLine k="change.new" viClassName="text-hec-caption" />}
            helper={<BiLine k="field.passwordRule6" viClassName="text-hec-caption" />}
            error={fieldError?.field === "new" ? fieldError.text : null}
          >
            {(describedBy, invalid) => (
              <PasswordInput
                id="change-new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldError || failure) {
                    setFieldError(null);
                    setFailure(null);
                  }
                }}
                autoComplete="new-password"
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )}
          </AuthField>
          <AuthField
            id="change-confirm-password"
            label={<BiLine k="change.confirm" viClassName="text-hec-caption" />}
            error={fieldError?.field === "confirm" ? fieldError.text : null}
          >
            {(describedBy, invalid) => (
              <PasswordInput
                id="change-confirm-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldError?.field === "confirm" || failure) {
                    setFieldError(null);
                    setFailure(null);
                  }
                }}
                autoComplete="new-password"
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )}
          </AuthField>
          {failure ? (
            <FormAlert
              tone="error"
              text={failure.text}
              next={failure.next ?? authText("change.failedNext")}
              detail={failure.detail}
            />
          ) : null}
          <Button type="submit" disabled={loading} className="h-auto w-full whitespace-normal py-3">
            <BiLine
              k={loading ? "change.busy" : "change.submit"}
              className="text-center"
              viClassName="text-hec-caption text-current font-normal"
            />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
