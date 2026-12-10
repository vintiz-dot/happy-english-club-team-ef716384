/**
 * Mounted in App.tsx only inside the HEC Classroom app that can print (classroom-laptop/lib/printing.cjs), for a
 * signed-in teacher or admin: the school laptop prints each lesson's papers before it starts (owner, 10 Dec 2026).
 *
 * Every minute it reads today's lessons this account may print for (its own; every class's when an admin switched on
 * "Prints for every class" for it) and acts on the ones inside their printing window (src/lib/lessonPack/autopilot.ts):
 *   - "Ask first": the lesson is claimed for this laptop (so "nobody pressed Print" can be told from "the laptop was
 *     off"), the window comes to the front and a box asks Print or Skip. Nothing prints without the press.
 *   - "Automatic": it prints with nobody there.
 *   - "Off": nothing.
 * What happened is written down (printed / nothing to print / skipped / failed) and the lesson's teachers are told
 * on Zalo by the server. A lesson that starts unprinted is marked missed by the server's own timer, not here.
 * Draws nothing unless it is asking.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { desktop, desktopPrint } from "@/lib/desktop";
import { deviceId } from "@/lib/desktopCheckin";
import { claimPrint, loadPack, packMissing, printDone, readDays, type Pack } from "@/lib/lessonPack/api";
import { duePrints, hanoiMs, type DayLesson, type PackDays } from "@/lib/lessonPack/autopilot";
import { buildPile } from "@/lib/lessonPack/paper";
import { printPack } from "@/lib/lessonPack/printJob";
import { pileWords, timeRange } from "@/lib/lessonPack/runSheet";

const EVERY_MS = 60_000;

interface Asking { lesson: DayLesson; pack: Pack; pile: string; printer: string | null; error?: string }

export function DesktopPrintAutopilot() {
  const { user, role } = useAuth();
  const uid = user?.id ?? null;
  const staff = role === "teacher" || role === "admin";
  const qc = useQueryClient();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [printing, setPrinting] = useState(false);
  const working = useRef(false);
  const askingRef = useRef<Asking | null>(null);
  askingRef.current = asking;
  const tries = useRef<Record<string, { n: number; at: number }>>({});
  const later = useRef<Record<string, number>>({});
  const gone = useRef(false);

  const device = useCallback(() => { try { return deviceId(window.localStorage); } catch { return null; } }, []);
  const refresh = useCallback(() => void qc.invalidateQueries({ queryKey: ["lesson-pack"] }), [qc]);

  const printOne = useCallback(async (pack: Pack, dev: string, nowMs: number): Promise<{ ok: boolean; said: string }> => {
    const out = await printPack(pack, dev, {});
    const id = pack.data.session.id;
    if (out.state === "failed") tries.current[id] = { n: (tries.current[id]?.n ?? 0) + 1, at: nowMs };
    refresh();
    return { ok: out.state === "printed" || out.state === "nothing", said: out.said };
  }, [refresh]);

  const look = useCallback(async () => {
    const bridge = desktopPrint();
    const dev = device();
    if (!bridge || !dev || working.current || askingRef.current || gone.current) return;
    working.current = true;
    try {
      let days: PackDays;
      try { days = await readDays(); } catch (e) { if (packMissing(e)) gone.current = true; return; }
      const nowMs = hanoiMs(days.now);
      if (nowMs == null) return;
      for (const due of duePrints(days, nowMs, dev, tries.current)) {
        const l = due.lesson;
        if (days.settings.print_mode === "auto") {
          const pack = await loadPack(l.id);
          const r = await printOne(pack, dev, nowMs);
          const head = `${l.class_name} ${timeRange(l.start_time, l.end_time).split("-")[0]}`;
          if (r.ok) toast.success(`${head}: ${r.said}`); else toast.error(`${head}: not printed. ${r.said}`);
          continue;
        }
        // Ask first. "Later" on the box waits five minutes before asking about that lesson again.
        if ((later.current[l.id] ?? 0) > Date.now()) continue;
        const claim = await claimPrint(l.id, dev, false);
        if (!claim.ok) continue;
        const pack = await loadPack(l.id);
        const s = pack.data.settings;
        const pile = buildPile(pack.data, pack.sheet, { spare: s.spare_copies, runSheetOnPaper: s.run_sheet_on_paper });
        if (!pile) { await printOne(pack, dev, nowMs); continue; } // nothing to print: written down, nobody is asked
        const printers = await bridge.list().catch(() => null);
        setAsking({ lesson: l, pack, pile: pileWords(pile.detail), printer: printers?.ready ?? null, error: due.again ? String(l.print_detail?.error ?? "") : undefined });
        try { desktop()?.show(); } catch { /* an older app */ }
        return; // one box at a time
      }
    } catch (e) {
      console.info(`[lesson-pack] printing check: ${(e as Error)?.message ?? e}`);
    } finally {
      working.current = false;
    }
  }, [device, printOne]);

  useEffect(() => {
    if (!uid || !staff || !desktopPrint()) return;
    gone.current = false;
    const first = window.setTimeout(() => void look(), 8000);
    const timer = window.setInterval(() => void look(), EVERY_MS);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [uid, staff, look]);

  if (!asking) return null;
  const a = asking;
  const dev = device() ?? "laptop";
  const at = timeRange(a.lesson.start_time, a.lesson.end_time);
  const close = () => { setAsking(null); window.setTimeout(() => void look(), 1500); };
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !printing) { later.current[a.lesson.id] = Date.now() + 5 * 60_000; close(); } }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Print the papers for {a.lesson.class_name}, {at}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-hec-body text-hec-ink-soft">
              <p>A cover page, {a.pile}.</p>
              {a.printer
                ? <p>Printer: <span className="font-medium text-hec-ink">{a.printer}</span></p>
                : <p className="text-hec-danger">No printer is chosen on this laptop. <Link className="underline" to="/lesson-packs" onClick={() => setAsking(null)}>Choose the printer</Link>, then come back.</p>}
              {a.error ? <p className="text-hec-danger">The last try did not print: {a.error}</p> : null}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="ghost" className="min-h-hec-target" disabled={printing} onClick={() => { later.current[a.lesson.id] = Date.now() + 5 * 60_000; close(); }}>Ask me in 5 minutes</Button>
          <Button variant="outline" className="min-h-hec-target" disabled={printing} onClick={async () => {
            try { await printDone(a.lesson.id, dev, "skipped", {}); } catch { /* asked again at the next look */ }
            refresh();
            close();
          }}>Skip this lesson</Button>
          <Button className="min-h-hec-target" disabled={printing || !a.printer} aria-busy={printing} onClick={async () => {
            setPrinting(true);
            const r = await printOne(a.pack, dev, Date.now()).catch((e) => ({ ok: false, said: String(e?.message ?? e) }));
            setPrinting(false);
            if (r.ok) { toast.success(`${a.lesson.class_name}: ${r.said}`); close(); } else setAsking({ ...a, error: r.said });
          }}>{printing ? "Printing" : "Print"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
