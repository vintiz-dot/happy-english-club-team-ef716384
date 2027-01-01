/**
 * Public: /z/<key>, the one-time link the school's Zalo bot answers a parent with (owner, 1 Jan 2027: connecting with
 * nothing to copy or remember). The page finishes by itself: the browser holds the secret of the child whose page the
 * parent tapped on, the address holds the secret of the Zalo that wrote to the bot, and the database joins the two
 * only when both are right, fresh and unused (20270101020000_zalo_one_tap_connect.sql). It says whose reports go to
 * which Zalo, so a wrong one is seen at once. Opened anywhere else, or too late, it connects nothing and says what to do.
 */
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, MessageCircle } from "lucide-react";
import { ErrorState, Page, SkeletonCard, Surface } from "@/components/aurelia";
import { ParentBi } from "@/components/parent/ParentBi";
import { supabase } from "@/integrations/supabase/client";
import { syncRouteMeta } from "@/lib/routeMeta";
import { isConnectKey, keptAsk, otherSite, toConnectResult, type ConnectResult } from "@/lib/zaloBot";

// Not in the generated types yet (20270101020000).
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;

const NOT_YET: ConnectResult = { ok: false, names: [], who: null, why: "expired" };

async function finish(key: string): Promise<ConnectResult> {
  let ask: string | null = null;
  try { ask = keptAsk(window.localStorage); } catch { ask = null; }
  if (!ask) {
    // The tap may have been on the school's other address; look there once.
    const other = otherSite(window.location.origin);
    if (other && !window.location.search.includes("seen=1")) {
      window.location.replace(`${other}/z/${key}?seen=1`);
      return new Promise<ConnectResult>(() => {});
    }
    return NOT_YET;
  }
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("parent_zalo_finish", { p_ask: ask, p_key: key });
  if (error) throw error;
  return toConnectResult(data);
}

export default function ZaloConnect() {
  const { key = "" } = useParams();
  const good = isConnectKey(key);
  const done = useQuery({ queryKey: ["zalo-connect", key], enabled: good, retry: 2, staleTime: Infinity, refetchOnWindowFocus: false, queryFn: () => finish(key) });
  const r: ConnectResult | undefined = good ? done.data : NOT_YET;

  useEffect(() => {
    syncRouteMeta({ title: "Nhận báo cáo qua Zalo · Happy English Club", description: "Kết nối Zalo của phụ huynh với Happy English Club." });
  }, []);

  return (
    <div className="min-h-svh overflow-x-clip bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading">
        <p className="text-hec-small font-medium uppercase tracking-wide text-hec-ink-soft">Happy English Club</p>
        {done.isError ? (
          <ErrorState
            as="h1"
            title={<ParentBi vi="Chưa kết nối được" en="Not connected yet" />}
            body={<ParentBi vi="Vui lòng kiểm tra mạng và thử lại." en="Check the internet connection and try again." />}
            onRetry={() => done.refetch()}
            retrying={done.isFetching}
            retryLabel="Thử lại · Try again"
            retryingLabel="Đang thử… · Trying…"
          />
        ) : !r ? (
          <SkeletonCard lines={3} label="Đang kết nối · Connecting" />
        ) : (
          <Surface tone="plain" padding="lg" role="status">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken">
                {r.ok ? <Check className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
              </span>
              <h1 className="font-display text-hec-h2 font-medium">
                {r.ok ? <ParentBi vi="Xong! Đã kết nối" en="Done! You are connected" />
                  : r.why === "full" ? <ParentBi vi="Con đã có đủ 6 Zalo" en="This child already has 6 Zalo accounts" />
                  : <ParentBi vi="Chưa kết nối được" en="Not connected yet" />}
              </h1>
              {r.ok ? (
                <>
                  <ParentBi
                    vi={`Báo cáo của ${r.names.join(", ")} sẽ đến Zalo${r.who ? ` “${r.who}”` : " này"}.`}
                    en={`Reports for ${r.names.join(", ")} will go to ${r.who ? `the Zalo “${r.who}”` : "this Zalo"}.`}
                  />
                  <ParentBi className="text-hec-small text-hec-ink-soft"
                    vi="Ba mẹ có thể đóng trang này. Nếu đây không phải Zalo của ba mẹ, hãy nhắn nhà trường ngay. Muốn dừng, nhắn DỪNG cho Bot."
                    en="You can close this page. If that is not your Zalo, tell the school at once. To stop, send STOP to the bot." />
                </>
              ) : r.why === "full" ? (
                <ParentBi vi="Ba mẹ vui lòng nhắn nhà trường để được hỗ trợ." en="Please message the school." />
              ) : (
                <ParentBi
                  vi="Ba mẹ mở lại trang báo cáo của con trong Zalo, bấm “Nhận báo cáo qua Zalo”, rồi nhắn cho Bot một lần nữa."
                  en="Open your child's report page inside Zalo, tap “Get reports on Zalo”, then message the bot once more." />
              )}
            </div>
          </Surface>
        )}
      </Page>
    </div>
  );
}
