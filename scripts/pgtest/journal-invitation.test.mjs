// A journal invitation names its journal's class, student and kind (20261202130100, KNOWN_ISSUES A42).
// Runs the real migration in an in-process Postgres over a minimal journals / journal_members / notifications
// schema, with the trigger as production has it, and an invitation sent BEFORE the migration (the backfill).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = process.argv.slice(2).find((f) => f.includes("journal_invitation_names_its_journal"));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
if (!MIG) { console.log("usage: journal-invitation.test.mjs <20261202130100_journal_invitation_names_its_journal.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }

const db = new PGlite();
await db.exec(`
  CREATE TYPE public.journal_type AS ENUM ('student','class','personal','collab');
  CREATE TABLE public.journals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type public.journal_type NOT NULL,
    title text, owner_user_id uuid, student_id uuid, class_id uuid);
  CREATE TABLE public.journal_members (journal_id uuid, user_id uuid, role text);
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, journal_id uuid,
    type text, title text, message text, is_read boolean DEFAULT false, created_at timestamptz DEFAULT now(), metadata jsonb);
  -- production's function before this migration (20260307233057), and its trigger
  CREATE FUNCTION public.notify_journal_collaboration() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
  DECLARE journal_title text; journal_owner_id uuid;
  BEGIN
    SELECT title, owner_user_id INTO journal_title, journal_owner_id FROM journals WHERE id = NEW.journal_id;
    IF NEW.role IN ('editor', 'viewer') THEN
      INSERT INTO notifications (user_id, type, title, message, journal_id, metadata)
      VALUES (NEW.user_id, 'journal_collaboration', 'Journal Collaboration Invitation',
        'You have been invited to collaborate on journal: ' || journal_title, NEW.journal_id,
        jsonb_build_object('role', NEW.role, 'invited_by', journal_owner_id));
    END IF;
    RETURN NEW;
  END $f$;
  CREATE TRIGGER trigger_notify_journal_collaboration AFTER INSERT ON public.journal_members
    FOR EACH ROW EXECUTE FUNCTION notify_journal_collaboration();
`);
const one = async (s, p = []) => (await db.query(s, p)).rows[0];
const OWNER = "00000000-0000-4000-8000-00000000000a", T1 = "00000000-0000-4000-8000-00000000000b", T2 = "00000000-0000-4000-8000-00000000000c";
const CLASS = "00000000-0000-4000-8000-0000000000c1", KID = "00000000-0000-4000-8000-0000000000d1";
const classJ = (await one(`INSERT INTO public.journals (type, title, owner_user_id, class_id) VALUES ('class','Venus notes',$1,$2) RETURNING id`, [OWNER, CLASS])).id;
const kidJ = (await one(`INSERT INTO public.journals (type, title, owner_user_id, student_id, class_id) VALUES ('student','An',$1,$2,$3) RETURNING id`, [OWNER, KID, CLASS])).id;

// before the migration: an invitation with the old metadata, and an unrelated notification
await db.query(`INSERT INTO public.journal_members VALUES ($1,$2,'editor')`, [classJ, T1]);
await db.query(`INSERT INTO public.notifications (user_id, type, title, metadata) VALUES ($1,'homework_graded','x','{"keep":1}'::jsonb)`, [T1]);
eq("before: the invitation names no class", (await one(`SELECT metadata FROM public.notifications WHERE type='journal_collaboration'`)).metadata, { role: "editor", invited_by: OWNER });

await db.exec(readFileSync(MIG, "utf8"));
eq("the earlier invitation gets its journal's class, student and kind, and keeps its own keys",
  (await one(`SELECT metadata FROM public.notifications WHERE type='journal_collaboration' AND journal_id=$1`, [classJ])).metadata,
  { role: "editor", class_id: CLASS, invited_by: OWNER, student_id: null, journal_type: "class" });
eq("an unrelated notification is untouched", (await one(`SELECT metadata FROM public.notifications WHERE type='homework_graded'`)).metadata, { keep: 1 });

await db.query(`INSERT INTO public.journal_members VALUES ($1,$2,'viewer')`, [kidJ, T2]);
const fresh = await one(`SELECT user_id, title, message, journal_id, metadata FROM public.notifications WHERE type='journal_collaboration' AND journal_id=$1`, [kidJ]);
eq("a new invitation carries class, student and kind", fresh.metadata, { role: "viewer", class_id: CLASS, invited_by: OWNER, student_id: KID, journal_type: "student" });
eq("...and everything it carried before", [fresh.user_id, fresh.title, fresh.message, fresh.journal_id],
  [T2, "Journal Collaboration Invitation", "You have been invited to collaborate on journal: An", kidJ]);
await db.query(`INSERT INTO public.journal_members VALUES ($1,$2,'owner')`, [kidJ, T1]);
eq("an owner row still notifies nobody", (await one(`SELECT count(*)::int n FROM public.notifications WHERE type='journal_collaboration'`)).n, 2);

const before = (await db.query(`SELECT id, metadata FROM public.notifications ORDER BY id`)).rows;
await db.exec(readFileSync(MIG, "utf8"));
eq("running it again changes nothing", (await db.query(`SELECT id, metadata FROM public.notifications ORDER BY id`)).rows, before);

// The bell's route (C9 lead, R12-TEACHER N7): src/lib/journalInvitationRoute.ts, bundled with esbuild.
{
  const { build } = await import("esbuild");
  const { fileURLToPath } = await import("node:url");
  const { dirname, resolve } = await import("node:path");
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const out = await build({ absWorkingDir: repo, entryPoints: ["src/lib/journalInvitationRoute.ts"], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent" });
  const { journalInvitationPath: route } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
  eq("route: the invitation this trigger writes for a child's journal opens that child", route(fresh.metadata), `/teacher/journal?student=${KID}`);
  eq("route: a class journal opens its class", route({ role: "viewer", class_id: CLASS, journal_type: "class" }), `/teacher/journal?class=${CLASS}`);
  eq("route: a child's journal with no child named opens the Journal page, not its class", route({ class_id: CLASS, journal_type: "student" }), "/teacher/journal");
  eq("route: an invitation from before 20261202130100 (role only) opens the Journal page", route({ role: "viewer" }), "/teacher/journal");
  eq("route: no metadata at all", route(null), "/teacher/journal");
  eq("route: an id that is not an id is never put in the address", route({ journal_type: "student", student_id: "../admin?x=1" }), "/teacher/journal");
  const bell = readFileSync(new URL("../../src/components/NotificationBell.tsx", import.meta.url), "utf8");
  ok("the bell opens an invitation through journalInvitationPath", /'journal_collaboration'\) \{[\s\S]{0,400}navigate\(journalInvitationPath\(metadata\)\)/.test(bell));
  const page = readFileSync(new URL("../../src/components/teacher/TeacherJournalViewEnhanced.tsx", import.meta.url), "utf8");
  ok("the journal page selects the child named by ?student= on Student journals", /searchParams\.get\("student"\)/.test(page) && /setActiveTab\("student"\)/.test(page));
  ok("the journal page says when the invitation's child is not in the teacher's classes (C10 TCH, R13 N7)", /const linkStudentOutside =/.test(page) && /title="Not in your classes"/.test(page));
}

console.log(`journal-invitation: ${pass} passed, ${fail} failed`);
// No process.exit: on Windows an immediate exit with PGlite's handles still closing aborts the process after the
// result line (a libuv assertion), which the runner read as the result. Let the process end on its own.
process.exitCode = fail ? 1 : 0;
