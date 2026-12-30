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
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { FOCUS } from "@/components/student/nova/ivory";
import { BiLine, authEn, type BiText } from "./BiLine";

export function AuthField({
  id,
  label,
  helper,
  error,
  errorNext,
  errorExtra,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  helper?: ReactNode;
  /** an error tied to THIS field, said in words */
  error?: BiText | null;
  /** what to do next about that error, when the error itself does not say */
  errorNext?: BiText | null;
  /** one more line under that (a caution) */
  errorExtra?: BiText | null;
  children: (describedBy: string | undefined, invalid: boolean) => ReactNode;
  className?: string;
}) {
  const helperId = helper ? `${id}-help` : undefined;
  const errorId = `${id}-error`;
  const describedBy = [error ? errorId : undefined, helperId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={id} className="block text-hec-small font-medium text-hec-ink">
        {label}
      </label>
      {children(describedBy, !!error)}
      {/* Always mounted and empty until needed: a live region born together with its text is often not read out. */}
      <div id={errorId} aria-live="polite" className={error ? "space-y-1 motion-safe:animate-hec-shake" : "sr-only"}>
        {error ? (
          <>
            <p className="flex items-start gap-2 text-hec-small text-hec-danger">
              <AlertCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
              <BiLine text={error} viClassName="text-hec-caption text-hec-danger" />
            </p>
            {errorNext ? (
              <p className="pl-6 text-hec-small text-hec-ink-soft">
                <BiLine text={errorNext} viClassName="text-hec-caption" />
              </p>
            ) : null}
            {errorExtra ? (
              <p className="pl-6 text-hec-small text-hec-ink-soft">
                <BiLine text={errorExtra} viClassName="text-hec-caption" />
              </p>
            ) : null}
          </>
        ) : null}
      </div>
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
        onClick={() => {
          haptics.tap();
          setShown((s) => !s);
        }}
        // One fixed name with a pressed state ("Show password, pressed"): the name does not flip as well.
        aria-label={authEn("field.showPassword")}
        aria-pressed={shown}
        className={cn(
          "compositing-group absolute right-0 top-1/2 inline-flex min-h-hec-target min-w-hec-target -translate-y-1/2 items-center justify-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink",
          FOCUS,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex items-center justify-center transition-[transform,opacity] duration-hec-hover ease-hec",
            shown ? "scale-100 rotate-0 opacity-100" : "pointer-events-none absolute scale-75 -rotate-12 opacity-0",
          )}
        >
          <EyeOff className="h-4 w-4" />
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex items-center justify-center transition-[transform,opacity] duration-hec-hover ease-hec",
            !shown ? "scale-100 rotate-0 opacity-100" : "pointer-events-none absolute scale-75 rotate-12 opacity-0",
          )}
        >
          <Eye className="h-4 w-4" />
        </span>
      </button>
    </div>
  );
});

/** The form-level message: an error (`role="alert"`) or a notice (`role="status"`), in words, both languages. */
export function FormAlert({
  tone,
  text,
  next,
  extra,
  detail,
  action,
  className,
  id,
  live = true,
}: {
  /** so a field can name it in aria-describedby (round 3: the claim arrival notice beside the password) */
  id?: string;
  /**
   * false: no role of its own, because it is rendered INTO an always-mounted live region (round 3, R2-AUTH Minor 3:
   * a region born together with its text is not reliably announced; the page keeps one region and fills it).
   */
  live?: boolean;
  tone: "error" | "notice";
  text: BiText;
  /** what to do next, when the message itself does not say */
  next?: BiText | null;
  /** one more line in both languages (a caution, or the login to use) */
  extra?: BiText | null;
  /** the server's own sentence for an answer the page could not classify: shown beneath, quieter */
  detail?: string | null;
  /** one button or link (Try again, Go to sign in) */
  action?: ReactNode;
  className?: string;
}) {
  const error = tone === "error";
  return (
    <div
      id={id}
      role={live ? (error ? "alert" : "status") : undefined}
      className={cn(
        "flex items-start gap-3 rounded-hec-md border p-3 text-hec-small",
        error
          ? "border-hec-danger/30 bg-hec-danger-tint text-hec-ink motion-safe:animate-hec-shake"
          : "border-hec-leaf/30 bg-hec-leaf-tint text-hec-ink",
        className,
      )}
    >
      {error ? (
        <AlertCircle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-danger" />
      ) : (
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 12.5L9.5 17.5L19.5 7" className="hec-check-path" />
          </svg>
        </span>
      )}
      <div className="min-w-0 space-y-2">
        <BiLine text={text} className="block font-medium" viClassName="text-hec-caption" />
        {next ? <BiLine text={next} className="block text-hec-ink-soft" viClassName="text-hec-caption" /> : null}
        {extra ? <BiLine text={extra} className="block text-hec-ink-soft" viClassName="text-hec-caption" /> : null}
        {detail ? (
          <p className="border-l-2 border-hec-line-strong pl-3 text-hec-caption text-hec-ink-faint">
            <BiLine k="error.detailLabel" className="mb-1 block" viClassName="text-hec-caption text-hec-ink-faint" />
            <span className="block break-words font-mono">{detail}</span>
          </p>
        ) : null}
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </div>
  );
}
