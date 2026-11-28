import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { AlertCircle, CalendarPlus, CheckCircle2, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { SessionGeneratorConfirm } from "./SessionGeneratorConfirm";

interface GenerationReport {
  success: boolean;
  month: string;
  normalized: number;
  created: any[];
  updated: any[];
  removed: any[];
  skippedConflicts: any[];
  attention: {
    noTeacherExpected: any[];
    noTeacherExisting: any[];
    heldTimeRefused?: any[];
  };
  perTeacher: any[];
}

export function SessionGenerator({ onSuccess }: { onSuccess?: () => void }) {
  const { toast } = useToast();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [report, setReport] = useState<GenerationReport | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  // D4 3A: always "future-only"; the include-held mode is retired from this screen.
  const handleGenerate = async (mode: "future-only") => {
    setShowConfirm(false);
    setIsGenerating(true);
    setReport(null);
    try {
      const { data, error } = await supabase.functions.invoke("schedule-sessions", {
        body: { month, mode },
      });

      if (error) throw error;

      if (!data.success) {
        throw new Error(data.reason || data.error || 'Generation failed');
      }

      setReport(data);

      const summary = [
        `Created: ${data.created?.length || 0}`,
        `Updated: ${data.updated?.length || 0}`,
        `Removed: ${data.removed?.length || 0}`,
        `Normalized: ${data.normalized || 0}`,
      ].filter(Boolean).join(' • ');

      toast({
        title: "Schedule Generated",
        description: summary,
      });

      onSuccess?.();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Button
          variant="outline"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          aria-controls="session-generator-panel"
        >
          <CalendarPlus aria-hidden="true" />
          Generate sessions for a month
        </Button>
      </div>

      {panelOpen && (
        <div id="session-generator-panel" className="space-y-4 border-t border-hec-line pt-4">
          <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Generate Monthly Schedule</h2>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="month" className="text-hec-small font-medium text-hec-ink">Select Month</Label>
            <Input
              id="month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="text-base tabular-nums"
            />
          </div>
          <Button onClick={() => setShowConfirm(true)} disabled={isGenerating} variant="outline" className="w-full sm:w-auto">
            {isGenerating ? "Generating schedule..." : "Generate Schedule"}
          </Button>

          <SessionGeneratorConfirm
            open={showConfirm}
            onClose={() => setShowConfirm(false)}
            onConfirm={handleGenerate}
            month={month}
          />
          <p className="max-w-prose text-hec-small text-hec-ink-soft">
            Idempotent schedule generation. Creates missing sessions from class templates,
            preserves existing assignments, and normalizes invalid future states.
            Running multiple times produces the same result.
          </p>
        </div>
      )}

      {report && (
        <section aria-labelledby="generation-report-title" className="space-y-4 border-t border-hec-line pt-4">
          <h2 id="generation-report-title" className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-hec-leaf" />
            Generation Report for {report.month}
          </h2>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="space-y-1">
              <dt className="text-hec-small text-hec-ink-soft">Created</dt>
              <dd className="text-hec-figure font-semibold tabular-nums text-hec-ink">{report.created.length}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-hec-small text-hec-ink-soft">Updated</dt>
              <dd className="text-hec-figure font-semibold tabular-nums text-hec-ink">{report.updated.length}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-hec-small text-hec-ink-soft">Removed</dt>
              <dd className="text-hec-figure font-semibold tabular-nums text-hec-ink">{report.removed.length}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-hec-small text-hec-ink-soft">Normalized</dt>
              <dd className="text-hec-figure font-semibold tabular-nums text-hec-ink">{report.normalized}</dd>
            </div>
          </dl>

          {report.skippedConflicts && report.skippedConflicts.length > 0 && (
            <Alert variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertTitle>Skipped Conflicts ({report.skippedConflicts.length})</AlertTitle>
              <AlertDescription>
                <div className="mt-2 space-y-1">
                  {report.skippedConflicts.map((conflict: any, idx: number) => (
                    <div key={idx} className="text-hec-small">
                      <strong>{conflict.class}</strong> on {conflict.date} at {conflict.time}: {conflict.reason}
                    </div>
                  ))}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {report.attention && (
            <>
              {report.attention.noTeacherExpected && report.attention.noTeacherExpected.length > 0 && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Sessions Skipped - No Teacher Assigned ({report.attention.noTeacherExpected.length})</AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 space-y-1">
                      {report.attention.noTeacherExpected.map((session: any, idx: number) => (
                        <div key={idx} className="text-hec-small">
                          <strong>{session.className}</strong> on {session.date} at {session.startTime}–{session.endTime}
                        </div>
                      ))}
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              {report.attention.noTeacherExisting && report.attention.noTeacherExisting.length > 0 && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Existing Sessions Without Teacher ({report.attention.noTeacherExisting.length})</AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 space-y-1">
                      {report.attention.noTeacherExisting.map((session: any, idx: number) => (
                        <div key={idx} className="text-hec-small">
                          Session on {session.date} at {session.start_time}–{session.end_time}
                        </div>
                      ))}
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}

          {report.perTeacher && report.perTeacher.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-hec-h3 font-semibold text-hec-ink">Per-Teacher Summary</h3>
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {report.perTeacher.map((teacher: any, idx: number) => (
                  <li key={idx} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="whitespace-normal break-words font-medium text-hec-ink">{teacher.teacher_name}</p>
                      <p className="text-hec-small tabular-nums text-hec-ink-soft">
                        {teacher.sessions.length} sessions • {Math.round(teacher.scheduled_minutes / 60 * 10) / 10}h scheduled
                      </p>
                    </div>
                    <Badge variant={teacher.held_minutes > 0 ? "default" : "secondary"} className="shrink-0 tabular-nums">
                      {Math.round(teacher.held_minutes / 60 * 10) / 10}h held
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
