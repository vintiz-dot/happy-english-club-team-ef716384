/**
 * Student-level Custom Avatar Studio & Classroom Privacy Controls.
 *
 * Available to ALL students across every level — both students with no uploaded photo (who get a
 * preset avatar automatically and can design their own custom avatar) AND students who already
 * uploaded a real photo (who keep their photo safe while creating/switching to their own avatar
 * or hiding their real photo on the classroom big screen).
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, EyeOff, Palette, ShieldCheck, Shuffle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  AVATAR_PALETTES,
  isUploadedPhotoUrl,
  normalizeCustomAvatar,
  renderCustomAvatarDataUri,
  resolveStudentGameFace,
  seedCustomAvatar,
  type CustomAvatarSpec,
  type StudentAvatarDisplayMode,
} from "@/lib/arcade/playerAvatars";
import { fetchStudentGameProfile, saveStudentGameProfile } from "@/lib/arcade/gameProfilesApi";
import { getAvatarUrl, getRandomAvatarUrl } from "@/lib/avatars";
import { cn } from "@/lib/utils";

export interface CustomAvatarStudioProps {
  studentId: string;
  studentName: string;
  currentAvatarUrl: string | null;
  compact?: boolean;
  onSaved?: () => void;
}

type StudioPart = "skin" | "hairStyle" | "hairColor" | "expression" | "outfit" | "accessory" | "backdrop";

const PART_TABS: { id: StudioPart; label: string }[] = [
  { id: "hairStyle", label: "Hair" },
  { id: "hairColor", label: "Hair Color" },
  { id: "skin", label: "Skin" },
  { id: "expression", label: "Face" },
  { id: "outfit", label: "Outfit" },
  { id: "accessory", label: "Props" },
  { id: "backdrop", label: "Sticker" },
];

export function CustomAvatarStudio({
  studentId,
  studentName,
  currentAvatarUrl,
  compact = false,
  onSaved,
}: CustomAvatarStudioProps) {
  const qc = useQueryClient();
  const profileQuery = useQuery({
    queryKey: ["student-game-profile", studentId],
    enabled: !!studentId,
    queryFn: () => fetchStudentGameProfile(studentId),
  });

  const starter = useMemo(() => seedCustomAvatar(studentId || studentName), [studentId, studentName]);
  const [spec, setSpec] = useState<CustomAvatarSpec>(starter);
  const [displayMode, setDisplayMode] = useState<StudentAvatarDisplayMode>("auto");
  const [hidePhotoOnClassScreen, setHidePhotoOnClassScreen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioPart>("hairStyle");
  const [builderOpen, setBuilderOpen] = useState(!compact);

  useEffect(() => {
    if (!profileQuery.data) return;
    setSpec(normalizeCustomAvatar(profileQuery.data.customAvatar) ?? starter);
    setDisplayMode(profileQuery.data.displayMode);
    setHidePhotoOnClassScreen(profileQuery.data.hidePhotoOnClassScreen);
  }, [profileQuery.data, starter]);

  const hasUpload = isUploadedPhotoUrl(currentAvatarUrl);
  const customUri = useMemo(() => renderCustomAvatarDataUri(spec), [spec]);
  const presetUri = useMemo(
    () => (!hasUpload && currentAvatarUrl ? getAvatarUrl(currentAvatarUrl) : getRandomAvatarUrl(studentId || studentName)),
    [hasUpload, currentAvatarUrl, studentId, studentName],
  );

  const previewClassBoard = useMemo(
    () =>
      resolveStudentGameFace({
        id: studentId,
        name: studentName,
        uploadedOrDbAvatarUrl: currentAvatarUrl,
        profile: { studentId, customAvatar: spec, displayMode, hidePhotoOnClassScreen },
        context: "class_board",
      }),
    [studentId, studentName, currentAvatarUrl, spec, displayMode, hidePhotoOnClassScreen],
  );

  const previewHome = useMemo(
    () =>
      resolveStudentGameFace({
        id: studentId,
        name: studentName,
        uploadedOrDbAvatarUrl: currentAvatarUrl,
        profile: { studentId, customAvatar: spec, displayMode, hidePhotoOnClassScreen },
        context: "home_mission",
      }),
    [studentId, studentName, currentAvatarUrl, spec, displayMode, hidePhotoOnClassScreen],
  );

  const saveMut = useMutation({
    mutationFn: async (next?: {
      customAvatar?: CustomAvatarSpec;
      displayMode?: StudentAvatarDisplayMode;
      hidePhotoOnClassScreen?: boolean;
    }) =>
      saveStudentGameProfile(studentId, {
        customAvatar: next?.customAvatar ?? spec,
        displayMode: next?.displayMode ?? displayMode,
        hidePhotoOnClassScreen: next?.hidePhotoOnClassScreen ?? hidePhotoOnClassScreen,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["student-game-profile", studentId] });
      void qc.invalidateQueries({ queryKey: ["class-game-profiles"] });
      void qc.invalidateQueries({ queryKey: ["class-board"] });
      void qc.invalidateQueries({ queryKey: ["leaderboard-centre"] });
      void qc.invalidateQueries({ queryKey: ["live-assessment-students"] });
      toast.success("Your game avatar and privacy choices are saved!");
      onSaved?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Could not save avatar settings.");
    },
  });

  const randomize = () => {
    const r = (len: number) => Math.floor(Math.random() * len);
    setSpec({
      skin: r(AVATAR_PALETTES.skins.length),
      hairStyle: r(AVATAR_PALETTES.hairStyles.length),
      hairColor: r(AVATAR_PALETTES.hairColors.length),
      expression: r(AVATAR_PALETTES.expressions.length),
      outfit: r(AVATAR_PALETTES.outfits.length),
      accessory: r(AVATAR_PALETTES.accessories.length),
      backdrop: r(AVATAR_PALETTES.backdrops.length),
    });
    if (displayMode === "auto" || displayMode === "preset") {
      setDisplayMode("custom");
    }
  };

  const modeChoices: { id: StudentAvatarDisplayMode; label: string; sub: string; thumb: string | null }[] = [
    ...(hasUpload
      ? [
          {
            id: "photo" as const,
            label: "My Uploaded Photo",
            sub: hidePhotoOnClassScreen ? "At home only (avatar in class)" : "Real photo in games",
            thumb: getAvatarUrl(currentAvatarUrl),
          },
        ]
      : []),
    {
      id: "custom",
      label: "My Custom Avatar",
      sub: hasUpload ? "Keeps your uploaded photo saved" : "Designed by you",
      thumb: customUri,
    },
    {
      id: "preset",
      label: "Preset Character",
      sub: "School character badge",
      thumb: presetUri,
    },
    {
      id: "initials",
      label: "Initials Only",
      sub: "Maximum privacy",
      thumb: null,
    },
  ];

  const effectiveChoice: StudentAvatarDisplayMode =
    displayMode === "auto"
      ? hasUpload
        ? "photo"
        : profileQuery.data?.customAvatar
          ? "custom"
          : "preset"
      : displayMode;

  return (
    <div className="space-y-5 rounded-hec-md border border-hec-line-strong bg-hec-raised p-4 sm:p-5" data-custom-avatar-studio>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-hec-brass bg-hec-sunken shadow-sm">
            {previewHome.src ? (
              <img src={previewHome.src} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full w-full place-items-center font-display text-hec-h3 font-bold text-hec-ink">
                {previewHome.initials}
              </span>
            )}
          </div>
          <div>
            <h3 className="font-display text-hec-body font-semibold text-hec-ink">
              Game Avatar &amp; Privacy
            </h3>
            <p className="text-hec-small text-hec-ink-soft">
              {hasUpload
                ? "You have an uploaded photo — you can also build your own avatar and switch anytime."
                : "No photo uploaded yet — a preset avatar is ready, or build your own custom avatar below!"}
            </p>
          </div>
        </div>
        {compact && (
          <Button type="button" variant="outline" size="sm" onClick={() => setBuilderOpen((v) => !v)}>
            <Palette className="mr-1.5 h-4 w-4" />
            {builderOpen ? "Hide Avatar Maker" : "Customize Avatar & Privacy"}
          </Button>
        )}
      </div>

      {/* Choice open to every student level */}
      <div>
        <p className="mb-2 text-hec-small font-medium text-hec-ink">What should represent you in games?</p>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Game face choice">
          {modeChoices.map((c) => {
            const active = effectiveChoice === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-avatar-mode={c.id}
                onClick={() => {
                  setDisplayMode(c.id);
                  if (c.id === "custom" && compact) setBuilderOpen(true);
                }}
                className={cn(
                  "flex items-center gap-3 rounded-hec-md border p-2.5 text-left transition-colors",
                  active
                    ? "border-hec-brass bg-hec-sunken ring-1 ring-hec-brass"
                    : "border-hec-line bg-hec-paper hover:bg-hec-sunken/60",
                )}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-line-strong bg-hec-sunken font-semibold text-hec-ink">
                  {c.thumb ? <img src={c.thumb} alt="" className="h-full w-full object-cover" /> : previewHome.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-hec-small font-semibold text-hec-ink">{c.label}</span>
                  <span className="block truncate text-hec-caption text-hec-ink-soft">{c.sub}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Student-level classroom privacy control */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-sunken/60 px-3.5 py-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-hec-leaf" aria-hidden="true" />
          <div>
            <label htmlFor={`privacy-class-${studentId}`} className="block text-hec-small font-medium text-hec-ink">
              Hide my real photo on the classroom big screen
            </label>
            <p className="text-hec-caption text-hec-ink-soft">
              When on, class projector games show your custom or preset avatar instead of your uploaded photo. Home missions show only you.
            </p>
          </div>
        </div>
        <Switch
          id={`privacy-class-${studentId}`}
          checked={hidePhotoOnClassScreen}
          onCheckedChange={(checked) => setHidePhotoOnClassScreen(checked)}
          data-privacy-hide-class-photo
        />
      </div>

      {/* Interactive Handcrafted Avatar Builder */}
      {builderOpen && (
        <div className="space-y-4 rounded-hec-md border border-hec-line bg-hec-paper p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-hec-brass" aria-hidden="true" />
              <span className="text-hec-small font-semibold text-hec-ink">Create Your Own Avatar</span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={randomize}>
              <Shuffle className="mr-1.5 h-3.5 w-3.5" />
              Surprise Me
            </Button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-col items-center gap-2 self-center sm:self-start">
              <img
                src={customUri}
                alt="Your custom avatar preview"
                className="h-24 w-24 rounded-full border-2 border-hec-line-strong shadow-sm"
              />
              <span className="flex items-center gap-1 text-hec-caption text-hec-ink-soft">
                {previewClassBoard.privacyProtected && <EyeOff className="h-3.5 w-3.5" />}
                Class board: {previewClassBoard.kind}
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Avatar parts">
                {PART_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-hec-caption font-medium transition-colors",
                      activeTab === tab.id
                        ? "border-hec-action bg-hec-action text-hec-on-action"
                        : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {activeTab === "skin" &&
                  AVATAR_PALETTES.skins.map((item, idx) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, skin: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.skin === idx ? "border-hec-brass ring-2 ring-hec-brass" : "border-hec-line",
                      )}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/20" style={{ background: item.base }} />
                      {item.label}
                    </button>
                  ))}

                {activeTab === "hairStyle" &&
                  AVATAR_PALETTES.hairStyles.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, hairStyle: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.hairStyle === idx
                          ? "border-hec-brass bg-hec-sunken font-semibold"
                          : "border-hec-line bg-hec-raised",
                      )}
                    >
                      {label}
                    </button>
                  ))}

                {activeTab === "hairColor" &&
                  AVATAR_PALETTES.hairColors.map((item, idx) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, hairColor: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.hairColor === idx ? "border-hec-brass ring-2 ring-hec-brass" : "border-hec-line",
                      )}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/20" style={{ background: item.hex }} />
                      {item.label}
                    </button>
                  ))}

                {activeTab === "expression" &&
                  AVATAR_PALETTES.expressions.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, expression: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.expression === idx
                          ? "border-hec-brass bg-hec-sunken font-semibold"
                          : "border-hec-line bg-hec-raised",
                      )}
                    >
                      {label}
                    </button>
                  ))}

                {activeTab === "outfit" &&
                  AVATAR_PALETTES.outfits.map((item, idx) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, outfit: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.outfit === idx ? "border-hec-brass ring-2 ring-hec-brass" : "border-hec-line",
                      )}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/20" style={{ background: item.body }} />
                      {item.label}
                    </button>
                  ))}

                {activeTab === "accessory" &&
                  AVATAR_PALETTES.accessories.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, accessory: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.accessory === idx
                          ? "border-hec-brass bg-hec-sunken font-semibold"
                          : "border-hec-line bg-hec-raised",
                      )}
                    >
                      {label}
                    </button>
                  ))}

                {activeTab === "backdrop" &&
                  AVATAR_PALETTES.backdrops.map((item, idx) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => { setSpec((s) => ({ ...s, backdrop: idx })); setDisplayMode("custom"); }}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-hec-caption font-medium",
                        spec.backdrop === idx ? "border-hec-brass ring-2 ring-hec-brass" : "border-hec-line",
                      )}
                    >
                      <span className="h-4 w-4 rounded-full border border-black/20" style={{ background: item.bg }} />
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-hec-caption text-hec-ink-soft">
          Your teacher can also switch the classroom projector to avatars-only or initials-only anytime.
        </p>
        <Button
          type="button"
          disabled={saveMut.isPending}
          onClick={() => saveMut.mutate(undefined)}
          data-save-game-avatar
        >
          <Check className="mr-1.5 h-4 w-4" />
          {saveMut.isPending ? "Saving..." : "Save Game Avatar & Privacy"}
        </Button>
      </div>
    </div>
  );
}
