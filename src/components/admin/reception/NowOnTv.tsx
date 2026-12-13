/**
 * Admin > Reception > Screen: what the reception TV says it is showing now,
 * read again every 5 seconds. The words are src/lib/receptionNow.ts.
 *
 * C11 lead (R14-ADMIN R1, R2):
 * - The card is NOT a live region: its counter ("on for 12 s") changed every second and a screen reader read it out
 *   every second. One visually hidden status sentence (announceTvNow) changes only with the state or the video's tone.
 * - A failed read of the report is said as the admin's own failure, with Try again, and is never turned into "the TV is
 *   off" (state "unread").
 * - English first, the Vietnamese title beneath; the TV app's build time on Hanoi's clock (schoolDateTime).
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { announceTvNow, describeTvNow, shortDuration, type TvNow } from "@/lib/receptionNow";
import { dateTimeText } from "@/lib/schoolDateTime";
import { isFirebaseLiveEnabled, subscribeFirebaseLive } from "@/lib/firebaseLive";

const db = supabase as any;

type TvNowRow = { tv_now?: TvNow | null; tv_now_at?: string | null; last_seen_at?: string | null };

export default function NowOnTv() {
  const firebaseLive = isFirebaseLiveEnabled();
  const [rtdbRow, setRtdbRow] = useState<TvNowRow | null>(null);

  useEffect(() => {
    if (!firebaseLive) return;
    return subscribeFirebaseLive<TvNowRow>("hec_live/reception/tv_now", (val) => {
      if (val && typeof val === "object") setRtdbRow(val);
    });
  }, [firebaseLive]);

  const read = useQuery({
    queryKey: ["reception", "tv-now"],
    // When Firebase RTDB streams live TV updates, stop 5-second Postgres polling completely.
    refetchInterval: firebaseLive ? false : 5000,
    refetchIntervalInBackground: false,
    retry: false,
    queryFn: async () => {
      // select("*"): before migration 20261203140000 the columns are simply absent
      const { data, error } = await db.from("reception_settings").select("*").eq("id", true).maybeSingle();
      if (error) throw error;
      return data as TvNowRow | null;
    },
  });
  // tick each second so "on for 12 s" counts between reads (outside any live region)
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const effectiveRow = rtdbRow ?? read.data;
  const v =
    read.isError && !rtdbRow
      ? describeTvNow(read.data, nowMs, { failed: true, lastReadMs: read.dataUpdatedAt || null })
      : effectiveRow !== undefined
        ? describeTvNow(effectiveRow, nowMs)
        : null;
  const said = announceTvNow(v);

  return (
    <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-4">
      <h3 className="text-hec-h3 text-hec-ink">Now on the TV</h3>
      <p role="status" className="sr-only">{said}</p>
      {!v ? (
        <p className="text-hec-small text-hec-ink-soft">Reading the TV's report…</p>
      ) : v.state === "unread" ? (
        <div className="mt-2 space-y-2">
          <p className="text-hec-small text-hec-ink">
            Could not read the TV's report. Trying again every 5 seconds.
            {v.lastReadMs ? ` The last report was read at ${dateTimeText(v.lastReadMs)}.` : ""}
          </p>
          <p className="text-hec-small text-hec-ink-soft">This is this computer's read, not a sign that the TV is off.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void read.refetch()} disabled={read.isFetching}>
            <RotateCw aria-hidden="true" className="h-4 w-4" />
            {read.isFetching ? "Trying again…" : "Try again"}
          </Button>
        </div>
      ) : v.state === "unavailable" ? (
        <p className="text-hec-small text-hec-ink-soft">
          Not set up yet: the database change <span className="font-mono">20261203140000_reception_tv_now.sql</span> has to be pasted first.
        </p>
      ) : v.state === "none" ? (
        <p className="text-hec-small text-hec-ink-soft">
          The TV has not reported a scene yet. It starts once the newest display app is installed on it.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          <div>
            <p className="text-hec-body font-medium text-hec-ink">{v.titleEn || v.titleVi}</p>
            {v.titleEn && v.titleVi && v.titleVi !== v.titleEn && (
              <p lang="vi" className="text-hec-small text-hec-ink-soft">{v.titleVi}</p>
            )}
          </div>
          {v.state === "stale" ? (
            <p className="text-hec-small font-medium text-hec-warn">
              Last report {shortDuration(v.reportedSecondsAgo)} ago: the TV is off, asleep or showing another app.
            </p>
          ) : (
            <ul className="space-y-1 text-hec-small text-hec-ink-soft">
              <li>
                {[v.position, v.onForSeconds != null ? `on for ${shortDuration(v.onForSeconds)}` : null].filter(Boolean).join(", ")}
              </li>
              {v.focus && <li>Class time: {v.focus}</li>}
              {v.video && (
                <li className={v.video.tone === "bad" ? "font-medium text-hec-danger" : v.video.tone === "ok" ? "text-hec-leaf" : undefined}>
                  {v.video.words}
                </li>
              )}
              {v.upNext.length > 0 && <li>Next: {v.upNext.join(" → ")}</li>}
            </ul>
          )}
          {v.build && <p className="text-hec-small text-hec-ink-soft">TV app built {dateTimeText(v.build)}</p>}
          {v.state === "live" && v.runningForSeconds != null && (
            <p className="text-hec-small text-hec-ink-soft">Running without a restart for {shortDuration(v.runningForSeconds)}</p>
          )}
          {v.restarts.length > 0 && (
            <div>
              <p className="text-hec-small font-medium text-hec-ink">Last restarts by the TV, newest first</p>
              <ul className="space-y-1 text-hec-small text-hec-ink-soft">
                {v.restarts.map((r) => (
                  <li key={r.atMs}>
                    {dateTimeText(r.atMs, { seconds: true })}
                    {r.afterSeconds != null ? `, after ${shortDuration(r.afterSeconds)}` : ""}: {r.scene}
                    {r.doing ? ` · ${r.doing}` : ""}
                    {r.update ? " · an update was being installed" : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
