/**
 * Lesson packs, the owner's switches (admins only; owner, 10 Dec 2026). Printing starts on "Ask first": the laptop
 * shows a Print / Skip box before each lesson and prints nothing by itself until the owner chooses Automatic here.
 * Also: which accounts may print for every class (the school laptop is signed in as one teacher, and a teacher's
 * account sees only its own classes otherwise), how many spare sheets, and the hour of the evening message.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Section, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { packError, packMissing, readAdmin, saveSettings, setPrinterAccount, type PackAdmin } from "@/lib/lessonPack/api";

export const ADMIN_KEY = ["lesson-pack", "admin"] as const;
const MODES: { id: PackAdmin["settings"]["print_mode"]; label: string; says: string }[] = [
  { id: "off", label: "Off", says: "The laptop prints nothing and asks nothing. Teachers can still print a lesson's papers from its page." },
  { id: "ask", label: "Ask first", says: "Before each lesson the laptop shows a box: Print or Skip. Nothing prints until someone presses Print." },
  { id: "auto", label: "Automatic", says: "The laptop prints each lesson's papers by itself, with nobody pressing anything." },
];
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never");
const field = "mt-1 block min-h-hec-target rounded-hec-md border border-hec-line bg-hec-surface px-3 text-hec-body text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function PackSettings({ onChanged }: { onChanged?: () => void }) {
  const qc = useQueryClient();
  const admin = useQuery({
    queryKey: ADMIN_KEY, retry: false, staleTime: 20_000,
    queryFn: async (): Promise<PackAdmin | null> => { try { return await readAdmin(); } catch (e) { if (packMissing(e)) return null; throw e; } },
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [askAuto, setAskAuto] = useState(false);
  const a = admin.data;
  if (!a) return null;
  const s = a.settings;
  const act = async (fn: () => Promise<unknown>, said: string) => {
    setBusy(true); setNote(null);
    try { await fn(); setNote({ ok: true, text: said }); } catch (e) { setNote({ ok: false, text: packError(e) }); }
    await qc.invalidateQueries({ queryKey: ADMIN_KEY });
    onChanged?.();
    setBusy(false);
  };
  const tickOld = !s.last_tick_at || Date.now() - Date.parse(s.last_tick_at) > 20 * 60_000;
  return (
    <Section title="Settings" description="Only admins see this part." divided>
      <div className="space-y-4">
        <Surface padding="sm" className="space-y-3">
          <p className="text-hec-body font-medium text-hec-ink">Printing before each lesson</p>
          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <Button key={m.id} size="sm" className="min-h-hec-target" variant={s.print_mode === m.id ? "default" : "outline"} disabled={busy || s.print_mode === m.id}
                onClick={() => (m.id === "auto" ? setAskAuto(true) : void act(() => saveSettings({ print_mode: m.id }), `Printing: ${m.label}.`))}>
                {m.label}
              </Button>
            ))}
          </div>
          <p className="text-hec-small text-hec-ink-soft">{MODES.find((m) => m.id === s.print_mode)?.says}</p>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <Label htmlFor="lp-before" className="text-hec-caption text-hec-ink-soft">Minutes before the lesson</Label>
              <select id="lp-before" className={field} disabled={busy} value={s.print_minutes_before}
                onChange={(e) => void act(() => saveSettings({ print_minutes_before: Number(e.target.value) }), `The papers come out ${e.target.value} minutes before each lesson.`)}>
                {[...new Set([15, 20, 30, 45, 60, s.print_minutes_before])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="lp-spare" className="text-hec-caption text-hec-ink-soft">Spare sheets with no name</Label>
              <select id="lp-spare" className={field} disabled={busy} value={s.spare_copies}
                onChange={(e) => void act(() => saveSettings({ spare_copies: Number(e.target.value) }), `${e.target.value} spare sheet(s) for each lesson.`)}>
                {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <label className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
              <Switch checked={s.two_sided} disabled={busy} onCheckedChange={(v) => void act(() => saveSettings({ two_sided: v }), v ? "Both sides of the paper." : "One side of the paper.")} />
              Both sides of the paper
            </label>
            <label className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
              <Switch checked={s.run_sheet_on_paper} disabled={busy} onCheckedChange={(v) => void act(() => saveSettings({ run_sheet_on_paper: v }), v ? "The run sheet is printed with the pile." : "The run sheet is not printed (it stays on the page and on Zalo).")} />
              Print the run sheet too
            </label>
          </div>
        </Surface>

        <Surface padding="sm" className="space-y-3">
          <p className="text-hec-body font-medium text-hec-ink">Accounts that print for every class</p>
          <p className="text-hec-small text-hec-ink-soft">
            A teacher's account sees only its own classes. Switch this on for the account that stays signed in on the school laptop, so the laptop prints every class's papers on the day of the lesson. It opens nothing else to that account.
          </p>
          <ul className="divide-y divide-hec-line">
            {a.staff.map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="min-w-0 flex-1 text-hec-body text-hec-ink">{p.name}{p.assistant ? <span className="text-hec-ink-soft"> (assistant)</span> : null}</span>
                {p.zalo ? <StatusBadge tone="success">Zalo connected</StatusBadge> : <StatusBadge tone="neutral">No Zalo yet</StatusBadge>}
                <label className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
                  <Switch checked={p.prints_for_all} disabled={busy} aria-label={`${p.name} prints for every class`}
                    onCheckedChange={(v) => void act(() => setPrinterAccount(p.user_id, v), v ? `${p.name}'s account now prints for every class.` : `${p.name}'s account prints for its own classes only.`)} />
                  Prints for every class
                </label>
              </li>
            ))}
          </ul>
        </Surface>

        <Surface padding="sm" className="space-y-3">
          <p className="text-hec-body font-medium text-hec-ink">Teacher messages on Zalo</p>
          <p className="text-hec-small text-hec-ink-soft">
            Sends connected teachers their evening run sheet, printing notes, confirmation when recordings or Lark uploads reach the server, and a notice when each lesson report is ready to review.
          </p>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <Label htmlFor="lp-evening" className="text-hec-caption text-hec-ink-soft">Sent at (the evening before)</Label>
              <select id="lp-evening" className={field} disabled={busy} value={s.evening_time}
                onChange={(e) => void act(() => saveSettings({ evening_time: e.target.value }), `Run sheets go out at ${e.target.value} the evening before.`)}>
                {[...new Set(["18:00", "19:00", "20:00", "21:00", s.evening_time])].sort().map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <label className="flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
              <Switch checked={s.teacher_zalo} disabled={busy} onCheckedChange={(v) => void act(() => saveSettings({ teacher_zalo: v }), v ? "Teachers who connected get it on Zalo." : "Nothing goes to teachers' Zalo (the bell still tells them).")} />
              Also on Zalo, for teachers who connected
            </label>
          </div>
          <p className="text-hec-small text-hec-ink-soft">
            {a.bot ? "The school's Zalo Bot is connected." : "The school's Zalo Bot is not connected yet (Admin, Fix it, \"Lesson reports on Zalo\"), so for now only the bell tells teachers."}
            {" "}Last 7 days: {a.sends.sent_7d} sent, {a.sends.failed_7d} not sent{a.sends.waiting ? `, ${a.sends.waiting} waiting` : ""}.
            {a.sends.last_error ? ` Last reason: ${a.sends.last_error}.` : ""}
          </p>
          <p className={tickOld ? "text-hec-small text-hec-danger" : "text-hec-small text-hec-ink-soft"}>
            The timer last ran {when(s.last_tick_at)}{tickOld ? ". It should run every 5 minutes: if this stays old, run sheets are not being queued (Admin, Fix it shows the scheduled jobs)." : "."}
          </p>
        </Surface>
        {note ? <p role="status" className={note.ok ? "text-hec-small text-hec-ink" : "text-hec-small text-hec-danger"}>{note.text}</p> : null}
      </div>
      <ConfirmDestructiveDialog
        open={askAuto}
        onOpenChange={setAskAuto}
        title="Print by itself before every lesson?"
        description="From now on the school laptop prints each lesson's quiz sheets, answer key and run sheet without asking, on the printer chosen on that laptop. You can switch back to Ask first at any time."
        keepLabel="Keep asking first"
        actionLabel="Print automatically"
        busyLabel="Switching to automatic"
        tone="confirm"
        onConfirm={() => act(() => saveSettings({ print_mode: "auto" }), "Printing: Automatic.")}
      />
    </Section>
  );
}
