/**
 * Which games a class may play at home (owner, 11 Dec 2026: "all games must be accessible by the teacher and
 * only the teacher can assign a game"). A child's Speak & Play page shows a game only while it is set here, and
 * the database refuses a home play of a game that is not set (speak_finish).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { FOCUS } from "@/components/aurelia/shared";
import { BADGE_NEUTRAL, BADGE_SUCCESS, BUTTON_QUIET, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import type { Assignment } from "@/lib/arcade/api";
import { HOME_GAMES } from "@/lib/arcade/types";
import { cn } from "@/lib/utils";

export interface HomeGamesProps {
  className: string;
  assignments: Assignment[];
  /** where the teacher can play these games themselves, with nothing saved */
  tryHref: string;
  /** games this class cannot play at all, with the reason in plain words */
  cannot: Record<string, string | undefined>;
  onSet: (game: string, dueOn: string | null) => Promise<void>;
  onDue: (id: string, dueOn: string | null) => Promise<void>;
  onEnd: (id: string) => Promise<void>;
}

export function HomeGames(p: HomeGamesProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [due, setDue] = useState<Record<string, string>>({});
  const act = async (game: string, work: () => Promise<void>, done: string) => {
    setBusy(game); setSaid("");
    try { await work(); setSaid(done); } catch (e) { setSaid(e instanceof Error ? e.message : "That did not work. Try once more."); } finally { setBusy(null); }
  };
  return (
    <section className="space-y-4" aria-labelledby="arcade-home-title">
      <div>
        <h2 id="arcade-home-title" className="font-display text-hec-h3 font-medium text-hec-ink">Games for home</h2>
        <p className="mt-1 max-w-3xl text-hec-small text-hec-ink-soft">
          A child in {p.className} sees a game on their own page only while you have set it here. Until then their page says the teacher has not set a game yet.{" "}
          <Link to={p.tryHref} className={cn("font-medium text-hec-ink underline underline-offset-4", FOCUS)} data-arcade-try>Try these games yourself</Link> (nothing is saved).
        </p>
      </div>
      <ul className="divide-y divide-hec-line border-y border-hec-line">
        {HOME_GAMES.map((g) => {
          const a = p.assignments.find((x) => x.game === g.id && x.place === "home");
          const no = p.cannot[g.id];
          return (
            <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-arcade-home={g.id} data-set={a ? "true" : "false"}>
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-hec-body font-medium text-hec-ink">{g.name} <span className={cn("ml-2 align-middle", a ? BADGE_SUCCESS : BADGE_NEUTRAL)}>{a ? "Set for home" : "Not set"}</span></p>
                <p className="text-hec-small text-hec-ink-soft">{no ?? g.about}</p>
              </div>
              <label className="flex items-center gap-2 text-hec-small text-hec-ink">
                Finish by
                <input type="date" value={a ? a.dueOn ?? "" : due[g.id] ?? ""} disabled={busy === g.id || (!!no && !a)}
                  onChange={(e) => { const v = e.target.value; if (a) void act(g.id, () => p.onDue(a.id, v || null), v ? "Date saved." : "Date cleared."); else setDue((d) => ({ ...d, [g.id]: v })); }}
                  className={cn("min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small text-hec-ink", FOCUS)} />
              </label>
              {a ? (
                <button type="button" className={BUTTON_QUIET} disabled={busy === g.id} onClick={() => void act(g.id, () => p.onEnd(a.id), `${g.name} is no longer set for ${p.className}.`)}>Take it away</button>
              ) : (
                <button type="button" className={BUTTON_SECONDARY} disabled={busy === g.id || !!no} onClick={() => void act(g.id, () => p.onSet(g.id, due[g.id] || null), `${g.name} is set for ${p.className}. The children see it now.`)}>Set for home</button>
              )}
            </li>
          );
        })}
      </ul>
      {said && <p role="status" className="text-hec-small text-hec-ink">{said}</p>}
    </section>
  );
}
