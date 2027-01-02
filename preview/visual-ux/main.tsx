// Visual UX preview: the real pages and providers over a fake Supabase client
// (see vite.config.ts), so no sign-in and no real data.
//   ?screen=<id>   every id, its role, path and parameters: docs/project-aurelia/PREVIEW_SCREENS.md
//   original: student-home|student-homework|family|teacher|admin-overview|admin-tuition|admin-payroll|admin-dialogs ...
//   admin extras: &month=YYYY-MM (tuition, dialogs)  &period=closed (payroll)
//                 &part=counts (overview, state=error)  &dialog=close|payment (dialogs)
//   &state=ok|error|empty|loading   &theme=light|dark
import React, { Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { TimerProvider } from "@/contexts/TimerContext";
import { NoiseMeterProvider } from "@/contexts/NoiseMeterContext";
import { StudentProfileProvider } from "@/contexts/StudentProfileContext";
import { AuthProvider } from "@/hooks/useAuth";
import { AgeBandRoot } from "@/hooks/useAgeBand";
import { IvoryScope } from "@/components/theme/IvoryScope";
import { themeKey } from "@/lib/ivoryScope";
import "@/index.css";
import { ME, PATH_OF, ROLE_OF, SCREEN_DEF, STUDENT_ID, getScreen, getTheme } from "./fixtures";
import { FAMILY_CHILD_ID } from "./screens/family";

// A second createRoot on hot reload breaks the page; reload instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());

const screen = getScreen();
const theme = getTheme();
const knownScreen = Object.prototype.hasOwnProperty.call(PATH_OF, screen);
if (!knownScreen) console.error(`[preview:${screen}] unknown screen: see docs/project-aurelia/PREVIEW_SCREENS.md`);
const path = PATH_OF[screen] ?? PATH_OF["student-home"];

// Land on the page's real path (the Ivory scope is decided by it), keeping the query and adding the
// parameters the page needs to show this screen (an Admin tab, say) when the link does not give them.
{
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(SCREEN_DEF?.query ?? {})) if (!q.has(k)) q.set(k, v);
  SCREEN_DEF?.fixQuery?.(q);
  const search = "?" + q.toString();
  if (window.location.pathname !== path || window.location.search !== search) window.history.replaceState(null, "", path + search);
}

// A page whose tabs are not in its URL: press the asked tab once it is drawn (Radix Tabs activates on mousedown).
if (SCREEN_DEF?.pressTab) {
  const want = new URLSearchParams(window.location.search).get(SCREEN_DEF.pressTab);
  if (want) {
    const started = Date.now();
    const timer = window.setInterval(() => {
      const tab = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find((el) => (el.id ?? "").endsWith(`-trigger-${want}`));
      if (tab) {
        tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
        tab.click();
        window.clearInterval(timer);
      } else if (Date.now() - started > 10_000) {
        window.clearInterval(timer);
        console.error(`[preview:${screen}] no tab "${want}" appeared to press`);
      }
    }, 150);
  }
}
try {
  localStorage.setItem(themeKey(ME.userId), theme);
  localStorage.setItem("hec-theme-active", theme);
  if (ROLE_OF[screen] === "student") localStorage.setItem("selected_student_id", STUDENT_ID);
  else if (screen === "family" && new URLSearchParams(window.location.search).get("notif") !== null) localStorage.setItem("selected_student_id", "kid-khoi"); // so the bell reads (&notif=)
  else if (screen === "family-tuition") localStorage.setItem("selected_student_id", FAMILY_CHILD_ID);
  else localStorage.removeItem("selected_student_id");
  // C8 FAM (R11-FAMILY Major 1): &remember=<id> starts a family screen with that child remembered on the device, as
  // every family that has opened the home has (c7fam-homework&remember=kid-left: a child who has since left).
  const remember = new URLSearchParams(window.location.search).get("remember");
  if (remember && ROLE_OF[screen] === "family") localStorage.setItem("selected_student_id", remember);
} catch { /* private mode */ }

const StudentDashboard = lazy(() => import("@/pages/StudentDashboard"));
const StudentAssignments = lazy(() => import("@/pages/StudentAssignments"));
const FamilyDashboard = lazy(() => import("@/pages/FamilyDashboard"));
const TeacherDashboard = lazy(() => import("@/pages/TeacherDashboard"));
const TeacherClassDetail = lazy(() => import("@/pages/TeacherClassDetail"));
const GridPage = lazy(() => import("./GridPage"));
const AttendancePage = lazy(() => import("./AttendancePage"));
const DrawerPage = lazy(() => import("./DrawerPage"));
const VideoPage = lazy(() => import("./VideoPage"));
const SrsPage = lazy(() => import("./SrsPage"));
const StudentLessons = lazy(() => import("@/pages/StudentLessons"));
const StudentLessonDetail = lazy(() => import("@/pages/StudentLessonDetail"));
const StudentLessonReports = lazy(() => import("@/pages/StudentLessonReports"));
const StudentMyWork = lazy(() => import("@/pages/StudentMyWork"));
const StudentClassGallery = lazy(() => import("@/pages/StudentClassGallery"));
const StudentVideos = lazy(() => import("@/pages/StudentVideos"));
const StudentRecord = lazy(() => import("@/pages/StudentRecord"));
const StudentResources = lazy(() => import("@/pages/StudentResources"));
const StudentJournal = lazy(() => import("@/pages/StudentJournal"));
// C9 FAM (R12-FAMILY): &picker=1 on a family screen mounts the shell's "Who is this for?" picker as App.tsx does (it is
// mounted beside the routes, not by a page), so its dialog and its forgetting of a departed child can be seen. Off
// otherwise, so every other frame renders as before.
const PICKER = ROLE_OF[screen] === "family" && new URLSearchParams(window.location.search).get("picker") === "1";
const ProfilePicker = lazy(() => import("@/components/ProfilePicker"));
const StudentPictureReader = lazy(() => import("@/pages/StudentPictureReader"));
const StudentDefendLevel = lazy(() => import("@/pages/StudentDefendLevel"));
const TeacherAssignments = lazy(() => import("@/pages/TeacherAssignments"));
const TeacherAttendance = lazy(() => import("@/pages/TeacherAttendance"));
const TeacherSmartUpload = lazy(() => import("@/pages/TeacherSmartUpload"));
const TeacherPayroll = lazy(() => import("@/pages/TeacherPayroll"));
const Admin = lazy(() => import("@/pages/Admin"));
const Tuition = lazy(() => import("@/pages/Tuition"));
const AdminDialogs = lazy(() => import("./AdminDialogs"));
const AureliaKitPage = lazy(() => import("./AureliaKitPage"));
const AureliaMotionPage = lazy(() => import("./AureliaMotionPage"));
const AureliaLessonWorkspacePage = lazy(() => import("./AureliaLessonWorkspacePage"));
const RecordingCheckPage = lazy(() => import("./RecordingCheckPage"));
// Project Aurelia QA: the rebuilt pages (screens/*.ts)
const Auth = lazy(() => import("@/pages/Auth"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const ClaimAccess = lazy(() => import("@/pages/ClaimAccess"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const ParentReports = lazy(() => import("@/pages/ParentReports"));
const CalendarLink = lazy(() => import("@/pages/CalendarLink"));
const ZaloConnect = lazy(() => import("@/pages/ZaloConnect"));
const ParentVideos = lazy(() => import("@/pages/ParentVideos"));
const ReceptionFeedback = lazy(() => import("@/pages/ReceptionFeedback"));
const Students = lazy(() => import("@/pages/Students"));
const StudentDetail = lazy(() => import("@/pages/StudentDetail"));
const Teachers = lazy(() => import("@/pages/Teachers"));
const TeacherProfile = lazy(() => import("@/pages/TeacherProfile"));
const Families = lazy(() => import("@/pages/Families"));
const FamilyDetail = lazy(() => import("@/pages/FamilyDetail"));
const ClassDetail = lazy(() => import("@/pages/ClassDetail"));
const Classes = lazy(() => import("@/pages/Classes"));
const Schedule = lazy(() => import("@/pages/Schedule"));
const EnrollmentRequestsPage = lazy(() => import("./EnrollmentRequestsPage"));
const TeacherLessonReportReview = lazy(() => import("@/pages/TeacherLessonReportReview"));
const TeacherLessonReports = lazy(() => import("@/pages/TeacherLessonReports"));
const TeacherClassReports = lazy(() => import("@/pages/TeacherClassReports"));
const TeacherResources = lazy(() => import("@/pages/TeacherResources"));
const TeacherBooks = lazy(() => import("@/pages/TeacherBooks"));
const TeacherJournal = lazy(() => import("@/pages/TeacherJournal"));
const TeacherExamReports = lazy(() => import("@/pages/TeacherExamReports"));
const TeacherLanguageSupport = lazy(() => import("@/pages/TeacherLanguageSupport"));
const TeacherVocabularyAudit = lazy(() => import("@/pages/TeacherVocabularyAudit"));
const TeacherLeaderboards = lazy(() => import("@/pages/TeacherLeaderboards"));
// Voice (1 Dec 2026, screens/voice.ts): the roll call / daily reading page, and the app's voice points provider (the
// header pill and the account menu's section read it). Only the voice-* screens get the provider, so every other
// screen renders exactly as before.
const VoiceRollCall = lazy(() => import("@/pages/VoiceRollCall"));
const AdminVoiceTestSet = lazy(() => import("@/pages/AdminVoiceTestSet"));
const TeacherHighlights = lazy(() => import("@/pages/TeacherHighlights"));
const VOICE_SCREEN = screen.startsWith("voice-");
const VoiceAwardProvider = lazy(() => import("@/contexts/VoiceAwardContext").then((m) => ({ default: m.VoiceAwardProvider })));
const MaybeVoiceAward = ({ children }: { children: React.ReactNode }) =>
  VOICE_SCREEN ? <Suspense fallback={null}><VoiceAwardProvider>{children}</VoiceAwardProvider></Suspense> : <>{children}</>;

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 60_000 } },
});

// C4 FAM: the preview's own handle on the cache (screens/c4fam.ts asks the shell's roster again at once).
(window as any).__hecPreviewQueryClient = queryClient;

// Admin's tab comes from the URL (?tab=), except the two original screens that pass it in.
const adminTab = screen === "admin-payroll" ? "payroll" : screen === "admin-overview" ? "overview" : undefined;

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <TimerProvider>
    <NoiseMeterProvider>
    <StudentProfileProvider>
      <TooltipProvider>
        <Toaster />
        <BrowserRouter>
          <AuthProvider>
            <MaybeVoiceAward>
            <AgeBandRoot>
            <IvoryScope>
              {PICKER ? <Suspense fallback={null}><ProfilePicker /></Suspense> : null}
              <Suspense fallback={null}>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/reset-password" element={<ResetPassword />} />
                  <Route path="/claim" element={<ClaimAccess />} />
                  <Route path="/r/:token" element={<ParentReports />} />
                  <Route path="/cal/:token" element={<CalendarLink />} />
                  <Route path="/z/:key" element={<ZaloConnect />} />
                  <Route path="/watch/:token" element={<ParentVideos />} />
                  <Route path="/feedback" element={<ReceptionFeedback />} />
                  <Route path="/students" element={<Students />} />
                  <Route path="/students/:id" element={<StudentDetail />} />
                  <Route path="/teachers" element={<Teachers />} />
                  <Route path="/teachers/:id" element={<TeacherProfile />} />
                  <Route path="/families" element={<Families />} />
                  <Route path="/families/:id" element={<FamilyDetail />} />
                  <Route path="/admin/classes/:id" element={<ClassDetail />} />
                  <Route path="/classes" element={<Classes />} />
                  <Route path="/admin/enrollment-requests" element={<EnrollmentRequestsPage />} />
                  <Route path="/schedule" element={<Schedule />} />
                  <Route path="/teacher/lesson-report/:sessionId" element={<TeacherLessonReportReview />} />
                  <Route path="/teacher/lesson-reports" element={<TeacherLessonReports />} />
                  <Route path="/teacher/class-reports" element={<TeacherClassReports />} />
                  <Route path="/teacher/resources" element={<TeacherResources />} />
                  <Route path="/teacher/books" element={<TeacherBooks />} />
                  <Route path="/teacher/journal" element={<TeacherJournal />} />
                  <Route path="/teacher/exam-reports" element={<TeacherExamReports />} />
                  <Route path="/teacher/language-support" element={<TeacherLanguageSupport />} />
                  <Route path="/teacher/vocabulary-audit" element={<TeacherVocabularyAudit />} />
                  <Route path="/teacher/leaderboards" element={<TeacherLeaderboards />} />
                  <Route path="/teacher/voice-roll-call/:sessionId" element={<VoiceRollCall />} />
                  <Route path="/admin/voice-test-set" element={<AdminVoiceTestSet />} />
                  <Route path="/teacher/highlights" element={<TeacherHighlights />} />
                  <Route path="/student/dashboard" element={<StudentDashboard />} />
                  <Route path="/student/assignments" element={<StudentAssignments />} />
                  <Route path="/family/dashboard" element={<FamilyDashboard />} />
                  <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
                  <Route path="/teacher/classes/:id" element={<TeacherClassDetail />} />
                  <Route path="/teacher/grid" element={<GridPage />} />
                  <Route path="/teacher/attendance" element={<TeacherAttendance />} />
                  <Route path="/teacher/attendance-hub" element={<AttendancePage />} />
                  <Route path="/teacher/drawer" element={<DrawerPage />} />
                  <Route path="/teacher/assignments" element={<TeacherAssignments />} />
                  <Route path="/teacher/video" element={<VideoPage />} />
                  <Route path="/student/srs" element={<SrsPage />} />
                  <Route path="/student/lessons" element={<StudentLessons />} />
                  <Route path="/student/lessons/:id" element={<StudentLessonDetail />} />
                  <Route path="/student/lesson-reports" element={<StudentLessonReports />} />
                  <Route path="/student/my-work" element={<StudentMyWork />} />
                  <Route path="/student/class-gallery" element={<StudentClassGallery />} />
                  <Route path="/student/videos" element={<StudentVideos />} />
                  <Route path="/student/record" element={<StudentRecord />} />
                  <Route path="/student/resources" element={<StudentResources />} />
                  <Route path="/student/journal" element={<StudentJournal />} />
                  <Route path="/student/language-support" element={<StudentPictureReader />} />
                  <Route path="/student/defend-level" element={<StudentDefendLevel />} />
                  <Route path="/teacher/smart-upload" element={<TeacherSmartUpload />} />
                  <Route path="/teacher/payroll" element={<TeacherPayroll />} />
                  <Route path="/admin" element={<Admin defaultTab={adminTab} />} />
                  <Route path="/tuition" element={screen === "admin-dialogs" ? <AdminDialogs /> : <Tuition />} />
                  <Route path="/aurelia/kit" element={<AureliaKitPage />} />
                  <Route path="/aurelia/motion" element={<AureliaMotionPage />} />
                  <Route path="/aurelia/lesson-workspace" element={<AureliaLessonWorkspacePage />} />
                  <Route path="/aurelia/recording-check" element={<RecordingCheckPage />} />
                  {/* not-found renders the app's own page for an unknown path; every other screen returns to its own */}
                  <Route path="*" element={screen === "not-found" ? <NotFound /> : <Navigate to={path + window.location.search} replace />} />
                </Routes>
              </Suspense>
            </IvoryScope>
            </AgeBandRoot>
            </MaybeVoiceAward>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </StudentProfileProvider>
    </NoiseMeterProvider>
    </TimerProvider>
  </QueryClientProvider>,
);
