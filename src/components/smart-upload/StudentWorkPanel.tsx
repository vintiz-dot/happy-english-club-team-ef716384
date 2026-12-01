import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Loader2, User, Users, Link2 } from "lucide-react";
import { AssignStudentCombobox, TeamPicker } from "./pickers";
import { Dropzone } from "./Dropzone";
import { ChildTiles } from "./ChildTiles";
import type { StudentOption } from "./types";

type TilesProps = Omit<ComponentProps<typeof ChildTiles>, "mode">;

interface StudentWorkPanelProps {
  workMode: "individual" | "team";
  setWorkMode: (mode: "individual" | "team") => void;
  classId: string;
  students: StudentOption[];
  teamIds: string[];
  setTeamIds: (ids: string[]) => void;
  tiles: TilesProps;
  linkTitle: string;
  setLinkTitle: (v: string) => void;
  linkUrl: string;
  setLinkUrl: (v: string) => void;
  linkChildId: string;
  setLinkChildId: (id: string) => void;
  submitLinkMutation: { isPending: boolean; mutate: () => void };
  runTeamPhoto: (files: FileList) => void;
  /** Photos of several children at once: the assistant reads the names. */
  runUnsorted: (files: FileList) => void;
}

const MODE_BUTTON =
  "flex min-h-hec-target items-center gap-2 rounded-hec-sm px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** The Student Work tab: a tile per child, team photos, a pile to sort, or a link (presentational: the page owns the handlers). */
export function StudentWorkPanel({
  workMode, setWorkMode, classId, students, teamIds, setTeamIds, tiles,
  linkTitle, setLinkTitle, linkUrl, setLinkUrl, linkChildId, setLinkChildId, submitLinkMutation, runTeamPhoto, runUnsorted,
}: StudentWorkPanelProps) {
  const isTeam = workMode === "team";
  const noClass = !classId ? "Choose a class in step 1 first" : null;
  const teamReason = noClass ?? (teamIds.length < 2 ? "Pick at least two team members above" : null);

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

      {isTeam ? (
        <>
          <div className="space-y-2">
            <p className="text-hec-small font-medium text-hec-ink">Team members (choose two or more)</p>
            <TeamPicker students={students} value={teamIds} onChange={setTeamIds} disabled={!classId} />
          </div>
          <Dropzone
            title="Add photos of the team's work"
            description="Each photo is attributed to every team member you chose. It appears on each of their profiles only after you approve it."
            disabledReason={teamReason}
            onFiles={runTeamPhoto}
          />
        </>
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-hec-small font-medium text-hec-ink">Tap a child to photograph their work</p>
            <p className="text-hec-small text-hec-ink-soft">
              The photo is filed to that child at once. It waits in the review list below until you approve it.
            </p>
            <ChildTiles {...tiles} mode="work" />
          </div>
          <details className="rounded-hec-md border border-hec-line p-3">
            <summary className="min-h-hec-target cursor-pointer py-2 text-hec-small font-medium text-hec-ink">
              Photos of several children at once
            </summary>
            <div className="pt-3">
              <Dropzone
                title="Add a pile of photos"
                description="The assistant looks for each child's name on the page and suggests whose it is. You check the name before anything is published."
                disabledReason={noClass}
                onFiles={runUnsorted}
              />
            </div>
          </details>
        </>
      )}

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
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,14rem)_minmax(0,12rem)_minmax(0,1fr)_auto] lg:items-end">
          {!isTeam ? (
            <div className="min-w-0 space-y-2">
              <Label>Whose work (optional)</Label>
              <AssignStudentCombobox students={students} value={linkChildId} onChange={setLinkChildId} />
            </div>
          ) : null}
          <div className="min-w-0 space-y-2">
            <Label htmlFor="smart-upload-link-title">Title (optional)</Label>
            <Input
              id="smart-upload-link-title"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
            />
          </div>
          <div className="min-w-0 space-y-2">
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
