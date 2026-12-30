import { useEffect, useState, useRef } from "react";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { shellStudentsQuery, clearShellCache } from "@/hooks/useShellQueries";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { User, ChevronDown, Check, RotateCw } from "lucide-react";
import { useIvory } from "@/hooks/useIvory";
import { familyCopy } from "@/lib/copy/family";
import { CHILD_PARAM, addressesChild, drawsOwnChildControl, drawsOwnRosterFailure, searchWithChild } from "@/components/family/childSelection";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";
import { ageLine } from "@/components/family/SiblingLinks";
import { cn } from "@/lib/utils";

export default function ProfileSwitcher() {
  const { studentId, setStudentId } = useStudentProfile();
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // C3 FAM (R6 Minor 8): the list of children could not be read. Pages that rely on this control to name the child
  // (Homework, Schedule) are then told so here, with Try again, instead of the control silently disappearing.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const hasAutoSelectedRef = useRef(false);
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { pathname } = useLocation();
  const { user, role } = useAuth();
  // In the shell of every area (Layout): the system only where the route is listed.
  const ivory = useIvory();
  const isFamily = role === "family";
  // C9 (R12-FAMILY Minor 1): the child Homework and the Schedule draw, by the same rule they use (the shell's cached
  // roster, nothing new fetched). While they draw none, they say a failed list themselves, with their own Try again.
  const { studentId: pageChild } = useRememberedChildShown();

  useEffect(() => {
    async function loadStudents() {
      try {
        if (!user) {
          clearShellCache(queryClient);
          setFailed(false);
          setLoading(false);
          return;
        }

        // Shared, cached lookup (src/hooks/useShellQueries.ts); same two queries as before, through the same query
        // options loadMyStudents uses, and like it an incomplete answer is never kept and its rows are still shown
        // (a child's own login still finds its own record when the families read errored). C3 FAM: the answer's
        // `complete` is read here too (loadMyStudents does not return it), so a failed read that left NO rows is said,
        // not hidden.
        const options = shellStudentsQuery(user.id);
        const answer = await queryClient.fetchQuery(options);
        if (!answer.complete) queryClient.removeQueries({ queryKey: options.queryKey, exact: true });
        const studentData = answer.students;

        setFailed(!answer.complete && !(studentData && studentData.length > 0));
        setStudents(studentData || []);

        // Auto-select only if 1 student and not already done
        if (studentData && studentData.length === 1 && !studentId && !hasAutoSelectedRef.current) {
          hasAutoSelectedRef.current = true;
          setStudentId(studentData[0].id);
        }
      } catch (error) {
        console.error("Error loading students:", error);
        setFailed(true);
        setStudents([]);
      } finally {
        setLoading(false);
        setRetrying(false);
      }
    }

    loadStudents();
  }, [user, attempt]);

  // C8 (from C8-FAM's report): the page's own Try again re-reads the same shared list; when that answer comes back
  // complete, this control follows it, so the header no longer says "the list failed" beside a page that has it.
  useEffect(() => {
    if (!user) return;
    const key = JSON.stringify(shellStudentsQuery(user.id).queryKey);
    return queryClient.getQueryCache().subscribe((event) => {
      if (event?.type !== "updated" || JSON.stringify(event.query.queryKey) !== key) return;
      const data = event.query.state.data as { students: any[] | null; complete: boolean } | undefined;
      if (!data?.complete) return;
      setStudents(data.students ?? []);
      setFailed(false);
    });
  }, [user, queryClient]);

  // C3 FAM (R6 Minor 8): where the header is the page's only child control, a failed list is said, with Try again.
  // Not on the pages that draw their own (they say it themselves), and not for staff (no child is chosen there).
  // C9 (R12-FAMILY Minor 1): nor where the page itself says the list failed (Homework and the Schedule with no child
  // shown): one saying, one Try again.
  if (
    !loading &&
    failed &&
    role !== "admin" &&
    role !== "teacher" &&
    !drawsOwnChildControl(pathname, role) &&
    !drawsOwnRosterFailure(pathname, role, !!pageChild)
  ) {
    const retryWord = familyCopy[retrying ? "home.retrying" : "home.retry"];
    return (
      <Button
        type="button"
        variant="outline"
        disabled={retrying}
        onClick={() => {
          setRetrying(true);
          setAttempt((n) => n + 1);
        }}
        className={ivory ? "flex h-auto min-h-hec-target max-w-full items-center gap-2 whitespace-normal py-2" : "flex items-center gap-2"}
      >
        <RotateCw aria-hidden="true" className={cn(ivory ? "h-4 w-4 shrink-0 text-hec-ink-soft" : "h-4 w-4", retrying && "motion-safe:animate-spin")} />
        {/* C11 FAM (R14-FAMILY Minor 6): keep the short primary label together cleanly across breakpoints. */}
        <span className={cn(ivory && "whitespace-normal break-words text-left")}>
          {isFamily ? (
            <>
              <span lang="vi" className={cn(ivory && "lg:whitespace-nowrap")}>
                {familyCopy["switcher.failed"].vi} · <span className="whitespace-nowrap">{retryWord.vi}</span>
              </span>
              {ivory ? (
                <span className="block text-hec-caption font-normal text-hec-ink-soft">
                  {familyCopy["switcher.failed"].en} · <span className="whitespace-nowrap">{retryWord.en}</span>
                </span>
              ) : null}
            </>
          ) : (
            <>
              <span className={cn(ivory && "lg:whitespace-nowrap")}>
                {familyCopy["switcher.failed"].en} · <span className="whitespace-nowrap">{retryWord.en}</span>
              </span>
              {ivory ? (
                <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">
                  {familyCopy["switcher.failed"].vi} · <span className="whitespace-nowrap">{retryWord.vi}</span>
                </span>
              ) : null}
            </>
          )}
        </span>
      </Button>
    );
  }

  if (loading || students.length === 0) {
    return null;
  }

  // If only one student, auto-select and don't show switcher
  if (students.length === 1) {
    return null;
  }

  // C2 FAM (R5 Minor 3): one child control per page. The family home (its tabs), Tuition and a family's class reports
  // (their sibling links, which keep focus and history) draw their own, so the header steps aside there; the loading
  // and the auto-select above still run. Everywhere else this stays the way to change child.
  if (drawsOwnChildControl(pathname, role)) {
    return null;
  }

  const currentStudent = students.find(s => s.id === studentId);

  // Aurelia C1 FAM: a page that names its child in the address (?student=, the class reports and tuition) keeps the
  // page and swaps only that parameter, as a NEW history step, so Back returns to the child before. The address is
  // changed first, then the selection, so the page never sees the new selection beside the old address. Only the
  // pages listed in childSelection.ts are rewritten.
  const switchTo = (id: string) => {
    if (addressesChild(pathname) && params.has(CHILD_PARAM)) {
      const search = searchWithChild(params, id);
      if (search !== null) setParams(new URLSearchParams(search));
    }
    setStudentId(id);
  };

  // The control names the child being viewed in full (never cut) and says what it does. One tap opens the list,
  // one choice switches. No date of birth is shown: a name is what tells two children apart, with the age under it
  // (from the same roster) for two siblings whose names start alike.
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          // Ivory: a long name wraps onto a second line inside the button instead of overflowing a fixed height.
          className={ivory ? "flex h-auto min-h-hec-target max-w-full items-center gap-2 whitespace-normal py-2" : "flex items-center gap-2"}
          aria-label={
            currentStudent
              ? isFamily
                ? `${familyCopy["switcher.label"].vi} · ${familyCopy["switcher.label"].en}: ${currentStudent.full_name}`
                : `${familyCopy["switcher.label"].en}: ${currentStudent.full_name}`
              : isFamily
                ? `${familyCopy["home.chooseChild"].vi} · ${familyCopy["home.chooseChild"].en}`
                : `${familyCopy["home.chooseChild"].en} · ${familyCopy["home.chooseChild"].vi}`
          }
        >
          <User className={ivory ? "h-4 w-4 shrink-0" : "h-4 w-4"} />
          <span className={ivory ? "whitespace-normal break-words text-left" : undefined}>
            {currentStudent?.full_name ||
              (isFamily ? (
                <>
                  <span lang="vi">{familyCopy["home.chooseChild"].vi}</span>
                  {ivory ? (
                    <span className="block text-hec-caption font-normal text-hec-ink-soft">{familyCopy["home.chooseChild"].en}</span>
                  ) : null}
                </>
              ) : (
                <>
                  {familyCopy["home.chooseChild"].en}
                  {ivory ? <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{familyCopy["home.chooseChild"].vi}</span> : null}
                </>
              ))}
          </span>
          <ChevronDown className={ivory ? "h-4 w-4 shrink-0 text-hec-ink-soft" : "h-4 w-4 opacity-50"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={ivory ? "w-80 max-w-[calc(100vw-2rem)]" : "w-56"}>
        {ivory && (
          <DropdownMenuLabel className="text-hec-caption font-medium text-hec-ink-soft">
            {isFamily ? (
              <>
                <span lang="vi">{familyCopy["home.chooseChild"].vi}</span>
                <span className="block font-normal text-hec-ink-faint">{familyCopy["home.chooseChild"].en}</span>
              </>
            ) : (
              <>
                {familyCopy["home.chooseChild"].en}
                <span lang="vi" className="block font-normal text-hec-ink-faint">{familyCopy["home.chooseChild"].vi}</span>
              </>
            )}
          </DropdownMenuLabel>
        )}
        {students.map((student) => {
          const current = student.id === studentId;
          const age = ivory ? ageLine(student.date_of_birth) : null;
          return (
            <DropdownMenuItem
              key={student.id}
              onClick={() => {
                switchTo(student.id);
                // Invalidate assignment queries to force refetch
                queryClient.invalidateQueries({ queryKey: ["assignment-calendar"] });
                queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
              }}
              className={ivory ? "flex min-h-hec-target items-center gap-2 py-2" : "flex items-center gap-2"}
            >
              <User className={ivory ? "h-4 w-4 shrink-0 text-hec-ink-soft" : "h-4 w-4"} />
              <span className={ivory ? "min-w-0 flex-1 whitespace-normal break-words" : "flex-1"}>
                {student.full_name}
                {age ? (
                  <span className="block text-hec-caption tabular-nums text-hec-ink-faint">
                    {isFamily ? (
                      <>
                        <span lang="vi">{age.vi}</span>
                        <span> · {age.en}</span>
                      </>
                    ) : (
                      <>
                        {age.en}
                        <span lang="vi"> · {age.vi}</span>
                      </>
                    )}
                  </span>
                ) : null}
              </span>
              {/* The current child is marked with a word as well as a tick (status is never a mark alone). */}
              {current && (
                <span className={ivory ? "ml-auto flex shrink-0 items-center gap-1.5 text-right text-hec-caption leading-tight text-hec-ink-soft" : "ml-auto flex items-center gap-1 text-xs"}>
                  <Check className={ivory ? "h-4 w-4 shrink-0 text-hec-brass" : "h-4 w-4"} aria-hidden />
                  {isFamily ? (
                    <span className="flex flex-col items-end">
                      <span lang="vi" className="font-medium text-hec-ink">{familyCopy["switcher.viewing"].vi}</span>
                      <span className="text-hec-ink-faint">{familyCopy["switcher.viewing"].en}</span>
                    </span>
                  ) : (
                    <span className="flex flex-col items-end">
                      <span className="font-medium text-hec-ink">{familyCopy["switcher.viewing"].en}</span>
                      <span lang="vi" className="text-hec-ink-faint">{familyCopy["switcher.viewing"].vi}</span>
                    </span>
                  )}
                </span>
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
