import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Edit, Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TeacherProfileOverview } from "@/components/admin/teacher/TeacherProfileOverview";
import { TeacherProfileSchedule } from "@/components/admin/teacher/TeacherProfileSchedule";
import { TeacherProfileClasses, useTeacherClassRoles } from "@/components/admin/teacher/TeacherProfileClasses";
import { getAvatarUrl } from "@/lib/avatars";
import { TeacherProfilePayroll } from "@/components/admin/teacher/TeacherProfilePayroll";
import { TeacherProfileFilesNotes } from "@/components/admin/teacher/TeacherProfileFilesNotes";
import { TeacherProfileAudit } from "@/components/admin/teacher/TeacherProfileAudit";
import { TeacherEditDrawer } from "@/components/admin/TeacherEditDrawer";
import { TeacherLinkDialog } from "@/components/admin/TeacherLinkDialog";
import { TeacherProfileEdit } from "@/components/teacher/TeacherProfileEdit";
import { PdfExportLogCard } from "@/components/teacher/PdfExportLogCard";
import { describeRate, effectiveRateVnd } from "@/lib/payRate";
import { Page, UnderlineTabs, UnderlineTabsContent, type Tone } from "@/components/aurelia";
import {
  ProfileLoadFailed,
  ProfileNotFound,
  ProfileSkeleton,
  TAB_STRIP_EDGE_CUE,
  initialsOf,
  isNoRow,
  shortDate,
  useTabParam,
} from "@/components/admin/profile/profileKit";
import {
  ArrivalBeat,
  FACT_LINK,
  FactValue,
  ProfileArrival,
  ProfileHeader,
  SignInValue,
  type ProfileFact,
} from "@/components/admin/profile/ProfileHeader";
import { teacherDecisions, type DecisionAction } from "@/components/admin/profile/profileDecisions";
import { useProfileReturn } from "@/components/admin/profile/useProfileReturn";
import { monthKey } from "@/lib/date";

/** Tab ids. `/teachers/:id?tab=<id>` opens a profile on a tab; no parameter opens "overview". */
const TEACHER_TABS = ["overview", "schedule", "classes", "payroll", "profile", "files", "audit", "diagnostics"] as const;

/**
 * The tabs in the order every profile follows (Aurelia C1): the overview; who
 * the record belongs with (classes); time (schedule); money (payroll);
 * documents (files and notes); the account (profile); the system's records
 * last. The ids are unchanged, so every old `?tab=` link opens the same tab.
 */
const TAB_ITEMS = [
  { value: "overview", label: "Overview" },
  { value: "classes", label: "Classes" },
  { value: "schedule", label: "Schedule" },
  { value: "payroll", label: "Payroll" },
  { value: "files", label: "Files & notes" },
  { value: "profile", label: "Profile" },
  { value: "audit", label: "Audit" },
  { value: "diagnostics", label: "Diagnostics" },
];

/** Classes as links, joined; the words when there are none. */
function classLinks(classes: Array<{ id: string; name?: string | null }>, none: string) {
  if (classes.length === 0) return <FactValue quiet>{none}</FactValue>;
  return (
    <FactValue>
      {classes.map((cls, i) => (
        <span key={cls.id}>
          {i > 0 ? ", " : ""}
          <Link to={`/admin/classes/${cls.id}`} className={FACT_LINK}>
            {cls.name || "Class"}
          </Link>
        </span>
      ))}
    </FactValue>
  );
}

const TeacherProfile = () => {
  const { id } = useParams<{ id: string }>();
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey()) /* the school's month (Hanoi), not UTC's: checkpoint 7 review */;
  const [tab, setTab] = useTabParam(TEACHER_TABS, "overview");
  // The way back (C2, one rule): the page that opened this one, else the teacher list as it was last left in this
  // tab (its search kept out of the address), else the plain list.
  const back = useProfileReturn("teachers");

  const {
    data: teacher,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["teacher-profile", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      // If teacher has user_id, get the user's email
      let linkedUserEmail = null;
      // The same call as before; only whether it answered is kept (Aurelia C1).
      let linkedUserLookupFailed = false;
      if (data?.user_id) {
        const response = await supabase.functions.invoke('manage-admin-users', {
          body: { action: 'listUsers' }
        });

        if (!response.error && response.data?.users) {
          const linkedUser = response.data.users.find((u: any) => u.id === data.user_id);
          if (linkedUser) {
            linkedUserEmail = linkedUser.email;
          }
        } else {
          linkedUserLookupFailed = true;
        }
      }

      return { ...data, linkedUserEmail, linkedUserLookupFailed };
    },
    enabled: !!id,
  });

  // The classes the teacher leads and covers: the Classes tab's own read (same key), shared with the
  // header. Asked once the teacher has loaded, as the header's class list always was.
  const roles = useTeacherClassRoles(teacher?.id ?? id ?? "", !!teacher);

  if (isLoading) {
    return (
      <Layout>
        <ProfileSkeleton label="Loading the teacher" />
      </Layout>
    );
  }

  if (isError && !isNoRow(error)) {
    return (
      <Layout>
        <ProfileLoadFailed what="teacher" onRetry={() => void refetch()} retrying={isFetching} />
      </Layout>
    );
  }

  if (!teacher) {
    return (
      <Layout>
        <ProfileNotFound what="teacher" listTo={back.to} listLabel={back.label} listState={back.state} />
      </Layout>
    );
  }

  const status: { tone: Tone; label: string } = teacher.is_active
    ? { tone: "success", label: "Active" }
    : {
        tone: "neutral",
        // "Archived", as the teacher list calls it.
        label: shortDate(teacher.archived_at) ? `Archived since ${shortDate(teacher.archived_at)}` : "Archived",
      };

  // The classes figure is the Classes tab's read; while it loads or when it failed, the
  // header says so instead of a 0 (an indicator that cannot be computed is never zero).
  const led: any[] = roles.data?.default ?? [];
  const covered: any[] = roles.data?.adhoc ?? [];
  const plural = (n: number) => `${n} ${n === 1 ? "class" : "classes"}`;
  const summary = roles.data
    ? led.length === 0 && covered.length === 0
      ? "Teaches no active class"
      : `Leads ${plural(led.length)}${covered.length > 0 ? `, covers ${plural(covered.length)}` : ""}`
    : undefined;
  const rolesFact = (pick: "default" | "adhoc", none: string) =>
    roles.isError ? (
      <FactValue quiet>Could not be loaded</FactValue>
    ) : !roles.data ? (
      <FactValue quiet>Loading...</FactValue>
    ) : (
      classLinks(pick === "default" ? led : covered, none)
    );

  const sameLogin =
    !!teacher.linkedUserEmail &&
    String(teacher.linkedUserEmail).trim().toLowerCase() === String(teacher.email ?? "").trim().toLowerCase();
  const facts: ProfileFact[] = [
    { id: "leads", label: "Leads", value: rolesFact("default", "No class as default teacher") },
    { id: "covers", label: "Also covers", value: rolesFact("adhoc", "None") },
    { id: "rate", label: "Pay rate", value: <FactValue>{describeRate(teacher)}</FactValue> },
    {
      id: "sign-in",
      label: "Sign-in",
      value: (
        <SignInValue
          linked={!!teacher.user_id}
          email={teacher.linkedUserEmail}
          lookupFailed={teacher.linkedUserLookupFailed}
          sameAsLabel={sameLogin ? "The e-mail above" : undefined}
        />
      ),
    },
  ];

  const decisions = teacherDecisions(teacher, {
    isZero: effectiveRateVnd(teacher) <= 0,
    words: describeRate(teacher),
  });
  const onDecision = (action: DecisionAction) => {
    if (action.kind === "tab") setTab(action.tab);
    else if (action.kind === "edit") setShowEditDrawer(true);
    else if (action.kind === "link") setShowLinkDialog(true);
  };

  return (
    <Layout title={teacher.full_name}>
      {/* Room for the floating tools button on a phone. The entrance is the header's. */}
      <Page variant="workspace" enter={false} className="pb-24 sm:pb-16">
        <ProfileArrival key={teacher.id} id={`teacher:${teacher.id}`}>
          <ProfileHeader
            back={back}
            eyebrow="Teacher"
            name={teacher.full_name}
            carryName={`teacher-${teacher.id}`}
            avatar={
              <Avatar className="h-14 w-14 shrink-0 ring-1 ring-hec-line">
                <AvatarImage src={getAvatarUrl(teacher.avatar_url) || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-hec-sunken text-hec-h3 text-hec-ink-soft">
                  {initialsOf(teacher.full_name)}
                </AvatarFallback>
              </Avatar>
            }
            status={status}
            summary={summary}
            meta={
              teacher.email || teacher.phone || shortDate(teacher.updated_at) ? (
                <>
                  {teacher.email ? (
                    <span className="min-w-0 break-all">
                      <span className="text-hec-ink-faint">Email </span>
                      <span className="text-hec-ink">{teacher.email}</span>
                    </span>
                  ) : null}
                  {teacher.phone ? (
                    <span>
                      <span className="text-hec-ink-faint">Phone </span>
                      <span className="text-hec-ink">{teacher.phone}</span>
                    </span>
                  ) : null}
                  {shortDate(teacher.updated_at) ? (
                    <span>
                      <span className="text-hec-ink-faint">Updated </span>
                      <span className="text-hec-ink">{shortDate(teacher.updated_at)}</span>
                    </span>
                  ) : null}
                </>
              ) : undefined
            }
            facts={facts}
            actions={
              <>
                {/* The page's one filled action, as on the student's profile. */}
                <Button onClick={() => setShowEditDrawer(true)}>
                  <Edit className="h-4 w-4" aria-hidden="true" />
                  Edit teacher
                </Button>
                <Button variant="quiet" onClick={() => setShowLinkDialog(true)}>
                  <LinkIcon className="h-4 w-4" aria-hidden="true" />
                  {teacher.user_id ? "Manage link" : "Connect to user"}
                </Button>
              </>
            }
            decisions={decisions}
            onDecision={onDecision}
          />

          <ArrivalBeat index={4}>
            <UnderlineTabs label="Teacher sections" items={TAB_ITEMS} value={tab} onValueChange={setTab} listClassName={TAB_STRIP_EDGE_CUE}>
              <UnderlineTabsContent value="overview">
                <TeacherProfileOverview teacherId={teacher.id} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="classes">
                <TeacherProfileClasses teacherId={teacher.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="schedule">
                <TeacherProfileSchedule teacherId={teacher.id} selectedMonth={selectedMonth} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="payroll">
                <TeacherProfilePayroll teacherId={teacher.id} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="files">
                <TeacherProfileFilesNotes teacherId={teacher.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="profile">
                <TeacherProfileEdit teacherId={teacher.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="audit">
                <TeacherProfileAudit teacherId={teacher.id} />
              </UnderlineTabsContent>

              <UnderlineTabsContent value="diagnostics">
                <PdfExportLogCard />
              </UnderlineTabsContent>
            </UnderlineTabs>
          </ArrivalBeat>
        </ProfileArrival>

        {showEditDrawer && (
          <TeacherEditDrawer
            teacher={teacher}
            onClose={() => setShowEditDrawer(false)}
          />
        )}

        {showLinkDialog && (
          <TeacherLinkDialog
            teacher={teacher}
            onClose={() => setShowLinkDialog(false)}
            onSuccess={() => {
              setShowLinkDialog(false);
              window.location.reload();
            }}
          />
        )}
      </Page>
    </Layout>
  );
};

export default TeacherProfile;
