import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { PastAttendanceEditor } from "@/components/admin/PastAttendanceEditor";
import { assertClassNameAvailable } from "@/components/admin/class/ClassAdminActions";
import { useQueryClient } from "@tanstack/react-query";
import { describePattern, parseWeeklySlots } from "@/lib/classSchedule";
import ClassFeeHistory from "@/components/admin/class/ClassFeeHistory";
import { monthKey } from "@/lib/date";
import { BOOKS, bookLabel, classBook } from "@/lib/lessonDecks/views";
import { ErrorState, Section, SkeletonRows, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

const ClassSettings = ({ classId }: { classId: string }) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [defaultTeacherId, setDefaultTeacherId] = useState("");
  const [defaultStartTime, setDefaultStartTime] = useState("");
  const [defaultEndTime, setDefaultEndTime] = useState("");
  const [defaultSessionLength, setDefaultSessionLength] = useState(90);
  const [curriculum, setCurriculum] = useState("");
  const [otherBook, setOtherBook] = useState(false);
  const [ageRange, setAgeRange] = useState("");
  const [description, setDescription] = useState("");
  const [maxStudents, setMaxStudents] = useState<number | "">("");
  const [economyMode, setEconomyMode] = useState(false);
  const [pointsToCashRate, setPointsToCashRate] = useState(50);
  const [visibilitySettings, setVisibilitySettings] = useState({
    curriculum: true,
    age_range: true,
    description: true,
    teacher_info: true,
  });
  const [saving, setSaving] = useState(false);

  const { data: classData, isLoading: classLoading, isError: classError, refetch: refetchClass, isFetching: classFetching } = useQuery({
    queryKey: ["class", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .eq("id", classId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // The lengths this class actually runs, read off its weekly slots.
  const weeklyPattern = describePattern(parseWeeklySlots(classData?.schedule_template));

  const { data: teachers } = useQuery({
    queryKey: ["teachers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (classData) {
      setName(classData.name || "");
      setDefaultTeacherId(classData.default_teacher_id || "");
      setDefaultSessionLength(classData.default_session_length_minutes || 90);
      setCurriculum((classData as any).curriculum || "");
      setAgeRange((classData as any).age_range || "");
      setDescription((classData as any).description || "");
      setMaxStudents((classData as any).max_students || "");
      setEconomyMode((classData as any).economy_mode || false);
      setPointsToCashRate((classData as any).points_to_cash_rate || 50);
      if ((classData as any).visibility_settings) {
        setVisibilitySettings({
          curriculum: true,
          age_range: true,
          description: true,
          teacher_info: true,
          ...((classData as any).visibility_settings as Record<string, boolean>),
        });
      }
      
      if (classData.typical_start_times && Array.isArray(classData.typical_start_times)) {
        const firstTime = classData.typical_start_times[0];
        setDefaultStartTime(typeof firstTime === 'string' ? firstTime : "");
      }
    }
  }, [classData]);

  const handleSave = async () => {
    setSaving(true);
    try {
      // Validate the name only when it actually changed. Two classes in the
      // existing data could already share a name, and that must not block an
      // admin who came here to edit something else.
      const nameChanged = name.trim() !== (classData?.name ?? "");
      if (nameChanged) {
        // Throws on a blank name or a clash, before anything is written.
        await assertClassNameAvailable(classId, name);
      }

      const updateData: any = {
        ...(nameChanged ? { name: name.trim() } : {}),
        default_teacher_id: defaultTeacherId || null,
        // Not the fee: it is dated now and changes only through
        // the Fee history below (D4 step 2); the column is its mirror.
        default_session_length_minutes: defaultSessionLength,
        curriculum: curriculum || null,
        age_range: ageRange || null,
        description: description || null,
        max_students: maxStudents || null,
        visibility_settings: visibilitySettings,
        economy_mode: economyMode,
        points_to_cash_rate: pointsToCashRate,
      };

      if (defaultStartTime) {
        updateData.typical_start_times = [defaultStartTime];
      }

      const { error } = await supabase
        .from("classes")
        .update(updateData)
        .eq("id", classId);

      if (error) throw error;

      // A rename is the change people ask about months later ("why is this
      // class called that now?"), so it is recorded.
      if (nameChanged) {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from("audit_log").insert({
          entity: "classes",
          action: "rename",
          entity_id: classId,
          actor_user_id: user?.id ?? null,
          diff: { old_name: classData?.name ?? null, new_name: name.trim() },
        });
      }

      // Trigger recalculations for affected students and teachers
      // This month on the school's clock (Hanoi). UTC named last month before 07:00 on the 1st (KNOWN_ISSUES A40).
      const currentMonth = monthKey(); // YYYY-MM

      // Get all enrollments for this class
      const { data: enrollments } = await supabase
        .from("enrollments")
        .select("student_id")
        .eq("class_id", classId);

      // Recalculate tuition for each student
      if (enrollments && enrollments.length > 0) {
        const studentIds = enrollments.map(e => e.student_id);
        console.log(`Recalculating tuition for ${studentIds.length} students`);
        
        // Trigger tuition recalculation for each student
        for (const studentId of studentIds) {
          await supabase.functions.invoke("calculate-tuition", {
            body: { studentId, month: currentMonth },
          }).catch(err => console.error(`Failed to recalculate tuition for student ${studentId}:`, err));
        }
      }

      // Get teachers for this class and recalculate payroll
      const { data: sessions } = await supabase
        .from("sessions")
        .select("teacher_id")
        .eq("class_id", classId)
        .gte("date", `${currentMonth}-01`)
        .lte("date", `${currentMonth}-31`);

      if (sessions && sessions.length > 0) {
        const teacherIds = [...new Set(sessions.map(s => s.teacher_id))];
        console.log(`Recalculating payroll for ${teacherIds.length} teachers`);
        
        for (const teacherId of teacherIds) {
          await supabase.functions.invoke("calculate-payroll", {
            body: { teacherId, month: currentMonth },
          }).catch(err => console.error(`Failed to recalculate payroll for teacher ${teacherId}:`, err));
        }
      }

      // So the page heading and every class list pick up a renamed class.
      queryClient.invalidateQueries({ queryKey: ["class", classId] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      // Round 3 (ruling M1a): with every ["classes"] refresh in the class workspace.
      queryClient.invalidateQueries({ queryKey: ["class-enrolled-today", classId] });

      toast.success("Class settings updated and calculations triggered");
    } catch (error: any) {
      console.error("Error updating class:", error);
      toast.error(error.message || "Failed to update class settings");
    } finally {
      setSaving(false);
    }
  };

  if (classLoading) {
    return <SkeletonRows rows={6} avatar={false} figure={false} label="Loading the class settings" />;
  }

  if (classError || !classData) {
    return (
      <ErrorState
        title="The class settings could not be loaded"
        body="Nothing is shown to edit, so nothing can be overwritten by mistake. Nothing was changed."
        onRetry={() => { void refetchClass(); }}
        retrying={classFetching}
      />
    );
  }

  const FIELD = "min-h-hec-target";

  return (
    <div className="space-y-6">
      <UnderlineTabs
        label="Class settings views"
        items={[
          { value: "settings", label: "Settings" },
          { value: "attendance", label: "Past attendance" },
        ]}
        defaultValue="settings"
      >
        <UnderlineTabsContent value="settings">
          <div className="max-w-2xl space-y-8">
            <Section title="Class settings" divided={false}>
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="class-settings-name">Class name</Label>
                  <Input
                    id="class-settings-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Class A1 — Morning"
                    className={FIELD}
                  />
                  <p className="text-hec-small text-hec-ink-soft">
                    Shown everywhere: schedules, reports, invoices and the student app.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="class-settings-teacher">Default teacher</Label>
                  <Select value={defaultTeacherId} onValueChange={setDefaultTeacherId}>
                    <SelectTrigger id="class-settings-teacher" className={FIELD}>
                      <SelectValue placeholder="Select default teacher" />
                    </SelectTrigger>
                    <SelectContent>
                      {teachers?.filter(t => t.id).map((teacher) => (
                        <SelectItem key={teacher.id} value={teacher.id}>
                          {teacher.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-6 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="class-settings-length">Fallback session length (minutes)</Label>
                    <Input
                      id="class-settings-length"
                      type="number"
                      value={defaultSessionLength}
                      onChange={(e) => setDefaultSessionLength(Number(e.target.value) || 90)}
                      placeholder="90"
                      className={`${FIELD} tabular-nums`}
                    />
                    {/* This used to be what every session was checked against,
                        which flagged a correct day every week for any class
                        running two lengths. The weekly schedule now decides. */}
                    <p className="text-hec-small text-hec-ink-soft">
                      {weeklyPattern
                        ? `Each day is checked against its own slot — this class runs ${weeklyPattern}. Used only for a one-off on a day the class doesn't normally run.`
                        : "Used for sessions on days this class has no weekly slot for. Set the weekly schedule to have each day checked against its own length."}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="class-settings-start">Default start time</Label>
                    <Input
                      id="class-settings-start"
                      type="time"
                      value={defaultStartTime}
                      onChange={(e) => setDefaultStartTime(e.target.value)}
                      placeholder="17:30"
                      className={`${FIELD} tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            </Section>

            {/* The fee keeps its own save (through the money check): it is not part of "Save settings". */}
            <div className="space-y-2 border-t border-hec-line pt-6 lg:pt-8">
              <ClassFeeHistory classId={classId} />
              <p className="text-hec-small text-hec-ink-soft">
                A fee is saved on its own, from this part. &ldquo;Save settings&rdquo; at the end of the page does not change it.
              </p>
            </div>

            <Section title="Class information">
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="class-settings-description">Description</Label>
                  <Textarea
                    id="class-settings-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of the class..."
                    rows={3}
                  />
                </div>

                <div className="grid gap-6 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="class-settings-book">Course book</Label>
                    {/* A book chosen here sets the class's lesson decks and its flipbook pages
                        (Flipbooks > Lesson Decks); older free text is kept until replaced. */}
                    <Select
                      value={classBook(curriculum) ? curriculum : curriculum || otherBook ? "__other" : "__none"}
                      onValueChange={(v) => { setOtherBook(v === "__other"); setCurriculum(v === "__none" ? "" : v === "__other" ? (classBook(curriculum) ? "" : curriculum) : v); }}
                    >
                      <SelectTrigger id="class-settings-book" className={FIELD}><SelectValue placeholder="Choose the book" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">No course book</SelectItem>
                        {BOOKS.flatMap((b) => b.levels.map((level) => {
                          const label = bookLabel({ curriculum: b.curriculum, level });
                          return <SelectItem key={label} value={label}>{label}</SelectItem>;
                        }))}
                        <SelectItem value="__other">Other (type it below)</SelectItem>
                      </SelectContent>
                    </Select>
                    {!classBook(curriculum) && (curriculum !== "" || otherBook) && (
                      <Input
                        aria-label="Course book, typed"
                        value={curriculum}
                        onChange={(e) => setCurriculum(e.target.value)}
                        placeholder="e.g. Family and Friends 3"
                        className={FIELD}
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="class-settings-age">Age range</Label>
                    <Input
                      id="class-settings-age"
                      value={ageRange}
                      onChange={(e) => setAgeRange(e.target.value)}
                      placeholder="e.g. 9-12"
                      className={FIELD}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="class-settings-max">Maximum children</Label>
                  <Input
                    id="class-settings-max"
                    type="number"
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value ? Number(e.target.value) : "")}
                    placeholder="No limit"
                    className={`${FIELD} w-full tabular-nums sm:w-56`}
                  />
                </div>
              </div>
            </Section>

            <Section title="Classroom economy" description="Banking and a currency system for this class.">
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <Label htmlFor="class-settings-economy">Economy mode</Label>
                    <p className="text-hec-small text-hec-ink-soft">Points accumulate indefinitely (no monthly reset)</p>
                  </div>
                  <Switch
                    id="class-settings-economy"
                    checked={economyMode}
                    onCheckedChange={setEconomyMode}
                  />
                </div>

                {economyMode && (
                  <div className="space-y-2">
                    <Label htmlFor="class-settings-rate">Points to cash rate</Label>
                    <Input
                      id="class-settings-rate"
                      type="number"
                      min={1}
                      value={pointsToCashRate}
                      onChange={(e) => setPointsToCashRate(Number(e.target.value) || 50)}
                      placeholder="50"
                      className={`${FIELD} w-full tabular-nums sm:w-56`}
                    />
                    <p className="text-hec-small text-hec-ink-soft">
                      How many points = 1 physical cash unit (e.g., 50 pts = 1 unit)
                    </p>
                  </div>
                )}
              </div>
            </Section>

            <Section title="Public visibility" description="Control what prospective students can see.">
              <div className="space-y-2">
                {[
                  { key: "curriculum" as const, label: "Curriculum" },
                  { key: "age_range" as const, label: "Age range" },
                  { key: "description" as const, label: "Description" },
                  { key: "teacher_info" as const, label: "Teacher info" },
                ].map(({ key, label }) => (
                  <div key={key} className="flex min-h-hec-target items-center justify-between gap-4">
                    <Label htmlFor={`class-settings-vis-${key}`}>{label}</Label>
                    <Switch
                      id={`class-settings-vis-${key}`}
                      checked={visibilitySettings[key]}
                      onCheckedChange={(checked) =>
                        setVisibilitySettings((prev) => ({ ...prev, [key]: checked }))
                      }
                    />
                  </div>
                ))}
              </div>
            </Section>

            <div className="space-y-4 border-t border-hec-line pt-6 lg:pt-8">
              <p className="text-hec-small text-hec-ink-soft">
                Saving writes every setting on this page except the fee, then recalculates this month&apos;s tuition for each child enrolled in the class and payroll for the teachers who have lessons in it this month.
              </p>
              <Button onClick={handleSave} disabled={saving} className="min-h-hec-target w-full sm:w-auto">
                {saving ? "Saving…" : "Save settings"}
              </Button>
            </div>
          </div>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="attendance">
          <PastAttendanceEditor classId={classId} />
        </UnderlineTabsContent>
      </UnderlineTabs>
    </div>
  );
};

export default ClassSettings;
