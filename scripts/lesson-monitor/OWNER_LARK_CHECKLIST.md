# Four Lark mics in class: the owner's checklist (28 Nov 2026)

The teacher wears the GCK lapel (the recorder's `teacher` track), the S500 stays where it is (`room`), and the four
Hollyland LARK MAX 2 transmitters sit among the children, about 3 children per mic. After class the server lines the
four files up with the room, works out who spoke when, and the report shows talk time again.

## Once

1. **Number stickers 1, 2, 3, 4** on the four transmitters (big, on the front). The number is the mic's name
   everywhere: on the mic board, in the import page, in the report.
2. In the **Hollyland app**, for EACH transmitter:
   - Internal recording: **ON**, format **32-bit float**.
   - Noise cancelling: **OFF** (it removes quiet children).
   - Low-cut: **OFF**.
   - Timecode: **ON** (if your app version offers it).
   - Set the transmitters' clock from the phone if the app offers it (a correct clock helps the first guess).
3. Paste the migration `supabase/migrations/20261128180000_lesson_monitor_report_mics_part.sql` in the Supabase SQL
   editor, **after** `20261127110000_lesson_monitor_report_voice_part.sql` (and after the Lark import and mic board
   migrations, `20261128090000_lesson_mic_seats.sql` and `20261128120000_recorder_lark_tracks.sql`). Until it is pasted the reports
   still save, but without talk time.
   Then `supabase/migrations/20261128190000_voice_stats_health.sql` (after `20261126090000_voice_admin_overview.sql`):
   it lets Admin > Voices show the mics' health (which mics lined up, how well, how long a lesson took).

## Every lesson

1. Clip the GCK lapel on the teacher, chest height.
2. Put the four transmitters among the children, each in the middle of its 3 children, about 30-50 cm from them,
   not touching the table edge (knocks are loud).
3. Fill in the **mic board** in the app: which child sits at mic 1, 2, 3, 4. If a child moves, move them on the board
   (it is a hint; the server also notices when a child's voice keeps coming from another mic and suggests a fix).
4. Start the in-app recorder as usual, then **start recording on all 4 transmitters**.
5. **Clap 3 times, sharply, in the middle of the room** (about one clap a half second: clap - clap - clap).
6. Teach.
7. At the end, **the same 3 claps** in the middle of the room, BEFORE stopping anything.
8. Stop the 4 transmitters, then the in-app recorder.
9. **Import after class**: on the Lark import page, upload each transmitter's files under its sticker number. The
   server waits for the import (up to 6 hours after the lesson when the mic board was filled in) before it starts.

The claps let the server line the files up to the millisecond and check the transmitters' clocks did not slip.
If they are forgotten it still tries (from the teacher's voice, heard on every mic), and says in the report's
settings if a mic could not be lined up; that mic is then left out.

## Voices: how the server learns each child

After each lesson the review page shows voice groups **per mic**, with the children the mic board put at that mic
as the first answers ("On the mic board at mic 2: Bee, Max, Kim"). One answer names many seconds of clean speech:
that is how the server starts to know the children. Answer them when you can; "Several voices" and "Me" are fine.

## Voice roll call (about 75 seconds a child, 4 children a lesson; replaces "My voice card", 30 Nov 2026)

So the server knows each child's voice from the first lesson. Schedule & attendance > Voice roll call (or the link
on the recorder), during the recorded lesson with every Lark transmitter on:

1. The child sits at their OWN Lark mic, a hand's width from it. Pick the mic on the screen, press Start.
2. Turn the screen to the child and **step two big steps back; stay quiet** (a child next to you is taken for you:
   "No Lark mic heard"). The class stays quiet too.
3. The child reads the card aloud (about 30 s), you press "Next: talk", the child talks about the pictures and reads
   the questions themselves (about 45 s), you press Done.

Do every child once over two lessons, and once more on another day: then their print is "Ready". After class, add
the Lark mics as usual; on the lesson report each child's roll call says "Ready to confirm" or why it could not be
used and what to do next time. **Nothing is learned until you confirm the child's voice** under Name the voices.
Why and the numbers: `docs/VOICE_ROLL_CALL.md`.

## Checking it

- `python scripts/lesson-monitor/replay.py <recording id>` (on the server, as the job account) runs the speaker
  engine again on a lesson whose audio is still there, uploads nothing, and prints for each child: named and right,
  named and wrong, unsure, and seconds, against the teacher's taps. The target is under 5 % wrong among named.
- `python scripts/lesson-monitor/voice_admin.py accuracy --engine lark` scores the new engine against every answer
  teachers have given on its voice groups.
