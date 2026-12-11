# Calendar sync: lessons in Google Calendar, Apple Calendar and Outlook (owner, 11 Dec 2026)

Read this before changing `supabase/migrations/20261212030000_calendar_feeds.sql` (add a new migration, never edit it), `supabase/functions/calendar-feed`, `functions/cal/[token].js`, `src/lib/calendarFeed/`, `src/components/schedule/CalendarSync.tsx`, `src/components/schedule/CalendarAddButtons.tsx` or `src/pages/CalendarLink.tsx`.

## What the owner asked for and agreed
- "Can you sync the school calendar with google or other types o calendar like apple calendar?" and "yes" to subscription links: a link a calendar app reads by itself, so a moved or cancelled lesson changes in the person's own calendar. This is piece 2 of the class calendar (`lesson-pack.md`, "Still to build").
- One link per person (their own children's lessons and homework dates, or the lessons they teach) and one per class (for the class's Zalo group). Links are secret and can be stopped. A child's name goes no further than that child's own family.

## Rules
- **The link is the key.** A calendar app sends no sign-in, so the 32 random hex characters are the only secret. They are made in SQL (`_calendar_feed_token`), never in the browser. Never log a token, never put one in an error text, never send one to another site except as the address the person's own calendar app is told to read.
- **A link shows what its owner may see TODAY.** `calendar_feed_read` works the lessons out at every read from the same helpers the app uses (`is_family_student`, `student_enrolled_on`, `pause_windows`, the teacher of the lesson, `class_teaching_assistants`, `session_participants`, `has_role` admin). Do not store a list of lessons with a link. A teacher taken off a class, a child who left, lose the lessons at the next read.
- **A class's link never names a child.** It carries the class's lessons and the homework set for the whole class (`student_ids IS NULL`). It is the link a teacher posts in a Zalo group, so anything in it is as good as public to that group. `calendar-feeds.test.mjs` fails if a name or a `kids` key appears.
- **A person's link names their own children only when the family has more than one here**, so a parent can tell whose lesson it is. A teacher's or admin's own link names no child and carries no homework dates (two a week per class would bury the lessons).
- **Whose lesson it is**: the lesson's own teacher (`sessions.teacher_id`, else the class's default teacher). A lesson another teacher covers is in the covering teacher's calendar, not in the usual teacher's.
- **Window**: 30 days back to 180 days ahead, open classes only, at most 800 entries.
- **Stopping**: "Make a new link" replaces the token (the old address answers 404 at once); "Stop the link" deletes the row. Both are asked twice inside the card, never in a box over the screen.
- **Two addresses per link.** `/cal/<token>` is the PAGE a person opens (buttons and steps); `/cal/<token>.ics` is the FILE a calendar app reads. Post the page in Zalo, never the file: a tap on the file copies today's lessons once and never updates them.
- **The file** (`src/lib/calendarFeed/ics.ts`, byte-for-byte the same as `supabase/functions/_lib/calendar-ics.ts`, no imports): times in UTC (Hanoi is UTC+7 all year); each entry's UID is the lesson's or homework's own id, so a moved lesson moves instead of doubling; lines end CRLF and fold at 75 BYTES; text is escaped. A cancelled lesson stays, titled "Cancelled" / "Nghỉ học" and marked free time; it is NOT sent as `STATUS:CANCELLED`, because some apps then drop the entry without a word. No alarms: calendar apps strip a subscription's alarms, so a reminder must not be promised here (the 19:30 reminder is its own piece).
- **Failure never empties a calendar.** An unknown or stopped link is 404. Any other failure is 503 with `Retry-After`, so the calendar app keeps what it has and tries again.
- **The page's own look is not a read.** `/cal/<token>.ics?peek=1` (the page checking the link still works and reading the calendar's name) does not move `last_read_at`; the card's "A calendar app read it 2 hours ago" must mean a calendar app.
- **The page shows the calendar's name and nothing else from it.** No lesson and no child is drawn on `/cal/<token>`.
- **How often it updates is the calendar app's decision**, not ours (`REFRESH-INTERVAL` is a hint). Say "a few hours, with Google Calendar sometimes up to a day"; never promise "at once".
- Words for parents are Vietnamese first with the English beneath (`ParentBi`). The Vietnamese is a draft until a Vietnamese reader has checked it.

## How it flows
1. A signed-in person presses "Make my calendar link" (`CalendarSync` on Schedule and on the family's My classes) -> `calendar_feed_get(NULL, 'make', lang)`. A teacher or admin picks a class -> `calendar_feed_get(class, 'make')`, then "Copy the message for Zalo" (`classMessage`).
2. The person taps a button (`CalendarAddButtons`): Apple gets `webcal://.../cal/<token>.ics`, Google its "add by address" page, Outlook its "subscribe from web" page. Inside Zalo's browser the page first offers to open itself in the phone's real browser (`browserHandover`).
3. The calendar app reads `/cal/<token>.ics` every few hours -> `functions/cal/[token].js` hands the token to the edge function `calendar-feed` (`verify_jwt = false`) -> `calendar_feed_read(token)` -> `buildCalendar`.

## Not proven on real phones yet (11 Dec 2026)
- The Google Calendar button on an Android phone (Google's own help says a calendar is added by address "on a computer"; the written steps say so).
- The Outlook button; the Vietnamese labels of each app's own buttons ("Đăng ký", "Thêm", "Từ URL", "Nhập").
- Whether Zalo's browser lets the hand-over button through (the same question as on the report page).

## Tests
- `scripts/pgtest/calendar-feeds.test.mjs` (suite "calendar feeds"): who may make, see, replace and stop a link; what each kind of link shows and to whom; the window; no child named in a class's link.
- `scripts/pgtest/calendar-link.test.mjs` (suite "calendar link"): the site's `/cal/<token>` function.
- `scripts/calendarFeed.test.ts`: the file, the two copies of `ics.ts`, the addresses and words, where the card is drawn.

## Still to build
- Closed days (piece 3): there is no table of closed days yet, so the calendars cannot show them; add them to `calendar_feed_read` when it exists.
- The 19:30 reminder and the cancelled or moved lesson alerts to parents (phone alert, Zalo): nothing is sent to parents for real without the owner's OK.
- A button for the calendar on the parents' report page (`/r/<token>`), for families with no account.
