/**
 * Admin > Reception > Screen: what the reception TV says it is showing now,
 * read again every 5 seconds. The words are src/lib/receptionNow.ts.
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { describeTvNow, shortDuration, type TvNow } from "@/lib/receptionNow";

const db = supabase as any;

export default function NowOnTv() {
  const read = useQuery({
    queryKey: ["reception", "tv-now"],
    refetchInterval: 5000,
    retry: false,
    queryFn: async () => {
      // select("*"): before migration 20261203140000 the columns are simply absent
      const { data, error } = await db.from("reception_settings").select("*").eq("id", true).maybeSingle();
      if (error) throw error;
      return data as { tv_now?: TvNow | null; tv_now_at?: string | null; last_seen_at?: string | null } | null;
    },
  });
  // tick each second so "on for 12 s" counts between reads
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const v = read.data !== undefined ? describeTvNow(read.data, nowMs) : null;

  return (
    <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-4" aria-live="polite">
      <h3 className="text-hec-h3 text-hec-ink">Now on the TV</h3>
      {!v ? (
        <p className="text-hec-small text-hec-ink-soft">{read.isError ? "Could not read what the TV is showing." : "Reading..."}</p>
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
            <p className="text-hec-body font-medium text-hec-ink">{v.titleVi || v.titleEn}</p>
            {v.titleVi && v.titleEn && v.titleEn !== v.titleVi && <p className="text-hec-small text-hec-ink-soft">{v.titleEn}</p>}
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
          {v.build && <p className="text-hec-small text-hec-ink-soft">TV app built {v.build.replace("T", " ").replace("Z", " UTC")}</p>}
        </div>
      )}
    </div>
  );
}
