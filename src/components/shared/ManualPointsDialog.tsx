import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Minus, Sparkles, Trophy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { awardPoints } from "@/lib/pointsHelper";
import { SKILL_CONFIG, BEHAVIOR_CONFIG, CORRECTION_CONFIG } from "@/lib/skillConfig";
import { soundManager } from "@/lib/soundManager";
import { ReadingTheoryScoreEntry } from "./ReadingTheoryScoreEntry";
import { useIvory } from "@/hooks/useIvory";

// Ivory class strings (DS s.15): label above field, a 44 px choice that shows its selection with a brass edge.
const LABEL_IVORY = "text-hec-small font-semibold text-hec-ink";
const CHOICE_IVORY =
  "min-h-hec-target p-3 rounded-hec-md border transition-colors duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";
const CHOICE_ON_IVORY = "border-hec-brass bg-hec-sunken";
const CHOICE_OFF_IVORY = "border-hec-line-strong bg-hec-raised hover:bg-hec-sunken";

interface ManualPointsDialogProps {
  classId: string;
  trigger?: React.ReactNode;
  isAdmin?: boolean;
}

type CategoryType = "skill" | "behavior" | "homework" | "correction" | "reading_theory";

export function ManualPointsDialog({ classId, trigger, isAdmin = false }: ManualPointsDialogProps) {
  const [open, setOpen] = useState(false);
  const [readingTheoryOpen, setReadingTheoryOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [category, setCategory] = useState<CategoryType>("skill");
  const [selectedSkill, setSelectedSkill] = useState("");
  const [selectedSubTag, setSelectedSubTag] = useState("");
  const [selectedHomework, setSelectedHomework] = useState("");
  const [selectedCorrection, setSelectedCorrection] = useState("");
  const [points, setPoints] = useState("");
  const [notes, setNotes] = useState("");
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const ivory = useIvory();

  // Fetch enrolled students for the class
  const { data: students, isLoading: studentsLoading, isError: studentsError, refetch: refetchStudents } = useQuery({
    queryKey: ["enrolled-students", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(`
          student_id,
          students!inner(
            id,
            full_name,
            avatar_url,
            is_active
          )
        `)
        .eq("class_id", classId)
        .is("end_date", null);

      if (error) throw error;
      return data
        ?.map((e: any) => e.students)
        .filter((s: any) => s.is_active)
        .sort((a: any, b: any) => a.full_name.localeCompare(b.full_name));
    },
    enabled: open,
  });

  // Fetch active homework for the class
  const { data: homeworks, isLoading: homeworksLoading } = useQuery({
    queryKey: ["class-homeworks", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("homeworks")
        .select("id, title, due_date")
        .eq("class_id", classId)
        .order("due_date", { ascending: false })
        .limit(20);

      if (error) throw error;
      return data;
    },
    enabled: open && category === "homework",
  });

  // Get current skill/behavior config
  const skillConfig = selectedSkill 
    ? (SKILL_CONFIG[selectedSkill] || BEHAVIOR_CONFIG[selectedSkill]) 
    : null;

  // Presentation only (R3 N2): whether this attempt reached awardPoints. Before it, a thrown error is a
  // check that stopped the send, so "not sent" is true; after it, the page cannot know what was saved.
  const sentRef = useRef(false);

  const addPointsMutation = useMutation({
    mutationFn: async () => {
      sentRef.current = false;
      const pointsValue = parseInt(points);
      if (!selectedStudent || !points) {
        throw new Error("Please select a student and enter points");
      }

      if (!Number.isFinite(pointsValue)) {
        throw new Error("Points must be a valid number");
      }

      if (category === "skill" || category === "behavior") {
        if (!selectedSkill) throw new Error("Please select a skill or behavior");
      }

      if (category === "homework" && !selectedHomework) {
        throw new Error("Please select a homework assignment");
      }

      if (category === "correction" && !selectedCorrection) {
        throw new Error("Please select a correction reason");
      }

      // Determine skill key
      let skill: string;
      let subTag: string | undefined;
      let homeworkId: string | undefined;
      let homeworkTitle: string | undefined;

      if (category === "skill" || category === "behavior") {
        skill = selectedSkill;
        subTag = selectedSubTag || undefined;
      } else if (category === "homework") {
        skill = "homework";
        homeworkId = selectedHomework;
        homeworkTitle = homeworks?.find(hw => hw.id === selectedHomework)?.title;
      } else {
        skill = "correction";
        subTag = selectedCorrection;
      }

      sentRef.current = true;
      await awardPoints({
        studentIds: [selectedStudent],
        classId,
        skill,
        points: pointsValue,
        subTag,
        homeworkId,
        homeworkTitle,
        notes: notes || undefined,
      });

      return pointsValue;
    },
    onSuccess: (pointsValue) => {
      queryClient.invalidateQueries({ queryKey: ["class-board", classId] });
      queryClient.invalidateQueries({ queryKey: ["monthly-leader"] });
      queryClient.invalidateQueries({ queryKey: ["student-points"] });
      queryClient.invalidateQueries({ queryKey: ["point-history"] });
      queryClient.invalidateQueries({ queryKey: ["point-breakdown"] });
      queryClient.invalidateQueries({ queryKey: ["available-months"] });
      queryClient.invalidateQueries({ queryKey: ["live-assessment-students"] });
      
      // Play sound
      soundManager.play(pointsValue > 0 ? "success" : "error", { classroom: true });
      
      toast.success(
        `${pointsValue > 0 ? "Added" : "Deducted"} ${Math.abs(pointsValue)} points`,
        {
          description: "Leaderboard updated in real-time",
          icon: <Sparkles className="h-4 w-4" />,
        }
      );
      
      // Reset form
      resetForm();
      setOpen(false);
    },
    onError: (error: any) => {
      if (!sentRef.current) {
        toast.error("Not sent", { description: error?.message });
        return;
      }
      toast.error("These points may or may not have been saved", {
        description: `${error?.message || "No answer from the server"}. Check the points before you give them again.`,
      });
    },
  });

  const resetForm = () => {
    setSelectedStudent("");
    setCategory("skill");
    setSelectedSkill("");
    setSelectedSubTag("");
    setSelectedHomework("");
    setSelectedCorrection("");
    setPoints("");
    setNotes("");
  };

  const handleSubmit = () => {
    addPointsMutation.mutate();
  };

  // What the confirm button says: the verb, the points and the child (full name).
  const pickedName = students?.find((s: any) => s.id === selectedStudent)?.full_name as string | undefined;
  const pointsNumber = parseInt(points);
  const pointsReady = points !== "" && Number.isFinite(pointsNumber) && pointsNumber !== 0;
  const confirmLabel = pointsReady
    ? `${pointsNumber > 0 ? "Add" : "Deduct"} ${Math.abs(pointsNumber)} ${Math.abs(pointsNumber) === 1 ? "point" : "points"}${pickedName ? ` to ${pickedName}` : ""}`
    : "Add points";

  const setPointsQuick = (value: number) => {
    setPoints(value.toString());
  };

  // When category changes, reset related selections
  const handleCategoryChange = (newCategory: CategoryType) => {
    // If reading theory, open the score entry dialog instead
    if (newCategory === "reading_theory") {
      setReadingTheoryOpen(true);
      return;
    }
    setCategory(newCategory);
    setSelectedSkill("");
    setSelectedSubTag("");
    setSelectedHomework("");
    setSelectedCorrection("");
    // Set default points for correction
    if (newCategory === "correction") {
      setPoints("-1");
    } else if (points === "-1") {
      setPoints("");
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger || (
          <Button size="sm" className="gap-2">
            <Trophy className="h-4 w-4" />
            Add Points
          </Button>
        )}
      </SheetTrigger>
      {/* Side sheet keeps the leaderboard visible & clickable behind it on
          desktop; falls back to a bottom sheet on mobile so the keyboard
          doesn't fight for space at the top. */}
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={
          ivory
            ? (isMobile ? "h-[92dvh] rounded-t-hec-lg overflow-y-auto p-4" : "w-full sm:max-w-[480px] overflow-y-auto p-6")
            : isMobile
            ? "h-[92vh] rounded-t-2xl overflow-y-auto p-5"
            : "w-[480px] sm:max-w-[480px] overflow-y-auto p-6"
        }
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Trophy className={ivory ? "h-5 w-5 shrink-0 text-hec-brass" : "h-5 w-5 text-primary"} />
            Add or deduct points
          </SheetTitle>
          <SheetDescription>
            Choose a child, a reason and a number of points. The board updates once the points are saved.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-4">
          {/* Student Selection */}
          <div className="space-y-2">
            <Label htmlFor="student" className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
              Child *
            </Label>
            <Select value={selectedStudent} onValueChange={setSelectedStudent}>
              <SelectTrigger id="student" className="h-12">
                <SelectValue placeholder="Select a student" />
              </SelectTrigger>
              <SelectContent>
                {studentsLoading ? (
                  <div className="p-4 text-center">
                    <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                  </div>
                ) : (
                  students?.map((student: any) => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.full_name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {studentsError && (
              <p role="alert" className="text-hec-small text-hec-danger">
                The class list could not be loaded.{" "}
                <button type="button" onClick={() => { void refetchStudents(); }} className="min-h-hec-target font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                  Try again
                </button>
              </p>
            )}
          </div>

          {/* Category Selection */}
          <div className="space-y-3">
            <Label className={ivory ? LABEL_IVORY : "text-base font-semibold"}>Category *</Label>
            <div className={ivory ? "grid grid-cols-2 sm:grid-cols-3 gap-2" : "grid grid-cols-2 sm:grid-cols-5 gap-2"}>
              {[
                { key: "skill", label: "Skill", desc: "Speaking, Listening, etc." },
                { key: "behavior", label: "Behavior", desc: "Focus, Teamwork" },
                { key: "reading_theory", label: "Reading Theory", desc: "Vocabulary, Grammar" },
                { key: "homework", label: "Homework", desc: "Assignment points" },
                { key: "correction", label: "Correction", desc: "Deduct points" },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleCategoryChange(cat.key as CategoryType)}
                  aria-pressed={ivory ? category === cat.key : undefined}
                  className={ivory
                    ? `${CHOICE_IVORY} text-left ${category === cat.key ? CHOICE_ON_IVORY : CHOICE_OFF_IVORY}`
                    : `p-3 rounded-lg border text-left transition-all ${
                    category === cat.key
                      ? "border-primary bg-primary/10 ring-1 ring-primary"
                      : "border-border hover:bg-accent/50"
                  }`}
                >
                  <div className={ivory ? "text-hec-small font-semibold text-hec-ink" : "font-medium text-sm"}>{cat.label}</div>
                  <div className={ivory ? "text-hec-caption text-hec-ink-soft" : "text-xs text-muted-foreground"}>{cat.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Skill/Behavior Selection */}
          {(category === "skill" || category === "behavior") && (
            <div className="space-y-2">
              <Label className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
                {category === "skill" ? "Skill" : "Behavior"} *
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(category === "skill" ? SKILL_CONFIG : BEHAVIOR_CONFIG).map(([key, config]) => {
                  const Icon = config.icon;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSelectedSkill(key);
                        setSelectedSubTag("");
                      }}
                      aria-pressed={ivory ? selectedSkill === key : undefined}
                      className={ivory
                        ? `${CHOICE_IVORY} flex flex-col items-center gap-2 ${selectedSkill === key ? CHOICE_ON_IVORY : CHOICE_OFF_IVORY}`
                        : `flex flex-col items-center gap-2 p-3 rounded-lg border transition-all ${
                        selectedSkill === key
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : "border-border hover:bg-accent/50"
                      }`}
                    >
                      <Icon className={ivory ? "h-5 w-5 text-hec-ink-soft" : "h-5 w-5"} />
                      <span className={ivory ? "text-hec-small font-medium text-hec-ink" : "text-sm font-medium"}>{config.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-tag Selection */}
          {skillConfig && skillConfig.subTags.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor={ivory ? "points-reason" : undefined} className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
                Reason (optional)
              </Label>
              <Select value={selectedSubTag} onValueChange={setSelectedSubTag}>
                <SelectTrigger id={ivory ? "points-reason" : undefined} className="h-12">
                  <SelectValue placeholder="Select specific reason" />
                </SelectTrigger>
                <SelectContent>
                  {skillConfig.subTags.map((tag) => (
                    <SelectItem key={tag.value} value={tag.value}>
                      {tag.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Homework Selection */}
          {category === "homework" && (
            <div className="space-y-2">
              <Label htmlFor="homework" className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
                Homework Assignment *
              </Label>
              <Select value={selectedHomework} onValueChange={setSelectedHomework}>
                <SelectTrigger id="homework" className="h-12">
                  <SelectValue placeholder="Select homework" />
                </SelectTrigger>
                <SelectContent>
                  {homeworksLoading ? (
                    <div className="p-4 text-center">
                      <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                    </div>
                  ) : homeworks && homeworks.length > 0 ? (
                    homeworks.map((hw: any) => (
                      <SelectItem key={hw.id} value={hw.id}>
                        {hw.title} {hw.due_date && `(Due: ${new Date(hw.due_date).toLocaleDateString()})`}
                      </SelectItem>
                    ))
                  ) : (
                    <div className={ivory ? "p-4 text-center text-hec-small text-hec-ink-soft" : "p-4 text-center text-sm text-muted-foreground"}>
                      No homework assignments found for this class
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Correction Reason */}
          {category === "correction" && (
            <div className="space-y-2">
              <Label htmlFor={ivory ? "points-correction" : undefined} className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
                Correction Reason *
              </Label>
              <Select value={selectedCorrection} onValueChange={setSelectedCorrection}>
                <SelectTrigger id={ivory ? "points-correction" : undefined} className="h-12">
                  <SelectValue placeholder="Select reason" />
                </SelectTrigger>
                <SelectContent>
                  {CORRECTION_CONFIG.subTags.map((tag) => (
                    <SelectItem key={tag.value} value={tag.value}>
                      {tag.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Points Amount */}
          <div className="space-y-3">
            <Label htmlFor={ivory ? "points-amount" : undefined} className={ivory ? LABEL_IVORY : "text-base font-semibold"}>Points Amount *</Label>
            <div className="grid grid-cols-4 gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPointsQuick(-10)}
                className={ivory ? "h-14 flex flex-col gap-1" : "h-14 flex flex-col"}
              >
                <Minus className={ivory ? "h-4 w-4 text-hec-danger" : "h-4 w-4 text-destructive"} />
                <span className={ivory ? "text-hec-small font-semibold tabular-nums" : "text-xs mt-1"}>-10</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPointsQuick(-1)}
                className={ivory ? "h-14 flex flex-col gap-1" : "h-14 flex flex-col"}
              >
                <Minus className={ivory ? "h-4 w-4 text-hec-danger" : "h-4 w-4 text-destructive"} />
                <span className={ivory ? "text-hec-small font-semibold tabular-nums" : "text-xs mt-1"}>-1</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPointsQuick(1)}
                className={ivory ? "h-14 flex flex-col gap-1" : "h-14 flex flex-col"}
              >
                <Plus className={ivory ? "h-4 w-4 text-hec-leaf" : "h-4 w-4 text-green-600"} />
                <span className={ivory ? "text-hec-small font-semibold tabular-nums" : "text-xs mt-1"}>+1</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPointsQuick(10)}
                className={ivory ? "h-14 flex flex-col gap-1" : "h-14 flex flex-col"}
              >
                <Plus className={ivory ? "h-4 w-4 text-hec-leaf" : "h-4 w-4 text-green-600"} />
                <span className={ivory ? "text-hec-small font-semibold tabular-nums" : "text-xs mt-1"}>+10</span>
              </Button>
            </div>
            <div className="relative">
              <Input
                type="number"
                inputMode="numeric"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                placeholder="Or type your own number"
                id={ivory ? "points-amount" : undefined}
                aria-describedby="points-amount-hint"
                className={ivory ? "h-12 pr-16 text-center text-hec-h3 font-semibold tabular-nums" : "h-12 text-center text-lg font-semibold"}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-hec-small text-hec-ink-soft">points</span>
            </div>
            <p id="points-amount-hint" className="text-hec-caption text-hec-ink-soft">A whole number in points. A minus sign takes points away.</p>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes" className={ivory ? LABEL_IVORY : "text-base font-semibold"}>
              Additional Notes
            </Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional: Add extra context for the points"
              rows={3}
              className="resize-none"
            />
          </div>

          {/* What will happen, in words, before the button is pressed. */}
          {pickedName && pointsReady && (
            <p className="text-hec-small text-hec-ink" role="status">
              {pointsNumber > 0 ? "Adds" : "Takes away"}{" "}
              <span className="font-semibold tabular-nums">{Math.abs(pointsNumber)} {Math.abs(pointsNumber) === 1 ? "point" : "points"}</span>{" "}
              {pointsNumber > 0 ? "to" : "from"} <span className="font-semibold">{pickedName}</span>.
            </p>
          )}
          {addPointsMutation.isError && !sentRef.current && (
            <p role="alert" className="text-hec-small font-medium text-hec-danger">
              {/* A check before the send stopped it: nothing reached the server. */}
              Not sent: {(addPointsMutation.error as Error)?.message}
            </p>
          )}
          {addPointsMutation.isError && sentRef.current && (
            <p role="alert" className="text-hec-small font-medium text-hec-danger">
              {/* The page cannot know whether the points were saved (the answer may have been lost), so it does not
                  claim either (R2 ruling M2). */}
              These points may or may not have been saved ({(addPointsMutation.error as Error)?.message || "no answer from the server"}).
              Check the points before you give them again.
            </p>
          )}

          {/* Submit Button */}
          <Button
            onClick={handleSubmit}
            disabled={addPointsMutation.isPending}
            size="lg"
            className="w-full h-12 text-base"
          >
            {addPointsMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none mr-2" />
                Saving...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                {confirmLabel}
              </>
            )}
          </Button>
        </div>
      </SheetContent>

      {/* Reading Theory Score Entry Dialog */}
      <ReadingTheoryScoreEntry
        classId={classId}
        open={readingTheoryOpen}
        onOpenChange={setReadingTheoryOpen}
      />
    </Sheet>
  );
}
