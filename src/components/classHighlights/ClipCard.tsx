/**
 * One clip on its way (Class highlights): its state, and the words and children the teacher settles while it
 * uploads. It only reads and calls the background queue (src/lib/highlightUploads); nothing here uploads.
 *
 * Laid out as Project Aurelia asked (1 Dec 2026): a StatusBadge for the state and one sentence under it; a bar for
 * the shrink with the figure beside it as plain text; ONE failure panel (danger tint, the reason, Try again) instead
 * of coloured text or a toast; one filled primary at most ("Send for approval", enabled only once the clip is up and
 * the consent box is ticked, with the reason under it while it is not); every button 44 px high; the names of the
 * children chosen on the collapsed line, so the teacher sees what is being sent without opening it.
 */
import { RotateCw, Send, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx/motion";
import { highlightQueue } from "@/lib/highlightUploads";
import type { ClipItem } from "@/lib/highlightUploads/queue";
import { describeClip, sendBlocker } from "@/lib/highlightUploads/words";
import { hlEn, hlVi } from "@/lib/copy/classHighlights";
import { cn } from "@/lib/utils";
import { Bi, BiLabel } from "./Bi";
import { useClassKids } from "./useClassKids";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";

export function ClipCard({ item, className }: { item: ClipItem; className?: string }) {
  const kids = useClassKids(item.classId);
  const motion = useMotionLevel();
  const line = describeClip(item);
  const blocker = sendBlocker(item);
  const d = item.details;
  const id = item.id;
  const sending = item.busy === "send" || (item.sendRequested && !item.halted);
  const toggle = (sid: string) => highlightQueue.toggleStudent(id, sid);
  const names = d.studentIds.map((sid) => (kids.data ?? []).find((k) => k.id === sid)?.name).filter((n): n is string => !!n);
  const namedLine = names.length > 0 && names.length === d.studentIds.length ? "card.moreChildren" : d.studentIds.length === 0 ? "card.moreNoChildren" : null;

  return (
    <div className="space-y-3 rounded-hec-md border border-hec-line p-3" data-clip-id={id}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="break-words text-hec-body text-hec-ink">{item.name}</div>
          <div className="text-hec-small text-hec-ink-soft">
            {className ? `${className} · ` : ""}{(item.bytes / 1048576).toFixed(1)} MB{item.durationSeconds ? ` · ${item.durationSeconds}s` : ""}
          </div>
        </div>
        <Button
          size="icon" variant="ghost" className="min-h-hec-target min-w-hec-target" aria-label={`${hlEn("card.remove")} / ${hlVi("card.remove")}`} disabled={item.busy === "send"}
          onClick={() => { if (window.confirm(`${hlEn("card.removeConfirm")}\n${hlVi("card.removeConfirm")}`)) void highlightQueue.remove(id); }}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* the state: a badge, the Vietnamese word beside it, then one sentence (a stopped clip has its panel instead) */}
      <div className="space-y-1.5" role="status">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={line.badge.tone}>{hlEn(line.badge.key, line.badge.vars)}</StatusBadge>
          <span lang="vi" className="text-hec-caption text-hec-ink-soft">{hlVi(line.badge.key, line.badge.vars)}</span>
        </div>
        {line.line && <p className="text-hec-small text-hec-ink-soft"><Bi k={line.line.key} vars={line.line.vars} /></p>}
        {line.percent != null && (
          <div className="flex items-center gap-3">
            <Progress
              value={line.percent} aria-label={hlEn("badge.shrinking", { n: line.percent })}
              className={cn("h-1.5 flex-1 bg-hec-sunken [&>div]:bg-hec-ink", motion === "off" && "[&>div]:transition-none")}
            />
            <span className="tabular-nums text-hec-caption text-hec-ink-soft">{line.percent} %</span>
          </div>
        )}
      </div>
      {item.note && <p className="text-hec-small text-hec-ink-soft"><Bi k={item.note.key} vars={item.note.vars} /></p>}

      {line.problem && line.reason && (
        <div role="alert" className="space-y-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <p><Bi k={line.reason.key} /></p>
          {line.canRetry && (
            <Button variant="outline" className="min-h-hec-target" onClick={() => highlightQueue.retry(id)}>
              <RotateCw className="mr-2 h-4 w-4" aria-hidden /><BiLabel k="card.tryAgain" />
            </Button>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`hl-title-${id}`}><Bi k="card.title" /></Label>
        <Input id={`hl-title-${id}`} className="min-h-hec-target" maxLength={120} value={d.title} disabled={sending} onChange={(e) => highlightQueue.update(id, { title: e.target.value })} />
      </div>

      <details className="rounded-hec-md border border-hec-line px-3 py-2">
        <summary className="min-h-hec-target cursor-pointer py-1 text-hec-small text-hec-ink">
          <Bi k="card.more" />
          {namedLine && <span className="mt-0.5 block text-hec-small text-hec-ink-soft"><Bi k={namedLine} vars={{ names: names.join(", ") }} /></span>}
        </summary>
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`hl-vi-${id}`}><Bi k="card.captionVi" /></Label>
              <Textarea id={`hl-vi-${id}`} maxLength={300} rows={2} value={d.captionVi} disabled={sending} onChange={(e) => highlightQueue.update(id, { captionVi: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`hl-en-${id}`}><Bi k="card.captionEn" /></Label>
              <Textarea id={`hl-en-${id}`} maxLength={300} rows={2} value={d.captionEn} disabled={sending} onChange={(e) => highlightQueue.update(id, { captionEn: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label><Bi k="card.kids" /></Label>
            {kids.isLoading ? <p className="text-hec-small text-hec-ink-soft"><Bi k="add.adding" /></p>
              : (kids.data ?? []).length === 0 ? <p className="text-hec-small text-hec-ink-soft"><Bi k="card.noKids" /></p>
              : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {(kids.data ?? []).map((k) => (
                    <label key={k.id} className="flex min-h-hec-target cursor-pointer items-center gap-2 rounded-hec-md border border-hec-line px-3 py-2 text-hec-small">
                      <Checkbox checked={d.studentIds.includes(k.id)} disabled={sending} onCheckedChange={() => toggle(k.id)} />
                      {k.name}
                    </label>
                  ))}
                </div>
              )}
          </div>
        </div>
      </details>

      <label className="flex min-h-hec-target cursor-pointer items-start gap-2 text-hec-small text-hec-ink">
        <Checkbox checked={d.consent} disabled={sending} onCheckedChange={(v) => highlightQueue.update(id, { consent: v === true })} className="mt-0.5" />
        <span><Bi k="card.consent" /></span>
      </label>

      {!sending && !item.halted && (
        <div className="space-y-1.5">
          <Button className="min-h-hec-target" disabled={blocker !== null} onClick={() => highlightQueue.send(id)}>
            <Send className="mr-2 h-4 w-4" aria-hidden /><BiLabel k="card.send" />
          </Button>
          {blocker && <p className="text-hec-small text-hec-ink-soft"><Bi k={blocker} /></p>}
        </div>
      )}
    </div>
  );
}
