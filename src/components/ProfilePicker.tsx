import { useEffect, useState, useRef } from "react";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { shellCopy } from "@/lib/copy/shell";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { loadMyStudentsAnswer, clearShellCache } from "@/hooks/useShellQueries";
import { keepRememberedChild } from "@/lib/rememberedChild";
import { givenName } from "@/components/family/weekSentence";
import { CHILD_PARAM, addressesChild, drawsOwnChildControl, normalizeChildId, searchWithChild } from "@/components/family/childSelection";
import { ageLine } from "@/components/family/SiblingLinks";
import { ArrowLeft } from "lucide-react";

function PickerWords({ entry, viClassName, viFirst = false }: { entry: { en: string; vi: string }; viClassName: string; viFirst?: boolean }) {
  if (viFirst) {
    return (
      <span className="inline-block">
        <span lang="vi">{entry.vi}</span>
        <span className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{entry.en}</span>
      </span>
    );
  }
  return (
    <span className="inline-block">
      <span>{entry.en}</span>
      <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{entry.vi}</span>
    </span>
  );
}

export default function ProfilePicker() {
  const { studentId, setStudentId, isHydrated } = useStudentProfile();
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [students, setStudents] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const hasAutoSelectedRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    async function loadStudents() {
      hasAutoSelectedRef.current = false;
      try {
        if (!user) {
          clearShellCache(queryClient);
          setLoading(false);
          return;
        }

        // Skip for admin/teacher roles — they don't have student profiles
        if (role === "admin" || role === "teacher") {
          setLoading(false);
          return;
        }

        // Students linked to the user or in their family: shared, cached lookup
        // (src/hooks/useShellQueries.ts); same two queries as before.
        const answer = await loadMyStudentsAnswer(queryClient, user.id);
        const studentData = answer.students;

        setStudents(studentData || []);

        // Auto-select logic with ref to prevent multiple runs
        if (studentData && studentData.length === 1 && !hasAutoSelectedRef.current) {
          hasAutoSelectedRef.current = true;
          setStudentId(studentData[0].id);
          // Invalidate on auto-selection
          queryClient.invalidateQueries({ queryKey: ["assignment-calendar"] });
          queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
        } else if (studentId && keepRememberedChild(studentId, answer) === undefined) {
          // A remembered child the COMPLETE list no longer holds is forgotten, including when the list is empty
          // because every child has left (R11-FAMILY Major 1: Homework and the Schedule went on showing a departed
          // child's pages). A failed or partial read keeps it (src/lib/rememberedChild.ts).
          setStudentId(undefined);
        }
      } catch (error) {
        console.error("Error loading students:", error);
        setStudents([]);
      } finally {
        setLoading(false);
      }
    }

    loadStudents();

    // Listen for auth state changes to reset on logout
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearShellCache(queryClient);
        setStudents(null);
        setLoading(false);
        hasAutoSelectedRef.current = false;
      } else if (event === 'SIGNED_IN') {
        loadStudents();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [user, role]);

  if (loading) return null;

  // Skip for admin/teacher users
  if (role === "admin" || role === "teacher") return null;

  // No linked students — don't block the page; contextual messages handle this
  if (!students || students.length === 0) {
    return null;
  }

  // Single student or already selected — hide picker
  if (students.length < 2 || studentId) {
    return null;
  }

  // Wait until the remembered choice has been read, so a stored child never flashes this dialog.
  if (isHydrated === false) return null;

  // The family home offers the choice itself (tabs with each child's full name): nothing blocks it there.
  if (pathname === "/family/dashboard" || pathname.startsWith("/family/dashboard/")) return null;

  // C2 FAM (R5 Minor 8): a link that names one of this login's children on a page that reads its child from the
  // address AND selects it itself (Tuition for any login, the class reports for a family: drawsOwnChildControl)
  // already says who it is for, so the question would only flash. A link naming nobody on this list, or a page that
  // does not select the child (a child's own shared login on the reports), still asks.
  if (addressesChild(pathname) && drawsOwnChildControl(pathname, role)) {
    const linked = normalizeChildId(params.get(CHILD_PARAM));
    if (linked && students.some((s) => normalizeChildId(String(s.id)) === linked)) return null;
    // C3 FAM (R6 Major 2): on Tuition a link may name this family's child who has LEFT, whose bill the page opens from
    // its own read (this list holds the children studying now only). Whatever the link names, Tuition says who it shows
    // or offers its own names to choose from, so the question would only cover a left child's bill.
    if (linked && pathname.replace(/\/+$/, "") === "/tuition") return null;
  }

  // A family login is never trapped here (R3-FAMILY-HOME Major 2): "Back to the family home" and Escape both go to
  // the family home, where nothing needs a child chosen first. Nothing is stored by leaving. Other roles keep the
  // old behaviour (a child must be chosen).
  const canLeave = role === "family";
  const leave = () => navigate("/family/dashboard");

  // A calm dialog, only where a page is about one child and none is chosen. The same choice is stored the same way
  // (setStudentId); no date of birth is shown. Focus opens on the question (C10 FAM, R13 Minor 2); Tab reaches the first
  // child, then the way out; focus stays inside.
  return (
    <DialogPrimitive.Root open onOpenChange={() => { /* closed only by choosing a child or by leaving (family) */ }}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            if (canLeave) leave();
          }}
          onInteractOutside={(e) => e.preventDefault()}
          // C10 FAM (R13-FAMILY Minor 2): open with nothing ringed. Radix focused the first child's card, and its focus ring
          // read as "chosen" before the parent chose (a family arriving from Zalo or the home-screen icon has had no
          // pointer input, so Chrome draws :focus-visible). Focus goes to the question itself (a screen reader reads it);
          // Tab reaches the first child as before, its ring then plainly a focus ring.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            titleRef.current?.focus();
          }}
          className="fixed left-[50%] top-[50%] z-[100] grid w-[calc(100%-2rem)] max-w-md max-h-[85dvh] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-hec-lg border border-hec-line bg-hec-raised p-6 text-hec-ink shadow-hec-3 data-[state=open]:animate-hec-in data-[state=closed]:animate-hec-out"
        >
          <div className="space-y-1">
            <DialogPrimitive.Title ref={titleRef} tabIndex={-1} className="font-display text-hec-h2 font-medium text-hec-ink outline-none">
              <PickerWords entry={shellCopy["picker.title"]} viFirst={canLeave} viClassName="font-sans text-hec-body" />
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-hec-small text-hec-ink-soft">
              <PickerWords entry={shellCopy["picker.body"]} viFirst={canLeave} viClassName="text-hec-caption text-hec-ink-faint" />
            </DialogPrimitive.Description>
          </div>
          <ul className="space-y-2">
            {students.map((student) => {
              // Aurelia C1 FAM: the initial is the given name's (the last word, as on the portrait), not the family
              // name's ("L" for every Lê child); the age under the full name tells siblings whose names start alike apart.
              const initial = (givenName(String(student.full_name || "")) || "?").charAt(0).toUpperCase();
              const age = ageLine(student.date_of_birth);
              return (
                <li key={student.id}>
                  <button
                    type="button"
                    className="flex min-h-14 w-full items-center gap-3 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-3 text-left transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                    onClick={() => {
                      // A page that names its child in the address (?student=) is given the chosen child too, so the
                      // address and the page agree (replace: choosing is not a step to go Back to).
                      if (addressesChild(pathname) && params.has(CHILD_PARAM)) {
                        const search = searchWithChild(params, student.id);
                        if (search !== null) setParams(new URLSearchParams(search), { replace: true });
                      }
                      setStudentId(student.id);
                      queryClient.invalidateQueries({ queryKey: ["assignment-calendar"] });
                      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
                    }}
                  >
                    <span
                      aria-hidden
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hec-sunken font-display text-hec-h3 font-medium text-hec-ink-soft"
                    >
                      {initial}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-normal break-words text-balance text-hec-body font-medium text-hec-ink">
                        {student.full_name}
                      </span>
                      {age ? (
                        <span className="block text-hec-caption tabular-nums text-hec-ink-soft">
                          {canLeave ? (
                            <>
                              <span lang="vi">{age.vi}</span>
                              <span className="text-hec-ink-faint"> · {age.en}</span>
                            </>
                          ) : (
                            <>
                              {age.en}
                              <span lang="vi" className="text-hec-ink-faint"> · {age.vi}</span>
                            </>
                          )}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {canLeave && (
            // C10 FAM (R13-FAMILY Minor 2): the one way out is an action, not a caption: a bordered secondary button with
            // its arrow, set apart from the children by a hairline, full width on a phone.
            <div className="border-t border-hec-line pt-4">
              <button
                type="button"
                onClick={leave}
                className="inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-surface px-4 py-2 text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring sm:w-auto"
              >
                <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden />
                <PickerWords entry={shellCopy["picker.back"]} viFirst={canLeave} viClassName="text-hec-caption text-hec-ink-soft" />
              </button>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
