/**
 * "Open <child>'s HEC app", on a child's parent page /r/<token> (owner, 10 Dec 2026: a parent who has not signed up
 * signs up from the lesson report in very few taps, and the phone stays signed in). The tap is useParentSignup; the
 * rules are src/lib/parentSignup.ts; the server is parent-link-signup.
 *
 * What a parent meets:
 *   - one button. The first time for the family it asks them to choose 4 digits (their PIN), then opens the app;
 *   - on a phone that signed up before: the app, with nothing to type;
 *   - on a new phone: the family's 4 digits, so a forwarded link alone opens nothing;
 *   - anything that stops it is said in words, with what to do (message the school, try again).
 * Signed in as staff on this device (the owner checking a family's link): no button, a line saying what parents see;
 * pressing it would sign the teacher out and the family in.
 *
 * The wording keeps to what is true: what the account holds, that the phone is remembered, and whom the page is for.
 * `request` (from the report's Review quiz button) starts the same tap and brings the card into view.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowRight, KeyRound, Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { failureWords, pinIsEasy } from "@/lib/parentSignup";
import { ParentBi } from "./ParentBi";
import { useParentSignup } from "./useParentSignup";

export interface SignupRequest { next: string; n: number }

export function ParentSignup({
  token,
  name,
  request,
  embedded = false,
  stepLabel,
  onSignupStart,
}: {
  token: string;
  name: string;
  request?: SignupRequest | null;
  /** When inside ParentGuideCard, omit the extra outer card border. */
  embedded?: boolean;
  /** Optional compact progress label ("Bước 1/2 · Mở ứng dụng"). */
  stepLabel?: string;
  /** Called before initiating one-tap sign-up so ParentReports does not race with navigation. */
  onSignupStart?: () => void;
}) {
  const { user, role, loading } = useAuth();
  const { busy, step, open } = useParentSignup(token);
  const [pin, setPin] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  // The full name, as the school writes it: the last word of a name is not always what a child is called.
  const given = name;
  const staff = role === "teacher" || role === "admin";

  // The report's Review quiz button asked for the sign-up: the same tap, the card in view.
  const seen = useRef(0);
  useEffect(() => {
    if (!request || request.n === seen.current || staff) return;
    seen.current = request.n;
    boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    void open({ next: request.next });
  }, [request, open, staff]);

  const asksPin = step?.kind === "setPin" || step?.kind === "pin";
  useEffect(() => {
    if (asksPin) { setPin(""); pinRef.current?.focus(); }
    // a wrong PIN comes back as a new step object: the field empties for the next try
  }, [asksPin, step]);

  if (loading) return null;
  if (step?.kind === "off") return null;

  if (staff) {
    return (
      <Surface as="section" tone="plain" padding="lg" aria-label="Sign-up card">
        <ParentBi
          className="text-hec-small text-hec-ink-soft"
          vi="Thiết bị này đang đăng nhập bằng tài khoản giáo viên. Ở đây phụ huynh thấy nút “Mở ứng dụng” để đăng nhập vào tài khoản của con bằng một chạm."
          en="You are signed in as staff on this device. Parents see an “Open the app” button here that signs them in to their child's account in one tap."
        />
      </Surface>
    );
  }

  const choosing = step?.kind === "setPin";
  const easy = choosing && pin.length === 4 && pinIsEasy(pin);
  const words = step ? failureWords(step) : null;
  const stopped = !!step && !asksPin;

  function submitPin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[0-9]{4}$/.test(pin) || easy || busy) return;
    onSignupStart?.();
    void open(choosing ? { newPin: pin } : { pin });
  }

  const body = (
      <div ref={boxRef} className="space-y-3.5">
        {stepLabel ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-hec-caption font-semibold text-hec-brass" lang="vi">{stepLabel}</span>
            <span className="flex gap-1" aria-hidden="true">
              <span className="h-1.5 w-5 rounded-full bg-hec-brass-fill" />
              <span className="h-1.5 w-2 rounded-full bg-hec-line" />
            </span>
          </div>
        ) : null}
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-ink">
            {asksPin ? <KeyRound className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
          </span>
          <h2 id="parent-signup-title" className="font-display text-hec-h3 font-medium text-hec-ink">
            {choosing ? (
              <ParentBi vi="Chọn mã PIN 4 số cho gia đình" en="Choose a 4-digit PIN for your family" />
            ) : step?.kind === "pin" ? (
              <ParentBi vi="Nhập mã PIN của gia đình" en="Enter your family's PIN" />
            ) : (
              <ParentBi vi={`Mở ứng dụng HEC của ${given}`} en={`Open ${given}'s HEC app`} />
            )}
          </h2>
        </div>

        {asksPin ? (
          <form onSubmit={submitPin} className="space-y-3">
            <ParentBi
              className="text-hec-body text-hec-ink"
              vi={choosing
                ? "Mã này chỉ cần nhập lại khi đăng nhập trên một điện thoại mới. Anh chị em trong nhà dùng chung một mã."
                : "Điện thoại này chưa đăng nhập lần nào. Mã PIN là 4 số gia đình đã chọn ở lần đầu."}
              en={choosing
                ? "You only type it again on a new phone. Brothers and sisters share the same PIN."
                : "This phone has not signed in before. The PIN is the 4 digits your family chose the first time."}
            />
            <Input
              ref={pinRef}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="off"
              aria-label={choosing ? "Choose 4 digits" : "Your family's 4 digits"}
              aria-describedby="parent-signup-note"
              placeholder="• • • •"
              className="h-14 max-w-[12rem] text-center font-mono text-hec-h2 tracking-[0.5em]"
            />
            <div id="parent-signup-note" role="status" aria-live="polite" className="min-h-5 text-hec-small">
              {easy ? (
                <ParentBi className="text-hec-danger" enClassName="text-hec-danger" vi="Mã này dễ đoán quá. Phụ huynh chọn 4 số khác nhé." en="Those digits are too easy to guess. Please choose another 4." />
              ) : words && (step?.kind === "pin" ? step.wrong : step?.kind === "setPin" && step.weak) ? (
                <ParentBi className="text-hec-danger" enClassName="text-hec-danger" vi={words.vi} en={words.en} />
              ) : null}
            </div>
            <Button type="submit" size="lg" disabled={busy || pin.length !== 4 || easy} className="h-auto min-h-12 w-full whitespace-normal bg-hec-brass-fill py-3 text-hec-on-brass hover:bg-hec-brass-fill/90 sm:w-auto">
              {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <ArrowRight aria-hidden="true" className="h-4 w-4" />}
              {choosing ? "Lưu và mở ứng dụng · Save and open" : "Mở ứng dụng · Open the app"}
            </Button>
            {!choosing ? (
              <ParentBi className="text-hec-caption text-hec-ink-soft" enClassName="text-hec-caption"
                vi="Quên mã? Phụ huynh nhắn trường, trường sẽ đặt lại." en="Forgot it? Message the school and we will reset it." />
            ) : null}
          </form>
        ) : (
          <div className="space-y-3">
            <ParentBi
              className="text-hec-body text-hec-ink"
              vi="Bài tập về nhà, điểm thưởng, video và mọi báo cáo của con ở cùng một nơi. Một chạm, không cần mật khẩu. Điện thoại này sẽ được ghi nhớ."
              en="Homework, points, videos and every report in one place. One tap, no password. This phone will be remembered."
            />
            {stopped && words ? (
              <div role="alert">
                <ParentBi className="text-hec-small text-hec-danger" enClassName="text-hec-danger" vi={words.vi} en={words.en} />
              </div>
            ) : null}
            {step?.kind === "locked" || step?.kind === "noLink" || step?.kind === "askSchool" || step?.kind === "full" ? null : (
              <Button size="lg" onClick={() => { onSignupStart?.(); void open(); }} disabled={busy} className="h-auto min-h-12 w-full whitespace-normal bg-hec-brass-fill py-3 text-hec-on-brass hover:bg-hec-brass-fill/90 sm:w-auto">
                {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <ArrowRight aria-hidden="true" className="h-4 w-4" />}
                {stopped ? "Thử lại · Try again" : "Mở ứng dụng · Open the app"}
              </Button>
            )}
            {user ? (
              <ParentBi className="text-hec-caption text-hec-ink-soft" enClassName="text-hec-caption"
                vi={`Điện thoại này đang đăng nhập một tài khoản khác. Bấm nút sẽ chuyển sang tài khoản của ${given}.`}
                en={`This phone is signed in to another account. The button switches to ${given}'s.`} />
            ) : null}
          </div>
        )}

        <p className="flex items-start gap-2 border-t border-hec-line pt-3 text-hec-caption text-hec-ink-soft">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <ParentBi enClassName="text-hec-caption"
            vi={`Trang này chỉ dành cho gia đình của ${name}. Nếu đường dẫn đến nhầm người, xin báo giúp trường.`}
            en={`This page is for ${name}'s family only. If the link reached you by mistake, please tell the school.`} />
        </p>
      </div>
  );

  if (embedded) return body;

  return (
    <Surface as="section" tone="plain" padding="lg" aria-labelledby="parent-signup-title">
      {body}
    </Surface>
  );
}
