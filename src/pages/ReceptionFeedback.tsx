/**
 * Public: the feedback form behind the QR code on the reception screen. No
 * sign-in. It can only add a pending message (reception_feedback's insert
 * policy); an admin reads it, and it reaches the screen only if the sender
 * ticked "you may show this" and an admin approves it.
 */
import { useState } from "react";
import { CheckCircle2, Loader2, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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

export default function ReceptionFeedback() {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("parent");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [mayShow, setMayShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // True after the server refused or could not be reached; the button then reads "Try again".
  const [sendFailed, setSendFailed] = useState(false);

  const send = async () => {
    if (message.trim().length < 2) { setSendFailed(false); setError("Please write a few words. · Vui lòng viết vài dòng."); return; }
    setBusy(true); setError(null); setSendFailed(false);
    // No .select(): the sender may add a row but not read it back.
    const { error } = await db.from("reception_feedback").insert({
      name: name.trim() || null, relation, rating: rating || null, message: message.trim().slice(0, 1000),
      contact: contact.trim() || null, may_show: mayShow,
    });
    setBusy(false);
    if (error) { setSendFailed(true); setError(/Too much feedback/.test(error.message) ? "Many messages just arrived. Please try again in a few minutes. · Vui lòng thử lại sau vài phút." : "Could not send. Please try again. · Không gửi được, vui lòng thử lại."); return; }
    setSent(true);
  };

  return (
    <div className="min-h-screen bg-hec-paper text-hec-ink">
      <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
        <header className="mb-8 text-center">
          <img src="/reception-tv/assets/logo-gold.png" alt="Happy English Club" className="mx-auto h-20" />
          <h1 className="mt-4 font-display text-hec-h1 font-medium text-hec-ink">Tell us how we are doing</h1>
          <p lang="vi" className="text-hec-body text-hec-ink-soft">Hãy cho chúng tôi biết cảm nhận của bạn</p>
        </header>

        {sent ? (
          <div role="status" className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface px-5 py-10 text-center">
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
              className="min-h-hec-target"
              onClick={() => {
                setSent(false);
                setMessage("");
                setRating(0);
                setName("");
                setContact("");
                setMayShow(false);
                setRelation("parent");
                setError(null);
                setSendFailed(false);
              }}
            >
              Send another<span lang="vi" className="ml-2 text-hec-ink-soft">Gửi thêm</span>
            </Button>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }} noValidate>
            <fieldset className="space-y-1.5">
              <legend className="text-hec-body font-medium text-hec-ink">How was your experience?</legend>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">Bạn đánh giá thế nào?</p>
              <div className="flex gap-1 pt-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={n === rating} onClick={() => setRating(n)}
                    className="flex h-12 w-12 items-center justify-center rounded-hec-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                    <Star className={`h-9 w-9 ${n <= rating ? "fill-hec-brass text-hec-brass" : "text-hec-line-strong"}`} aria-hidden />
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="fb-message" className="text-hec-body">Your message</Label>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">Góp ý của bạn</p>
              <Textarea id="fb-message" rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)}
                aria-describedby={error ? "fb-error" : undefined}
                className="min-h-[9rem] text-hec-body"
                placeholder="What is going well, and what could be better?" />
              <p lang="vi" className="text-hec-small text-hec-ink-soft">Điều gì tốt, điều gì cần cải thiện?</p>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-hec-body font-medium text-hec-ink">I am a...</legend>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">Tôi là...</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {RELATIONS.map((r) => (
                  <button key={r.value} type="button" aria-pressed={relation === r.value} onClick={() => setRelation(r.value)}
                    className={`min-h-hec-target rounded-full border px-4 py-2 text-left text-hec-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring ${relation === r.value ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong text-hec-ink"}`}>
                    {r.en}<span lang="vi" className="block text-hec-caption opacity-80">{r.vi}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="fb-name" className="text-hec-body">Your name (optional)</Label>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">Tên (không bắt buộc)</p>
              <Input id="fb-name" className="h-12 text-hec-body" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chị Lan, mẹ bé Minh" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-contact" className="text-hec-body">Phone or Zalo, if you want a reply (optional)</Label>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">SĐT/Zalo nếu muốn được phản hồi</p>
              <Input id="fb-contact" className="h-12 text-hec-body" maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} />
              <p className="text-hec-small text-hec-ink-soft">
                Your phone number is never shown.
                <span lang="vi" className="block">Số điện thoại sẽ không bao giờ được hiển thị.</span>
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
              <p id="fb-error" role="alert" className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-danger">
                {error}
                {sendFailed ? <span className="block text-hec-ink-soft">Your words are kept. <span lang="vi">Lời bạn viết vẫn còn đó.</span></span> : null}
              </p>
            )}

            {/* The send button stays reachable on a phone: it sticks to the bottom of the visible area, so it sits
                just above the on-screen keyboard while a field is being typed in. */}
            <div className="sticky bottom-0 -mx-4 border-t border-hec-line bg-hec-paper px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
              <Button type="submit" className="h-12 w-full bg-hec-action text-base text-hec-on-action hover:bg-hec-action/90" disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                {busy ? "Sending..." : sendFailed ? "Try again" : "Send"}
                <span lang="vi" className="ml-2 opacity-80">{busy ? "Đang gửi..." : sendFailed ? "Thử lại" : "Gửi"}</span>
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
