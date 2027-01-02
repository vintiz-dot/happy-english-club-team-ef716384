import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getAvatarUrl } from "@/lib/avatars";
import { HEIC_MESSAGE, avatarUploadFile } from "@/lib/avatarFile";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";

/**
 * A refusal in this page's own words (a check made before anything is sent, or the HEIC line of avatarFile.ts), as
 * opposed to the server's message.
 */
type OwnWords = Error & { ownWords: true };
const ownWords = (message: string): OwnWords => Object.assign(new Error(message), { ownWords: true as const });
const isOwnWords = (error: unknown): error is Error =>
  error instanceof Error && ((error as Partial<OwnWords>).ownWords === true || error.message === HEIC_MESSAGE);

interface ProfilePictureUploadProps {
  studentId?: string;
  currentAvatarUrl?: string | null;
  studentName: string;
  /**
   * Round 3 (Aurelia ADM-PC, review finding 4): "quiet" draws only a small
   * quiet "Change photo" button (no second avatar, no filled button), for
   * beside a page header's own avatar. The upload is the same either way.
   */
  variant?: "full" | "quiet";
  /** Called after the server saved the picture, so a page can re-read its own copy. */
  onUploaded?: () => void;
}

export function ProfilePictureUpload({
  studentId,
  currentAvatarUrl,
  studentName,
  variant = "full",
  onUploaded,
}: ProfilePictureUploadProps) {
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();
  const { en, vi, beneath } = useCopy();

  const uploadMutation = useMutation({
    mutationFn: async (picked: File) => {
      // Client-side validation. An empty type (some systems give HEIC none)
      // goes on: the server decides by the bytes.
      if (picked.type && !picked.type.startsWith("image/")) {
        throw ownWords("Please upload an image file");
      }
      // A HEIC the browser can decode becomes a JPEG; one it cannot is refused here.
      const file = await avatarUploadFile(picked);

      if (file.size > 5 * 1024 * 1024) {
        throw ownWords("Image must be less than 5MB");
      }

      // Get current session for auth header
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw ownWords("You must be logged in to upload a profile picture");
      }

      // Create form data with the file
      const formData = new FormData();
      formData.append('file', file);
      if (studentId) {
        formData.append('studentId', studentId);
      }

      // Call the edge function
      const response = await fetch(
        `${getSupabaseBaseUrl()}/functions/v1/update-student-avatar`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        // the answer's status travels with it, so the toast can say which kind of refusal it was (C3 STU, R6 N4)
        throw Object.assign(new Error(result.error || 'Failed to upload profile picture'), { status: response.status });
      }

      return result;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["student-profile"] });
      if (data.studentId) {
        queryClient.invalidateQueries({ queryKey: ["student", data.studentId] });
      }
      toast.success("Profile picture updated successfully");
      onUploaded?.();
    },
    // C3 STU (R6 N4): the checks this page makes before sending say themselves; anything the server answered goes to
    // the console, and the child (or the staff member) reads what failed and what to do: a refused picture (400: no
    // file, HEIC, type or size, update-student-avatar) says which pictures work; a lost sign-in (401) says to sign in
    // again; anything else is the connection line.
    onError: (error: unknown) => {
      console.error("Profile picture not uploaded:", error);
      if (isOwnWords(error)) {
        toast.error(error.message);
        return;
      }
      const status = error && typeof error === "object" && "status" in error ? Number((error as { status: unknown }).status) : 0;
      const k: StudentCopyKey = status === 400 ? "fail.photoKind" : status === 401 ? "fail.signedOut" : "fail.photo";
      toast.error(en(k), beneath ? { description: vi(k) } : undefined);
    },
  });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      await uploadMutation.mutateAsync(file);
    } finally {
      setUploading(false);
    }
  };

  const initials = studentName
    .split(" ")
    .map(n => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  if (variant === "quiet") {
    const inputId = `avatar-upload-${studentId ?? "self"}`;
    return (
      <div className="flex flex-col items-start gap-1">
        <input
          type="file"
          id={inputId}
          accept="image/*"
          onChange={handleFileSelect}
          disabled={uploading}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
        <Button
          type="button"
          variant="quiet"
          size="sm"
          disabled={uploading}
          onClick={() => document.getElementById(inputId)?.click()}
          aria-label={`Change ${studentName}'s photo (JPG, PNG or WEBP, at most 5 MB)`}
          title="JPG, PNG or WEBP, at most 5 MB"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Uploading...
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" aria-hidden="true" />
              Change photo
            </>
          )}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative group">
        <Avatar className="h-32 w-32 border border-hec-line">
          <AvatarImage src={getAvatarUrl(currentAvatarUrl) || undefined} alt={studentName} className="object-cover" />
          <AvatarFallback className="bg-hec-sunken text-hec-h1 text-hec-ink">{initials}</AvatarFallback>
        </Avatar>
        <div className="absolute inset-0 bg-hec-action/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-hec-1 flex items-center justify-center">
          <Camera className="h-8 w-8 text-hec-on-action" />
        </div>
      </div>
      
      <div className="w-full max-w-xs">
        <input
          type="file"
          id="avatar-upload"
          accept="image/*"
          onChange={handleFileSelect}
          disabled={uploading}
          className="hidden"
        />
        <label htmlFor="avatar-upload" className="w-full">
          <Button
            type="button"
            variant="default"
            size="lg"
            disabled={uploading}
            onClick={() => document.getElementById("avatar-upload")?.click()}
            className="w-full font-semibold"
            asChild
          >
            <span>
              {uploading ? (
                <>
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Camera className="h-5 w-5 mr-2" />
                  Edit Profile Picture
                </>
              )}
            </span>
          </Button>
        </label>
      </div>
      
      <p className="text-hec-caption text-hec-ink-soft text-center">
        Maximum file size: 5MB<br />
        Supported formats: JPG, PNG, WEBP
      </p>
    </div>
  );
}
