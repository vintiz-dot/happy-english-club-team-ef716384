/**
 * Reset points (reset-points): deletes point transactions and zeroes
 * student_points for a month and a scope. Destructive and not undoable, so it
 * lives under Admin home > Points administration (collapsed) and opens the
 * shared destructive confirm (DESIGN_SYSTEM s.14).
 *
 * The call, its body and its unlock header are unchanged.
 */
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { unlockHeaders } from "@/lib/adminUnlock";
import { Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import { dayjs, monthKey } from "@/lib/date";
import { useQuery } from "@tanstack/react-query";

function ListFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3">
      <p className="min-w-0 text-hec-small text-hec-ink">The {what} could not be loaded, so none can be chosen.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function PointsResetControl() {
  const [targetMonth, setTargetMonth] = useState(monthKey());
  const [resetScope, setResetScope] = useState<"all" | "class" | "student">("all");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [isResetting, setIsResetting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { toast } = useToast();
  const monthId = useId();
  const scopeId = useId();
  const classId = useId();
  const studentId = useId();

  // Fetch classes
  const classesQuery = useQuery({
    queryKey: ["classes", "points-reset"], // its own select; ["classes"] invalidations still reach it by prefix
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });
  const classes = classesQuery.data;

  // Fetch students
  const studentsQuery = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });
  const students = studentsQuery.data;

  const handleReset = async () => {
    setIsResetting(true);
    try {
      const { data, error } = await supabase.functions.invoke("reset-points", {
        body: {
          targetMonth,
          scope: resetScope,
          classId: resetScope === "class" ? selectedClassId : undefined,
          studentId: resetScope === "student" ? selectedStudentId : undefined,
        },
        // Proof that this browser passed the sign-in gate. The function
        // refuses without it, so the gate is enforced here rather than
        // merely drawn over the page.
        headers: unlockHeaders(),
      });

      if (error) throw error;

      toast({
        title: "Points reset",
        description: `Reset ${data.reset} point records for ${monthLabel}`,
      });
    } catch (error: any) {
      toast({
        title: "The points were not reset",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsResetting(false);
    }
  };

  const getScopeDescription = () => {
    if (resetScope === "class" && selectedClassId) {
      const cls = classes?.find(c => c.id === selectedClassId);
      return `all students in ${cls?.name}`;
    }
    if (resetScope === "student" && selectedStudentId) {
      const student = students?.find(s => s.id === selectedStudentId);
      return student?.full_name;
    }
    return "all students in all classes except those in economy mode";
  };

  // "November 2026", never the raw key a person did not type.
  const monthLabel = /^\d{4}-\d{2}$/.test(targetMonth) ? dayjs(`${targetMonth}-01`).format("MMMM YYYY") : targetMonth;

  const isValid =
    resetScope === "all" ||
    (resetScope === "class" && selectedClassId) ||
    (resetScope === "student" && selectedStudentId);

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
          <RotateCcw className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
          Reset points
        </h3>
        <p className="max-w-prose text-hec-small text-hec-ink-soft">
          Deletes the point history of one child, one class or every child for a month. For corrections and testing only: saving a month's standings keeps history, this does not.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={monthId} className="text-hec-small font-medium text-hec-ink">Month</Label>
          <Input
            id={monthId}
            type="month"
            value={targetMonth}
            onChange={(e) => setTargetMonth(e.target.value)}
            max={monthKey()}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={scopeId} className="text-hec-small font-medium text-hec-ink">Whose points</Label>
          <Select value={resetScope} onValueChange={(value: any) => setResetScope(value)}>
            <SelectTrigger id={scopeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Every child, in every class</SelectItem>
              <SelectItem value="class">One class</SelectItem>
              <SelectItem value="student">One child</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {resetScope === "class" && (
        classesQuery.isError ? (
          <ListFailed what="classes" onRetry={() => { void classesQuery.refetch(); }} />
        ) : (
          <div className="space-y-2">
            <Label htmlFor={classId} className="text-hec-small font-medium text-hec-ink">Class</Label>
            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
              <SelectTrigger id={classId}>
                <SelectValue placeholder={classesQuery.isLoading ? "Loading the classes…" : "Choose a class"} />
              </SelectTrigger>
              <SelectContent>
                {classes?.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      )}

      {resetScope === "student" && (
        studentsQuery.isError ? (
          <ListFailed what="children" onRetry={() => { void studentsQuery.refetch(); }} />
        ) : (
          <div className="space-y-2">
            <Label htmlFor={studentId} className="text-hec-small font-medium text-hec-ink">Child</Label>
            <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
              <SelectTrigger id={studentId}>
                <SelectValue placeholder={studentsQuery.isLoading ? "Loading the children…" : "Choose a child"} />
              </SelectTrigger>
              <SelectContent>
                {students?.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      )}

      <Button
        variant="destructive-quiet"
        className="w-full sm:w-auto"
        disabled={isResetting || !isValid}
        onClick={() => setConfirmOpen(true)}
      >
        {isResetting ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
        {isResetting ? "Resetting the points…" : `Reset points for ${monthLabel}`}
      </Button>

      <ConfirmDestructiveDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Reset the points of ${getScopeDescription()} for ${monthLabel}?`}
        description={
          <span className="block space-y-3">
            <span className="block">This cannot be undone.</span>
            <span className="block rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
              <span className="flex items-center gap-2 font-medium text-hec-danger">
                <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
                What will change
              </span>
              <span className="mt-2 block">Every point transaction of {getScopeDescription()} in {monthLabel} is deleted. Other months are not touched.</span>
              <span className="block">Their points for {monthLabel} go back to 0.</span>
              <span className="block">The point history is gone for good.</span>
            </span>
          </span>
        }
        keepLabel="Keep the points"
        actionLabel="Reset the points"
        busyLabel="Resetting the points…"
        onConfirm={handleReset}
      />
    </div>
  );
}
