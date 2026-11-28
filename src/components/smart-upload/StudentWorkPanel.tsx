import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { UploadCloud, Loader2, AlertTriangle, User, Users, Link2 } from "lucide-react";
import { TeamPicker } from "./pickers";
import type { StudentOption } from "./types";

interface StudentWorkPanelProps {
  workMode: "individual" | "team";
  setWorkMode: (mode: "individual" | "team") => void;
  classId: string;
  students: StudentOption[];
  teamIds: string[];
  setTeamIds: (ids: string[]) => void;
  linkTitle: string;
  setLinkTitle: (v: string) => void;
  linkUrl: string;
  setLinkUrl: (v: string) => void;
  submitLinkMutation: { isPending: boolean; mutate: () => void };
  runTeamPhoto: (files: FileList) => void;
  runPipeline: (files: FileList, workflow: "general" | "vocab") => void;
}

/** The Student Work tab: individual or team photos, or a link (presentational: the page owns the handlers). */
export function StudentWorkPanel({
  workMode, setWorkMode, classId, students, teamIds, setTeamIds,
  linkTitle, setLinkTitle, linkUrl, setLinkUrl, submitLinkMutation, runTeamPhoto, runPipeline,
}: StudentWorkPanelProps) {
  return (
    <>
            {/* Individual / Team mode */}
            <div className="mt-2 inline-flex rounded-hec-md bg-hec-sunken p-1">
              <button
                onClick={() => setWorkMode("individual")}
                aria-pressed={workMode === "individual"}
                className={cn(
                  "flex min-h-hec-target items-center gap-2 rounded-hec-sm px-4 text-hec-small font-medium transition-colors duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                  workMode === "individual" ? "bg-hec-raised text-hec-ink shadow-hec-1" : "text-hec-ink-soft hover:text-hec-ink",
                )}
              >
                <User className="h-4 w-4" />Individual
              </button>
              <button
                onClick={() => setWorkMode("team")}
                aria-pressed={workMode === "team"}
                className={cn(
                  "flex min-h-hec-target items-center gap-2 rounded-hec-sm px-4 text-hec-small font-medium transition-colors duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                  workMode === "team" ? "bg-hec-raised text-hec-ink shadow-hec-1" : "text-hec-ink-soft hover:text-hec-ink",
                )}
              >
                <Users className="h-4 w-4" />Team
              </button>
            </div>

            {workMode === "team" && (
              <div>
                <p className="text-hec-small font-medium text-hec-ink mb-2">Team members (2 or more)</p>
                <TeamPicker students={students} value={teamIds} onChange={setTeamIds} disabled={!classId} />
              </div>
            )}

            {(() => {
              const isTeam = workMode === "team";
              const disabledReason = !classId
                ? "Select a class above first"
                : isTeam && teamIds.length < 2
                  ? "Pick at least two team members above"
                  : null;
              const isDisabled = !!disabledReason;
              return (
                <label
                  className={cn(
                    "flex flex-col items-center justify-center gap-3 rounded-hec-lg border border-dashed border-hec-line-strong bg-hec-surface p-8 transition-colors duration-hec-1 ease-hec sm:p-12",
                    isDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-hec-brass hover:bg-hec-sunken",
                  )}
                  onClick={(e) => {
                    if (isDisabled) { e.preventDefault(); toast.error(disabledReason!); }
                  }}
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    capture="environment"
                    className="hidden"
                    disabled={isDisabled}
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        isTeam ? runTeamPhoto(e.target.files) : runPipeline(e.target.files, "general");
                      }
                      e.target.value = "";
                    }}
                  />
                  <UploadCloud className={cn("h-10 w-10", isDisabled ? "text-hec-ink-faint" : "text-hec-brass")} />
                  <div className="text-center">
                    <p className="text-hec-body font-semibold text-hec-ink">
                      {isTeam ? "Upload the team's work" : "Upload photos of student work"}
                    </p>
                    <p className="text-hec-small text-hec-ink-soft mt-1">
                      {isTeam
                        ? "The photo is attributed to every selected member and appears on each of their profiles once approved."
                        : "The student's name is detected on the page and the file is routed to their folder for your approval."}
                    </p>
                    {disabledReason && (
                      <p className="text-hec-small font-medium text-hec-warn mt-2 flex items-center justify-center gap-1">
                        <AlertTriangle className="h-4 w-4 shrink-0" />{disabledReason}
                      </p>
                    )}
                  </div>
                </label>
              );
            })()}

            {/* Or add a link */}
            <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4 space-y-2">
              <p className="text-hec-small font-semibold text-hec-ink flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0 text-hec-ink-soft" />
                …or add a link {workMode === "team" ? "(the team's)" : "(a student's)"} work
              </p>
              <p className="text-hec-caption text-hec-ink-soft">
                Google Doc/Slides, Canva, a shared photo — anything with a URL.
                {workMode === "individual" && " Assign the student below or in the review queue."}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  placeholder="Title (optional)"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  className="sm:w-48"
                />
                <Input
                  placeholder="https://…"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="flex-1"
                />
                <Button
                  className="w-full gap-2 sm:w-auto"
                  disabled={submitLinkMutation.isPending || !classId || !linkUrl.trim()}
                  onClick={() => submitLinkMutation.mutate()}
                >
                  {submitLinkMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  Add link
                </Button>
              </div>
            </div>
    </>
  );
}
