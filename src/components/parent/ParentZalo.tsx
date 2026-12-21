/**
 * "Get each report on Zalo", on a child's parent page /r/<token> (owner, 10 Dec 2026: "once the teacher approves the
 * reports the parents gets notified automatically on zalo"). Migration 20261210180000_zalo_bot_reports.sql; edge
 * function zalo-bot; the reading of what the database hands back is in src/lib/zaloBot.ts.
 *
 * Zalo lets a bot write only to a person who wrote to it first, so the parent connects once, in two taps: open the
 * school's bot, send the child's 8-digit code. One code connects every child of the family. From then on each
 * approved report arrives as a Zalo message with the link to this page. Nothing is drawn while the school has the
 * bot switched off (parent_link_zalo answers on = false) or before the migration is in.
 *
 * This card stands above the phone-alerts card: on an iPhone it is the short way (alerts there need the page on the
 * Home Screen first).
 */
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { codeShown, toZaloCard, type ZaloCard } from "@/lib/zaloBot";
import { ParentBi } from "./ParentBi";

// Not in the generated types yet (20261210180000).
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
const db = supabase as unknown as { rpc: Rpc };

export function ParentZalo({ token, embedded = false }: { token: string; embedded?: boolean }) {
  const [card, setCard] = useState<ZaloCard | null>(null);
  const [copied, setCopied] = useState(false);

  const look = useCallback(async () => {
    try {
      const { data, error } = await db.rpc("parent_link_zalo", { p_token: token });
      setCard(error ? null : toZaloCard(data));
    } catch {
      setCard(null);
    }
  }, [token]);

  useEffect(() => { void look(); }, [look]);
  // Back from Zalo after sending the code: show "connected" without a reload.
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void look(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [look]);

  if (!card?.on) return null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(card!.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  const connected = card.connected > 0;
  const content = (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-ink">
            {connected ? <Check className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
          </span>
          <h2 id="parent-zalo-title" className="font-display text-hec-h3 font-medium text-hec-ink">
            {connected ? (
              <ParentBi vi={card.connected > 1 ? `${card.connected} Zalo đang nhận báo cáo của con` : "Zalo của gia đình đang nhận báo cáo của con"}
                en={card.connected > 1 ? `${card.connected} Zalo accounts get this child's reports` : "Your family's Zalo gets this child's reports"} />
            ) : (
              <ParentBi vi="Nhận báo cáo qua Zalo" en="Get each report on Zalo" />
            )}
          </h2>
        </div>

        <div className="space-y-3 text-hec-body text-hec-ink">
          {connected ? (
            <ParentBi vi="Mỗi khi giáo viên duyệt báo cáo buổi học, tin nhắn sẽ đến Zalo. Ba hoặc mẹ cũng muốn nhận? Làm hai bước dưới đây trên Zalo của người đó."
              en="Each time the teacher approves a lesson report, a message arrives on Zalo. Another parent wants it too? Do the two steps below on their Zalo." />
          ) : (
            <ParentBi vi="Sau mỗi buổi học, khi giáo viên duyệt báo cáo, ba mẹ nhận ngay một tin nhắn Zalo kèm đường dẫn. Chỉ cần làm một lần:"
              en="After each lesson, when the teacher approves the report, you get a Zalo message with the link. You set it up once:" />
          )}

          <ol className="space-y-3">
            <li className="flex gap-3">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-small font-medium">1</span>
              <div className="space-y-2">
                {card.botLink ? (
                  <>
                    <ParentBi vi={`Mở “${card.botName}” trên Zalo.`} en={`Open “${card.botName}” on Zalo.`} />
                    <Button asChild className="h-auto min-h-11 bg-hec-brass-fill text-hec-on-brass hover:bg-hec-brass-fill/90">
                      <a href={card.botLink} target="_blank" rel="noopener noreferrer">
                        <ExternalLink aria-hidden="true" className="h-4 w-4" />
                        Mở trên Zalo · Open on Zalo
                      </a>
                    </Button>
                  </>
                ) : (
                  <ParentBi vi={`Trên Zalo, mở “${card.botName}” (nhà trường đã gửi cùng tin nhắn có đường dẫn này).`}
                    en={`On Zalo, open “${card.botName}” (the school sent it with the message that had this link).`} />
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-hec-sunken text-hec-small font-medium">2</span>
              <div className="space-y-2">
                <ParentBi vi="Gửi mã này cho Bot:" en="Send this code to the bot:" />
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-md bg-hec-sunken px-3 py-1.5 font-mono text-hec-h3 tracking-widest text-hec-ink" aria-label={`Mã ${card.code.split("").join(" ")}`}>
                    {codeShown(card.code)}
                  </span>
                  <Button variant="outline" size="sm" onClick={copyCode} className="min-h-11">
                    {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                    {copied ? "Đã chép · Copied" : "Chép mã · Copy code"}
                  </Button>
                </div>
              </div>
            </li>
          </ol>

          <ParentBi className="text-hec-small text-hec-ink-soft"
            vi="Một mã dùng cho mọi con trong gia đình. Mã này chỉ dành cho gia đình, vui lòng không chuyển cho người khác. Muốn dừng, nhắn DỪNG cho Bot."
            en="One code covers every child in the family. It is for your family only; please do not pass it on. To stop, send STOP to the bot." />
        </div>
      </div>
  );

  if (embedded) return content;

  return (
    <Surface as="section" tone="plain" padding="lg" aria-labelledby="parent-zalo-title">
      {content}
    </Surface>
  );
}
