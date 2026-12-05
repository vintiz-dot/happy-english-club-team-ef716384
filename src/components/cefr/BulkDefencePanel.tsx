/**
 * BulkDefencePanel — open (or close) Defend My Level for whole classes at once (owner, 5 Dec 2026).
 *
 * An admin picks one class, several, or everyone enrolled now; a teacher sees
 * only the classes they teach (the list the screen already scoped) and has no
 * "everyone". One call to cefr-defense `set_defense_bulk`, which works out the
 * children on the server and refuses any class the caller does not teach.
 * Children with a test under way, or with no level when none is chosen, are
 * left as they are and named in the answer.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Surface } from "@/components/aurelia";

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"];
const KEEP = "keep";

export async function invokeBulkDefence(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("cefr-defense", { body: { action: "set_defense_bulk", ...body } });
  if (error) {
    let detail = error.message;
    try { const b = await (error as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* keep */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data as { changed: number; relevelled: number; skipped: Array<{ student_id: string; reason: string }> };
}

/** "3 children left as they were: 2 a test is under way, 1 no level set yet." */
export function skippedWords(skipped: Array<{ reason: string }>): string | null {
  if (!skipped.length) return null;
  const by = new Map<string, number>();
  for (const s of skipped) by.set(s.reason, (by.get(s.reason) ?? 0) + 1);
  return `${skipped.length} ${skipped.length === 1 ? "child" : "children"} left as they were: ${[...by.entries()].map(([r, n]) => `${n} ${r.toLowerCase()}`).join(", ")}.`;
}

export function BulkDefencePanel({
  classes,
  childrenIn,
  isAdmin,
  onDone,
}: {
  /** The classes this person may act on: [id, name]. */
  classes: Array<[string, string]>;
  /** How many children (enrolled now) the list holds per class, for the confirmation. */
  childrenIn: (classIds: string[] | "everyone") => number;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [everyone, setEveryone] = useState(false);
  const [level, setLevel] = useState(KEEP);
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const target = everyone ? "everyone" : [...picked];
  const count = everyone || picked.size ? childrenIn(target) : 0;
  const who = everyone ? "everyone enrolled now" : picked.size === 1 ? classes.find(([id]) => picked.has(id))?.[1] ?? "1 class" : `${picked.size} classes`;
  const toggle = (id: string, v: boolean) => setPicked((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; });

  const run = async (open: boolean) => {
    setBusy(true);
    try {
      const d = await invokeBulkDefence({
        ...(everyone ? { everyone: true } : { class_ids: [...picked] }),
        open,
        ...(level !== KEEP ? { level } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success(`${d.changed} ${d.changed === 1 ? "child" : "children"} ${open ? "can now defend their level" : "updated, defence closed"}`, {
        description: skippedWords(d.skipped) ?? undefined,
      });
      setPicked(new Set()); setEveryone(false);
      onDone();
    } catch (e: any) {
      toast.error("Nothing was changed", { description: e.message });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  if (!classes.length && !isAdmin) return null;
  return (
    <Surface tone="sunken" padding="sm" className="space-y-4" aria-label="Open the defence for whole classes">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-hec-ink-soft" aria-hidden />
        <h2 className="text-hec-body font-semibold text-hec-ink">Whole classes at once</h2>
      </div>
      <p className="text-hec-small text-hec-ink-soft">
        {isAdmin
          ? "Choose classes, or everyone enrolled now. Children with a test under way are left as they are."
          : "Choose one or more of your classes. Children with a test under way are left as they are."}
      </p>
      {isAdmin && (
        <label className="flex min-h-hec-target items-center gap-2 text-hec-small font-medium text-hec-ink">
          <Checkbox checked={everyone} onCheckedChange={(v) => setEveryone(!!v)} />
          Everyone enrolled now
        </label>
      )}
      {!everyone && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {classes.map(([id, name]) => (
            <label key={id} className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
              <Checkbox checked={picked.has(id)} onCheckedChange={(v) => toggle(id, !!v)} />
              {name}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0 space-y-2">
          <span className="block text-hec-small font-medium text-hec-ink">Level to defend</span>
          <Select value={level} onValueChange={setLevel}>
            <SelectTrigger aria-label="Level to defend for these classes" className="min-h-hec-target w-full sm:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={KEEP}>Keep each child's level</SelectItem>
              {LEVELS.map((l) => <SelectItem key={l} value={l}>{l} for every child</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2 sm:w-80">
          <label htmlFor="level-defense-class-note" className="block text-hec-small font-medium text-hec-ink">Line for the children (optional)</label>
          <Input id="level-defense-class-note" className="min-h-hec-target" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button className="min-h-hec-target" disabled={busy || (!everyone && !picked.size)} onClick={() => setConfirm(true)}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {level !== KEEP ? `Set ${level} and open defence` : "Open defence"}
        </Button>
        <Button className="min-h-hec-target" variant="outline" disabled={busy || (!everyone && !picked.size)} onClick={() => setConfirm(false)}>
          {level !== KEEP ? `Set ${level}, keep closed` : "Close defence"}
        </Button>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => { if (!o && !busy) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {confirm ? `Open the defence for ${who}?` : `Close the defence for ${who}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {`About ${count} ${count === 1 ? "child" : "children"}. `}
              {level !== KEEP ? `${level} becomes the level each of them defends. ` : "Each child keeps the level already set; a child with none is left out. "}
              {confirm
                ? "They can then start the adaptive test from Defend My Level. A level reaches the growth chart, the child and the family only when a teacher approves a draft."
                : "They cannot start the test until the defence is opened again."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Not yet</AlertDialogCancel>
            <Button className="w-full sm:w-auto" disabled={busy} onClick={() => run(confirm === true)}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {confirm ? "Open" : "Close"} for {who}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Surface>
  );
}
