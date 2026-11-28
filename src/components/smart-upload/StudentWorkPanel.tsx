import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Loader2, User, Users, Link2 } from "lucide-react";
import { TeamPicker } from "./pickers";
import { Dropzone } from "./Dropzone";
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

const MODE_BUTTON =
  "flex min-h-hec-target items-center gap-2 rounded-hec-sm px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** The Student Work tab: individual or team photos, or a link (presentational: the page owns the handlers). */
export function StudentWorkPanel({
  workMode, setWorkMode, classId, students, teamIds, setTeamIds,
  linkTitle, setLinkTitle, linkUrl, setLinkUrl, submitLinkMutation, runTeamPhoto, runPipeline,
}: StudentWorkPanelProps) {
  const isTeam = workMode === "team";
  const disabledReason = !classId
    ? "Choose a class in step 1 first"
    : isTeam && teamIds.length < 2
      ? "Pick at least two team members above"
      : null;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-hec-small font-medium text-hec-ink" id="smart-upload-mode-label">Whose work is it?</p>
        <div role="group" aria-labelledby="smart-upload-mode-label" className="inline-flex flex-wrap rounded-hec-md bg-hec-sunken p-1">
          <button
            type="button"
            onClick={() => setWorkMode("individual")}
            aria-pressed={workMode === "individual"}
            className={cn(MODE_BUTTON, workMode === "individual" ? "bg-hec-raised text-hec-ink shadow-hec-1" : "text-hec-ink-soft hover:text-hec-ink")}
          >
            <User className="h-4 w-4" aria-hidden={true} />One child
          </button>
          <button
            type="button"
            onClick={() => setWorkMode("team")}
            aria-pressed={workMode === "team"}
            className={cn(MODE_BUTTON, workMode === "team" ? "bg-hec-raised text-hec-ink shadow-hec-1" : "text-hec-ink-soft hover:text-hec-ink")}
          >
            <Users className="h-4 w-4" aria-hidden={true} />A team
          </button>
        </div>
      </div>

      {isTeam && (
        <div className="space-y-2">
          <p className="text-hec-small font-medium text-hec-ink">Team members (choose two or more)</p>
          <TeamPicker students={students} value={teamIds} onChange={setTeamIds} disabled={!classId} />
        </div>
      )}

      <Dropzone
        title={isTeam ? "Add photos of the team's work" : "Add photos of a child's work"}
        description={
          isTeam
            ? "Each photo is attributed to every team member you chose. It appears on each of their profiles only after you approve it."
            : "The assistant looks for the child's name on the page and suggests who it belongs to. You check the name before anything is published."
        }
        disabledReason={disabledReason}
        onFiles={(files) => { isTeam ? runTeamPhoto(files) : runPipeline(files, "general"); }}
      />

      <p className="text-hec-small text-hec-ink-soft">
        What happens to a photo: it is made smaller on this device, uploaded, then {isTeam ? "placed in the review list below" : "read by the assistant and placed in the review list below"}. Nothing is published until you approve it.
      </p>

      {/* Or add a link */}
      <div className="space-y-3 border-t border-hec-line pt-6">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-hec-body font-semibold text-hec-ink">
            <Link2 className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden={true} />
            Or add a link to {isTeam ? "the team's" : "a child's"} work
          </p>
          <p className="text-hec-small text-hec-ink-soft">
            A Google Doc or Slides, Canva, a shared photo: anything with a web address.
            {!isTeam && " Choose the child in step 1 or in the review list."}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="smart-upload-link-title">Title (optional)</Label>
            <Input
              id="smart-upload-link-title"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="smart-upload-link-url">Web address</Label>
            <Input
              id="smart-upload-link-url"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
          </div>
          <Button
            className="min-h-hec-target w-full gap-2 sm:w-auto"
            disabled={submitLinkMutation.isPending || !classId || !linkUrl.trim()}
            onClick={() => submitLinkMutation.mutate()}
          >
            {submitLinkMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} /> : <Link2 className="h-4 w-4" aria-hidden={true} />}
            {submitLinkMutation.isPending ? "Adding..." : "Add the link"}
          </Button>
        </div>
        {!classId ? <p className="text-hec-small text-hec-ink-soft">Choose a class in step 1 to add a link.</p> : null}
      </div>
    </div>
  );
}
