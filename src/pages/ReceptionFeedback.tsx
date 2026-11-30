/**
 * Public: the feedback form behind the QR code on the reception screen. No
 * sign-in. It can only add a pending message (reception_feedback's insert
 * policy); an admin reads it, and it reaches the screen only if the sender
 * ticked "you may show this" and an admin approves it.
 *
 * Aurelia C2 (R5 Minor 15): on the front door's patterns. The school's one lockup (SchoolName: the gold mark and the
 * name), every label and button in English with the Vietnamese beneath it (never "·"-joined, never a placeholder
 * that disappears on the first keystroke), the chosen "I am a..." as an ink outline with a check (the filled dark
 * fill is kept for Send alone), `<main>`, and the message field marked invalid when it is the reason Send refused.
 * The insert, its columns and its rules are unchanged.
 *
 * Aurelia C3 (R6 Minor 8): "I am a..." starts with nothing chosen. The column has no "not said" value (NOT NULL,
 * default 'parent'), so Send asks in place, in both languages, rather than store a parent for a visitor who skipped
 * it. The choice is a real radio group (native radios, arrow keys between them). After Send, focus moves to the
 * thank-you message.
 */
import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { SchoolName } from "@/components/auth/SchoolMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

const db = supabase as any;
const RELATIONS = [
  { value: "parent", en: "Parent", vi: "Phụ huynh" },
  { value: "student", en: "Student", vi: "Học sinh" },
  { value: "visitor", en: "Visitor", vi: "Khách" },
  { value: "other", en: "Other", vi: "Khác" },
];

/** A sentence in English with its Vietnamese beneath. */
interface Bi { en: string; vi: string }

const WORDS = {
  tooShort: { en: "Please write a few words.", vi: "Vui lòng viết vài dòng." },
  chooseRelation: { en: "Please choose who you are: parent, student, visitor or other.", vi: "Vui lòng chọn bạn là: phụ huynh, học sinh, khách hay khác." },
  busyServer: { en: "Many messages just arrived. Please try again in a few minutes.", vi: "Vừa có nhiều góp ý gửi đến. Vui lòng thử lại sau vài phút." },
  failed: { en: "Could not send. Please try again.", vi: "Không gửi được, vui lòng thử lại." },
  kept: { en: "Your words are kept.", vi: "Lời bạn viết vẫn còn đó." },
} satisfies Record<string, Bi>;

/** The English line, then the Vietnamese beneath in the small type (the front door's recipe). */
function Two({ en, vi, viClassName }: Bi & { viClassName?: string }) {
  return (
    <span className="block min-w-0 whitespace-normal break-words">
      <span className="block">{en}</span>
      <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{vi}</span>
    </span>
  );
}

export default function ReceptionFeedback() {
  const [name, setName] = useState("");
  // Nothing chosen until the visitor chooses (C3): "" is never sent (Send asks first).
  const [relation, setRelation] = useState("");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [mayShow, setMayShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<Bi | null>(null);
  // True after the server refused or could not be reached; the button then reads "Try again".
  const [sendFailed, setSendFailed] = useState(false);
  // The message itself was the reason Send refused (too short): the field is marked invalid.
  const messageInvalid = error === WORDS.tooShort;
  // No "I am a..." chosen was the reason: the group is marked invalid.
  const relationInvalid = error === WORDS.chooseRelation;
  const doneRef = useRef<HTMLDivElement>(null);
  // The form unmounts on success: focus goes to the thank-you message, not to the page body.
  useEffect(() => {
    if (sent) doneRef.current?.focus();
  }, [sent]);

  const send = async () => {
    if (message.trim().length < 2) { setSendFailed(false); setError(WORDS.tooShort); return; }
    if (!RELATIONS.some((r) => r.value === relation)) { setSendFailed(false); setError(WORDS.chooseRelation); return; }
    setBusy(true); setError(null); setSendFailed(false);
    // No .select(): the sender may add a row but not read it back.
    const { error } = await db.from("reception_feedback").insert({
      name: name.trim() || null, relation, rating: rating || null, message: message.trim().slice(0, 1000),
      contact: contact.trim() || null, may_show: mayShow,
    });
    setBusy(false);
    if (error) { setSendFailed(true); setError(/Too much feedback/.test(error.message) ? WORDS.busyServer : WORDS.failed); return; }
    setSent(true);
  };

  return (
    <div className="min-h-screen bg-hec-paper text-hec-ink">
      <main className="mx-auto max-w-lg px-4 py-8 sm:py-12">
        <header className="mb-8 space-y-6">
          {/* The school's one lockup, as on sign-in, reset and the system screens. */}
          <SchoolName size="sm" />
          <h1 className="font-display text-hec-h1 font-medium text-hec-ink">
            <Two en="Tell us how we are doing" vi="Hãy cho chúng tôi biết cảm nhận của bạn" viClassName="mt-1 font-sans text-hec-body" />
          </h1>
        </header>

        {sent ? (
          <div ref={doneRef} tabIndex={-1} role="status" className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface px-5 py-10 text-center outline-none">
            <CheckCircle2 className="mx-auto h-12 w-12 text-hec-leaf" aria-hidden />
            <p className="text-hec-h3 text-hec-ink">Thank you. The centre has your message.</p>
            <p lang="vi" className="text-hec-small text-hec-ink-soft">Cảm ơn bạn. Trung tâm đã nhận được góp ý của bạn.</p>
            <div className="mx-auto max-w-sm space-y-1 border-t border-hec-line pt-3 text-hec-small text-hec-ink-soft">
              <p className="font-medium text-hec-ink">What happens next</p>
              <p lang="vi" className="font-medium text-hec-ink">Điều gì xảy ra tiếp theo</p>
              {mayShow ? (
                <>
                  <p>A person at the centre reads it. Your words go on the reception screen only if the centre approves them.</p>
                  <p lang="vi">Nhân viên trung tâm sẽ đọc góp ý. Lời bạn chỉ hiển thị trên màn hình lễ tân nếu trung tâm duyệt.</p>
                </>
              ) : (
                <>
                  <p>A person at the centre reads it. It is not shown on the reception screen.</p>
                  <p lang="vi">Nhân viên trung tâm sẽ đọc góp ý. Góp ý không hiển thị trên màn hình lễ tân.</p>
                </>
              )}
            </div>
            {/* On a shared reception tablet the next person starts clean: nobody inherits a name, a phone number
                or a ticked "you may show my words" (R1 Minor 12). */}
            <Button
              variant="outline"
              className="h-auto min-h-hec-target whitespace-normal py-2"
              onClick={() => {
                setSent(false);
                setMessage("");
                setRating(0);
                setName("");
                setContact("");
                setMayShow(false);
                setRelation("");
                setError(null);
                setSendFailed(false);
              }}
            >
              <Two en="Send another" vi="Gửi thêm" viClassName="text-hec-caption" />
            </Button>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }} noValidate aria-busy={busy}>
            <fieldset className="space-y-1.5">
              <legend className="text-hec-body font-medium text-hec-ink">
                <Two en="How was your experience?" vi="Bạn đánh giá thế nào?" />
              </legend>
              <div className="flex gap-1 pt-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={n === rating} onClick={() => setRating(n)}
                    className={cn("flex h-12 w-12 items-center justify-center rounded-hec-md", FOCUS)}>
                    <Star className={`h-9 w-9 ${n <= rating ? "fill-hec-brass text-hec-brass" : "text-hec-line-strong"}`} aria-hidden />
                  </button>
                ))}
              </div>
            </fieldset>

            {/* The question is the field's label, above it in both languages: nothing disappears when typing starts. */}
            <div className="space-y-1.5">
              <Label htmlFor="fb-message" className="text-hec-body">
                <Two en="Your message: what is going well, and what could be better?" vi="Góp ý của bạn: điều gì tốt, điều gì cần cải thiện?" />
              </Label>
              <Textarea id="fb-message" rows={5} maxLength={1000} value={message}
                onChange={(e) => { setMessage(e.target.value); if (messageInvalid) setError(null); }}
                aria-describedby={error ? "fb-error" : undefined}
                aria-invalid={messageInvalid || undefined}
                className={cn("min-h-[9rem] text-hec-body", messageInvalid && "border-hec-danger")} />
            </div>

            {/* A single choice, as a real radio group (C3): native radios inside each card, arrow keys between them,
                nothing chosen until the visitor chooses. The card shows the keyboard focus of its radio. */}
            <fieldset className="space-y-1.5" aria-describedby={relationInvalid ? "fb-error" : undefined}>
              <legend className="text-hec-body font-medium text-hec-ink">
                <Two en="I am a..." vi="Tôi là..." />
              </legend>
              <div className="flex flex-wrap gap-2 pt-1">
                {RELATIONS.map((r) => {
                  const on = relation === r.value;
                  return (
                    <label key={r.value}
                      className={cn(
                        "inline-flex min-h-hec-target cursor-pointer items-center gap-2 rounded-hec-md border px-4 py-2 text-left text-hec-small transition-colors duration-hec-hover ease-hec",
                        on ? "border-2 border-hec-ink bg-hec-surface font-semibold text-hec-ink" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                        relationInvalid && !on && "border-hec-danger",
                        "[&:has(:focus-visible)]:outline [&:has(:focus-visible)]:outline-2 [&:has(:focus-visible)]:outline-offset-2 [&:has(:focus-visible)]:outline-hec-ring",
                      )}>
                      <input type="radio" name="fb-relation" value={r.value} checked={on} className="sr-only"
                        aria-invalid={relationInvalid || undefined}
                        onChange={() => { setRelation(r.value); if (relationInvalid) setError(null); }} />
                      {on ? <Check aria-hidden="true" className="h-4 w-4 shrink-0" /> : null}
                      <Two en={r.en} vi={r.vi} viClassName="text-hec-caption" />
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="fb-name" className="text-hec-body">
                <Two en="Your name (optional)" vi="Tên (không bắt buộc)" />
              </Label>
              {/* An example only (the label above says what to write): it may disappear on typing. */}
              <Input id="fb-name" className="h-12 text-hec-body" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chị Lan, mẹ bé Minh" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-contact" className="text-hec-body">
                <Two en="Phone or Zalo, if you want a reply (optional)" vi="SĐT/Zalo nếu muốn được phản hồi (không bắt buộc)" />
              </Label>
              <Input id="fb-contact" className="h-12 text-hec-body" maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} aria-describedby="fb-contact-help" />
              <p id="fb-contact-help" className="text-hec-small text-hec-ink-soft">
                <Two en="Your phone number is never shown." vi="Số điện thoại sẽ không bao giờ được hiển thị." />
              </p>
            </div>

            <label className="flex min-h-hec-target items-start gap-3 rounded-hec-md border border-hec-line bg-hec-surface p-3 text-hec-small text-hec-ink">
              <Checkbox checked={mayShow} onCheckedChange={(v) => setMayShow(v === true)} className="mt-0.5" />
              <span>
                The centre may show my words and name on the reception screen. If you leave this empty, only the centre reads your message.
                <span lang="vi" className="mt-1 block text-hec-ink-soft">Trung tâm có thể hiển thị góp ý và tên của tôi trên màn hình tại quầy lễ tân. Nếu bạn không chọn, chỉ trung tâm đọc góp ý của bạn.</span>
              </span>
            </label>

            {error && (
              <div id="fb-error" role="alert" className="space-y-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-danger">
                <Two en={error.en} vi={error.vi} viClassName="text-hec-danger" />
                {sendFailed ? <Two en={WORDS.kept.en} vi={WORDS.kept.vi} viClassName="text-hec-ink-soft" /> : null}
              </div>
            )}

            {/* The send button stays reachable on a phone: it sticks to the bottom of the visible area, so it sits
                just above the on-screen keyboard while a field is being typed in. */}
            <div className="sticky bottom-0 -mx-4 border-t border-hec-line bg-hec-paper px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
              <Button type="submit" className="h-auto min-h-hec-target w-full whitespace-normal bg-hec-action py-3 text-base text-hec-on-action hover:bg-hec-action/90" disabled={busy}>
                <Two
                  en={busy ? "Sending..." : sendFailed ? "Try again" : "Send"}
                  vi={busy ? "Đang gửi..." : sendFailed ? "Thử lại" : "Gửi"}
                  viClassName="text-hec-caption text-current opacity-80"
                />
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
