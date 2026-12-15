/**
 * "Moments from class": the lesson's class clips inside a lesson report (owner, 10 Dec 2026: the report was "missing
 * any video highlights made in the class"). For the family's signed-in page and for a parent's link page alike.
 *
 * Which clips a family may see is the database's decision (lesson_report_clips / lesson_report_clips_by_link,
 * 20261210170000): approved clips of that lesson, the child enrolled that day, and recording consent for the children
 * in the clip. A database that does not have those yet answers with an error, read here as "no clips": the report
 * loses a section, never the page.
 *
 * A clip is not fetched until it is pressed: the tile shows its title and length; the press asks lesson-report-file
 * for a two-hour link (the same check again) and the phone's own player plays it in place, with its own controls.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import { clipLength, type ReportClip } from "@/lib/reportClips";

async function clipUrl(clipId: string, studentId: string, linkToken: string | null): Promise<string> {
  const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const { data: { session } } = linkToken ? { data: { session: null } } : await supabase.auth.getSession();
  const res = await fetch(`${getSupabaseBaseUrl()}/functions/v1/lesson-report-file`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publicKey,
      Authorization: `Bearer ${linkToken ? publicKey : session?.access_token ?? ""}`,
    },
    body: JSON.stringify(linkToken ? { kind: "clip", id: clipId, token: linkToken } : { kind: "clip", id: clipId, student_id: studentId }),
  });
  if (!res.ok) throw new Error(`clip ${res.status}`);
  const url = ((await res.json()) as { url?: unknown } | null)?.url;
  if (typeof url !== "string" || !/^https:\/\//.test(url)) throw new Error("clip link");
  return url;
}

function Clip({ clip, studentId, linkToken, viFirst }: { clip: ReportClip; studentId: string; linkToken: string | null; viFirst?: boolean }) {
  const [state, setState] = useState<"idle" | "asking" | "failed">("idle");
  const [url, setUrl] = useState<string | null>(null);
  const length = clipLength(clip.seconds);
  const name = clip.title || clip.caption?.en || "Class video";

  async function play() {
    if (state === "asking") return;
    setState("asking");
    try {
      setUrl(await clipUrl(clip.clipId, studentId, linkToken));
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <li className="min-w-0 space-y-2">
      {url ? (
        // The phone's own player and controls; inline, so an iPhone does not take the whole screen unasked.
        <video
          src={url}
          controls
          autoPlay
          playsInline
          preload="metadata"
          aria-label={name}
          className="aspect-video w-full rounded-hec-md bg-black"
          onError={() => { setUrl(null); setState("failed"); }}
        />
      ) : (
        <button
          type="button"
          onClick={play}
          aria-label={`Play the video: ${name}${length ? `, ${length}` : ""}`}
          className={cn(
            "relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-hec-md border border-hec-line bg-hec-sunken",
            FOCUS,
          )}
        >
          <span aria-hidden="true" className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-hec-ink text-hec-paper">
            {state === "asking" ? <Loader2 className="h-6 w-6 motion-safe:animate-spin" /> : <Play className="h-6 w-6 translate-x-0.5" />}
          </span>
          {length ? (
            <span className="absolute bottom-2 right-2 rounded-hec-sm bg-hec-ink px-1.5 py-0.5 text-hec-caption tabular-nums text-hec-paper">{length}</span>
          ) : null}
        </button>
      )}
      <div className="min-w-0 space-y-1">
        {clip.title ? <p className="break-words text-hec-small font-medium text-hec-ink">{clip.title}</p> : null}
        {clip.caption ? (
          <p className="break-words text-hec-small text-hec-ink">
            {viFirst && clip.caption.vi ? (
              <>
                <span lang="vi" className="block">{clip.caption.vi}</span>
                <span className="block text-hec-caption text-hec-ink-soft">{clip.caption.en}</span>
              </>
            ) : (
              <>
                <span className="block">{clip.caption.en}</span>
                {clip.caption.vi ? <span lang="vi" className="block text-hec-caption text-hec-ink-soft">{clip.caption.vi}</span> : null}
              </>
            )}
          </p>
        ) : null}
        {clip.mine ? (
          <StatusBadge tone="brass">
            {viFirst ? <><span lang="vi">Có con trong video</span> · In this video</> : <>In this video · <span lang="vi">Có con trong video</span></>}
          </StatusBadge>
        ) : null}
        {state === "failed" ? (
          <p role="alert" className="text-hec-caption text-hec-danger">
            {viFirst ? (
              <>
                <span lang="vi" className="block">Chưa mở được video. Vui lòng kiểm tra mạng và bấm lại.</span>
                <span className="block">The video did not open. Check the connection and press play again.</span>
              </>
            ) : (
              <>
                <span className="block">The video did not open. Check the connection and press play again.</span>
                <span lang="vi" className="block">Chưa mở được video. Vui lòng kiểm tra mạng và bấm lại.</span>
              </>
            )}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function ReportClips({ clips, studentId, linkToken, viFirst = false }: { clips: ReportClip[]; studentId: string; linkToken: string | null; viFirst?: boolean }) {
  if (!clips.length) return null;
  return (
    <ul className={cn("grid gap-4", clips.length > 1 && "sm:grid-cols-2")}>
      {clips.map((c) => <Clip key={c.clipId} clip={c} studentId={studentId} linkToken={linkToken} viFirst={viFirst} />)}
    </ul>
  );
}
