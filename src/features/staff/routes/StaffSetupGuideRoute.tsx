import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Circle, CircleCheck, Lock } from "lucide-react";
import {
  approveCurriculum,
  getAdminExamTypes,
  getAdminSemesters,
  getAdminSubjects,
  getAdminUsers,
  getCurriculums,
  getDepartments,
  getExamRooms,
  getMajors,
  startSemester,
  type Curriculum,
} from "@/api/admin";
import { fetchAllPages } from "@/api/pagination";
import { describeError } from "@/app/providers";
import { PageHeading, StatusBadge } from "@/components/workbench/Workbench";
import { adminKeys, useAdminWrite, useExpiredAdminSession, useUniversityScope } from "@/features/admin/api/useAdminData";
import {
  CurriculumsImport,
  DepartmentsImport,
  ExamRoomsImport,
  ExamTypesImport,
  MajorsImport,
  SemestersImport,
  SubjectsImport,
} from "@/features/admin/components/CatalogImports";
import { CurriculumSubjectsDialog } from "@/features/admin/components/CurriculumSubjectsDialog";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { Button } from "@/shared/ui/primitives/button";
import { Progress } from "@/shared/ui/primitives/progress";
import { cn } from "@/lib/utils";

/** Reads only the total of a list: one row is enough. */
const total = (page: { totalCount: number }) => page.totalCount;
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

type StepId =
  | "departments"
  | "majors"
  | "subjects"
  | "curriculums"
  | "approve"
  | "semesters"
  | "examTypes"
  | "examRooms"
  | "accounts";

type StepState = {
  id: StepId;
  title: string;
  description: string;
  /** What is in LearnAble now, e.g. "3 departments". */
  summary: string | null;
  done: boolean;
  optional?: boolean;
  /** Steps whose records this one refers to. */
  requires: StepId[];
  manage: { to: string; label: string };
  error?: unknown;
  retry?: () => void;
  children?: ReactNode;
};

function SetupStep({
  step,
  number,
  count,
  lockedBy,
}: {
  step: StepState;
  number: number;
  count: number;
  lockedBy: string[];
}) {
  const headingId = `setup-step-${step.id}`;
  const Icon = lockedBy.length ? Lock : step.done ? CircleCheck : Circle;
  const status = step.done ? "Done" : lockedBy.length ? "Locked" : step.optional ? "Optional" : "Not done";
  return (
    <section id="setup-step-panel" aria-labelledby={headingId} className="rounded-2xl border border-border p-5">
        <h2 id={headingId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold">
          <Icon aria-hidden className="size-5 shrink-0" />
          Step {number} of {count}: {step.title}{" "}
          <StatusBadge value={status} tone={step.done ? "success" : "neutral"} />
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{step.description}</p>
        <div className="mt-4 space-y-4">
          {lockedBy.length ? (
            <p className="font-semibold">Finish first: {lockedBy.join(", ")}.</p>
          ) : (
            <>
              {step.error ? (
                <div role="alert" className="flex flex-wrap items-center gap-3">
                  <p className="text-sm font-semibold text-destructive">Could not check this step: {describeError(step.error)}</p>
                  {step.retry ? (
                    <Button variant="outline" onClick={step.retry}>
                      Try again
                    </Button>
                  ) : null}
                </div>
              ) : step.summary ? (
                <p className="font-semibold">{step.summary}</p>
              ) : null}
              {step.children}
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild variant="outline">
                  <Link to={step.manage.to}>{step.manage.label}</Link>
                </Button>
              </div>
            </>
          )}
        </div>
    </section>
  );
}

/** The names under the progress bar, short enough to sit side by side. */
const SHORT: Record<StepId, string> = {
  departments: "Departments",
  majors: "Majors",
  subjects: "Subjects",
  curriculums: "Curriculums",
  approve: "Approve",
  semesters: "Semesters",
  examTypes: "Exam types",
  examRooms: "Rooms",
  accounts: "Accounts",
};

/**
 * The steps as a progress bar: a node per step on one line, filled up to the
 * last step done. Each node opens its step below; the step to do next is marked.
 */
function SetupProgress({
  steps,
  selected,
  currentId,
  locked,
  onSelect,
}: {
  steps: StepState[];
  selected: StepId;
  currentId?: StepId;
  locked: (step: StepState) => boolean;
  onSelect: (id: StepId) => void;
}) {
  const lastDone = steps.reduce((last, step, index) => (step.done ? index : last), -1);
  const filled = steps.length > 1 ? (Math.max(lastDone, 0) / (steps.length - 1)) * 100 : 0;
  return (
    <div className="overflow-x-auto pb-2">
      <ol aria-label="Setup steps" className="relative flex min-w-[52rem] justify-between">
        {/* The track runs between the centres of the first and last nodes. */}
        <span aria-hidden className="absolute left-[5%] right-[5%] top-[1.375rem] h-1 rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${filled}%` }} />
        </span>
        {steps.map((step, index) => {
          const isLocked = locked(step);
          const status = step.done ? "done" : isLocked ? "locked" : step.optional ? "optional" : "not done";
          return (
            <li key={step.id} className="relative flex w-[10%] flex-col items-center">
              <button
                type="button"
                aria-pressed={step.id === selected}
                aria-current={step.id === currentId ? "step" : undefined}
                aria-controls="setup-step-panel"
                aria-label={`Step ${index + 1}: ${step.title}, ${status}`}
                onClick={() => onSelect(step.id)}
                className={cn(
                  "flex size-11 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  step.done
                    ? "border-primary bg-primary text-primary-foreground"
                    : step.id === currentId
                      ? "border-primary bg-background text-primary"
                      : "border-border bg-background text-muted-foreground",
                  step.id === selected && "ring-2 ring-ring ring-offset-2",
                )}
              >
                {step.done ? <CircleCheck aria-hidden className="size-5" /> : isLocked ? <Lock aria-hidden className="size-4" /> : index + 1}
              </button>
              <span
                aria-hidden
                className={cn(
                  "mt-2 text-center text-xs font-semibold",
                  step.id === selected ? "text-foreground underline underline-offset-4" : "text-muted-foreground",
                )}
              >
                {SHORT[step.id]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * The order a new university is set up in. Each step says what it needs, what
 * LearnAble already holds (read from the server, so the page is always current),
 * and offers the same Excel import as the step's own page. The two records that
 * are not ready when imported are switched on here: draft curriculums are given
 * their subjects and approved, and the current semester is started.
 */
export function StaffSetupGuideRoute() {
  useRouteAnnouncer("Setup Guide · LearnAble Staff", "Setup Guide");
  const { universityId } = useUniversityScope();

  const departments = useQuery({ queryKey: adminKeys.list("departments", ["setup"]), queryFn: () => getDepartments({ PageSize: 1, UniversityId: universityId || undefined }) });
  const majors = useQuery({ queryKey: adminKeys.list("majors", ["setup"]), queryFn: () => getMajors({ PageSize: 1 }) });
  const subjects = useQuery({ queryKey: adminKeys.list("subjects", ["setup"]), queryFn: () => getAdminSubjects({ PageSize: 1, UniversityId: universityId || undefined }) });
  const curriculums = useQuery({
    queryKey: adminKeys.list("curriculums", ["setup"]),
    queryFn: () => fetchAllPages((PageNumber, PageSize) => getCurriculums({ PageNumber, PageSize })),
  });
  const semesters = useQuery({
    queryKey: adminKeys.list("semesters", ["setup"]),
    queryFn: () => fetchAllPages((PageNumber, PageSize) => getAdminSemesters({ PageNumber, PageSize })),
  });
  const examTypes = useQuery({ queryKey: adminKeys.list("examTypes", ["setup"]), queryFn: getAdminExamTypes });
  const examRooms = useQuery({ queryKey: adminKeys.list("examRooms", ["setup"]), queryFn: () => getExamRooms({ PageSize: 1 }) });
  const students = useQuery({ queryKey: adminKeys.list("users", ["setup", "Student"]), queryFn: () => getAdminUsers({ Role: "Student", PageSize: 1, UniversityId: universityId || undefined }) });
  const lecturers = useQuery({ queryKey: adminKeys.list("users", ["setup", "Lecturer"]), queryFn: () => getAdminUsers({ Role: "Lecturer", PageSize: 1, UniversityId: universityId || undefined }) });
  const all = [departments, majors, subjects, curriculums, semesters, examTypes, examRooms, students, lecturers];
  useExpiredAdminSession(all.find((query) => query.error)?.error);

  const [subjectsFor, setSubjectsFor] = useState<Curriculum | null>(null);
  const [picked, setPicked] = useState<StepId | null>(null);
  const approve = useAdminWrite<string>({
    resource: "curriculums",
    action: "Approve curriculum",
    alsoInvalidate: ["studentProfiles"],
    mutationFn: (id) => approveCurriculum(id),
  });
  const start = useAdminWrite<string>({
    resource: "semesters",
    action: "Start semester",
    mutationFn: (id) => startSemester(id),
  });

  const count = (query: { data?: { totalCount: number } }) => (query.data ? total(query.data) : 0);
  const curriculumRows = curriculums.data?.items ?? [];
  const drafts = curriculumRows.filter((row) => row.status === "Draft");
  const activeCurriculums = curriculumRows.filter((row) => row.status === "Active").length;
  const semesterRows = semesters.data?.items ?? [];
  const planned = semesterRows.filter((row) => row.status === "Planned");
  const ongoing = semesterRows.filter((row) => row.status === "Ongoing").length;
  const activeExamTypes = (examTypes.data ?? []).filter((row) => row.isActive).length;
  const people = count(students) + count(lecturers);
  const summary = (query: { data?: unknown }, text: string) => (query.data === undefined ? null : text);

  const steps: StepState[] = [
    {
      id: "departments",
      title: "Departments",
      description: "Every major belongs to a department, and subjects can too. Start here.",
      summary: summary(departments, plural(count(departments), "department")),
      done: count(departments) > 0,
      requires: [],
      manage: { to: "/staff/departments", label: "Open Departments" },
      error: departments.error,
      retry: () => void departments.refetch(),
      children: <DepartmentsImport />,
    },
    {
      id: "majors",
      title: "Majors",
      description: "Each major names the department code it belongs to.",
      summary: summary(majors, plural(count(majors), "major")),
      done: count(majors) > 0,
      requires: ["departments"],
      manage: { to: "/staff/majors", label: "Open Majors" },
      error: majors.error,
      retry: () => void majors.refetch(),
      children: <MajorsImport />,
    },
    {
      id: "subjects",
      title: "Subjects",
      description: "Subjects can name a department code. Import them before curriculums, which list their subjects.",
      summary: summary(subjects, plural(count(subjects), "subject")),
      done: count(subjects) > 0,
      requires: [],
      manage: { to: "/staff/subjects", label: "Open Subjects" },
      error: subjects.error,
      retry: () => void subjects.refetch(),
      children: <SubjectsImport />,
    },
    {
      id: "curriculums",
      title: "Curriculums",
      description: "Each curriculum names the major code it belongs to. Imported curriculums start as drafts.",
      summary: summary(curriculums, plural(curriculumRows.length, "curriculum")),
      done: curriculumRows.length > 0,
      requires: ["majors"],
      manage: { to: "/staff/curriculums", label: "Open Curriculums" },
      error: curriculums.error,
      retry: () => void curriculums.refetch(),
      children: <CurriculumsImport />,
    },
    {
      id: "approve",
      title: "Assign subjects and approve curriculums",
      description:
        "A draft curriculum cannot be used yet. Give each one its subjects, then approve it so students can be enrolled in it.",
      summary: summary(curriculums, `${activeCurriculums} approved · ${drafts.length} still in draft`),
      done: activeCurriculums > 0 && drafts.length === 0,
      requires: ["subjects", "curriculums"],
      manage: { to: "/staff/curriculums", label: "Open Curriculums" },
      error: curriculums.error,
      retry: () => void curriculums.refetch(),
      children: drafts.length ? (
        <ul aria-label="Draft curriculums" className="space-y-2">
          {drafts.map((row) => (
            <li key={row.curriculumId} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
              <span className="min-w-0 flex-1">
                <span className="font-bold">{row.curriculumCode}</span>{" "}
                <span className="text-sm text-muted-foreground">{row.curriculumName}</span>
              </span>
              <Button variant="outline" onClick={() => setSubjectsFor(row)}>
                Assign subjects<span className="sr-only"> to {row.curriculumCode}</span>
              </Button>
              <Button onClick={() => approve.mutate(row.curriculumId)} disabled={approve.isPending}>
                Approve<span className="sr-only"> {row.curriculumCode}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null,
    },
    {
      id: "semesters",
      title: "Semesters",
      description:
        "Imported semesters start as planned. Start the semester that is running now; later semesters can stay planned.",
      summary: summary(semesters, `${plural(semesterRows.length, "semester")} · ${ongoing} running`),
      done: ongoing > 0,
      requires: [],
      manage: { to: "/staff/semesters", label: "Open Semesters" },
      error: semesters.error,
      retry: () => void semesters.refetch(),
      children: (
        <>
          <SemestersImport />
          {planned.length && !ongoing ? (
            <ul aria-label="Planned semesters" className="space-y-2">
              {planned.map((row) => (
                <li key={row.semesterId} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
                  <span className="min-w-0 flex-1">
                    <span className="font-bold">{row.semesterCode}</span>{" "}
                    <span className="text-sm text-muted-foreground">{row.semesterName}</span>
                  </span>
                  <Button onClick={() => start.mutate(row.semesterId)} disabled={start.isPending}>
                    Start<span className="sr-only"> {row.semesterCode}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ),
    },
    {
      id: "examTypes",
      title: "Exam types",
      description: "Exam types such as midterm or final label every exam. Lecturers can choose only active types.",
      summary: summary(examTypes, `${activeExamTypes} active`),
      done: activeExamTypes > 0,
      requires: [],
      manage: { to: "/staff/exam-types", label: "Open Exam Types" },
      error: examTypes.error,
      retry: () => void examTypes.refetch(),
      children: <ExamTypesImport />,
    },
    {
      id: "examRooms",
      title: "Exam rooms",
      description: "Rooms are where exams are scheduled. Add their seats on the Exam Rooms page after importing.",
      summary: summary(examRooms, plural(count(examRooms), "room")),
      done: count(examRooms) > 0,
      requires: [],
      manage: { to: "/staff/exam-rooms", label: "Open Exam Rooms" },
      error: examRooms.error,
      retry: () => void examRooms.refetch(),
      children: <ExamRoomsImport universityId={universityId} />,
    },
    {
      id: "accounts",
      title: "Student and lecturer accounts",
      description:
        "Student accounts name their major and an approved curriculum, so import them last. Sign-in details are emailed to each account.",
      summary:
        students.data && lecturers.data
          ? `${plural(count(students), "student")} · ${plural(count(lecturers), "lecturer")}`
          : null,
      done: people > 0,
      requires: ["majors", "approve"],
      manage: { to: "/staff/account-imports", label: "Open Import Accounts" },
      error: students.error ?? lecturers.error,
      retry: () => {
        void students.refetch();
        void lecturers.refetch();
      },
    },
  ];

  const titleOf = (id: StepId) => steps.find((step) => step.id === id)!.title;
  const doneOf = (id: StepId) => steps.find((step) => step.id === id)!.done;
  const lockedBy = (step: StepState) => step.requires.filter((id) => !doneOf(id)).map(titleOf);
  const required = steps.filter((step) => !step.optional);
  const requiredDone = required.filter((step) => step.done).length;
  const loading = all.some((query) => query.isPending);
  const currentId = loading ? undefined : steps.find((step) => !step.done && !step.optional && !lockedBy(step).length)?.id;
  // Until a step is picked, the step to do next is open.
  const selectedId = picked ?? currentId ?? "departments";
  const selectedIndex = steps.findIndex((step) => step.id === selectedId);
  const selectedStep = steps[selectedIndex];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Setup Guide"
        description="Set up your university in this order. Each step needs the ones before it, so imports find the codes they refer to."
      />
      <section aria-labelledby="setup-progress-heading" className="space-y-2 rounded-2xl border border-border p-5">
        <h2 id="setup-progress-heading" className="font-bold">
          {loading ? "Checking what is already set up…" : `${requiredDone} of ${required.length} required steps done`}
        </h2>
        <Progress
          value={(requiredDone / required.length) * 100}
          aria-label={`${requiredDone} of ${required.length} required setup steps done`}
        />
        {!loading && requiredDone === required.length ? (
          <p role="status" className="font-semibold">
            Your university is set up. Lecturers and students can start using LearnAble.
          </p>
        ) : null}
      </section>
      <SetupProgress
        steps={steps}
        selected={selectedStep.id}
        currentId={currentId}
        locked={(step) => lockedBy(step).length > 0}
        onSelect={setPicked}
      />
      <SetupStep
        step={selectedStep}
        number={selectedIndex + 1}
        count={steps.length}
        lockedBy={lockedBy(selectedStep)}
      />
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="outline" disabled={selectedIndex === 0} onClick={() => setPicked(steps[selectedIndex - 1].id)}>
          Previous step
        </Button>
        <Button variant="outline" disabled={selectedIndex === steps.length - 1} onClick={() => setPicked(steps[selectedIndex + 1].id)}>
          Next step
        </Button>
      </div>
      {subjectsFor ? (
        <CurriculumSubjectsDialog key={subjectsFor.curriculumId} curriculum={subjectsFor} onClose={() => setSubjectsFor(null)} />
      ) : null}
    </div>
  );
}
