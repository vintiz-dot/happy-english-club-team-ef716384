/**
 * "Get your run sheets on Zalo", for a teacher or an assistant (owner, 10 Dec 2026: "also send a copy to teachers
 * Zalo"). The same free Zalo Bot that tells parents about lesson reports (docs/agents/recording-and-voice.md): Zalo
 * lets a bot write only to a person who wrote to it first, so the teacher connects once by sending the bot their own
 * 8-digit code. From then on the bot sends each lesson's run sheet at the evening hour and a note when its papers are
 * printed, or were not. Nothing is drawn before the migration is in; with no bot made yet the card says so.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { packError, packMissing, readZaloCard, unlinkZalo, type ZaloCard } from "@/lib/lessonPack/api";
import { codeShown, zaloLink } from "@/lib/zaloBot";

const KEY = ["lesson-pack", "zalo-card"] as const;

export function TeacherZaloCard({ eveningTime, isTaOnly = false }: { eveningTime?: string; isTaOnly?: boolean }) {
  const qc = useQueryClient();
  const card = useQuery({
    queryKey: KEY, retry: false, staleTime: 20_000,
    queryFn: async (): Promise<ZaloCard | null> => {
      try { return await readZaloCard(); } catch (e) { if (packMissing(e) || /For teachers/.test(packError(e))) return null; throw e; }
    },
  });
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Back from Zalo after sending the code: show "connected" without a reload.
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void qc.invalidateQueries({ queryKey: KEY }); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [qc]);

  const c = card.data;
  if (!c) return null;
  const at = eveningTime || "20:00";
  if (!c.bot) {
    return (
      <Surface padding="sm" className="space-y-1">
        <p className="flex items-center gap-2 text-hec-body font-medium text-hec-ink"><MessageCircle aria-hidden="true" className="h-4 w-4" />Lesson updates on your Zalo</p>
        <p className="text-hec-small text-hec-ink-soft">
          {isTaOnly
            ? "Not set up yet: the school has not connected its Zalo Bot (Admin, Fix it, \"Lesson reports on Zalo\"). Your lesson pack opens here on the morning of class."
            : `Not set up yet: the school has not connected its Zalo Bot (Admin, Fix it, "Lesson reports on Zalo"). Until then the bell on this site tells you at ${at} that a run sheet is ready.`}
        </p>
      </Surface>
    );
  }
  const link = zaloLink(c.bot_link);
  const code = c.code ?? "";
  return (
    <Surface padding="sm" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-hec-body font-medium text-hec-ink"><MessageCircle aria-hidden="true" className="h-4 w-4" />Lesson updates on your Zalo</p>
        <StatusBadge tone={c.linked ? "success" : "neutral"}>{c.linked ? `Connected${c.linked_name ? `: ${c.linked_name}` : ""}` : "Not connected"}</StatusBadge>
      </div>
      {c.linked ? (
        <>
          <p className="text-hec-small text-hec-ink-soft">
            {isTaOnly
              ? `${c.bot_name || "The school's bot"} sends you a note on the day of class when your lesson's papers are printed (with the printable PDF attached if printing was missed). Send STOP to the bot to turn it off.`
              : `${c.bot_name || "The school's bot"} sends you each lesson's ready-to-print pack PDF and run sheet at ${at} the evening before, a note when papers are printed (with the PDF attached if printing was missed), confirmation when lesson recordings or Lark mic uploads reach the server, and a link as soon as each lesson report is ready to review. Send STOP to the bot to turn it off.`}
          </p>
          <Button size="sm" variant="outline" className="min-h-hec-target" onClick={async () => {
            try { await unlinkZalo(); setNote("Disconnected. Your code below connects it again."); } catch (e) { setNote(packError(e)); }
            void qc.invalidateQueries({ queryKey: KEY });
          }}>Disconnect</Button>
        </>
      ) : (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-hec-small text-hec-ink">
            <li>Open {c.bot_name ? <span className="font-medium">{c.bot_name}</span> : "the school's bot"} in Zalo{link ? "" : " (ask the office for its card or QR code)"}.</li>
            <li>Send it this code. It is yours alone: do not share it.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2 font-mono text-hec-h3 tabular-nums tracking-wider text-hec-ink" aria-label={`Your code: ${code.split("").join(" ")}`}>{codeShown(code)}</span>
            <Button size="sm" variant="outline" className="min-h-hec-target" onClick={async () => {
              try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
            }}>
              {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              {copied ? "Copied" : "Copy the code"}
            </Button>
            {link ? (
              <Button size="sm" asChild className="min-h-hec-target">
                <a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open the bot in Zalo</a>
              </Button>
            ) : null}
          </div>
        </>
      )}
      {note ? <p role="status" className="text-hec-small text-hec-ink-soft">{note}</p> : null}
    </Surface>
  );
}
