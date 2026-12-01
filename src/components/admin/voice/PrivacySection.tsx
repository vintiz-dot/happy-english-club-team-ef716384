/**
 * Region 6 of Admin > Voices: what this page reads (Aurelia VOICE, 29 Nov 2026). Static, and built only from
 * what the code shows: lesson_monitor_voice_overview() (20261126090000, admin only) and the publish checks in
 * 20261126090000 / 20261128190000. It deliberately says NOTHING about where audio is processed or how long it is
 * kept: that wording is the owner's and is under review (docs/project-aurelia/status/VOICE.md).
 */
import { Section } from "@/components/aurelia";
import { ANCHOR_CLASS, Definition, anchorOf } from "./voiceKit";

/** It holds no figures, so it carries no facts line; the section links call it "No figures" (C1 LI; worded so since C4). */
export function PrivacySection() {
  return (
    <Section
      id={anchorOf("privacy")}
      tabIndex={-1}
      className={ANCHOR_CLASS}
      title="What this page reads"
      description="This page is open to administrators only, and the database answers its one read for administrators only."
    >
      <dl className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <Definition term="From the school's database">
          The voiceprint consent list (each child's name, consent state and when it was recorded), and counts of voice groups and of
          teachers' answers, in all, by class and by week.
        </Definition>
        <Definition term="From the lesson monitor's published figures">
          Each consented child's seconds of voice on file and number of samples; each model's counts, rates and thresholds; the settings;
          and the four-mic engine's health figures.
        </Definition>
        <Definition term="Never shown here">
          Voiceprints, voice embeddings, audio, transcripts, any model's guess for a particular group, and which groups were blind. None of
          these is part of this page's data.
        </Definition>
        <Definition term="What the database accepts">
          Published figures may hold accuracy, enrolment, settings and health only. The database refuses anything else, an enrolment entry
          with more than a child's id, seconds and samples, and a health part that names a child.
        </Definition>
      </dl>
    </Section>
  );
}
