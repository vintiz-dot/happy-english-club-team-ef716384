import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { StudentProfileProvider } from "./contexts/StudentProfileContext";
import { AgeBandRoot } from "@/hooks/useAgeBand";
import { TimerProvider } from "./contexts/TimerContext";
import { NoiseMeterProvider } from "./contexts/NoiseMeterContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { StartupGuard } from "./components/StartupGuard";
import { OfflineFallback } from "./components/OfflineFallback";
import { OfflineNotice, useOnline } from "./components/OfflineNotice";
import { Suspense, lazy, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { lazyRetry } from "./lib/lazyRetry";
import { hookPreloadErrors } from "./lib/chunkReload";
import { AppLoader } from "./components/AppLoader";
import { NavProgress } from "./components/NavProgress";
import { RouteFallback } from "./components/RouteFallback";
import { desktopPrint, isDesktop } from "./lib/desktop";
const AnnouncementRenderer = lazyRetry(() => import("./components/announcements/AnnouncementRenderer").then((m) => ({ default: m.AnnouncementRenderer })));
const RecorderBoot = lazyRetry(() => import("./components/recorder/RecorderBoot").then((m) => ({ default: m.RecorderBoot })));
// 1 Dec 2026: Class highlights clips upload in the background from any page (src/lib/highlightUploads); this keeps the queue running.
const HighlightUploadsBoot = lazyRetry(() => import("./components/classHighlights/HighlightUploadsBoot").then((m) => ({ default: m.HighlightUploadsBoot })));
// Lark mic imports outlive their page (2 Dec 2026): src/lib/larkImports, started at sign-in like the highlight clips.
const LarkImportsBoot = lazyRetry(() => import("./components/recorder/LarkImportsBoot").then((m) => ({ default: m.LarkImportsBoot })));
// The classroom laptop's desktop app only (src/lib/desktop.ts): the Lark mics card (tick the transmitters, Read, Upload).
const DesktopLarkMics = lazyRetry(() => import("./components/recorder/DesktopLarkMics").then((m) => ({ default: m.DesktopLarkMics })));
// The classroom laptop says which app version it runs, for Admin > Fix it (8 Dec 2026). Only inside the app.
const DesktopCheckin = lazyRetry(() => import("./components/desktop/DesktopCheckin").then((m) => ({ default: m.DesktopCheckin })));
// Inside an HEC Classroom that can print: each lesson's papers before it starts (owner, 10 Dec 2026).
const DesktopPrintAutopilot = lazyRetry(() => import("./components/desktop/DesktopPrintAutopilot").then((m) => ({ default: m.DesktopPrintAutopilot })));
/** Points and attendance kept on this device while the server does not answer, sent by themselves (9 Dec 2026). */
const ClassroomOutbox = lazyRetry(() => import("./components/classroom-tools/ClassroomOutbox").then((m) => ({ default: m.ClassroomOutbox })));
/** Wipes TA lesson packs, decks, and resources from device storage and query cache 48 hours after class ends (26 Dec 2026). */
const TaMaterialExpiryBoot = lazyRetry(() => import("./components/ta/TaMaterialExpiryBoot").then((m) => ({ default: m.TaMaterialExpiryBoot })));
// Checkpoint 7 review (mobile sign-in performance): the profile picker (and the family copy it reads) is its own chunk,
// and it, the announcements and the recorder's boot mount from the first sign-in on: a signed-out first visit (the
// sign-in page) downloads none of them. They stay mounted after a sign-out, so each still sees the user go.
const ProfilePicker = lazyRetry(() => import("./components/ProfilePicker"));
function AfterSignIn({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (user) setSeen(true);
  }, [user]);
  return seen || user ? <>{children}</> : null;
}
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { dropFirstPaint, isFirstPaintPath } from "@/lib/firstPaint";
import { IvoryScope } from "@/components/theme/IvoryScope";
import { VoiceAwardProvider, useVoiceAward } from "./contexts/VoiceAwardContext";

// Lazy-load every route — keeps initial bundle small and speeds up navigation
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const ClaimAccess = lazy(() => import("./pages/ClaimAccess"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ParentVideos = lazy(() => import("./pages/ParentVideos"));
const ParentReports = lazy(() => import("./pages/ParentReports"));
const CalendarLink = lazy(() => import("./pages/CalendarLink"));
const ZaloConnect = lazy(() => import("./pages/ZaloConnect"));
const PublicDiagnosticTest = lazy(() => import("./pages/PublicDiagnosticTest"));
const ReceptionFeedback = lazy(() => import("./pages/ReceptionFeedback"));
const TeacherVideoDashboard = lazy(() => import("./pages/TeacherVideoDashboard"));
const Students = lazy(() => import("./pages/Students"));
const StudentDetail = lazy(() => import("./pages/StudentDetail"));
const Teachers = lazy(() => import("./pages/Teachers"));
const Classes = lazy(() => import("./pages/Classes"));
const Schedule = lazy(() => import("./pages/Schedule"));
const Families = lazy(() => import("./pages/Families"));
const FamilyDetail = lazy(() => import("./pages/FamilyDetail"));
const Admin = lazy(() => import("./pages/Admin"));
const ClassDetail = lazy(() => import("./pages/ClassDetail"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const TeacherClassDetail = lazy(() => import("./pages/TeacherClassDetail"));
const ClassBoardWindow = lazy(() => import("./pages/ClassBoardWindow"));
const BoardPreview = lazy(() => import("./pages/BoardPreview"));
const GamesPreview = lazy(() => import("./pages/GamesPreview"));
const StudentGames = lazy(() => import("./pages/StudentGames"));
const TeacherSpeakGames = lazy(() => import("./pages/TeacherSpeakGames"));
const TeacherGames = lazy(() => import("./pages/TeacherGames"));
const TeacherPayroll = lazy(() => import("./pages/TeacherPayroll"));
const TeacherAttendance = lazy(() => import("./pages/TeacherAttendance"));
const TeacherAssignments = lazy(() => import("./pages/TeacherAssignments"));
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const TeacherDashboard = lazy(() => import("./pages/TeacherDashboard"));
const TeacherLeaderboards = lazy(() => import("./pages/TeacherLeaderboards"));
const StudentAssignments = lazy(() => import("./pages/StudentAssignments"));
const Tuition = lazy(() => import("./pages/Tuition"));
const TeacherProfile = lazy(() => import("./pages/TeacherProfile"));
const StudentJournal = lazy(() => import("./pages/StudentJournal"));
const TeacherJournal = lazy(() => import("./pages/TeacherJournal"));
const TeacherExamReports = lazy(() => import("./pages/TeacherExamReports"));
const TeacherLevelDefense = lazy(() => import("./pages/TeacherLevelDefense"));
const TeacherResources = lazy(() => import("./pages/TeacherResources"));
const StudentResources = lazy(() => import("./pages/StudentResources"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Vocabulary = lazy(() => import("./pages/Vocabulary"));
const TeacherVocabularyAudit = lazy(() => import("./pages/TeacherVocabularyAudit"));
const TeacherBooks = lazy(() => import("./pages/TeacherBooks"));
const TeacherLanguageSupport = lazy(() => import("./pages/TeacherLanguageSupport"));
const TeacherLessonReports = lazy(() => import("./pages/TeacherLessonReports"));
const TeacherLessonReportReview = lazy(() => import("./pages/TeacherLessonReportReview"));
const LessonHighlightsReview = lazy(() => import("./pages/LessonHighlightsReview"));
// The class report and the lesson report are one page now (25 Nov 2026).
const ClassReportRedirect = () => { const { sessionId } = useParams(); return <Navigate to={`/teacher/lesson-report/${sessionId}`} replace />; };
const TranscriptMatching = lazy(() => import("./pages/TranscriptMatching"));
const TeacherClassReports = lazy(() => import("./pages/TeacherClassReports"));
const SpeakingJourney = lazy(() => import("./pages/SpeakingJourney"));
const TeacherLessons = lazy(() => import("./pages/TeacherLessons"));
const LessonPacks = lazy(() => import("./pages/LessonPacks"));
const LessonPack = lazy(() => import("./pages/LessonPack"));
const TeacherPhoneMic = lazy(() => import("./pages/TeacherPhoneMic"));
const LessonSpeakers = lazy(() => import("./pages/LessonSpeakers"));
const VoiceRollCall = lazy(() => import("./pages/VoiceRollCall"));
const AdminVoiceTestSet = lazy(() => import("./pages/AdminVoiceTestSet"));
const TeacherSmartUpload = lazy(() => import("./pages/TeacherSmartUpload"));
const StudentMyWork = lazy(() => import("./pages/StudentMyWork"));
const StudentClassGallery = lazy(() => import("./pages/StudentClassGallery"));
const AdminStudentWork = lazy(() => import("./pages/AdminStudentWork"));
const TeacherStudentWorks = lazy(() => import("./pages/TeacherStudentWorks"));
const TeacherHighlights = lazy(() => import("./pages/TeacherHighlights"));
const StudentVideos = lazy(() => import("./pages/StudentVideos"));
const StudentRecord = lazy(() => import("./pages/StudentRecord"));
const StudentPictureReader = lazy(() => import("./pages/StudentPictureReader"));
const StudentLessons = lazy(() => import("./pages/StudentLessons"));
const StudentLessonDetail = lazy(() => import("./pages/StudentLessonDetail"));
const StudentLessonReports = lazy(() => import("./pages/StudentLessonReports"));
const MyJourney = lazy(() => import("./pages/MyJourney"));
const StudentDefendLevel = lazy(() => import("./pages/StudentDefendLevel"));
const StudentDiagnosticTest = lazy(() => import("./pages/StudentDiagnosticTest"));
const FamilyDashboard = lazy(() => import("./pages/FamilyDashboard"));
const TuitionReviewQueue = lazy(() =>
  import("./components/admin/TuitionReviewQueue").then((m) => ({ default: m.TuitionReviewQueue }))
);
// Enrolment requests (a family asking for a class) were mounted only in an unimported StudentsTab, so the
// admin alert "pending enrollment requests" led nowhere (Project Aurelia T11). The manager on its own admin page,
// inside the shell, under its own page heading (review R2 M5: it had none); the manager draws its loading / empty /
// failed states. Its own page file, so the visual preview mounts the real page instead of re-drawing it.
const EnrollmentRequestsPage = lazy(() => import("./pages/EnrollmentRequests"));
const WebsiteSignupsPage = lazy(() => import("./pages/WebsiteSignups"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
      gcTime: 5 * 60_000,
    },
  },
});

// 23 Nov 2026: a stale chunk after a deploy reloads the same URL once (src/lib/chunkReload.ts), never a redirect.
hookPreloadErrors();

/** A page that fails shows its error in place; moving to another route clears it. */
function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

function AppContent() {
  // Going offline never unmounts the app (Aurelia T11 round 2): a lesson being recorded, homework being typed and
  // an unsaved form stay on the page, under OfflineNotice; reads show their own failed states and react-query
  // retries them when the browser is back online. Nothing reloads on reconnect (useNetworkStatus, which reloaded
  // the page, is no longer used here). The full offline screen is only for a COLD start with no connection: the
  // app was never mounted, so nothing is lost, and the page reloads at the same address once a connection returns.
  const online = useOnline();
  const [coldOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  useEffect(() => {
    if (coldOffline && online) window.location.reload();
  }, [coldOffline, online]);

  if (coldOffline) {
    return <OfflineFallback />;
  }

  return (
    <StudentProfileProvider>
      <OfflineNotice online={online} />
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <FirstPaintGuard />
            {/* Voice points ("HEC add 30 to Minh for writing"): staff only; the listener loads when switched on. */}
            <VoiceAwardProvider>
            <Suspense fallback={null}><StaffVoiceAwardOverlay /></Suspense>
            {/* The "Ivory" design system on migrated routes + the theme choice (src/lib/ivoryScope.ts) */}
            <IvoryScope>
            <NavProgress />
            <AfterSignIn>
              <Suspense fallback={null}><ProfilePicker /></Suspense>
              <Suspense fallback={null}><AnnouncementRenderer /></Suspense>
              <Suspense fallback={null}><RecorderBoot /></Suspense>
              <Suspense fallback={null}><ClassroomOutbox /></Suspense>
              <Suspense fallback={null}><HighlightUploadsBoot /></Suspense>
              <Suspense fallback={null}><LarkImportsBoot /></Suspense>
              <Suspense fallback={null}><TaMaterialExpiryBoot /></Suspense>
              {isDesktop() && <Suspense fallback={null}><DesktopLarkMics /></Suspense>}
              {isDesktop() && <Suspense fallback={null}><DesktopCheckin /></Suspense>}
              {desktopPrint() && <Suspense fallback={null}><DesktopPrintAutopilot /></Suspense>}
            </AfterSignIn>
            {/* The selected child's age band, readable by every page (src/hooks/useAgeBand.tsx). Draws nothing. */}
            <AgeBandRoot>
            <StartupGuard>
              <RouteErrorBoundary>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/reset-password" element={<ResetPassword />} />
                  {/* Public: families arrive here from a printed access card.
                      Whoever lands here is locked out, so there is no session
                      to check — the hardening is in redeem-access-code. */}
                  <Route path="/claim" element={<ClaimAccess />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  {/* Public: a parent's secret link to their child's approved videos. */}
                  <Route path="/watch/:token" element={<ParentVideos />} />
                  {/* Public: a parent's secret link to their child's lesson reports (the Zalo message's button). */}
                  <Route path="/r/:token" element={<ParentReports />} />
                  {/* Public: a calendar link's page, from the class's Zalo group or the app: one tap adds it to the phone's calendar. */}
                  <Route path="/cal/:token" element={<CalendarLink />} />
                  <Route path="/z/:key" element={<ZaloConnect />} />
                  {/* Public: a prospective or walk-in student's 1-time adaptive diagnostic placement test link. */}
                  <Route path="/diagnostic/:token" element={<PublicDiagnosticTest />} />
                  <Route path="/feedback" element={<ReceptionFeedback />} />
                  <Route path="/teacher/videos" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherVideoDashboard /></ProtectedRoute>} />
                  <Route path="/lesson-packs" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><LessonPacks /></ProtectedRoute>} />
                  <Route path="/lesson-pack/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><LessonPack /></ProtectedRoute>} />

                  {/* Admin-only routes */}
                  <Route path="/students" element={<ProtectedRoute allowedRole="admin"><Students /></ProtectedRoute>} />
                  <Route path="/students/:id" element={<ProtectedRoute allowedRole={["admin", "teacher"]}><StudentDetail /></ProtectedRoute>} />
                  <Route path="/teachers" element={<ProtectedRoute allowedRole="admin"><Teachers /></ProtectedRoute>} />
                  <Route path="/teachers/assistants/:id" element={<ProtectedRoute allowedRole="admin"><TeacherProfile staffKind="assistant" /></ProtectedRoute>} />
                  <Route path="/teachers/:id" element={<ProtectedRoute allowedRole="admin"><TeacherProfile /></ProtectedRoute>} />
                  <Route path="/classes" element={<ProtectedRoute allowedRole="admin"><Classes /></ProtectedRoute>} />
                  <Route path="/families" element={<ProtectedRoute allowedRole="admin"><Families /></ProtectedRoute>} />
                  <Route path="/families/:id" element={<ProtectedRoute allowedRole="admin"><FamilyDetail /></ProtectedRoute>} />
                  <Route path="/admin" element={<ProtectedRoute allowedRole="admin"><Admin /></ProtectedRoute>} />
                  <Route path="/admin/classes/:id" element={<ProtectedRoute allowedRole="admin"><ClassDetail /></ProtectedRoute>} />
                  <Route path="/admin/tuition-review" element={<ProtectedRoute allowedRole="admin"><TuitionReviewQueue /></ProtectedRoute>} />
                  <Route path="/admin/enrollment-requests" element={<ProtectedRoute allowedRole="admin"><EnrollmentRequestsPage /></ProtectedRoute>} />
                  <Route path="/admin/website-signups" element={<ProtectedRoute allowedRole="admin"><WebsiteSignupsPage /></ProtectedRoute>} />
                  <Route path="/students/:id/tuition" element={<ProtectedRoute allowedRole="admin"><Tuition /></ProtectedRoute>} />

                  {/* Teacher routes */}
                  <Route path="/teacher/dashboard" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherDashboard /></ProtectedRoute>} />
                  {/* Made-up children only: no sign-in, nothing read from the database. */}
                  <Route path="/board-preview/:style" element={<BoardPreview />} />
                  {/* The home games for a teacher to try: nothing read from the database, nothing saved. Staff only
                      (owner, 11 Dec 2026: only the teacher assigns a game, so no child reaches one by an address). */}
                  <Route path="/games-preview" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><GamesPreview /></ProtectedRoute>} />
                  <Route path="/board-window/:classId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><ClassBoardWindow /></ProtectedRoute>} />
                  <Route path="/teacher/classes/:id" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherClassDetail /></ProtectedRoute>} />
                  <Route path="/teacher/payroll" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherPayroll /></ProtectedRoute>} />
                  <Route path="/teacher/attendance" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherAttendance /></ProtectedRoute>} />
                  <Route path="/teacher/assignments" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherAssignments /></ProtectedRoute>} />
                  <Route path="/teacher/journal" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherJournal /></ProtectedRoute>} />
                  <Route path="/teacher/exam-reports" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherExamReports /></ProtectedRoute>} />
                  <Route path="/teacher/level-defense" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherLevelDefense /></ProtectedRoute>} />
                  <Route path="/teacher/arcade" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherGames /></ProtectedRoute>} />
                  <Route path="/teacher/speak-games" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherSpeakGames /></ProtectedRoute>} />
                  <Route path="/teacher/leaderboards" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherLeaderboards /></ProtectedRoute>} />
                  <Route path="/teacher/resources" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherResources /></ProtectedRoute>} />
                  <Route path="/teacher/vocabulary-audit" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherVocabularyAudit /></ProtectedRoute>} />
                  <Route path="/teacher/books" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherBooks /></ProtectedRoute>} />
                  <Route path="/teacher/language-support" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherLanguageSupport /></ProtectedRoute>} />
                  {/* Lesson monitor pilot (D-28): the lesson's teacher only; the database lets nobody else read a report. */}
                  <Route path="/teacher/lesson-reports" element={<ProtectedRoute allowedRole={["teacher"]}><TeacherLessonReports /></ProtectedRoute>} />
                  <Route path="/teacher/class-reports" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherClassReports /></ProtectedRoute>} />
                  <Route path="/teacher/speaking-journey" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><SpeakingJourney /></ProtectedRoute>} />
                  <Route path="/teacher/lesson-report/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherLessonReportReview /></ProtectedRoute>} />
                  <Route path="/teacher/lesson-highlights/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><LessonHighlightsReview /></ProtectedRoute>} />
                  <Route path="/class-report/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><ClassReportRedirect /></ProtectedRoute>} />
                  <Route path="/transcript-matching" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TranscriptMatching /></ProtectedRoute>} />
                  <Route path="/teacher/speakers" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><LessonSpeakers /></ProtectedRoute>} />
                  <Route path="/teacher/speakers/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><LessonSpeakers /></ProtectedRoute>} />
                  <Route path="/teacher/voice-roll-call" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><VoiceRollCall /></ProtectedRoute>} />
                  <Route path="/teacher/voice-roll-call/:sessionId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><VoiceRollCall /></ProtectedRoute>} />
                  <Route path="/teacher/voice-roll-call/class/:classId" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><VoiceRollCall /></ProtectedRoute>} />
                  <Route path="/teacher/recorder"element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherLessons /></ProtectedRoute>} />
                  <Route path="/teacher/recorder/phone" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherPhoneMic /></ProtectedRoute>} />
                  {/* Student works gallery: admin sees all; a teacher only their own window (database functions decide). */}
                  <Route path="/admin/student-work" element={<ProtectedRoute allowedRole="admin"><AdminStudentWork /></ProtectedRoute>} />
                  {/* The hand-checked test set for naming by voice (11 Dec 2026): admins answer who speaks in short moments of kept lessons. */}
                  <Route path="/admin/voice-test-set" element={<ProtectedRoute allowedRole="admin"><AdminVoiceTestSet /></ProtectedRoute>} />
                  <Route path="/teacher/highlights" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherHighlights /></ProtectedRoute>} />
                  <Route path="/teacher/my-student-works" element={<ProtectedRoute allowedRole="teacher"><TeacherStudentWorks /></ProtectedRoute>} />
                  <Route path="/teacher/smart-upload" element={<ProtectedRoute allowedRole={["teacher", "admin"]}><TeacherSmartUpload /></ProtectedRoute>} />
                  <Route path="/teacher/transcripts" element={<Navigate to="/teacher/recorder?tab=transcripts" replace />} />

                  {/* Student routes */}
                  <Route path="/student/dashboard" element={<StudentDashboard />} />
                  <Route path="/student/assignments" element={<StudentAssignments />} />
                  <Route path="/student/journal" element={<StudentJournal />} />
                  <Route path="/student/resources" element={<StudentResources />} />
                  <Route path="/student/my-work" element={<StudentMyWork />} />
                  <Route path="/student/class-gallery" element={<StudentClassGallery />} />
                  <Route path="/student/videos" element={<StudentVideos />} />
                  <Route path="/student/record" element={<StudentRecord />} />
                  <Route path="/student/language-support" element={<StudentPictureReader />} />
                  <Route path="/student/lessons" element={<StudentLessons />} />
                  <Route path="/student/lessons/:id" element={<StudentLessonDetail />} />
                  <Route path="/student/lesson-reports" element={<StudentLessonReports />} />
                  <Route path="/student/journey" element={<MyJourney />} />
                  <Route path="/student/defend-level" element={<StudentDefendLevel />} />
                  <Route path="/student/diagnostic" element={<StudentDiagnosticTest />} />
                  <Route path="/student/games" element={<StudentGames />} />
                  <Route path="/family/dashboard" element={<FamilyDashboard />} />

                  {/* Shared routes */}
                  <Route path="/schedule" element={<Schedule />} />
                  <Route path="/tuition" element={<Tuition />} />
                  <Route path="/vocabulary" element={<Vocabulary />} />
                  <Route path="/student/vocabulary" element={<Vocabulary />} />

                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              </RouteErrorBoundary>
            </StartupGuard>
            </AgeBandRoot>
            </IvoryScope>
            </VoiceAwardProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </StudentProfileProvider>
  );
}

/**
 * C12 (A41): sign-in's HTML first paint stands only for the sign-in page (and the bare address sent there), for a
 * signed-out visitor. Any other page, or anyone signed in (the bare address then draws a home or "Your account is being
 * set up", never the sign-in frame), removes it at once, before the browser paints; the sign-in frame removes it itself
 * when it mounts. Only its fields and Sign in work (C17), so it must never outstay the page it stands for: 15 s after
 * the app is running, it goes whatever is under it, keeping what was typed for the sign-in page when that arrives.
 */
function FirstPaintGuard() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  useLayoutEffect(() => {
    if (user || !isFirstPaintPath(pathname)) dropFirstPaint();
  }, [pathname, user]);
  useEffect(() => {
    const t = window.setTimeout(() => dropFirstPaint(true), 15_000);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}

const VoiceAwardOverlay = lazyRetry(() => import("./components/voiceAward/VoiceAwardOverlay").then((m) => ({ default: m.VoiceAwardOverlay })));
/** The board overlay plays saved voice awards, on staff screens only. */
function StaffVoiceAwardOverlay() {
  const { allowed } = useVoiceAward();
  return allowed ? <VoiceAwardOverlay /> : null;
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TimerProvider>
      <NoiseMeterProvider>
        <AppContent />
      </NoiseMeterProvider>
      </TimerProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
