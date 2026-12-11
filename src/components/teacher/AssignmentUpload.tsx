import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { RichTextEditor, RichTextView } from "@/components/rich-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Upload, Eye, Calendar, Edit, Users, Loader2, Video, ListChecks, PenLine, CircleAlert } from "lucide-react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { EditHomeworkDialog } from "./EditHomeworkDialog";
import { GradeOfflineDialog } from "./GradeOfflineDialog";
import { HomeworkPdfDownload } from "@/components/homework/HomeworkPdfDownload";
import { useAuth } from "@/hooks/useAuth";
import { VideoRubricEditor } from "@/components/video-homework/VideoRubricEditor";
import { HomeworkVideosDialog } from "@/components/video-homework/VideoReviewQueue";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, Section, SkeletonRows, StatusBadge, Surface, NAME } from "@/components/aurelia";

interface Class {
  id: string;
  name: string;
}

interface Homework {
  id: string;
  title: string;
  body: string | null;
  due_date: string | null;
  created_at: string;
  class_id: string;
  classes: { name: string } | null;
  homework_files: Array<{ file_name: string; storage_key: string }>;
  /** Present once 20261109090000 is applied. */
  submission_type?: string;
}

interface AssignmentUploadProps {
  classFilter?: string;
  /**
   * The class the page is showing (from "Show class" or a lesson's link). The form's Class starts on it while
   * the teacher has not chosen one, so homework for the lesson's class is one choice fewer. The insert is the
   * same: it sends the class the form shows.
   */
  contextClassId?: string | null;
  /**
   * The list's own filter (the page's "Show class"), drawn at the top of "Your homework", the list it filters (C11 TCH,
   * R14 N7). Above the form it read as the form's first field, 160 px over the form's own "Class (required)". Left out
   * (the legacy hub), nothing is drawn there.
   */
  listFilter?: ReactNode;
}

// Single query to get teacher/TA data and classes — uses cached user from useAuth
async function fetchTeacherData(userId: string) {
  if (!userId) throw new Error("Not authenticated");

  // Try teacher first
  const { data: teacher } = await supabase
    .from("teachers")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (teacher) {
    // Get classes where teacher is the default teacher OR has sessions
    const [defaultClassesRes, sessionClassesRes] = await Promise.all([
      supabase
        .from("classes")
        .select("id, name")
        .eq("default_teacher_id", teacher.id)
        .eq("is_active", true),
      supabase
        .from("sessions")
        .select("class_id, classes(id, name)")
        .eq("teacher_id", teacher.id)
    ]);

    const classMap = new Map<string, Class>();
    defaultClassesRes.data?.forEach(cls => {
      if (cls.id) classMap.set(cls.id, cls);
    });
    sessionClassesRes.data?.forEach(s => {
      if (s.classes?.id) classMap.set(s.classes.id, s.classes as Class);
    });

    return { teacherId: teacher.id, classes: Array.from(classMap.values()) };
  }

  // Try TA
  const { data: ta } = await supabase
    .from("teaching_assistants")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (ta) {
    const { data: spData } = await supabase
      .from("session_participants")
      .select("sessions!inner(class_id, classes!inner(id, name))")
      .eq("teaching_assistant_id", ta.id)
      .eq("participant_type", "teaching_assistant");

    const classMap = new Map<string, Class>();
    (spData || []).forEach((sp: any) => {
      const cls = sp.sessions?.classes;
      if (cls?.id) classMap.set(cls.id, cls);
    });

    // Standing assignments: a class the TA is on until an admin removes them,
    // even when it has no sessions scheduled yet.
    const { data: standing } = await (supabase as any)
      .from("class_teaching_assistants")
      .select("classes!inner(id, name)")
      .eq("teaching_assistant_id", ta.id);
    (standing || []).forEach((row: any) => {
      if (row.classes?.id) classMap.set(row.classes.id, row.classes);
    });

    return { teacherId: ta.id, classes: Array.from(classMap.values()) };
  }

  // Not a teacher or TA — return empty
  return { teacherId: "", classes: [] };
}

// Fetch homeworks for teacher's classes
async function fetchHomeworks(classIds: string[]) {
  if (classIds.length === 0) return [];

  const { data, error } = await supabase
    .from("homeworks")
    .select("*, classes(name), homework_files(file_name, storage_key)")
    .in("class_id", classIds)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as unknown as Homework[];
}

export function AssignmentUpload({ classFilter, contextClassId = null, listFilter }: AssignmentUploadProps) {
  const [formData, setFormData] = useState({
    class_id: "",
    title: "",
    description: "",
    due_date: "",
    submission_type: "standard",
    video_minutes: "5",
  });
  const [file, setFile] = useState<File | null>(null);
  // Field errors, shown under their field and tied to it (aria-describedby).
  const [errors, setErrors] = useState<{ class_id?: string; title?: string }>({});
  const [formKey, setFormKey] = useState(0);
  const [editingHomeworkId, setEditingHomeworkId] = useState<string | null>(null);
  const [gradingHomeworkId, setGradingHomeworkId] = useState<string | null>(null);
  const [rubricHomeworkId, setRubricHomeworkId] = useState<string | null>(null);
  const [videosHomeworkId, setVideosHomeworkId] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Single query for teacher data — scoped to user.id so role switches refresh
  const { data: teacherData, isLoading: teacherLoading, isError: teacherError, refetch: refetchTeacher, isFetching: teacherFetching } = useQuery({
    queryKey: ["teacher-data", user?.id],
    queryFn: () => fetchTeacherData(user!.id),
    enabled: !!user,
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: 2,
  });

  const classIds = teacherData?.classes.map(c => c.id) || [];
  // Create stable key for query
  const classIdsKey = classIds.sort().join(",");

  // Fetch homeworks only when we have class IDs
  const { data: homeworks = [], isLoading: homeworksLoading, isError: homeworksError, refetch: refetchHomeworks, isFetching: homeworksFetching } = useQuery({
    queryKey: ["teacher-homeworks", classIdsKey],
    queryFn: () => fetchHomeworks(classIds),
    enabled: !!teacherData && classIds.length > 0,
    staleTime: 2 * 60 * 1000, // 2 minutes
    retry: 2,
  });

  // Only show loading if teacher data is loading, or if we have classes and homeworks are loading
  const isLoading = teacherLoading || (classIds.length > 0 && homeworksLoading);

  // The form's Class starts on the page's class (one of this teacher's own) until the teacher picks one, and
  // says so under the field. While it is only filled in, it follows the page's class (and empties for "Every
  // class"), so homework is never left on a class the page has moved away from; a class the teacher chose is
  // never replaced. After "Set the homework" clears the form it starts on the page's class again.
  const contextClassUsable = !!contextClassId && classIds.includes(contextClassId);
  const [classPrefilled, setClassPrefilled] = useState(false);
  useEffect(() => {
    const current = formData.class_id;
    if (current && !classPrefilled) return;
    const next = contextClassUsable && contextClassId ? contextClassId : "";
    if (current === next) return;
    setClassPrefilled(next !== "");
    setFormData((prev) => ({ ...prev, class_id: next }));
  }, [contextClassUsable, contextClassId, formData.class_id, classPrefilled]);

  // Create homework mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      const { data: homework, error: insertError } = await supabase
        .from("homeworks")
        .insert({
          class_id: formData.class_id,
          title: formData.title,
          body: formData.description || null,
          due_date: formData.due_date || null,
          created_by: user?.id,
          // Only sent for a video homework, so written homework keeps
          // working on a database without the video migration.
          ...(formData.submission_type === "video"
            ? { submission_type: "video", video_max_seconds: Number(formData.video_minutes) * 60 }
            : {}),
        } as any)
        .select()
        .single();

      if (insertError) throw insertError;

      if (file && homework) {
        const fileExt = file.name.split('.').pop();
        const fileName = `${homework.id}/${Date.now()}.${fileExt}`;
        
        await files.upload("homework", fileName, file);

        const { error: fileError } = await supabase
          .from("homework_files")
          .insert({
            homework_id: homework.id,
            file_name: file.name,
            storage_key: fileName,
            size_bytes: file.size,
          });

        if (fileError) throw fileError;
      }

      return homework;
    },
    onSuccess: (homework: any) => {
      toast({ title: "Homework set", description: "Children in the class can see it now." });
      if (homework?.submission_type === "video") {
        // Draft the rubric straight away; the teacher checks it in the editor.
        supabase.functions.invoke("video-rubric", { body: { homework_id: homework.id } })
          .then(() => queryClient.invalidateQueries({ queryKey: ["video-rubric", homework.id] }));
        setRubricHomeworkId(homework.id);
      }
      queryClient.invalidateQueries({ queryKey: ["teacher-homeworks"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["class-homeworks"] });
      // Reset form completely
      setFormData({ class_id: "", title: "", description: "", due_date: "", submission_type: "standard", video_minutes: "5" });
      setFile(null);
      setErrors({});
      setFormKey(prev => prev + 1);
    },
    onError: (error: any) => {
      toast({ title: "The homework was not saved", description: error.message, variant: "destructive" });
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    // Shrink a phone photo first, so the 5 MB limit applies to what is stored.
    const selectedFile = picked ? await shrinkPhoto(picked) : undefined;
    if (selectedFile) {
      if (selectedFile.size > 5 * 1024 * 1024) {
        toast({ title: "File too large", description: "Maximum file size is 5MB", variant: "destructive" });
        return;
      }
      setFile(selectedFile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.class_id || !formData.title) {
      setErrors({
        class_id: formData.class_id ? undefined : "Choose the class this homework is for.",
        title: formData.title ? undefined : "Give the homework a title.",
      });
      return;
    }
    setErrors({});

    createMutation.mutate();
  };

  const viewFile = async (storageKey: string) => {
    try {
      const signedUrl = await files.signedUrl("homework", storageKey, 3600);
      if (!signedUrl) throw new Error("File not found, or not yours to open.");
      // noopener: a file a family uploaded never gets a handle on this window (security review, 12 Dec 2026).
      window.open(signedUrl, "_blank", "noopener,noreferrer");
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
  };

  const filteredHomeworks = classFilter && classFilter !== "all"
    ? homeworks.filter(hw => hw.class_id === classFilter)
    : homeworks;

  const classFieldError = errors.class_id;
  const titleFieldError = errors.title;

  let listBody: ReactNode;
  if (isLoading) {
    listBody = <SkeletonRows rows={4} figure={false} label="Loading your homework" />;
  } else if (teacherError) {
    listBody = (
      <ErrorState
        title="Your classes could not be loaded"
        body="Nothing was changed. Homework cannot be set or listed until they load."
        onRetry={() => void refetchTeacher()}
        retrying={teacherFetching}
      />
    );
  } else if (classIds.length === 0) {
    listBody = (
      <EmptyState
        kind="none"
        title="No classes yet"
        body="Homework is set for a class. Ask the school office to add you to one."
      />
    );
  } else if (homeworksError) {
    listBody = (
      <ErrorState
        title="Your homework could not be loaded"
        body="Nothing was changed. This is not the same as having no homework."
        onRetry={() => void refetchHomeworks()}
        retrying={homeworksFetching}
      />
    );
  } else if (filteredHomeworks.length === 0) {
    listBody = homeworks.length > 0 ? (
      <EmptyState kind="filtered" title="No homework for this class" body="Choose another class, or every class, above." />
    ) : (
      <EmptyState kind="none" title="No homework yet" body="Homework you set with the form above appears here." />
    );
  } else {
    listBody = (
      <ul className="space-y-4">
        {filteredHomeworks.map((hw) => (
          <li key={hw.id}>
            <Surface padding="md" className="long-list-item space-y-3">
              <div className="min-w-0 space-y-1">
                <h3 className={cn(NAME, "font-display text-hec-h3 font-medium text-hec-ink")}>{hw.title}</h3>
                <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{hw.classes?.name || "Class not found"}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {hw.submission_type === "video" ? (
                    <StatusBadge tone="neutral" icon={Video}>Video</StatusBadge>
                  ) : null}
                  {hw.due_date ? (
                    <span className="inline-flex items-center gap-1 text-hec-small text-hec-ink-soft tabular-nums">
                      <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Due {format(new Date(hw.due_date), "d MMM yyyy")}
                    </span>
                  ) : (
                    <span className="text-hec-small text-hec-ink-soft">No due date</span>
                  )}
                </div>
              </div>

              {hw.body ? (
                <RichTextView
                  className="prose prose-sm max-w-none break-words text-hec-small text-hec-ink-soft line-clamp-2"
                  html={hw.body}
                />
              ) : null}

              {hw.homework_files && hw.homework_files.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {hw.homework_files.map((file, idx) => (
                    <Button
                      key={idx}
                      variant="outline"
                      size="sm"
                      onClick={() => viewFile(file.storage_key)}
                      className="h-auto min-h-hec-target max-w-full py-2"
                    >
                      <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 whitespace-normal break-words text-left">{file.file_name}</span>
                    </Button>
                  ))}
                </div>
              ) : null}

              <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                Set {format(new Date(hw.created_at), "d MMM yyyy 'at' HH:mm")}
              </p>

              <div className="grid grid-cols-1 gap-2 border-t border-hec-line pt-4 sm:flex sm:flex-wrap">
                <Button variant="outline" size="sm" onClick={() => setEditingHomeworkId(hw.id)} className="min-h-hec-target">
                  <Edit className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => setGradingHomeworkId(hw.id)} className="min-h-hec-target">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  {/* On video homework a paper grade is not how the video is marked (R2 N5): it says so. */}
                  {hw.submission_type === "video" ? "Grade without a video (no recording)" : "Grade work handed in on paper"}
                </Button>
                {hw.submission_type === "video" ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setVideosHomeworkId(hw.id)} className="min-h-hec-target">
                      <Video className="h-4 w-4" aria-hidden="true" />
                      Review videos
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setRubricHomeworkId(hw.id)} className="min-h-hec-target">
                      <ListChecks className="h-4 w-4" aria-hidden="true" />
                      Rubric
                    </Button>
                  </>
                ) : null}
                <div className="sm:ml-auto">
                  <HomeworkPdfDownload
                    homework={hw}
                    className={hw.classes?.name || "Unknown Class"}
                    variant="pill-compact"
                  />
                </div>
              </div>
            </Surface>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-10">
      {/* Create Form */}
      <Section divided={false} size="md" title="Set new homework" description="For a whole class. Children see it in their homework list.">
        <Surface padding="md">
          <form key={formKey} onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="class" className="text-hec-small font-medium text-hec-ink">Class (required)</Label>
              <Select
                value={formData.class_id}
                onValueChange={(value) => {
                  // The teacher's own choice: the page's class no longer moves it.
                  setClassPrefilled(false);
                  setFormData({ ...formData, class_id: value });
                  setErrors((prev) => ({ ...prev, class_id: undefined }));
                }}
              >
                <SelectTrigger
                  id="class"
                  aria-invalid={classFieldError ? true : undefined}
                  aria-describedby={
                    [classFieldError ? "class-error" : "", classPrefilled && formData.class_id ? "class-prefilled" : ""]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                >
                  <SelectValue placeholder="Choose a class" />
                </SelectTrigger>
                <SelectContent>
                  {(teacherData?.classes || []).map(cls => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {classPrefilled && formData.class_id ? (
                <p id="class-prefilled" className="text-hec-caption text-hec-ink-soft">
                  Filled in from the class this page is showing. Change it if the homework is for another class.
                </p>
              ) : null}
              {classFieldError ? (
                <p id="class-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {classFieldError}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="submission_type" className="text-hec-small font-medium text-hec-ink">Type</Label>
                <Select
                  value={formData.submission_type}
                  onValueChange={(value) => setFormData({ ...formData, submission_type: value })}
                >
                  <SelectTrigger id="submission_type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">
                      <span className="inline-flex items-center gap-2"><PenLine className="h-4 w-4" aria-hidden="true" />Written / file</span>
                    </SelectItem>
                    <SelectItem value="video">
                      <span className="inline-flex items-center gap-2"><Video className="h-4 w-4" aria-hidden="true" />Video (recorded in the app)</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formData.submission_type === "video" && (
                <div className="space-y-2">
                  <Label htmlFor="video_minutes" className="text-hec-small font-medium text-hec-ink">Longest video</Label>
                  <Select
                    value={formData.video_minutes}
                    onValueChange={(value) => setFormData({ ...formData, video_minutes: value })}
                  >
                    <SelectTrigger id="video_minutes"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["1", "2", "3", "4", "5"].map((m) => (
                        <SelectItem key={m} value={m}>{m === "1" ? "1 minute" : `${m} minutes`}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            {formData.submission_type === "video" && (
              <p className="text-hec-caption text-hec-ink-soft">
                Students record in the app. The AI drafts a rubric from your instructions and a report for each video; you approve before families see anything.
              </p>
            )}

            <div className="space-y-2">
              <Label htmlFor="title" className="text-hec-small font-medium text-hec-ink">Title (required)</Label>
              <Input
                id="title"
                value={formData.title}
                onChange={(e) => {
                  setFormData({ ...formData, title: e.target.value });
                  if (titleFieldError) setErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder="e.g. Unit 5 reading log"
                aria-invalid={titleFieldError ? true : undefined}
                aria-describedby={titleFieldError ? "title-error" : undefined}
                className="text-hec-body"
              />
              {titleFieldError ? (
                <p id="title-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {titleFieldError}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label id="description-label" htmlFor="description" className="text-hec-small font-medium text-hec-ink">Instructions</Label>
              <RichTextEditor
                id="description"
                ariaLabelledBy="description-label"
                toolbar="full"
                value={formData.description}
                onChange={(value) => setFormData((prev) => ({ ...prev, description: value }))}
                placeholder="What to do, and how to hand it in"
                fallback={<div className="flex h-40 items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised text-hec-body text-hec-ink-faint"><Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />Loading the editor...</div>}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="due_date" className="text-hec-small font-medium text-hec-ink">Due date</Label>
              <Input
                id="due_date"
                type="date"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                aria-describedby={formData.due_date ? "due_date-read" : undefined}
                className="text-hec-body"
              />
              {/* The browser's own field may show mm/dd/yyyy; the date in the page's own form (R1 design consistency). */}
              {/^\d{4}-\d{2}-\d{2}$/.test(formData.due_date || "") ? (
                <p id="due_date-read" className="text-hec-caption text-hec-ink-soft tabular-nums">
                  Due {format(new Date(`${formData.due_date}T00:00:00`), "d MMM yyyy")}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="file" className="text-hec-small font-medium text-hec-ink">Attachment</Label>
              <Input
                id="file"
                type="file"
                onChange={handleFileChange}
                accept="*/*"
                aria-describedby="file-help"
                className="text-hec-body"
              />
              <p id="file-help" className="text-hec-caption text-hec-ink-soft">Optional. Up to 5 MB; phone photos are made smaller first.</p>
              {file && (
                <p className="break-words text-hec-small text-hec-ink-soft">
                  Chosen: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                </p>
              )}
            </div>

            <Button type="submit" disabled={createMutation.isPending} className="w-full sm:w-auto">
              {createMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Set the homework
                </>
              )}
            </Button>
          </form>
        </Surface>
      </Section>

      {/* Existing Assignments */}
      <Section size="md" title="Your homework" description="Newest first. Edit it, grade work handed in on paper, or review videos.">
        {listFilter ? (
          <div className="space-y-6">
            {listFilter}
            {listBody}
          </div>
        ) : (
          listBody
        )}
      </Section>

      <EditHomeworkDialog
        homeworkId={editingHomeworkId}
        isOpen={!!editingHomeworkId}
        onClose={() => setEditingHomeworkId(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["teacher-homeworks"] });
          queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
        }}
      />

      <VideoRubricEditor homeworkId={rubricHomeworkId} onClose={() => setRubricHomeworkId(null)} />
      <HomeworkVideosDialog homeworkId={videosHomeworkId} onClose={() => setVideosHomeworkId(null)} />

      <GradeOfflineDialog
        homeworkId={gradingHomeworkId}
        isOpen={!!gradingHomeworkId}
        onClose={() => setGradingHomeworkId(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["homework-submissions"] });
          queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
        }}
      />
    </div>
  );
}
