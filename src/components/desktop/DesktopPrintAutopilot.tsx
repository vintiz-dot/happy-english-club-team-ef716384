/**
 * Mounted in App.tsx only inside the HEC Classroom app that can print (classroom-laptop/lib/printing.cjs), for a
 * signed-in teacher or admin: the school laptop prints each lesson's papers before it starts (owner, 10 Dec 2026).
 *
 * Every minute it reads today's lessons this account may print for (its own; every class's when an admin switched on
 * "Prints for every class" for it) and acts on the ones inside their printing window (src/lib/lessonPack/autopilot.ts):
 *   - "Ask first": the lesson is claimed for this laptop (so "nobody pressed Print" can be told from "the laptop was
 *     off") and a SMALL NOTICE in the bottom left corner asks Print or Skip. Nothing prints without the press.
 *   - "Automatic": it prints with nobody there.
 *   - "Off": nothing.
 * What happened is written down (printed / nothing to print / skipped / failed) and the lesson's teachers are told
 * on Zalo by the server. A lesson that starts unprinted is marked missed by the server's own timer, not here.
 * Draws nothing unless it is asking.
 *
 * THE NOTICE NEVER BLOCKS THE SCREEN (owner, 10 Dec 2026, minutes before a lesson: "the printing dialogue should
 * never block the screen"). The first version was a box over the whole page that also pulled the window to the
 * front, on the laptop that records and shows the slides. So, and scripts/lessonPack.test.ts holds these:
 *   - no dialog of any kind: nothing covers the page, nothing takes the keyboard, nothing has to be answered;
 *   - the app's window is never brought to the front for it;
 *   - it is a small card in the bottom left corner (the recording bar is along the bottom, the Lark mics card is
 *     bottom right, the short messages are top right), which folds itself into a one-line chip after 30 seconds;
 *   - it goes away by itself when the lesson starts (the server then writes "nobody pressed Print").
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ChevronDown, Printer } from "lucide-react";
import { FOCUS } from "@/components/aurelia/shared";
import { ErrorShake, ShimmerText, TextSwap } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { desktopPrint } from "@/lib/desktop";
import { deviceId } from "@/lib/desktopCheckin";
import { claimPrint, loadPack, packMissing, printDone, readDays, type Pack } from "@/lib/lessonPack/api";
import { duePrints, hanoiMs, lessonStartMs, type DayLesson, type PackDays } from "@/lib/lessonPack/autopilot";
import { buildPile } from "@/lib/lessonPack/paper";
import { printPack } from "@/lib/lessonPack/printJob";
import { pileWords, timeRange } from "@/lib/lessonPack/runSheet";

const EVERY_MS = 60_000;
/** The card folds into its one-line chip after this long with nobody touching it. */
const FOLD_MS = 30_000;

/** `until`: this computer's clock at the lesson's start, when the notice goes away by itself. */
interface Asking { lesson: DayLesson; pack: Pack; pile: string; printer: string | null; until: number | null; aheadMs: number; error?: string }

export function DesktopPrintAutopilot() {
  const { user, role } = useAuth();
  const uid = user?.id ?? null;
  const staff = role === "teacher" || role === "admin";
  const qc = useQueryClient();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [printing, setPrinting] = useState(false);
  const [folded, setFolded] = useState(false);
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
        const start = lessonStartMs(l);
        setFolded(false);
        setAsking({ lesson: l, pack, pile: pileWords(pile.detail), printer: printers?.ready ?? null, until: start == null ? null : Date.now() + (start - nowMs), aheadMs: nowMs - Date.now(), error: due.again ? String(l.print_detail?.error ?? "") : undefined });
        // The window is NOT brought to the front and nothing takes the keyboard: see the note at the top.
        return; // one notice at a time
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

  // Folds itself into the chip; goes away by itself when the lesson starts.
  const askingId = asking?.lesson.id ?? null;
  const until = asking?.until ?? null;
  const hasError = !!asking?.error;
  useEffect(() => {
    if (!askingId || folded || printing || hasError) return;
    const t = window.setTimeout(() => setFolded(true), FOLD_MS);
    return () => window.clearTimeout(t);
  }, [askingId, folded, printing, hasError]);
  useEffect(() => {
    if (!askingId || until == null || printing) return;
    const t = window.setTimeout(() => setAsking(null), Math.max(0, until - Date.now()));
    return () => window.clearTimeout(t);
  }, [askingId, until, printing]);

  if (!asking) return null;
  const a = asking;
  const dev = device() ?? "laptop";
  const at = timeRange(a.lesson.start_time, a.lesson.end_time);
  const close = () => { setAsking(null); window.setTimeout(() => void look(), 1500); };
  const laterOn = () => { later.current[a.lesson.id] = Date.now() + 5 * 60_000; close(); };
  // Not a dialog: no overlay, no focus trap, nothing focused for you. It sits above the recording bar's height.
  return (
    <div
      role="status" aria-live="polite" data-print-notice=""
      className="compositing-group fixed bottom-20 left-4 z-[55] w-[min(20rem,calc(100vw-2rem))] rounded-hec-lg border border-hec-line bg-hec-surface text-hec-small text-hec-ink shadow-hec-2"
    >
      <button
        type="button"
        className={`flex min-h-hec-target w-full items-center gap-2 rounded-hec-lg px-3 py-2 text-left font-medium transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken ${FOCUS}`}
        aria-expanded={!folded}
        onClick={() => setFolded((f) => !f)}
      >
        <Printer className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
        <span className="min-w-0 flex-1 break-words">{printing ? "Printing" : "Print"} for {a.lesson.class_name}, {at.split("-")[0]}{printing ? "" : "?"}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-hec-menu ease-hec ${folded ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {folded ? null : (
        <div className="space-y-2 border-t border-hec-line px-3 pb-3 pt-2 text-hec-ink-soft">
          <p>A cover page, {a.pile}.</p>
          {a.printer
            ? <p>Printer: <span className="font-medium text-hec-ink">{a.printer}</span></p>
            : <p className="text-hec-danger">No printer is chosen on this laptop. <Link className={`font-medium text-hec-brass underline underline-offset-4 ${FOCUS}`} to="/lesson-packs" onClick={() => setFolded(true)}>Choose printer</Link>, then press Print here.</p>}
          {a.error ? (
            <ErrorShake active={a.error}>
              <p className="text-hec-danger">The last try did not print: {a.error}</p>
            </ErrorShake>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" disabled={printing || !a.printer} aria-busy={printing} onClick={async () => {
              setPrinting(true);
              const r = await printOne(a.pack, dev, Date.now() + a.aheadMs).catch((e) => ({ ok: false, said: String(e?.message ?? e) }));
              setPrinting(false);
              if (r.ok) { toast.success(`${a.lesson.class_name}: ${r.said}`); close(); } else { setFolded(false); setAsking({ ...a, error: r.said }); }
            }}>
              <TextSwap stateKey={printing ? "printing" : "print"}>
                <ShimmerText active={printing}>{printing ? "Printing" : "Print"}</ShimmerText>
              </TextSwap>
            </Button>
            <Button size="sm" variant="outline" disabled={printing} onClick={async () => {
              try { await printDone(a.lesson.id, dev, "skipped", {}); } catch { /* asked again at the next look */ }
              refresh();
              close();
            }}>Skip</Button>
            <Button size="sm" variant="ghost" disabled={printing} onClick={laterOn}>In 5 minutes</Button>
          </div>
        </div>
      )}
    </div>
  );
}
