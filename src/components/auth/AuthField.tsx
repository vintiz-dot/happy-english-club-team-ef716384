/**
 * The form recipe of the front door: the label ABOVE the field (English with the Vietnamese beneath),
 * the field itself (16 px text, 44 px tall: ui/input's Ivory recipe), then the helper and the error,
 * each with an id the field points at through `aria-describedby`.
 *
 *   <AuthField id="email" label={<BiLine k="field.email" />} helper={...} error={...}>
 *     {(describedBy, invalid) => <Input id="email" aria-describedby={describedBy} aria-invalid={invalid} ... />}
 *   </AuthField>
 *
 * Also: PasswordInput (a field with a show / hide button that has its own aria-label) and FormAlert
 * (the form-level message, `role="alert"` for an error, `role="status"` for a notice).
 */
import { forwardRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { BiLine, authEn, type BiText } from "./BiLine";

export function AuthField({
  id,
  label,
  helper,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  helper?: ReactNode;
  /** an error tied to THIS field, said in words */
  error?: BiText | null;
  children: (describedBy: string | undefined, invalid: boolean) => ReactNode;
  className?: string;
}) {
  const helperId = helper ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={id} className="block text-hec-small font-medium text-hec-ink">
        {label}
      </label>
      {children(describedBy, !!error)}
      {error ? (
        <p id={errorId} aria-live="polite" className="flex items-start gap-2 text-hec-small text-hec-danger">
          <AlertCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
          <BiLine text={error} viClassName="text-hec-caption text-hec-danger" />
        </p>
      ) : null}
      {helper ? (
        <p id={helperId} className="text-hec-caption text-hec-ink-soft">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = ComponentPropsWithoutRef<typeof Input>;

/** A password field with a show / hide button. Every attribute given is passed to the input unchanged. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, "type">>(function PasswordInput(
  { className, ...props },
  ref,
) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={shown ? "text" : "password"} className={cn("pr-12", className)} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? authEn("field.hidePassword") : authEn("field.showPassword")}
        aria-pressed={shown}
        className={cn(
          "absolute right-0 top-1/2 inline-flex min-h-hec-target min-w-hec-target -translate-y-1/2 items-center justify-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink",
          FOCUS,
        )}
      >
        {shown ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
      </button>
    </div>
  );
});

/** The form-level message: an error (`role="alert"`) or a notice (`role="status"`), in words, both languages. */
export function FormAlert({
  tone,
  text,
  next,
  className,
}: {
  tone: "error" | "notice";
  text: BiText;
  /** what to do next, when the message itself does not say */
  next?: BiText | null;
  className?: string;
}) {
  const error = tone === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-hec-md border p-3 text-hec-small",
        error ? "border-hec-danger/30 bg-hec-danger-tint text-hec-ink" : "border-hec-leaf/30 bg-hec-leaf-tint text-hec-ink",
        className,
      )}
    >
      {error ? (
        <AlertCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-danger" />
      ) : (
        <CheckCircle2 aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-leaf" />
      )}
      <div className="min-w-0 space-y-2">
        <BiLine text={text} viClassName="text-hec-caption" />
        {next ? <BiLine text={next} className="text-hec-ink-soft" viClassName="text-hec-caption" /> : null}
      </div>
    </div>
  );
}
