# Classroom works offline (9 Dec 2026)

The owner chose this on 9 Dec 2026 after the free database server froze during lessons on 6, 7 and 8 Dec. Instead of switching the app to the backup copy, the classroom keeps working on the teacher's device while the server does not answer, and sends what was done as soon as it answers again. The live copy on the Oracle server (`docs/STANDBY.md`) stays as a data backup.

## What keeps working during a freeze

- **Points** given in class: the student popover (Quick +5, skills, corrections), the live grid, voice points. `awardPoints({ allowOffline: true })`.
- **Attendance** marked from the student popover (Present / Late / Absent).
- **The page itself**: the role read with no answer keeps the role this device read last (`hec-role:v1:<userId>`), so a protected page no longer goes blank; a sign-in that could not be renewed no longer sends the teacher to the sign-in page.
- **Today's class list**: the class page, the live engagement strip and the live grid keep their last good read of today on the device (`src/lib/deviceCopy.ts`, per person and per day) and show it, with a note saying when it was read, when a reload gets no answer.

The register sheet (`AttendanceDrawer`) already keeps unsaved marks on the device and has Try again; it is unchanged.

## How

- `src/lib/classroomOutbox.ts` (pure, tested by `scripts/classroomOutbox.test.ts`): the queue in `localStorage["hec-classroom-outbox:v1:<userId>"]`, oldest first. A tap is sent as before; with no answer (status 0, any 5xx or Cloudflare 52x, 401/408/429, or nothing within 8 s) it is kept and sent again by itself. While taps wait, new taps join the queue without trying, so the order holds. A later mark for the same child and lesson replaces a waiting one.
- **Sending twice never gives twice**: every point and skill row carries an id made on the device, and the classroom path inserts "ignoring a row whose id is already stored" (PostgREST upsert, `on_conflict=id`, `resolution=ignore-duplicates`). Attendance sets a status, so sending it again sets the same status.
- `src/lib/classroomOutboxLive.ts`: the browser binding (Supabase calls with time limits, one sender per person across tabs with Web Locks). After the server gave no answer, every wait in the app's classroom reads is cut to 4 s for 45 s, so a reload during a freeze opens the class in about 20 s.
- `src/components/classroom-tools/ClassroomOutbox.tsx` (mounted in `App.tsx` after sign-in): the note at the bottom left ("3 taps saved on this device", Send now), retries every 15 s after the last try ended, on reconnect and when the tab is shown. A refusal from the server is listed in the server's words until dismissed; it is never sent again.

## Checked

Bun tests (queue, order, refusals, no doubles when an answer is lost). A real browser against a pretend server that answers, freezes (nothing, then 522 after 20 s, over HTTP/2 like Cloudflare), refuses, or saves and loses the answer: 28 checks, including a reload of the class page during the freeze and the popover's Quick +5 and Late kept and sent by themselves after.

Not yet seen in a real lesson with the real server frozen.
