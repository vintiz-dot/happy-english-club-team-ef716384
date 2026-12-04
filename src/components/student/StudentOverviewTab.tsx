import { Button } from "@/components/ui/button";
import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StudentEditDrawer } from "@/components/admin/StudentEditDrawer";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { PointsBreakdownChart } from "./PointsBreakdownChart";
import { describePattern, parseWeeklySlots } from "@/lib/classSchedule";
import { slotParts } from "@/lib/classSlotsLine";
import {
  EmptyState,
  ErrorState,
  Money,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  Split,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { Fact, FactList, shortDate } from "@/components/admin/profile/profileKit";
import { keepTitleWithName } from "@/lib/personTitle";
import { currentClassesOf, hanoiToday, upcomingClassesOf } from "@/components/admin/profile/profileDecisions";

/** The enrolment's own rate per lesson, or null when it has none (the class fee applies). A value, never priced. */
function ownRateOf(enrollment: any): number | null {
  const raw = enrollment?.rate_override_vnd;
  if (raw === null || raw === undefined || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/**
 * What one lesson costs this child in this class, as the enrolment and the class hold it (C4, R7-ADMIN Major P2).
 * The owner's rule (AGENTS.md, "Tuition pricing"): the enrolment's own rate IS the price, higher or lower than the
 * class fee, and 0 is a free place. So: the own rate, said to be this child's, with the class fee beside it; "Free
 * place" for 0; the class fee only when the enrolment has no rate of its own. Read only: nothing is priced here,
 * and no discount is applied (the discount is its own fact).
 *
 * C5 (R8-ADMIN Minor P4): the Fact's label is "Session rate" in every case and "class fee" sits in the value's quiet
 * note, as the Ended table says it ("Session rate (class / fee)" broke in a narrow column).
 * C5 (R8-ADMIN Minor P3): `classes.session_rate_vnd` is the class's fee NOW (supabase/functions/_lib/class-fee.ts),
 * while a lesson is priced at the fee in force on its date. An enrolment that has ended says so ("class fee now"):
 * the fee charged then may have been another. The profile holds no fee history to show instead; the class page's fee
 * history (ClassFeeHistory) has it.
 */
function SessionRate({
  enrollment,
  classFee,
  stacked = false,
  ended = false,
}: {
  enrollment: any;
  classFee: number | string | null | undefined;
  /** In a table cell or a phone row: the amount, then what it is on a quiet line under it. */
  stacked?: boolean;
  /** The enrolment has ended: the class fee shown is today's, which the words say. */
  ended?: boolean;
}) {
  const own = ownRateOf(enrollment);
  const feeWord = ended ? "class fee now" : "class fee";
  const note = (words: ReactNode) =>
    stacked ? (
      <span className="block text-hec-caption text-hec-ink-soft">{words}</span>
    ) : (
      <>
        {" "}
        <span className="text-hec-ink-soft">({words})</span>
      </>
    );
  if (own === null) {
    return (
      <>
        <Money amount={classFee} />
        {note(feeWord)}
      </>
    );
  }
  const fee = (
    <span className="whitespace-nowrap">
      {feeWord} <Money amount={classFee} />
    </span>
  );
  const ownNote = note(<>this child's own rate; {fee}</>);
  if (own === 0) {
    return (
      <span className="text-pretty">
        Free place
        {ownNote}
      </span>
    );
  }
  return (
    <span className="text-pretty">
      <Money amount={own} />
      {ownNote}
    </span>
  );
}

export function StudentOverviewTab({
  student,
  onEdit,
}: {
  student: any;
  /**
   * Opens the page's one edit drawer (Aurelia C1: the profile header's "Edit details"
   * and this tab's "Change family" open the same drawer). Without it the tab keeps
   * a drawer of its own, as before.
   */
  onEdit?: () => void;
}) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const openEdit = onEdit ?? (() => setIsEditOpen(true));

  // Fetch family and siblings
  const familyQuery = useQuery({
    queryKey: ["student-family", student.id],
    queryFn: async () => {
      if (!student.family_id) return null;

      const { data, error } = await supabase
        .from("families")
        .select(`
          id,
          name,
          students(id, full_name)
        `)
        .eq("id", student.family_id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!student.family_id,
  });
  const familyData = familyQuery.data;

  // Fetch student's enrolled classes with metadata
  const classesQuery = useQuery({
    queryKey: ["student-enrolled-classes", student.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("class_id, classes(id, name, curriculum, age_range, description, default_teacher_id, visibility_settings, schedule_template, default_session_length_minutes)")
        .eq("student_id", student.id)
        .is("end_date", null);

      if (error) throw error;

      const classes = data?.map(e => e.classes).filter(Boolean) || [];

      // Fetch teacher names for classes with default_teacher_id
      const teacherIds = [...new Set(classes.filter((c: any) => c.default_teacher_id).map((c: any) => c.default_teacher_id))];
      let teacherMap: Record<string, { name: string; bio: string | null }> = {};
      if (teacherIds.length > 0) {
        const { data: teachers } = await supabase
          .from("teachers")
          .select("id, full_name, bio")
          .in("id", teacherIds);
        teacherMap = Object.fromEntries((teachers || []).map(t => [t.id, { name: t.full_name, bio: t.bio }]));
      }

      return classes.map((c: any) => {
        const vis = c.visibility_settings || { curriculum: true, age_range: true, description: true, teacher_info: true };
        const teacher = c.default_teacher_id ? teacherMap[c.default_teacher_id] : null;
        return {
          ...c,
          teacherName: vis.teacher_info ? (teacher?.name || null) : null,
          teacherBio: vis.teacher_info ? (teacher?.bio || null) : null,
          showCurriculum: vis.curriculum,
          showAgeRange: vis.age_range,
          showDescription: vis.description,
        };
      });
    },
  });
  const enrolledClasses = classesQuery.data;

  const enrollments: any[] = student.enrollments || [];
  /** A joined class can come back as an object or a one-item array. */
  const classOf = (enrollment: any): any =>
    Array.isArray(enrollment?.class) ? enrollment.class[0] ?? null : enrollment?.class ?? null;
  // "In class now" uses the profile header's rule and the header's rows (Aurelia C3, R6 Major N1): an
  // enrolment that has started and has no end, or ends today or later, on the Hanoi day
  // (`currentClassesOf`). It used to list only enrolments with no end date, so a child leaving on
  // 5 Dec read "Every enrolment has an end date" under a header saying "In 1 class now".
  // Round 3 (ruling M4) still holds: each enrolment is said once. One running now is told inside its
  // class ("Enrolled since", "Leaves on", rate, discount); one that starts later under "Starting later";
  // the rest (ended before today) under "Ended".
  const todayIso = hanoiToday();
  const dayOfRow = (value: unknown): string | null => (value ? String(value).slice(0, 10) : null);
  const isRunningNow = (e: any): boolean => {
    const start = dayOfRow(e.start_date);
    const end = dayOfRow(e.end_date);
    return (start === null || start <= todayIso) && (end === null || end >= todayIso);
  };
  const isStartingLater = (e: any): boolean => {
    const start = dayOfRow(e.start_date);
    const end = dayOfRow(e.end_date);
    return start !== null && start > todayIso && (end === null || end >= start);
  };
  const nowClasses = currentClassesOf(enrollments, todayIso);
  const laterClasses = upcomingClassesOf(enrollments, todayIso);
  const nowRowsFor = (classId: string) => enrollments.filter((e: any) => isRunningNow(e) && classOf(e)?.id === classId);
  const laterRowsFor = (classId: string) =>
    enrollments.filter((e: any) => isStartingLater(e) && classOf(e)?.id === classId);
  // Everything not told inside a class above or below: ended before today (or a row whose class
  // could not be read, so it is never dropped).
  const otherEnrollments = enrollments.filter(
    (e: any) => !((isRunningNow(e) || isStartingLater(e)) && classOf(e)?.id),
  );
  /** Ended before today: its class fee is shown as today's, and said to be (C5, R8-ADMIN Minor P3). */
  const hasEnded = (e: any): boolean => {
    const end = dayOfRow(e.end_date);
    return end !== null && end < todayIso;
  };
  const allOthersEnded = otherEnrollments.every(hasEnded);
  const discountWords = (enrollment: any) =>
    enrollment.discount_type ? (
      <span className="tabular-nums">
        {enrollment.discount_type === "percent" ? (
          `${enrollment.discount_value}%`
        ) : (
          <Money amount={enrollment.discount_value} />
        )}{" "}
        off, {enrollment.discount_cadence}
      </span>
    ) : null;

  // The Overview does not repeat the header. The header says the child's name,
  // status, classes, family, sign-in and date of birth, carries the photo, and
  // holds the page's one filled action, "Edit details" (Aurelia C1: it was this
  // tab's Details button, so it now reaches every tab). The Overview says what
  // the header does not: each class's facts and terms, the child's contact
  // details, the family's siblings, points and each class's board, once. Both
  // columns start at the same line. Every read is as before, less the second
  // board per class (see "Points and rankings").
  // The class's own details (curriculum, ages, pattern, description, teacher's note) come from the
  // tab's class read, which covers enrolments with no end date. A class the child is in through a
  // dated enrolment is still shown, from the profile's rows (name, teacher, rate, dates), so the
  // section never waits for, or depends on, that second read.
  const detailsById = new Map<string, any>((enrolledClasses ?? []).map((c: any): [string, any] => [c.id, c]));
  const classBlock = (cls: { id: string; name: string }, rows: any[], when: "now" | "later") => {
    const details = detailsById.get(cls.id) ?? null;
    const firstRow = rows[0];
    const rowClass = classOf(firstRow);
    // C6 (R9-ADMIN Minor P5): "Pattern" showed only a length ("1h 30m"). The class's weekly lessons now, as the class
    // page's header writes them ("Mon 17:30–19:00, Wed 17:30–19:00"); a class with no weekly slots says its lesson
    // length, under that name. C7: the slots come as parts (slotParts), not a joined line taken apart again.
    const slots = details ? parseWeeklySlots(details.schedule_template) : [];
    const weeklyParts = slotParts(slots);
    const weekly = weeklyParts.length > 0 ? weeklyParts : null;
    const lessonLength =
      details && !weekly
        ? describePattern(slots) ??
          (details.default_session_length_minutes ? `${details.default_session_length_minutes} min` : null)
        : null;
    // The details read applies the class's visibility settings to the teacher; without it, the
    // teacher is the profile row's (as "Ended" shows it).
    const teacherName = details ? details.teacherName : rowClass?.default_teacher?.full_name || null;
    return (
      <div key={cls.id} className="space-y-3">
        <h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink [hyphens:none]">
          <Link to={`/admin/classes/${cls.id}`} className="underline-offset-4 hover:underline">
            {details?.name || cls.name}
          </Link>
        </h3>
        {details?.showDescription && details.description ? (
          <p className="max-w-prose text-hec-small text-hec-ink-soft">{details.description}</p>
        ) : null}
        {/* C5 (R8-ADMIN P2, P4): this child's terms first (the rate, the discount, the dates), then the class's own
            facts, so the session rate is on the profile's first screen; three columns from 1280 px, where four of
            about 127 px broke a teacher's name and the rate's label. */}
        <FactList className="sm:grid-cols-2 xl:grid-cols-3">
          {/* One rate per enrolment: each enrolment may carry its own (C4, R7-ADMIN Major P2). */}
          {rows.map((enrollment: any) => (
            <Fact
              key={`rate-${enrollment.id}`}
              // Two enrolments in one class (a re-enrolment) each say which one they are.
              label={`Session rate${rows.length > 1 ? `, from ${shortDate(enrollment.start_date)}` : ""}`}
              numeric
            >
              <SessionRate enrollment={enrollment} classFee={classOf(enrollment)?.session_rate_vnd ?? rowClass?.session_rate_vnd} />
            </Fact>
          ))}
          {rows.map((enrollment: any) =>
            discountWords(enrollment) ? (
              <Fact key={`discount-${enrollment.id}`} label="Discount">
                {discountWords(enrollment)}
              </Fact>
            ) : null,
          )}
          {rows.map((enrollment: any) => (
            <Fact key={`start-${enrollment.id}`} label={when === "now" ? "Enrolled since" : "Starts on"} numeric>
              {shortDate(enrollment.start_date)}
            </Fact>
          ))}
          {rows.map((enrollment: any) => {
            const end = dayOfRow(enrollment.end_date);
            return end ? (
              <Fact key={`end-${enrollment.id}`} label="Leaves on" numeric>
                {shortDate(end)}
                {end === todayIso ? " (today)" : ""}
              </Fact>
            ) : null;
          })}
          {teacherName ? <Fact label="Teacher">{teacherName}</Fact> : null}
          {details?.showCurriculum && details.curriculum ? <Fact label="Curriculum">{details.curriculum}</Fact> : null}
          {details?.showAgeRange && details.age_range ? <Fact label="Ages">{details.age_range}</Fact> : null}
          {/* A class running 2h on Wednesday and 90m on Saturday would otherwise
              advertise a single wrong number: the pattern is shown whole, each lesson with its day and times, each
              kept on one line ("Mon 17:30–19:00"), wrapping between them. */}
          {weekly ? (
            <Fact label="Weekly lessons" numeric>
              {weekly.map((slot, i) => (
                <Fragment key={`${slot}-${i}`}>
                  {i > 0 ? ", " : null}
                  <span className="whitespace-nowrap">{slot}</span>
                </Fragment>
              ))}
            </Fact>
          ) : lessonLength ? (
            <Fact label="Lesson length">{lessonLength}</Fact>
          ) : null}
        </FactList>
        {details?.teacherBio ? (
          <p className="max-w-prose border-l-2 border-hec-line pl-3 text-hec-small italic text-hec-ink-soft">
            {details.teacherBio}
          </p>
        ) : null}
      </div>
    );
  };
  // Shown under the classes when the details read failed: the classes stay, only their extra facts are missing.
  // Only when it would have given details for a class shown here (it reads enrolments with no end date).
  const detailsCoverShown = [
    ...nowClasses.map((cls) => nowRowsFor(cls.id)),
    ...laterClasses.map((cls) => laterRowsFor(cls.id)),
  ].some((rows) => rows.some((e: any) => !e.end_date));
  const detailsFailed = classesQuery.isError && detailsCoverShown ? (
    <ErrorState
      title="Each class's curriculum, ages and pattern could not be loaded"
      body="The classes above are from the child's enrolments. Nothing was changed."
      onRetry={() => void classesQuery.refetch()}
      retrying={classesQuery.isFetching}
    />
  ) : null;
  // The details read covers only enrolments with no end date: its skeleton shows only while it is reading details
  // for a class shown here (a class reached only through a dated enrolment gets none, so nothing waits for it).
  const awaitingDetails = (rowsOf: (classId: string) => any[], list: Array<{ id: string }>) =>
    classesQuery.isLoading && list.some((cls) => rowsOf(cls.id).some((e: any) => !e.end_date));
  const detailsLoading = (rowsOf: (classId: string) => any[], list: Array<{ id: string }>) =>
    awaitingDetails(rowsOf, list) ? <SkeletonRows rows={1} label="Loading each class's details" /> : null;
  const laterList = (
    <div className="space-y-8">{laterClasses.map((cls) => classBlock(cls, laterRowsFor(cls.id), "later"))}</div>
  );
  const classesNow =
    nowClasses.length > 0 ? (
      <Section title="In class now" divided={false}>
        <div className="space-y-8">
          {nowClasses.map((cls) => classBlock(cls, nowRowsFor(cls.id), "now"))}
          {detailsLoading(nowRowsFor, nowClasses)}
          {detailsFailed}
        </div>
      </Section>
    ) : laterClasses.length > 0 ? (
      // Not in a class today, but enrolled in one that starts later: that is the section, not an empty state.
      <Section title="Starting later" divided={false}>
        <div className="space-y-8">
          {laterList}
          {detailsLoading(laterRowsFor, laterClasses)}
          {detailsFailed}
        </div>
      </Section>
    ) : (
      <Section title="In class now" divided={false}>
        <EmptyState kind="none" compact title="Not in a class now" body="Enrol the child on the Enrolments tab." />
      </Section>
    );
  // A class starting later, beside classes running now, gets its own section after them.
  const startingLater =
    nowClasses.length > 0 && laterClasses.length > 0 ? (
      <Section title="Starting later" size="md">
        {laterList}
      </Section>
    ) : null;

  // The classes of the points and the boards: the header's rule ("in class now": started, and no end
  // or an end today or later), from the profile's own enrolment rows. So a child leaving at the end of
  // the month keeps their board until then, and a class left long ago shows none.
  const boardClasses = nowClasses;
  const pointsAndRankings =
    boardClasses.length > 0 ? (
      <Section title="Points and rankings">
        <div className="space-y-10">
          {/* Every class's points together, when the child is in more than one. C8 (R11-ADMIN Major P8): the class
              names here are headed as "In class now" heads them (serif, the h2 size), above the block's own
              figures and its chart, whose title is the chart frame's. */}
          {boardClasses.length > 1 && (
            <div className="space-y-4">
              <h3 className="font-display text-hec-h2 font-medium text-hec-ink">All classes together</h3>
              <PointsBreakdownChart studentId={student.id} />
            </div>
          )}
          {boardClasses.map((cls) => (
            <div key={cls.id} className="space-y-4">
              <h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink [hyphens:none]">{cls.name}</h3>
              {/* Points breakdown for this specific class */}
              <PointsBreakdownChart studentId={student.id} classId={cls.id} />
              {/* The class board, once (Aurelia C1). The page used to show two boards per class: the
                  family's view of it here, which named this child "(you)" on an admin's page, and the
                  staff board again under "Class rankings", for ended enrolments too. This is the staff
                  board, read-only (no point controls), without "(you)" (review R1 minor 13). C9 (R12-ADMIN
                  Minor P10): its "Leaderboard" heading is an h4 here, inside the class's h3 (it was an h2). */}
              <ClassLeaderboardShared classId={cls.id} headingAs="h4" />
            </div>
          ))}
        </div>
      </Section>
    ) : null;

  return (
    <>
      <Split
        phoneOrder="main-first"
        asideLabel="About this child"
        main={
          <>
            {classesNow}
            {startingLater}
            {/* Enrolments not told inside a class above: ended before today, as the profile query loaded them. */}
            {otherEnrollments.length > 0 ? (
              <Section title={allOthersEnded ? "Ended" : "Other enrolments"} size="md">
                <>
                  <div className="hidden sm:block">
                    <Table caption={allOthersEnded ? "Enrolments of this student that have ended" : "Other enrolments of this student"}>
                      <Thead>
                        <tr>
                          <Th>Class</Th>
                          <Th>Teacher</Th>
                          <Th>Dates</Th>
                          <Th numeric>Session rate</Th>
                          <Th>Discount</Th>
                        </tr>
                      </Thead>
                      <Tbody>
                        {otherEnrollments.map((enrollment: any) => (
                          <Tr key={enrollment.id}>
                            {/* C11 (R14-ADMIN Minor P13): the class's name is given 8rem and balanced lines, as the
                                teacher's beside it ("Summer / Camp / 2026" stood one word per line while Discount held
                                "None" in its header's width; the session rate's column gives the room). */}
                            <Td className="min-w-[8rem] text-balance">{enrollment.class?.name}</Td>
                            {/* C10 (R13-ADMIN Minor P12): the teacher's title stays with the next word, and the lines
                                are balanced ("Thầy / Hoàng / Minh Tuấn" left the honorific alone on a line). */}
                            <Td className="text-balance">{keepTitleWithName(enrollment.class?.default_teacher?.full_name) || "Not set"}</Td>
                            {/* C8 (R11-ADMIN Minor P7): each date stays on one line, so the range breaks only before
                                "to" ("15 Jun / 2026 to 15 / Aug 2026" was read "2026 to 15"). */}
                            <Td className="tabular-nums">
                              <span className="whitespace-nowrap">{shortDate(enrollment.start_date)}</span>{" "}
                              <span className="whitespace-nowrap">
                                {enrollment.end_date ? `to ${shortDate(enrollment.end_date)}` : "to now"}
                              </span>
                            </Td>
                            {/* Wraps between its parts: the amount, then whose rate it is (C4, R7-ADMIN P2). C10
                                (R13-ADMIN Minor P12): held to 11rem, so its one-line note no longer claims the table's
                                width; the note wraps under the amount and the class and teacher columns get the room. */}
                            <TdNum className="whitespace-normal">
                              <span className="inline-block max-w-[11rem] align-top">
                                <SessionRate enrollment={enrollment} classFee={classOf(enrollment)?.session_rate_vnd} stacked ended={hasEnded(enrollment)} />
                              </span>
                            </TdNum>
                            <Td>
                              {enrollment.discount_type ? (
                                <span className="tabular-nums">
                                  {enrollment.discount_type === "percent" ? (
                                    `${enrollment.discount_value}%`
                                  ) : (
                                    <Money amount={enrollment.discount_value} />
                                  )}{" "}
                                  off, {enrollment.discount_cadence}
                                </span>
                              ) : (
                                <span className="text-hec-ink-faint">None</span>
                              )}
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden">
                    {otherEnrollments.map((enrollment: any) => (
                      <RowItem
                        key={enrollment.id}
                        title={enrollment.class?.name || "Class"}
                        description={`Teacher: ${enrollment.class?.default_teacher?.full_name || "Not set"}`}
                        fields={[
                          // C7 (R10-ADMIN Major P6): the dates are two fields, From and To, as the Enrolments tab
                          // writes them. One "15 Jun 2026 to 15 Aug 2026" field kept on one line was wider than its
                          // half of the phone row and was printed over the session rate. Session rate is not
                          // `numeric` either: its amount stays whole by itself (Money) and its note wraps under it,
                          // inside its own half.
                          { label: "From", value: shortDate(enrollment.start_date), numeric: true },
                          { label: "To", value: enrollment.end_date ? shortDate(enrollment.end_date) : "Now", numeric: true },
                          {
                            label: "Session rate",
                            value: (
                              <SessionRate enrollment={enrollment} classFee={classOf(enrollment)?.session_rate_vnd} stacked ended={hasEnded(enrollment)} />
                            ),
                          },
                          ...(enrollment.discount_type
                            ? [
                                {
                                  label: "Discount",
                                  value: (
                                    <span>
                                      {enrollment.discount_type === "percent" ? (
                                        `${enrollment.discount_value}%`
                                      ) : (
                                        <Money amount={enrollment.discount_value} />
                                      )}{" "}
                                      off, {enrollment.discount_cadence}
                                    </span>
                                  ),
                                },
                              ]
                            : []),
                        ]}
                      />
                    ))}
                  </RowList>
                </>
              </Section>
            ) : null}
            {pointsAndRankings}
          </>
        }
        aside={
          <>
            {/* Contact details the header does not carry (its "Edit details" changes them).
                The date of birth is a header fact now, so it is not said twice. */}
            <Section title="Details" divided={false}>
              <FactList className="lg:grid-cols-1">
                <Fact label="Email">{student.email}</Fact>
                <Fact label="Phone" numeric>{student.phone}</Fact>
                {student.notes ? <Fact label="Notes" className="sm:col-span-2">{student.notes}</Fact> : null}
              </FactList>
            </Section>
            {/* Family & siblings */}
            <Section
              title="Family"
              action={
                <Button variant="outline" size="sm" onClick={openEdit}>
                  {familyData ? "Change family" : "Add to family"}
                </Button>
              }
            >
              {familyQuery.isError ? (
                <ErrorState
                  title="The family could not be loaded"
                  body="Nothing was changed."
                  onRetry={() => void familyQuery.refetch()}
                  retrying={familyQuery.isFetching}
                />
              ) : (
                <FactList className="lg:grid-cols-1">
                  {/* The family's name is in the header; here, what the header does not say. */}
                  {!familyData ? <Fact label="Family">Not in a family yet</Fact> : null}
                  {familyData && (familyData.students?.length ?? 0) <= 1 ? (
                    <Fact label="Siblings">No other child in {familyData.name}</Fact>
                  ) : null}
                  {familyData?.students && familyData.students.length > 1 && (
                    <Fact label="Siblings">
                      <ul className="flex flex-wrap gap-x-4 gap-y-1">
                        {familyData.students
                          .filter((s: any) => s.id !== student.id)
                          .map((sibling: any) => (
                            <li key={sibling.id}>
                              <Link to={`/students/${sibling.id}`} className="underline-offset-4 hover:underline">
                                {sibling.full_name}
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </Fact>
                  )}
                </FactList>
              )}
            </Section>
          </>
        }
      />

      {/* Only when the page did not hand over its own drawer. */}
      {onEdit ? null : (
        <StudentEditDrawer
          student={student}
          open={isEditOpen}
          onOpenChange={setIsEditOpen}
        />
      )}
    </>
  );
}
