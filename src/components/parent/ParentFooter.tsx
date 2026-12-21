/**
 * The foot of a child's parent page /r/<token> (owner, 10 Dec 2026: the report builds affinity for the school): a
 * thank-you in the school's voice, how to reach the teachers, and one gentle invitation to bring a friend to a free
 * trial lesson. The facts are .agents/product-marketing.md's: the school's Zalo and phone number, the free trial
 * class, the public site. The invitation shares the PUBLIC site only, never this page's private address.
 */
import { useState } from "react";
import { Check, Heart, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FOCUS } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import { inviteText } from "@/lib/parentSignup";
import { ParentBi } from "./ParentBi";

const SCHOOL_PHONE = "0975679889";

export function ParentFooter({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  // The full name, as the school writes it: the last word of a name is not always what a child is called.
  const given = name;

  async function invite() {
    const text = inviteText();
    if (typeof navigator.share === "function") {
      try { await navigator.share({ text }); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch { setCopied(false); }
  }

  return (
    <footer className="space-y-6 border-t border-hec-line pt-8 text-center">
      <div className="space-y-2">
        <Heart aria-hidden="true" className="mx-auto h-5 w-5 text-hec-brass" />
        <ParentBi
          className="font-display text-hec-h3 font-medium text-hec-ink"
          vi={`Cảm ơn phụ huynh đã đồng hành cùng ${given}.`}
          en={`Thank you for learning alongside ${given}.`}
        />
        <ParentBi
          className="text-hec-small text-hec-ink"
          vi="Phụ huynh muốn hỏi thêm về buổi học hay cách giúp con ở nhà, thầy cô luôn sẵn lòng trao đổi."
          en="If you would like to ask about a lesson or how to help at home, the teachers are glad to talk."
        />
        <a
          href={`https://zalo.me/${SCHOOL_PHONE}`}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "inline-flex min-h-hec-target items-center gap-2 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink underline underline-offset-4",
            FOCUS,
          )}
        >
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
          Nhắn Zalo cho trường · Message the school on Zalo
        </a>
      </div>

      <div className="space-y-3 rounded-hec-md bg-hec-sunken px-4 py-5">
        <ParentBi
          className="text-hec-body text-hec-ink"
          vi="Phụ huynh có người quen muốn cho con học tiếng Anh? Bé có thể đến học thử một buổi miễn phí."
          en="Know a family whose child would enjoy this? Their child is welcome to a free trial lesson."
        />
        <Button variant="outline" onClick={invite} className="h-auto min-h-11 whitespace-normal py-2">
          {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Share2 aria-hidden="true" className="h-4 w-4" />}
          {copied ? "Đã chép lời mời · Copied" : "Gửi lời mời · Send an invitation"}
        </Button>
      </div>

      <p className="text-hec-caption text-hec-ink-soft">
        Happy English Club · Số 25, ngõ 242 Láng, Đống Đa, Hà Nội ·{" "}
        <a
          href={`tel:${SCHOOL_PHONE}`}
          className={cn("inline-flex min-h-6 items-center rounded px-1 underline underline-offset-2", FOCUS)}
        >
          0975 679 889
        </a>
      </p>
    </footer>
  );
}
