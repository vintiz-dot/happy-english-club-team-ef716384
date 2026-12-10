# Voice roll call: children's voiceprints from the first lesson (owner, 30 Nov 2026)

Goal: every child in a monitored class (Venus, Jupiter, SKY 1, Sun Class, Mars, Sanrio Grade 6) has a voiceprint good
enough that the lesson monitor can name them from the first lesson instead of starting cold.

## Where we started (live, 30 Nov 2026)

- 39 children have voiceprint consent; 10 have any voice on file, all of it from the OLD engine's taps on the room
  mic (S500), a different channel from the Lark transmitters the new engine listens through.
- The two Lark lessons so far: 60 ordinary board taps made 1 voice group and 41 refusals ("too little speech", mostly
  0 s: a tap on a child who said one sentence); Sun Class's 10 voice cards (54-80 s each) were all refused
  "mic unclear". Most likely the children read next to the teacher, so the lapel took their voice for the teacher's
  and no Lark mic carried it; the frame-by-frame mic fix (enrol.turn_mic_detail) now says which.
- Short in-lesson clips cannot start a print: in Sun Class's own vectors two clips a second apart on one mic scored a
  median 0.33 (ECAPA), the closest pair in the lesson 0.60 (the grouping bar).

## What the research says, and what we decided

| Question | Evidence | Decision |
| --- | --- | --- |
| How much speech? | Azure's text-independent enrolment needed 20 s of effective speech (up to 300 s); a 30-s audio clip often holds only ~15 s of speech ([Microsoft](https://learn.microsoft.com/en-us/azure/cognitive-services/speaker-recognition/home), [limits](https://docs.microsoft.com/en-us/legal/cognitive-services/speech-service/speaker-recognition/characteristics-and-limitations-speaker-recognition)). Deep-speaker EER 13.5 % with 3 s of enrolment, 7.7 % with 30 s ([arXiv 1705.03670](https://arxiv.org/pdf/1705.03670)). Our own B2 test: one 2-s line named 1 time in 6, 8 s of one voice 8 in 10. | A child is compared from 20 s (unchanged, `voice.SETTINGS["enrol_min_s"]`); a print is "ready" at 45 s confirmed from 2 or more lessons. One roll call aims at about 45 s of clean speech (75-90 s on the clock). |
| Children's voices | Adult-trained embedders lose 40-45 % (relative EER) on children ([ChildAugment, arXiv 2402.15214](https://arxiv.org/pdf/2402.15214)); worse in classroom babble ([arXiv 2505.20222](https://arxiv.org/pdf/2505.20222)). Within-child variability falls with age and reaches adult range only around 12-15 ([Lee, Potamianos & Narayanan 1999](https://pubmed.ncbi.nlm.nih.gov/10089598/)). | More speech per child than an adult would need, from more than one day (session variability), and the naming bar stays where it is (precision first). |
| Read vs talk, effort | Enrolled on conversation, tested on read speech 3.0 % EER, on pet-directed (high-effort, high-pitch) 22 % ([LDC / Interspeech](https://Catalog.ldc.upenn.edu/docs/LDC2017S18/InterSpeech2008.pdf)); shouted vs normal degrades badly ([arXiv 2008.02487](https://arxiv.org/pdf/2008.02487)). | Two parts per roll call, kept as SEPARATE samples: "read" (the child reads their card) and "talk" (the child talks about the pictures / answers the card's questions). The engine scores a child by its best 3 samples (`attribute.SETTINGS["top_k"]`), so each condition stands on its own. No shouting: excited shouting stays "unsure", by design. |
| Channel | Close-talk (phone) enrolment with far-field test is the main problem in far-field SV ([FFSVC 2020](https://arxiv.org/pdf/2005.08046)); HI-MIA: far-field enrolment 3.92 % EER vs clean close-talk 5.36 % on the same far-field test ([arXiv 1912.01231](https://arxiv.org/pdf/1912.01231)). | Enrol IN CLASS on the SAME Lark transmitter and room the engine hears. A home or tablet recording would add a channel mismatch (about +35 % EER) on top of the child penalty, and would put a child's voice through the app's storage; not built. |
| Children grow | Children's voices change measurably grade to grade ([arXiv 2502.10511](https://arxiv.org/pdf/2502.10511); [longitudinal, 4-14 y](https://par.nsf.gov/biblio/10216343)); voice change starts around 11-13. | Each confirmed answer adds samples (the newest 120 are kept); a print whose newest sample is older than 120 days reads "renew: do a roll call this term". |

## The activity: "Voice roll call" (about 5 minutes a lesson)

Teacher, during a recorded lesson with the Lark mics on: Classroom > Voice roll call (or the link on the recorder).

1. The screen lists the children present today WITH voiceprint consent, neediest first (no print, then weakest,
   then due for renewal). 3-4 children a lesson; the whole class in two lessons; again a week later for "ready".
2. The child sits at their own numbered Lark mic. The teacher picks the child (and the mic, which also sets the
   mic board), then **steps two big steps back and stays quiet**: a child next to the teacher reaches every mic the
   way the teacher's voice does, and the lapel takes it for the teacher ("no Lark mic heard").
3. **Read** (about 30 s): the child reads their card aloud. Grade 1-3: short sentences with a picture beside each.
   Grade 4-7: a short paragraph. The screen can be turned to face the child, or shown on the class screen.
4. **Talk** (about 45 s): the child talks about the picture card, reading the questions themselves (the teacher
   does not ask: their voice would cut the turn up). Sentence starters for the younger ones.
5. Done. Next child. Every part is one tap on the screen; the screen writes the same `lesson_speaker_marks` rows as
   "Who's speaking", with `roll_call_part` = 'read' / 'talk', then a stop.

## What the engine does (scripts/lesson-monitor/rollcall.py)

- A roll-call part runs from its mark to the next mark (at most 150 s); teacher speech does NOT end it (a normal tap
  ends at 2 s of teacher speech), its teacher frames are simply left out.
- Which mic carries it, frame by frame (enrol.turn_mic_detail); only frames that mic leads, teacher silent, cut into
  3-s windows, embedded by every model. Refused with a reason and numbers: `no_mic_heard`, `mic_unclear`,
  `too_little_speech` (under 20 s clean for the child in this lesson), `not_one_voice`.
- One voice group per child, suggested as that child, holding one sample PER PART (read, talk). When the child's voice
  is clearly closer to another enrolled child's print, the group says so (`sounds_like`) and the review page warns.
- Since 10 Dec 2026 (owner: "Yes, when the roll call is clean") a clean roll call teaches the child's voice at once:
  one voice (0.65), 20 s of clean speech, one mic that the board does not contradict, not like another child's voice
  or another child's roll call in the same lesson (`autoteach.decide_roll_call`). Each part becomes its own dated
  sample with `src: "roll"`. The teacher's undo ("Not <child>" on the report) takes them back out and pauses the
  child until two confirmations. Any doubt waits for the teacher with its reason, and then nothing is learned until
  the teacher confirms the group ("this is <child>"; `nightly.learn_from_answers`). A tap alone, without the audio
  passing those checks, never teaches.
- Every roll-call part's outcome goes into the report (`mics.enrol.roll_call`, ids and numbers only).

## Where it shows

- Lesson report page: "Voice roll call" lists each child's parts: ready to confirm (seconds, mic) or why not, with
  what to do next time.
- Voice roll call page: each child's print (none / some / usable / ready / renew) and their latest roll-call results,
  for the class's teachers and admins (`lesson_monitor_voice_print_status`). Families never see any of it.

## Daily reading and auto-teach (owner, 1 Dec 2026)

Every lesson each child reads a short script (20-30 s) at their own Lark mic; it keeps training that child's print.
The full roll call above (read + talk) stays for a child with no print or a weak one.

**What the engine does with a reading** (`rollcall.py`, `autoteach.py`, migration `20261201170000`):
- The mark has `roll_call_part` = 'script' and `script_id` (e.g. `junior-07`). The part runs to the next mark, at most
  90 s. It needs 8 s of clean speech (a 25 s reading holds about 15 s; a picture-band script needs 5 s, because its
  5-6 lines read fluently hold 5.5-9 s, and under 8 s it never teaches by itself), checked like a roll-call part (mic,
  one voice). Because young children read short lines or word by word, a reading's speech counts from stretches of
  0.8 s (not 1.5 s), and pauses of up to 0.6 s on the child's mic are bridged when no other mic leads in them (with
  sound of its own) and the teacher is silent. A bridged pause is not counted; a gap of under about 0.15 s of silence
  is, as in every part. The voice vector comes from 3 s windows of the reading's speech joined in order. Read /
  talk parts keep the 1.5 s rule while it finds the child's 20 s; when it does not (a young child reading and
  answering word by word: 24 of 67 parts in the lessons of 3-9 Dec 2026), both parts are counted this way too, with
  the same 20 s floor and the split check below on each part (`rollcall.bridge_parts`, the row says `rule: bridged`).
  A bridge joins whatever one mic hears, so a mic-mate's words would sit in every window: a reading is also cut in two
  three ways (first / second half, alternate pieces, two groups by voice), each side embedded whole, and refused as
  `not_one_voice` when the two sides of any cut fall under the one-voice bar (0.55). The weakest cut is the reading's
  one-voice figure, which auto-teach needs at 0.65; the report row carries it (`split`, `split_cos`).
- Each reading is its OWN voice group (kind `reading`), suggested as the tapped child, one sample once taught. The
  report row carries `part: "script"` and the `script_id`.
- A reading is scored ONLY against the child's teacher-confirmed samples heard on a Lark mic (never against samples the
  engine taught itself, nor old room-mic taps), and against every consenting child's print in the school, however
  small (one confirmed reading counts: that is the roll-out, and siblings). With no other print anywhere it waits.
- A child's first 2 readings wait for the teacher. After that the database trusts the child
  (`lesson_monitor_voice_reading_trust`), and a reading teaches by itself when nothing is doubtful: one clear voice
  (0.65), 8 s clean, at the
  child's own mic, not like another child, the child has 20 s of confirmed Lark samples, and either the live
  calibration says P(own) >= 0.99 with every other child <= 0.01, or (no live calibration) the raw rule: own score at
  least the model's threshold + 0.10, 0.15 ahead of any other child, and the next speaker model agrees.
- The engine asks `lesson_monitor_auto_name_voice_groups`; only the groups the DATABASE names become samples (source
  `auto`). A teacher who changes or clears such an answer takes the samples out again (`lesson_monitor_voice_untrains`)
  and pauses that child's auto-teach until 2 new confirmations.
- Automatic samples are never more than half of a print; over the 120-sample cap they go first.
- About 15 % of readings that would teach themselves go to the teacher anyway (a spot check): the teacher's answers
  measure auto-teach. The database stores a spot check with NO wait reason (the engine sends `check`, the save turns it
  into NULL), so which readings were checks is known only in the VM's sealed pending file. On a check, any answer other
  than "this is <the suggested child>" counts as wrong, "Not <child>" (sent as answer `unknown`) included. With 50 or
  more checked and corrected readings, more than 2 % wrong switches auto-teach off (`auto_off`).
- The VM marks a group learned only when its answer still stands as it was read: an answer the teacher changes while
  the VM is adding the samples is not marked, its samples come back out, and the next look learns the new answer.

**Why a reading waits** (the group's `wait_reason`; the app words each one):

| code | from | meaning |
|---|---|---|
| `not_one_voice` | engine | the reading is not clearly one voice |
| `short` | engine | under 8 s of clean speech |
| `not_seat_mic` | engine | the mic board seats the child at another mic |
| `sounds_like` | engine | it sounds more like another child |
| `no_print` | engine | under 20 s of teacher-confirmed Lark samples yet |
| `weak_match` | engine | not close enough to the child's own confirmed samples |
| `close_to_other` | engine | too close to another child's print |
| `no_others` | engine | no other child in the school has a voiceprint yet, so nothing shows it is not someone else |
| `models_disagree` | engine | the second speaker model does not agree |
| `auto_share` | engine | the print would become more than half automatic |
| `auto_off` | engine | auto-teach is switched off (too many wrong) |
| (none) | engine | a spot check: the engine sends `check`, the database stores no reason (see above) |
| `first_readings` | database | fewer than 2 readings confirmed by the teacher |
| `paused` | database | a teacher corrected an automatic reading; 2 new confirmations needed |
| `no_consent` | database | no voiceprint consent |
| `not_reading`, `answered`, `not_suggested` | database | not a reading, already answered, or a different child |

**Learning between lessons.** The VM reads the teacher's answers, consent withdrawals and taken-back answers on every
poll that finds a lesson and at least every 15 minutes, not only when its service starts. A consent withdrawal deletes
the child's prints AND takes the child's identified voice vectors and scores out of the sealed lesson files (pending
groups and segments, kept 30 days).

**Measuring it** (Admin > Voices, health part): EER, minDCF (5 % and 1 %) and Cllr per speaker model, raw, AS-norm
and calibrated, by clip length, on blind answers once there are 30 blind groups. Only teacher answers to ordinary voice
groups count: enrolment, roll-call and reading groups and automatic answers never feed the figures or the calibration.
AS-norm runs in shadow (its cohort is the consenting children of other classes; off below 12 children or 150 samples).
`voice_admin.py calibrate` fits the length-aware calibration (once a day on the VM); it goes live by itself only when
its held-out check on blind answers keeps wrong at or under 2 % of named seconds and names at least as much as today's
rule. The check is leave-one-lesson-out: each lesson's blind segments are judged by a fit on ALL the other lessons'
answers (the same data as the fit that goes live), with the same seat feature (the children seated at the segment's top
mic), scores, length and mic lead the live decision uses. Only the current version and the one before it are kept, and
a fit with no new answers writes nothing.
