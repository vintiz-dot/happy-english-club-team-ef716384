import { useState } from "react";
import { Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  LarkActionError, useLarkDeleteFile, useLarkLeftOutFiles, useLarkRemakeReport, useLarkUseFile, type FileRef,
} from "@/hooks/useLarkLeftOutFiles";
import { actionsFor, deleteResultText, errorText, reasonText, remakeText, USE_NOTE } from "@/lib/larkLeftOutFiles";

/** "Mic files left out": the files the lesson monitor did not use, with the teacher's two choices. */
export default function LarkLeftOutFiles({ sessionId }: { sessionId: string }) {
  const q = useLarkLeftOutFiles(sessionId);
  const use = useLarkUseFile(sessionId);
  const del = useLarkDeleteFile(sessionId);
  const remake = useLarkRemakeReport(sessionId);
  const [confirm, setConfirm] = useState<FileRef | null>(null);
  const [remakeFor, setRemakeFor] = useState<FileRef | null>(null);
  const [said, setSaid] = useState<Record<string, { text: string; bad: boolean }>>({});
  const key = (f: FileRef) => `${f.recordingId}|${f.track}|${f.file}`;
  const say = (f: FileRef, text: string, bad = false) => setSaid((s) => ({ ...s, [key(f)]: { text, bad } }));

  const recs = q.data ?? [];
  if (!recs.length) return null;

  const doUse = (f: FileRef) => use.mutate(f, {
    onSuccess: () => say(f, USE_NOTE),
    onError: (e) => say(f, errorText((e as LarkActionError).status, (e as LarkActionError).code), true),
  });
  const doDelete = (f: FileRef) => del.mutate(f, {
    onSuccess: (a) => say(f, deleteResultText(a.deleted_chunks, a.kept_chunks)),
    onError: (e) => say(f, errorText((e as LarkActionError).status, (e as LarkActionError).code), true),
  });

  const doRemake = (f: FileRef) => remake.mutate(f.recordingId, {
    onSuccess: (j) => { const m = remakeText(j); say(f, m.text, m.bad); },
    onError: () => say(f, "Could not do that; try again in a minute.", true),
  });

  return (
    <Card data-lark-left-out="">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Mic className="h-4 w-4" aria-hidden /> Mic files left out</CardTitle>
        <p className="text-sm text-muted-foreground">
          The lesson monitor did not use these mic files. The recording is kept until you decide.
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {recs.flatMap((r) => r.files.map((f) => {
            const ref: FileRef = { recordingId: r.recordingId, track: f.track, file: f.file };
            const a = actionsFor(f, r.audioDeleted, r.reportMadeAt);
            const msg = said[key(ref)];
            const busy = (use.isPending && !!use.variables && key(use.variables) === key(ref))
              || (del.isPending && !!del.variables && key(del.variables) === key(ref))
              || (remake.isPending && remake.variables === ref.recordingId);
            return (
              <li key={key(ref)} className="py-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="font-medium">{f.mic}</span>
                    <span className="text-muted-foreground"> · </span>
                    <span className="break-all">{f.file}</span>
                    <span className="block text-muted-foreground">{reasonText(f)}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {a.canUse && (
                      <Button size="sm" variant="outline" className="min-h-9" disabled={busy}
                        aria-label={`Use ${f.file} on ${f.mic} anyway`} onClick={() => doUse(ref)}>Use it anyway</Button>
                    )}
                    {a.canRemake && (
                      <Button size="sm" variant="outline" className="min-h-9" disabled={busy}
                        aria-label={`Make the report again with ${f.file} on ${f.mic}`} onClick={() => setRemakeFor(ref)}>Make the report again</Button>
                    )}
                    {a.canDelete && (
                      <Button size="sm" variant={a.quietDelete ? "ghost" : "outline"} className="min-h-9" disabled={busy}
                        aria-label={`Delete ${f.file} from ${f.mic}`} onClick={() => setConfirm(ref)}>Delete it</Button>
                    )}
                  </span>
                </div>
                {a.note && !msg && <p className="text-xs text-muted-foreground">{a.note}</p>}
                {msg && <p role={msg.bad ? "alert" : "status"} className={`text-xs ${msg.bad ? "text-destructive" : "text-muted-foreground"}`}>{msg.text}</p>}
              </li>
            );
          }))}
        </ul>
      </CardContent>
      <AlertDialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this mic file?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm ? `${confirm.file} will be deleted from the server. ` : ""}This cannot be undone. A 4-minute piece that
              this file shares with a good file is kept, and goes with the lesson's normal deletion.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirm) doDelete(confirm); setConfirm(null); }}>Delete it</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!remakeFor} onOpenChange={(o) => { if (!o) setRemakeFor(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make the report again?</AlertDialogTitle>
            <AlertDialogDescription>
              The lesson monitor makes a new report with the files as you decided. The current report is deleted, with
              any answers you gave to its voice groups. It starts within a few minutes and takes about an hour.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (remakeFor) doRemake(remakeFor); setRemakeFor(null); }}>Make it again</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
