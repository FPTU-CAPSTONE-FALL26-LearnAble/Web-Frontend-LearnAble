import { createBrowserRouter, Navigate, useParams, type RouteObject } from "react-router";
import { lazy, Suspense, type ReactNode } from "react";
import { AppLayout } from "@/app/AppLayout";
import { LocaleRoot } from "@/app/LocaleRoot";
import { RequireAuth } from "@/features/auth/components/RequireAuth";
import { RequireStudent } from "@/features/auth/components/RequireStudent";
import { LoginRoute } from "@/features/auth/routes/LoginRoute";
import { StudentLoginRoute } from "@/features/auth/routes/StudentLoginRoute";
import { GuestDisplayScope } from "@/features/auth/components/GuestDisplayScope";
import { AccessibilityCard } from "@/features/accessibility/components/AccessibilityCard";
import { ForgotPasswordRoute } from "@/features/auth/routes/ForgotPasswordRoute";
import { AccessibilitySettingsRoute } from "@/features/accessibility/routes/AccessibilitySettingsRoute";
import { StudentHomeRoute } from "@/features/home/routes/StudentHomeRoute";
import { PersonalShortcutsRoute } from "@/features/accessibility/routes/PersonalShortcutsRoute";
import { PracticeListRoute } from "@/features/practice/routes/PracticeListRoute";
import { PracticeAttemptRoute } from "@/features/practice/routes/PracticeAttemptRoute";
import { PracticeResultRoute } from "@/features/practice/routes/PracticeResultRoute";
import { PracticeHistoryRoute, PracticePaperRoute } from "@/features/practice/routes/PracticePaperRoutes";
import { SelfPacedAttemptRoute } from "@/features/practice/routes/SelfPacedAttemptRoute";
import { SelfPacedResultRoute } from "@/features/practice/routes/SelfPacedResultRoute";
import { InputPracticeRoute } from "@/features/practice/routes/InputPracticeRoute";
import { SelfPacedPracticeProvider } from "@/features/practice/selfPaced/scope";
import { AssistantRoute } from "@/features/assistant/routes/AssistantRoute";
import { LearnRoute } from "@/features/learn/routes/LearnRoute";
import { StudentProfileRoute } from "@/features/profile/routes/StudentProfileRoute";
import { StudentChangePasswordRoute } from "@/features/profile/routes/StudentChangePasswordRoute";
import { ChangePasswordRoute } from "@/features/shared/account/ChangePasswordRoute";
import { LearnReaderRoute } from "@/features/learn/routes/LearnReaderRoute";
import { ProgressRoute } from "@/features/progress/routes/ProgressRoute";
import { ResultsListRoute } from "@/features/results/routes/ResultsListRoute";
import { ResultDetailRoute } from "@/features/results/routes/ResultDetailRoute";
import { LecturerLayout } from "@/features/lecturer/shell/LecturerLayout";
import { RequireLecturer } from "@/features/lecturer/shell/RequireLecturer";
import { LecturerDashboardRoute } from "@/features/lecturer/dashboard/routes/LecturerDashboardRoute";
import { QuestionBankRoute } from "@/features/lecturer/questions/routes/QuestionBankRoute";
import { ImportQuestionsRoute } from "@/features/lecturer/questions/routes/ImportQuestionsRoute";
const CreateQuestionRoute = lazy(() =>
  import("@/features/lecturer/questions/routes/CreateQuestionRoute").then(
    (module) => ({
      default: module.CreateQuestionRoute,
    }),
  ),
);
import { LearningMaterialsRoute } from "@/features/lecturer/materials/routes/LearningMaterialsRoute";
import { AccountImportsRoute } from "@/features/staff/routes/AccountImportsRoute";
import { AccountDetailRoute } from "@/features/staff/routes/AccountDetailRoute";
import { UploadMaterialRoute } from "@/features/lecturer/materials/routes/UploadMaterialRoute";
import { MaterialAudioStudioRoute } from "@/features/lecturer/materials/routes/MaterialAudioStudioRoute";
import { PracticeActivitiesRoute } from "@/features/lecturer/practice/routes/PracticeActivitiesRoute";
import { CodingJobsRoute } from "@/features/shared/CodingJobsRoute";
import { ExamScheduleRoute } from "@/features/lecturer/exams/routes/ExamScheduleRoute";
import { SharedShiftRoute } from "@/features/examiner/routes/SharedShiftRoute";
import { ExaminerProfileRoute } from "@/features/examiner/routes/ExaminerProfileRoute";
import { SealPaperRoute } from "@/features/lecturer/exams/routes/SealPaperRoute";
import { SealedPapersRoute } from "@/features/lecturer/exams/routes/SealedPapersRoute";
import { AttendanceRoute } from "@/features/lecturer/exams/routes/AttendanceRoute";
import { LecturerGradingRoute } from "@/features/lecturer/exams/routes/LecturerGradingRoute";
import { LecturerProfileRoute } from "@/features/lecturer/profile/routes/LecturerProfileRoute";
import { AdminLayout } from "@/features/admin/components/AdminLayout";
import { RequireAdmin } from "@/features/admin/components/RequireAdmin";
import { AdminDashboardRoute } from "@/features/admin/routes/AdminDashboardRoute";
import { UniversitiesRoute } from "@/features/admin/routes/UniversitiesRoute";
import { UniversityRequestsRoute } from "@/features/admin/routes/UniversityRequestsRoute";
import { UniversityRequestDetailRoute } from "@/features/admin/routes/UniversityRequestDetailRoute";
import { UniversitySetupRoute } from "@/features/admin/routes/UniversitySetupRoute";
import { SystemMonitoringRoute } from "@/features/admin/routes/SystemMonitoringRoute";
import { SystemAnnouncementsRoute } from "@/features/admin/routes/SystemAnnouncementsRoute";
import { ExamAppReleasesRoute } from "@/features/admin/routes/ExamAppReleasesRoute";
import { ExamShortcutsRoute } from "@/features/admin/routes/ExamShortcutsRoute";
import { GestureConfigRoute } from "@/features/admin/routes/GestureConfigRoute";
import { DepartmentsRoute } from "@/features/admin/routes/DepartmentsRoute";
import { MajorsRoute } from "@/features/admin/routes/MajorsRoute";
import { SubjectsRoute } from "@/features/admin/routes/SubjectsRoute";
import { TopicsRoute } from "@/features/admin/routes/TopicsRoute";
import { CurriculumsRoute } from "@/features/admin/routes/CurriculumsRoute";
import { SemestersRoute } from "@/features/admin/routes/SemestersRoute";
import {
  AdminStaffImportRoute,
  ExaminerRecordsRoute,
  UsersRoute,
} from "@/features/admin/routes/UsersRoute";
import { StudentProfilesRoute } from "@/features/admin/routes/StudentProfilesRoute";
import { LecturerProfilesRoute } from "@/features/admin/routes/LecturerProfilesRoute";
import { StaffLayout } from "@/features/staff/components/StaffLayout";
import { RequireStaff } from "@/features/staff/components/RequireStaff";
import { StaffDashboardRoute } from "@/features/staff/routes/StaffDashboardRoute";
import { ExamRoomsRoute } from "@/features/staff/routes/ExamRoomsRoute";
import { StaffPolicyRoute } from "@/features/staff/routes/StaffPolicyRoute";
import { ExamTypesRoute } from "@/features/staff/routes/ExamTypesRoute";
import { StaffSetupGuideRoute } from "@/features/staff/routes/StaffSetupGuideRoute";
import { ExaminerLayout } from "@/features/examiner/components/ExaminerLayout";
import { RequireExaminer } from "@/features/examiner/components/RequireExaminer";
import {
  CandidateMonitoringRoute,
  ExaminerDashboardRoute,
  ExamBankRoute,
  ExamOperationsRoute,
  ExamScheduleDashboardRoute,
  ExamScheduleDetailRoute,
  ExamSetupRoute,
  LiveMonitoringRoute,
  QuestionSelectionRoute,
  RoomMonitoringRoute,
  ScheduleCandidatesRoute,
  ScheduleDetailsRoute,
} from "@/features/examiner/routes/ExaminerRoutes";
import {
  AccommodationsRoute,
  ExamReportsRoute,
  FlaggedSessionsRoute,
  GradeReleaseRoute,
  IntegrityReviewRoute,
} from "@/features/examiner/routes/ExaminerWorkflowRoutes";
import { ComponentDemoRoute } from "@/features/demo/routes/ComponentDemoRoute";
import { AssessmentPlayerDemoRoute } from "@/features/demo/routes/AssessmentPlayerDemoRoute";
import { CodingWorkspaceDemoRoute } from "@/features/demo/routes/CodingWorkspaceDemoRoute";
import { PlantUmlWorkspaceDemoRoute } from "@/features/demo/routes/PlantUmlWorkspaceDemoRoute";
import { RecordingConsentRoute } from "@/features/exam/routes/RecordingConsentRoute";
import { PublicLayout } from "@/features/landing/components/PublicLayout";
import { ChallengesRoute } from "@/features/landing/routes/ChallengesRoute";
import { HowItWorksRoute } from "@/features/landing/routes/HowItWorksRoute";
import { LandingRoute } from "@/features/landing/routes/LandingRoute";
import { UniversityRegistrationRoute } from "@/features/landing/routes/UniversityRegistrationRoute";
import { DownloadRoute } from "@/features/landing/routes/DownloadRoute";
import { PublicAccessibilityRoute } from "@/features/landing/routes/PublicAccessibilityRoute";
import { SolutionRoute } from "@/features/landing/routes/SolutionRoute";
import { NotificationsRoute } from "@/features/notifications/routes/NotificationsRoute";
import { StudentNotificationsRoute } from "@/features/notifications/routes/StudentNotificationsRoute";
import { ScheduleRoute } from "@/features/schedule/routes/ScheduleRoute";
import { NotificationManagementRoute } from "@/features/notifications/routes/NotificationManagementRoute";
import { useAuthStore } from "@/features/auth/store/authStore";

/** The practice player shows who is taking the attempt; features do not read the auth store themselves. */
function usePracticeCandidate() {
  const user = useAuthStore((state) => state.user);
  return { id: user?.userCode ?? "", name: user?.fullName ?? "" };
}

function PracticeAttemptPage() {
  return <PracticeAttemptRoute candidate={usePracticeCandidate()} />;
}

/**
 * Self-paced Practice is scoped to the signed-in student: its cache keys and
 * the player's drafts start with this id, so another account on the same
 * device never reads them.
 */
function SelfPacedPractice({ children }: { children: ReactNode }) {
  const studentId = useAuthStore((state) => state.user?.id ?? "");
  return <SelfPacedPracticeProvider studentId={studentId}>{children}</SelfPacedPracticeProvider>;
}

function InputPracticePage() {
  return <InputPracticeRoute studentId={useAuthStore((state) => state.user?.id ?? "")} />;
}

function SelfPacedAttemptPage() {
  return <SelfPacedAttemptRoute candidate={usePracticeCandidate()} />;
}

/** Students set text size and colours on the sign-in page before typing. */
function StudentLoginPage() {
  return <StudentLoginRoute displayControls={<AccessibilityCard />} />;
}

function LegacyParameterizedRedirect({
  destination,
  parameter,
}: {
  destination: string;
  parameter: string;
}) {
  const params = useParams();
  const value = params[parameter];
  return (
    <Navigate
      to={value ? `${destination}/${encodeURIComponent(value)}` : destination}
      replace
    />
  );
}

const routes: RouteObject[] = [
  {
    // The public site: one page per question, sharing a header and footer.
    element: <PublicLayout />,
    children: [
      { path: "/", element: <LandingRoute /> },
      { path: "/challenges", element: <ChallengesRoute /> },
      { path: "/solution", element: <SolutionRoute /> },
      { path: "/how-it-works", element: <HowItWorksRoute /> },
      { path: "/accessibility", element: <PublicAccessibilityRoute /> },
      { path: "/register-university", element: <UniversityRegistrationRoute /> },
      { path: "/download", element: <DownloadRoute /> },
    ],
  },
  { path: "/demo/components", element: <ComponentDemoRoute /> },
  { path: "/demo/assessment-player", element: <AssessmentPlayerDemoRoute /> },
  { path: "/demo/coding-workspace", element: <CodingWorkspaceDemoRoute /> },
  { path: "/demo/plantuml-workspace", element: <PlantUmlWorkspaceDemoRoute /> },
  { path: "/demo", element: <Navigate to="/demo/components" replace /> },
  {
    // Sign-in pages keep the text size and colours a visitor chose as a guest.
    element: <GuestDisplayScope />,
    children: [
      { path: "/login", element: <LoginRoute /> },
      { path: "/student/login", element: <StudentLoginPage /> },
      { path: "/forgot-password", element: <ForgotPasswordRoute /> },
    ],
  },
  { path: "/register", element: <Navigate to="/login" replace /> },
  { path: "/dang-nhap", element: <Navigate to="/login" replace /> },
  {
    path: "/quen-mat-khau",
    element: <Navigate to="/forgot-password" replace />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireLecturer />,
        children: [
          {
            element: <LecturerLayout />,
            children: [
              {
                path: "/lecturer/dashboard",
                element: <LecturerDashboardRoute />,
              },
              {
                path: "/lecturer/questions",
                element: <Navigate to="/lecturer/questions/exam" replace />,
              },
              {
                path: "/lecturer/questions/exam",
                element: <QuestionBankRoute key="exam" purpose="exam" />,
              },
              {
                path: "/lecturer/questions/practice",
                element: <QuestionBankRoute key="practice" purpose="practice" />,
              },
              {
                path: "/lecturer/questions/new",
                element: (
                  <Suspense
                    fallback={<p role="status">Loading question studio…</p>}
                  >
                    <CreateQuestionRoute />
                  </Suspense>
                ),
              },
              {
                path: "/lecturer/questions/import",
                element: <ImportQuestionsRoute />,
              },
              {
                path: "/lecturer/materials",
                element: <LearningMaterialsRoute />,
              },
              {
                path: "/lecturer/materials/new",
                element: <UploadMaterialRoute />,
              },
              {
                path: "/lecturer/materials/:materialId/audio",
                element: <MaterialAudioStudioRoute />,
              },
              { path: "/lecturer/practice-sessions", element: <Navigate to="/lecturer/practice-activities" replace /> },
              { path: "/lecturer/practice-activities", element: <PracticeActivitiesRoute /> },
              { path: "/lecturer/exams", element: <ExamScheduleRoute /> },
              { path: "/lecturer/exam-papers", element: <ExamBankRoute key="official" purpose="Official" /> },
              { path: "/lecturer/practice-papers", element: <ExamBankRoute key="practice" purpose="Practice" /> },
              { path: "/lecturer/exam-papers/new/setup", element: <ExamSetupRoute /> },
              { path: "/lecturer/exam-papers/new/questions", element: <QuestionSelectionRoute /> },
              { path: "/lecturer/exam-papers/new/operations", element: <ExamOperationsRoute /> },
              { path: "/lecturer/exam-papers/:paperId/seal", element: <SealPaperRoute /> },
              { path: "/lecturer/sealed-papers", element: <SealedPapersRoute /> },
              { path: "/lecturer/grading", element: <LecturerGradingRoute /> },
              {
                path: "/lecturer/exams/:examId/attendance",
                element: <AttendanceRoute />,
              },
              { path: "/lecturer/profile", element: <LecturerProfileRoute /> },
              {
                path: "/lecturer/profile/password",
                element: <ChangePasswordRoute back={{ to: "/lecturer/profile", label: "Back to my profile" }} />,
              },
              { path: "/lecturer/shortcuts", element: <PersonalShortcutsRoute /> },
              {
                path: "/lecturer/notifications",
                element: <NotificationsRoute />,
              },
            ],
          },
        ],
      },
      {
        element: <RequireAdmin />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              {
                path: "/admin",
                element: <Navigate to="/admin/dashboard" replace />,
              },
              { path: "/admin/dashboard", element: <AdminDashboardRoute /> },
              { path: "/admin/universities", element: <UniversitiesRoute /> },
              { path: "/admin/university-requests", element: <UniversityRequestsRoute /> },
              { path: "/admin/university-requests/:requestId", element: <UniversityRequestDetailRoute /> },
              { path: "/admin/university-requests/:requestId/setup", element: <UniversitySetupRoute /> },
              { path: "/admin/users", element: <UsersRoute /> },
              { path: "/admin/users/import", element: <AdminStaffImportRoute /> },
              { path: "/admin/account/password", element: <ChangePasswordRoute /> },
              { path: "/admin/monitoring", element: <SystemMonitoringRoute /> },
              { path: "/admin/announcements", element: <SystemAnnouncementsRoute /> },
              { path: "/admin/exam-app", element: <ExamAppReleasesRoute /> },
              // "Voices and themes" is hidden for now: no menu entry and no route. The page stays in VoiceSettingsRoute.
              {
                path: "/admin/exam-shortcuts",
                element: <ExamShortcutsRoute />,
              },
              {
                path: "/admin/gesture-settings",
                element: <GestureConfigRoute />,
              },
              /*
               * Academic data (departments, majors, subjects, topics, semesters,
               * curriculums, profiles) moved to University Staff on
               * 05/11/2026. Old bookmarks land on the dashboard, not a 404.
               */
              {
                path: "/admin/*",
                element: <Navigate to="/admin/dashboard" replace />,
              },
            ],
          },
        ],
      },
      {
        element: <RequireStaff />,
        children: [
          {
            element: <StaffLayout />,
            children: [
              {
                path: "/staff",
                element: <Navigate to="/staff/dashboard" replace />,
              },
              { path: "/staff/dashboard", element: <StaffDashboardRoute /> },
              { path: "/staff/setup", element: <StaffSetupGuideRoute /> },
              { path: "/staff/account/password", element: <ChangePasswordRoute /> },
              { path: "/staff/users", element: <UsersRoute /> },
              { path: "/staff/accounts/:userId", element: <AccountDetailRoute /> },
              { path: "/staff/account-imports", element: <AccountImportsRoute /> },
              {
                path: "/staff/student-profiles",
                element: <StudentProfilesRoute />,
              },
              {
                path: "/staff/lecturer-profiles",
                element: <LecturerProfilesRoute />,
              },
              {
                path: "/staff/examiner-records",
                element: <ExaminerRecordsRoute />,
              },
              { path: "/staff/departments", element: <DepartmentsRoute /> },
              { path: "/staff/majors", element: <MajorsRoute /> },
              { path: "/staff/subjects", element: <SubjectsRoute /> },
              { path: "/staff/topics", element: <TopicsRoute /> },
              { path: "/staff/curriculums", element: <CurriculumsRoute /> },
              { path: "/staff/semesters", element: <SemestersRoute /> },
              { path: "/staff/exam-types", element: <ExamTypesRoute /> },
              { path: "/staff/exam-rooms", element: <ExamRoomsRoute /> },
              { path: "/staff/default-policy", element: <StaffPolicyRoute /> },
            ],
          },
        ],
      },
      {
        element: <RequireExaminer />,
        children: [
          {
            element: <ExaminerLayout />,
            children: [
              {
                path: "/examiner/dashboard",
                element: <ExaminerDashboardRoute />,
              },
              { path: "/examiner/profile", element: <ExaminerProfileRoute /> },
              {
                path: "/examiner/profile/password",
                element: <ChangePasswordRoute back={{ to: "/examiner/profile", label: "Back to my profile" }} />,
              },
              { path: "/examiner/sealed-papers", element: <SealedPapersRoute /> },
              { path: "/examiner/schedule/shared/:shiftId", element: <SharedShiftRoute /> },
              {
                path: "/examiner/schedule",
                element: <ExamScheduleDashboardRoute />,
              },
              {
                path: "/examiner/schedule/:scheduleId",
                element: <ExamScheduleDetailRoute />,
              },
              {
                path: "/examiner/schedule/new/details",
                element: <ScheduleDetailsRoute />,
              },
              {
                path: "/examiner/schedule/new/candidates",
                element: <ScheduleCandidatesRoute />,
              },
              {
                path: "/examiner/monitoring",
                element: <LiveMonitoringRoute />,
              },
              {
                path: "/examiner/monitoring/:roomId",
                element: <RoomMonitoringRoute />,
              },
              {
                path: "/examiner/monitoring/:roomId/candidates/:candidateId",
                element: <CandidateMonitoringRoute />,
              },
              { path: "/examiner/results", element: <GradeReleaseRoute /> },
              { path: "/examiner/results/:scheduleId", element: <GradeReleaseRoute /> },
              { path: "/examiner/reviews", element: <IntegrityReviewRoute /> },
              { path: "/examiner/flags", element: <FlaggedSessionsRoute /> },
              { path: "/examiner/reports", element: <ExamReportsRoute /> },
              { path: "/examiner/coding-jobs", element: <CodingJobsRoute /> },
              {
                path: "/examiner/accommodations",
                element: <AccommodationsRoute />,
              },
              {
                path: "/examiner/notifications",
                element: <NotificationsRoute />,
              },
              {
                path: "/examiner/notifications/manage",
                element: <NotificationManagementRoute />,
              },
            ],
          },
        ],
      },
      {
        element: <RequireStudent />,
        children: [
          {
            path: "/practice/:sessionId",
            element: <PracticeAttemptPage />,
          },
          // Self-paced Practice: activities a student starts when they like, one address per attempt.
          {
            path: "/practice/attempts/:attemptId",
            element: (
              <SelfPacedPractice>
                <SelfPacedAttemptPage />
              </SelfPacedPractice>
            ),
          },
          { path: "/practice/papers", element: <Navigate to="/practice" replace /> },
          { path: "/practice/attempts", element: <Navigate to="/practice" replace /> },
          {
            path: "/luyen-tap/:sessionId",
            element: (
              <LegacyParameterizedRedirect
                destination="/practice"
                parameter="sessionId"
              />
            ),
          },
          {
            element: <AppLayout />,
            children: [
              {
                path: "/settings/accessibility",
                element: <AccessibilitySettingsRoute />,
              },
              { path: "/home", element: <StudentHomeRoute /> },
              { path: "/exam-schedules/:scheduleId/recording-consent", element: <RecordingConsentRoute /> },
              { path: "/learn", element: <LearnRoute /> },
              { path: "/learn/:materialId", element: <LearnReaderRoute /> },
              {
                path: "/practice",
                element: (
                  <SelfPacedPractice>
                    <PracticeListRoute />
                  </SelfPacedPractice>
                ),
              },
              { path: "/practice/:sessionId/result", element: <PracticeResultRoute /> },
              {
                path: "/practice/papers/:practiceId",
                element: (
                  <SelfPacedPractice>
                    <PracticePaperRoute />
                  </SelfPacedPractice>
                ),
              },
              {
                path: "/practice/papers/:practiceId/history",
                element: (
                  <SelfPacedPractice>
                    <PracticeHistoryRoute />
                  </SelfPacedPractice>
                ),
              },
              {
                path: "/practice/attempts/:attemptId/result",
                element: (
                  <SelfPacedPractice>
                    <SelfPacedResultRoute />
                  </SelfPacedPractice>
                ),
              },
              { path: "/input-practice", element: <InputPracticePage /> },
              { path: "/assistant", element: <AssistantRoute /> },
              { path: "/progress", element: <ProgressRoute /> },
              { path: "/profile", element: <StudentProfileRoute /> },
              { path: "/profile/password", element: <StudentChangePasswordRoute /> },
              { path: "/schedule", element: <ScheduleRoute /> },
              { path: "/notifications", element: <StudentNotificationsRoute /> },
              { path: "/results", element: <ResultsListRoute /> },
              { path: "/results/:scheduleId", element: <ResultDetailRoute /> },
              {
                path: "/cai-dat/tro-nang",
                element: <Navigate to="/settings/accessibility" replace />,
              },
              { path: "/hoc", element: <Navigate to="/learn" replace /> },
              { path: "/ho-so", element: <Navigate to="/profile" replace /> },
              {
                path: "/luyen-tap",
                element: <Navigate to="/practice" replace />,
              },
              {
                path: "/tro-ly",
                element: <Navigate to="/assistant" replace />,
              },
              {
                path: "/tien-do",
                element: <Navigate to="/progress" replace />,
              },
              { path: "/lich-thi", element: <Navigate to="/schedule" replace /> },
              { path: "/thong-bao", element: <Navigate to="/notifications" replace /> },
              { path: "/ket-qua", element: <Navigate to="/results" replace /> },
              {
                path: "/ket-qua/:sessionId",
                element: (
                  <LegacyParameterizedRedirect
                    destination="/results"
                    parameter="sessionId"
                  />
                ),
              },
            ],
          },
        ],
      },
    ],
  },
];

/** Every route sits under LocaleRoot, which puts the copy in the chosen language first. */
export const router = createBrowserRouter([{ element: <LocaleRoot />, children: routes }]);
