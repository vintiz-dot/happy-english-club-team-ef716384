import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StudentEditDrawer } from "@/components/admin/StudentEditDrawer";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { PointsBreakdownChart } from "./PointsBreakdownChart";
import { describePattern, parseWeeklySlots } from "@/lib/classSchedule";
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
import { currentClassesOf, hanoiToday } from "@/components/admin/profile/profileDecisions";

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
  // Round 3 (ruling M4): each enrolment is said once. An open enrolment (no end
  // date) is told inside its class below ("Enrolled since", rate, discount);
  // an enrolment with an end date is listed under "Ended or ending".
  const openEnrollmentsFor = (classId: string) =>
    enrollments.filter((e: any) => !e.end_date && classOf(e)?.id === classId);
  const datedEnrollments = enrollments.filter((e: any) => !!e.end_date);
  // An enrolment that ends today or later (the profile header's rule for "in class now"), on the Hanoi day.
  const todayIso = hanoiToday();
  const endingLater = datedEnrollments.some((e: any) => String(e.end_date).slice(0, 10) >= todayIso);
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
  const classesNow = (
      <Section title="In class now" divided={false}>
        {classesQuery.isLoading ? (
          <SkeletonRows rows={2} label="Loading the classes" />
        ) : classesQuery.isError ? (
          <ErrorState
            title="The classes could not be loaded"
            body="Nothing was changed."
            onRetry={() => void classesQuery.refetch()}
            retrying={classesQuery.isFetching}
          />
        ) : enrolledClasses && enrolledClasses.length > 0 ? (
          <div className="space-y-8">
            {enrolledClasses.map((cls: any) => {
              const pattern =
                describePattern(parseWeeklySlots(cls.schedule_template)) ??
                (cls.default_session_length_minutes ? `${cls.default_session_length_minutes} min` : null);
              return (
                <div key={cls.id} className="space-y-3">
                  <h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink [hyphens:none]">
                    <Link to={`/admin/classes/${cls.id}`} className="underline-offset-4 hover:underline">
                      {cls.name}
                    </Link>
                  </h3>
                  {cls.showDescription && cls.description && (
                    <p className="max-w-prose text-hec-small text-hec-ink-soft">{cls.description}</p>
                  )}
                  <FactList className="sm:grid-cols-2 xl:grid-cols-4">
                    {cls.teacherName ? <Fact label="Teacher">{cls.teacherName}</Fact> : null}
                    {cls.showCurriculum && cls.curriculum ? <Fact label="Curriculum">{cls.curriculum}</Fact> : null}
                    {cls.showAgeRange && cls.age_range ? <Fact label="Ages">{cls.age_range}</Fact> : null}
                    {/* A class running 2h on Wednesday and 90m on Saturday would otherwise
                        advertise a single wrong number: the pattern is shown whole. */}
                    {pattern ? <Fact label="Pattern">{pattern}</Fact> : null}
                    {openEnrollmentsFor(cls.id).map((enrollment: any) => (
                      <Fact key={`since-${enrollment.id}`} label="Enrolled since" numeric>
                        {shortDate(enrollment.start_date)}
                      </Fact>
                    ))}
                    {openEnrollmentsFor(cls.id).slice(0, 1).map((enrollment: any) => (
                      <Fact key={`rate-${enrollment.id}`} label="Session rate" numeric>
                        <Money amount={classOf(enrollment)?.session_rate_vnd} />
                      </Fact>
                    ))}
                    {openEnrollmentsFor(cls.id).map((enrollment: any) =>
                      discountWords(enrollment) ? (
                        <Fact key={`discount-${enrollment.id}`} label="Discount">
                          {discountWords(enrollment)}
                        </Fact>
                      ) : null,
                    )}
                  </FactList>
                  {cls.teacherBio && (
                    <p className="max-w-prose border-l-2 border-hec-line pl-3 text-hec-small italic text-hec-ink-soft">
                      {cls.teacherBio}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : endingLater ? (
          // This part lists enrolments with no end date; one that ends later is still a class the
          // child is in (the header counts it), so the empty words must not say "not in a class".
          <EmptyState
            kind="none"
            compact
            title="Every enrolment has an end date"
            body="They are listed under Ended or ending. Extend one on the Enrolments tab."
          />
        ) : (
          <EmptyState kind="none" compact title="Not in a class now" body="Enrol the child on the Enrolments tab." />
        )}
      </Section>
  );

  // The classes of the points and the boards: the header's rule ("in class now": started, and no end
  // or an end today or later), from the profile's own enrolment rows. So a child leaving at the end of
  // the month keeps their board until then, and a class left long ago shows none.
  const boardClasses = currentClassesOf(enrollments, todayIso);
  const pointsAndRankings =
    boardClasses.length > 0 ? (
      <Section title="Points and rankings">
        <div className="space-y-10">
          {/* Overall Points Summary - All Classes Combined */}
          {boardClasses.length > 1 && (
            <div className="space-y-3">
              <h3 className="text-hec-h3 font-medium text-hec-ink">All classes together</h3>
              <PointsBreakdownChart studentId={student.id} />
            </div>
          )}
          {boardClasses.map((cls) => (
            <div key={cls.id} className="space-y-4">
              <h3 className="whitespace-normal break-words text-hec-h3 font-medium text-hec-ink [hyphens:none]">{cls.name}</h3>
              {/* Points breakdown for this specific class */}
              <PointsBreakdownChart studentId={student.id} classId={cls.id} />
              {/* The class board, once (Aurelia C1). The page used to show two boards per class: the
                  family's view of it here, which named this child "(you)" on an admin's page, and the
                  staff board again under "Class rankings", for ended enrolments too. This is the staff
                  board, read-only (no point controls), without "(you)" (review R1 minor 13). */}
              <ClassLeaderboardShared classId={cls.id} />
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
            {/* Enrolments with an end date, as the profile query loaded them (the open ones are told above). */}
            {datedEnrollments.length > 0 ? (
              <Section title="Ended or ending" size="md">
                <>
                  <div className="hidden sm:block">
                    <Table caption="Enrolments of this student with an end date">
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
                        {datedEnrollments.map((enrollment: any) => (
                          <Tr key={enrollment.id}>
                            <Td>{enrollment.class?.name}</Td>
                            <Td>{enrollment.class?.default_teacher?.full_name || "Not set"}</Td>
                            <Td className="tabular-nums">
                              {shortDate(enrollment.start_date)}
                              {enrollment.end_date ? ` to ${shortDate(enrollment.end_date)}` : " to now"}
                            </Td>
                            <TdNum>
                              <Money amount={enrollment.class?.session_rate_vnd} />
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
                    {datedEnrollments.map((enrollment: any) => (
                      <RowItem
                        key={enrollment.id}
                        title={enrollment.class?.name || "Class"}
                        description={`Teacher: ${enrollment.class?.default_teacher?.full_name || "Not set"}`}
                        fields={[
                          {
                            label: "Dates",
                            value: `${shortDate(enrollment.start_date)}${enrollment.end_date ? ` to ${shortDate(enrollment.end_date)}` : " to now"}`,
                            numeric: true,
                          },
                          { label: "Session rate", value: <Money amount={enrollment.class?.session_rate_vnd} />, numeric: true },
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
