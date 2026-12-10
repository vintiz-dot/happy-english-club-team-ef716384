/**
 * Inside HEC Classroom only: which printer lesson papers go to (owner, 10 Dec 2026: "Use canon copy 1. But have an
 * option for teachers to choose or change if needed"). The list is the printers Windows knows on this laptop; the
 * choice is kept on the laptop (the app's settings), so it is the laptop's, not one teacher's. Nothing ever goes to
 * "Windows' default printer": with no printer chosen and the club's own queue not there, nothing prints.
 *
 * "Print a test page" prints one page, by a person's own click, on the printer shown.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Printer } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { desktopPrint } from "@/lib/desktop";
import { prepareHtml } from "@/lib/hecDocs";

export const PRINTERS_KEY = ["lesson-pack", "printers"] as const;

export function PrinterPanel({ twoSided = true }: { twoSided?: boolean }) {
  const bridge = desktopPrint();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: PRINTERS_KEY, queryFn: () => bridge!.list(), enabled: !!bridge, staleTime: 15_000, refetchInterval: 60_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!bridge) return null;
  const l = list.data;
  const choose = async (name: string) => {
    setBusy("choose"); setNote(null);
    const r = await bridge.choose(name).catch((e) => ({ ok: false, error: String(e?.message ?? e) }));
    setNote(r.ok ? { ok: true, text: `Lesson papers now print on ${name}.` } : { ok: false, text: r.error ?? "That printer could not be chosen." });
    await qc.invalidateQueries({ queryKey: PRINTERS_KEY });
    setBusy(null);
  };
  const test = async () => {
    setBusy("test"); setNote(null);
    try {
      const page = await prepareHtml("lesson-material", {
        kind: "lesson", title: "Printer test", course: "HEC Classroom", subtitle: l?.ready ?? "",
        blocks: [{ heading: "This printer is ready for lesson papers", paragraphs: ["If you can read this page, the school laptop can print each lesson's quiz sheets, answer key and run sheet here."] }],
      }, { variant: "teacher" });
      const r = await bridge.run({ label: "test page", twoSided, docs: [{ title: "printer test", html: page.html }] });
      setNote(r.ok ? { ok: true, text: `Sent to ${r.printer}. One page should come out now.` } : { ok: false, text: r.error ?? "The page was not printed." });
    } catch (e) {
      setNote({ ok: false, text: String((e as Error)?.message ?? e) });
    }
    setBusy(null);
  };
  return (
    <Surface padding="sm" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-hec-body font-medium text-hec-ink"><Printer aria-hidden="true" className="h-4 w-4" />This laptop's printer</p>
        {l ? <StatusBadge tone={l.ready ? "success" : "warn"} nowrap={false}>{l.ready ? l.ready : "No printer chosen: nothing will print"}</StatusBadge> : null}
      </div>
      {list.isLoading ? <p className="text-hec-small text-hec-ink-soft">Reading the printers Windows knows...</p> : null}
      {l?.missing ? <p className="text-hec-small text-hec-danger">The printer chosen before ({l.missing}) is no longer on this laptop.</p> : null}
      {l && !l.printers.length ? (
        <p className="text-hec-small text-hec-ink-soft">Windows knows no printer on this laptop. Add the printer in Windows (Settings, Bluetooth and devices, Printers and scanners), then open this page again.</p>
      ) : null}
      {l?.printers.length ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0">
            <Label htmlFor="lesson-pack-printer" className="text-hec-caption text-hec-ink-soft">Print lesson papers on</Label>
            <select
              id="lesson-pack-printer"
              className="mt-1 block min-h-hec-target w-full max-w-sm rounded-hec-md border border-hec-line bg-hec-surface px-3 text-hec-body text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
              value={l.ready ?? ""}
              disabled={!!busy}
              onChange={(e) => { if (e.target.value) void choose(e.target.value); }}
            >
              {l.ready ? null : <option value="">Choose a printer</option>}
              {l.printers.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}
            </select>
          </div>
          <Button size="sm" variant="outline" className="min-h-hec-target" disabled={!!busy || !l.ready} onClick={() => void test()}>
            {busy === "test" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Printer aria-hidden="true" className="h-4 w-4" />}
            Print a test page
          </Button>
        </div>
      ) : null}
      {l?.why === "club" && !l.chosen ? <p className="text-hec-small text-hec-ink-soft">Nobody has chosen yet, so the club's own printer is used. Windows' default printer is never used.</p> : null}
      {note ? <p role="status" className={note.ok ? "text-hec-small text-hec-ink" : "text-hec-small text-hec-danger"}>{note.text}</p> : null}
    </Surface>
  );
}
