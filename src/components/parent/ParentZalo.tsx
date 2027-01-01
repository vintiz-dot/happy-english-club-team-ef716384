/**
 * "Get each report on Zalo", on a child's parent page /r/<token> (owner, 10 Dec 2026: "once the teacher approves the
 * reports the parents gets notified automatically on zalo"). Migration 20261210180000_zalo_bot_reports.sql; edge
 * function zalo-bot; the reading of what the database hands back is in src/lib/zaloBot.ts.
 *
 * Zalo lets a bot write only to a person who wrote to it first, so the parent connects once: tap the button, send the
 * bot anything, tap the link it answers with (owner, 1 Jan 2027: nothing to copy or remember;
 * 20270101020000_zalo_one_tap_connect.sql says why this can only ever connect this child). That works where the link
 * opens in the browser of the tap, which is Zalo's own. In any other browser the tap copies the message with the
 * family's code instead, and the parent pastes it. Once connected, every child of the family is. Nothing is drawn
 * while the school has the bot switched off or the child's class is not served (parent_link_zalo answers on = false).
 *
 * This card stands above the phone-alerts card: on an iPhone it is the short way (alerts there need the page on the
 * Home Screen first).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, MessageCircle } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { codeShown, inZalo, keepAsk, newAsk, pasteText, toZaloCard, type ZaloCard } from "@/lib/zaloBot";
import { ParentBi } from "./ParentBi";

// Not in the generated types yet (20261210180000).
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
const db = supabase as unknown as { rpc: Rpc };

export function ParentZalo({ token, embedded = false }: { token: string; embedded?: boolean }) {
  const [card, setCard] = useState<ZaloCard | null>(null);
  // The one-time secret the server holds for this child, or null: then the way with the copied message is shown.
  const [ask, setAsk] = useState<string | null>(null);
  const asked = useRef(0);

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

  const on = card?.on === true;
  const zaloBrowser = typeof navigator !== "undefined" && inZalo(navigator.userAgent);
  const register = useCallback(async () => {
    if (!on || !zaloBrowser || Date.now() - asked.current < 45 * 60_000) return;
    asked.current = Date.now();
    try {
      const made = newAsk((n) => crypto.getRandomValues(new Uint8Array(n)));
      const { data, error } = await db.rpc("parent_zalo_ask", { p_token: token, p_ask: made });
      const good = !error && data === true;
      setAsk(good ? made : null);
      if (!good) asked.current = 0;
    } catch {
      asked.current = 0;
    }
  }, [on, zaloBrowser, token]);
  useEffect(() => {
    void register();
    const again = () => { if (document.visibilityState === "visible") void register(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [register]);

  if (!card?.on) return null;

  const byLink = zaloBrowser && !!ask;
  /** Runs inside the tap, before the phone leaves for Zalo. */
  function begin() {
    let kept = false;
    try { kept = !!ask && zaloBrowser && keepAsk(window.localStorage, ask); } catch { kept = false; }
    if (!kept) void navigator.clipboard?.writeText(pasteText(card!.code)).catch(() => {});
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
            <ParentBi vi="Mỗi khi giáo viên duyệt báo cáo buổi học, tin nhắn sẽ đến Zalo. Ba hoặc mẹ cũng muốn nhận? Mở trang này trên điện thoại của người đó và bấm nút dưới đây."
              en="Each time the teacher approves a lesson report, a message arrives on Zalo. Another parent wants it too? Open this page on their phone and tap the button below." />
          ) : (
            <ParentBi vi="Sau mỗi buổi học, khi giáo viên duyệt báo cáo, ba mẹ nhận ngay một tin nhắn Zalo kèm đường dẫn. Chỉ cần làm một lần."
              en="After each lesson, when the teacher approves the report, you get a Zalo message with the link. You set it up once." />
          )}

          {card.botLink ? (
            <Button asChild className="h-auto min-h-12 w-full whitespace-normal bg-hec-brass-fill text-hec-on-brass hover:bg-hec-brass-fill/90 sm:w-auto">
              <a href={card.botLink} rel="noopener noreferrer" onClick={begin} data-zalo-begin>
                <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
                Nhận báo cáo qua Zalo · Get reports on Zalo
              </a>
            </Button>
          ) : (
            <ParentBi vi={`Trên Zalo, mở “${card.botName}” (nhà trường đã gửi cùng tin nhắn có đường dẫn này).`}
              en={`On Zalo, open “${card.botName}” (the school sent it with the message that had this link).`} />
          )}
          {byLink ? (
            <ParentBi vi="Trong Zalo, ba mẹ nhắn “Chào” rồi bấm đường dẫn Bot gửi lại. Xong!"
              en="In Zalo, say “Hi”, then tap the link the bot sends back. Done!" />
          ) : card.botLink ? (
            <ParentBi vi="Tin nhắn đã được chép sẵn: trong Zalo, ba mẹ chỉ cần dán và gửi. Xong!"
              en="The message is copied for you: in Zalo, just paste and send. Done!" />
          ) : null}

          <details className="text-hec-small text-hec-ink-soft">
            <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Chưa được? · Not working?</summary>
            <ParentBi vi={`Gửi số này cho “${card.botName}” trên Zalo: ${codeShown(card.code)}. Số này chỉ dành cho gia đình.`}
              en={`Send this number to “${card.botName}” on Zalo: ${codeShown(card.code)}. It is for your family only.`} />
          </details>
          <ParentBi className="text-hec-small text-hec-ink-soft"
            vi="Chỉ kết nối với con của gia đình. Muốn dừng, nhắn DỪNG cho Bot."
            en="Connects your own family's children only. To stop, send STOP to the bot." />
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
