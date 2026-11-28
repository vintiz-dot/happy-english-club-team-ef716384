import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StudentEditDrawer } from "@/components/admin/StudentEditDrawer";
import { StudentClassLeaderboard } from "./StudentClassLeaderboard";
import { ProfilePictureUpload } from "./ProfilePictureUpload";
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
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { Fact, FactList, shortDate } from "@/components/admin/profile/profileKit";

export function StudentOverviewTab({ student }: { student: any }) {
  const [isEditOpen, setIsEditOpen] = useState(false);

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

  // Craft pass (Aurelia ADM r2): the Overview reads as a workspace about one
  // child. Main column: the classes they are in now and their enrolments; the
  // aside: who they are and their family. Points and rankings come last, under
  // one heading, instead of a chart and a podium between every class's facts.
  // Every read and every block's content is as before; only the order moved.
  const classesNow = (
      <Section title="Classes now" divided={false}>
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
        ) : (
          <EmptyState kind="none" compact title="Not in a class now" body="Enrol the child on the Enrolments tab." />
        )}
      </Section>
  );

  const pointsAndRankings =
    enrolledClasses && enrolledClasses.length > 0 ? (
      <Section title="Points and rankings">
        <div className="space-y-10">
          {/* Overall Points Summary - All Classes Combined */}
          {enrolledClasses.length > 1 && (
            <div className="space-y-3">
              <h3 className="text-hec-h3 font-medium text-hec-ink">All classes together</h3>
              <PointsBreakdownChart studentId={student.id} />
            </div>
          )}
          {enrolledClasses.map((cls: any) => (
            <div key={cls.id} className="space-y-4">
              <h3 className="whitespace-normal break-words text-hec-h3 font-medium text-hec-ink [hyphens:none]">{cls.name}</h3>
              {/* Points breakdown for this specific class */}
              <PointsBreakdownChart studentId={student.id} classId={cls.id} />
              {/* Leaderboard for this class */}
              <StudentClassLeaderboard classId={cls.id} className={cls.name} currentStudentId={student.id} />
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
            {/* Enrolments as the profile query loaded them */}
            <Section title="Enrolments">
              {enrollments.length > 0 ? (
                <>
                  <div className="hidden sm:block">
                    <Table caption="Enrolments of this student">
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
                        {enrollments.map((enrollment: any) => (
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
                    {enrollments.map((enrollment: any) => (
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
              ) : (
                <EmptyState kind="none" compact title="No enrolments" body="This child has not been enrolled in a class." />
              )}
            </Section>
          </>
        }
        aside={
          <>
            {/* Profile */}
            <Section
              title="Profile"
              action={
                <Button variant="outline" size="sm" onClick={() => setIsEditOpen(true)}>
                  Edit
                </Button>
              }
            >
              <div className="space-y-6">
                <ProfilePictureUpload
                  studentId={student.id}
                  currentAvatarUrl={student.avatar_url}
                  studentName={student.full_name}
                />
                <FactList className="lg:grid-cols-1">
                  <Fact label="Full name">{student.full_name}</Fact>
                  <Fact label="Email">{student.email}</Fact>
                  <Fact label="Phone" numeric>{student.phone}</Fact>
                  <Fact label="Date of birth" numeric>{shortDate(student.date_of_birth)}</Fact>
                  <Fact label="Status">
                    <StatusBadge tone={student.is_active ? "success" : "neutral"}>
                      {student.is_active ? "Active" : "Inactive"}
                    </StatusBadge>
                  </Fact>
                  {student.notes ? <Fact label="Notes" className="sm:col-span-2">{student.notes}</Fact> : null}
                </FactList>
              </div>
            </Section>
            {/* Family & siblings */}
            <Section
              title="Family"
              action={
                <Button variant="outline" size="sm" onClick={() => setIsEditOpen(true)}>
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
                  <Fact label="Family">
                    {familyData ? (
                      <Link to={`/families/${familyData.id}`} className="underline-offset-4 hover:underline">
                        {familyData.name}
                      </Link>
                    ) : (
                      "Not in a family yet"
                    )}
                  </Fact>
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

      {pointsAndRankings}

      <StudentEditDrawer
        student={student}
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
      />
    </>
  );
}
