import { useListPagination } from "@/components/workbench/useListPagination";
import { Pagination } from "@/components/workbench/Workbench";
import { SwrGradingWorkspace, isDiagramQuestion } from "@/features/shared/SwrGradingWorkspace";
import { canApproveResults, approvalBlockerMessages, approveAndReleaseResults } from "@/features/examiner/workflow/approveResults";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Calculator,
  CalendarDays,
  Clock,
  MapPin,
  CheckCircle2,
  Send,
  ShieldAlert,
  Users,
  Activity,
} from "lucide-react";
import { getExamSchedule, getSharedExamShift } from "@/api/exams";
import { ApiFailure } from "@/api/client";
import { getAttemptCodingReview, isCodingReviewPending } from "@/api/codingReview";
import { ReviewQuestion } from "@/features/examiner/components/ReviewQuestion";
import { AttemptRecordingsPanel } from "@/features/examiner/components/AttemptRecordingsPanel";
import { AttemptActivityPanel } from "@/features/examiner/components/AttemptActivityPanel";
import { reviewPoints } from "@/features/examiner/components/CodingReviewResults";
import { ShiftGraderAssignmentPanel } from "@/features/examiner/components/ShiftGraderAssignmentPanel";
import { GradingScheduleQueue } from "@/features/examiner/components/GradingScheduleQueue";
import {
  autoGradeExamSchedule,
  getAttemptGrading,
  getExamGradebook,
} from "@/api/grading";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { toast } from "@/shared/ui/primitives/toast";

function message(error: unknown, fallback: string) {
  if (error instanceof ApiFailure && error.detail.kind === "server")
    return (
      [error.detail.message, ...(error.detail.errors ?? [])]
        .filter(Boolean)
        .join(" ") || fallback
    );
  return fallback;
}

const attendanceLabels: Record<string, string> = {
  NotCheckedIn: "Not checked in",
  Present: "Present",
  Absent: "Absent",
  CheckedOut: "Checked out",
};
const participationLabels: Record<string, string> = {
  Absent: "Absent", NotStarted: "Not started", NotCheckedIn: "Not checked in",
  Submitted: "Submitted", Active: "Taking the exam", Cancelled: "Cancelled",
};

export function ResultReview({
  attemptId,
  onClose,
}: {
  attemptId: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: ["examiner", "grading-detail", attemptId],
    queryFn: () => getAttemptGrading(attemptId),
  });
  const coding = useQuery({
    queryKey: ["examiner", "coding-review", attemptId],
    queryFn: () => getAttemptCodingReview(attemptId),
    enabled: detail.data?.attemptStatus === "Submitted" && detail.data.questions.some((question) => question.questionType === "Coding"),
    retry: false,
    meta: { silent: true },
    refetchInterval: (query) => !query.state.error && isCodingReviewPending(query.state.data) ? 3000 : false,
  });
  const wasGrading = useRef(false);
  useEffect(() => {
    if (!coding.data) return;
    const pending = isCodingReviewPending(coding.data);
    if (wasGrading.current && !pending) {
      void client.invalidateQueries({ queryKey: ["examiner", "grading-detail", attemptId] });
      void client.invalidateQueries({ queryKey: ["examiner", "gradebook"] });
      void client.invalidateQueries({ queryKey: ["examiner", "coding-history", attemptId] });
      void client.invalidateQueries({ queryKey: ["examiner", "coding-submission", attemptId] });
    }
    wasGrading.current = pending;
  }, [attemptId, client, coding.data]);
  const [questionFilter, setQuestionFilter] = useState("all");
  const [showLog, setShowLog] = useState(false);
  const reviewList = useListPagination((detail.data?.questions ?? []).filter(question => questionFilter === "all" || questionFilter === "pending" && question.score == null || questionFilter === "graded" && question.score != null), `${attemptId}:${questionFilter}`, "Answer review pages");
  if (detail.isPending)
    return (
      <p role="status" className="rounded-xl border border-border p-5">
        Loading result detail…
      </p>
    );
  if (detail.error || !detail.data)
    return (
      <div
        role="alert"
        className="rounded-xl border border-destructive p-5 text-destructive"
      >
        {message(detail.error, "The result detail could not be loaded.")}
      </div>
    );
  const questions = detail.data.questions;
  const swr = questions.some(isDiagramQuestion);
  const pending = questions.filter((question) => question.score == null).length;
  const scores = [
    { label: "Total score", value: detail.data.totalScore, maximum: detail.data.maxScore },
    { label: "Automatic score", value: detail.data.autoScore },
    { label: "Manual score", value: detail.data.manualScore },
  ];
  const shown = questions.filter((question) => questionFilter === "all" || questionFilter === "pending" && question.score == null || questionFilter === "graded" && question.score != null);
  return (
    <section aria-label="Attempt review" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-primary">
            {detail.data.studentName} · Answer review
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
        <Button size="exam-compact" variant="outline" aria-expanded={showLog} aria-controls={`review-log-${attemptId}`} onClick={() => setShowLog((value) => !value)}>
          <Activity aria-hidden />{showLog ? "Hide log" : "View log"}
        </Button>
        <Button size="exam-compact" variant="outline" onClick={onClose}>
          Close review
        </Button>
        </div>
      </div>
<div className="flex flex-wrap items-center justify-between gap-3">
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        {scores.map(({ label, value, maximum }) => <div key={label} className="flex items-baseline gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{reviewPoints(value)}{maximum != null ? ` / ${reviewPoints(maximum)}` : ""}</dd></div>)}
      </dl>
      <div className="flex max-w-sm items-center gap-3"><label htmlFor="review-question-filter" className="shrink-0 text-sm font-semibold">Show questions</label><Select value={questionFilter} onValueChange={setQuestionFilter}><SelectTrigger size="exam" id="review-question-filter"><SelectValue /></SelectTrigger><SelectContent size="exam"><SelectItem value="all">All questions ({questions.length})</SelectItem><SelectItem value="pending">Awaiting score ({pending})</SelectItem><SelectItem value="graded">Scored ({questions.length - pending})</SelectItem></SelectContent></Select></div>
</div>
      {pending > 0 ? <p role="status" className="rounded-lg border border-warning-border bg-warning p-4 text-sm text-warning-foreground">{pending} question(s) still need a score. For Essay questions, assign a Lecturer to mark them and confirm completion before reviewing the final result.</p> : null}
      </div>
      <div id={`review-log-${attemptId}`} hidden={!showLog} className={showLog ? "border-b border-border p-4" : undefined}>
        {showLog ? <AttemptActivityPanel key={attemptId} attemptId={attemptId} /> : null}
      </div>
      {!swr && (detail.data.scenario?.content?.trim() || detail.data.scenario?.instructions?.trim()) ? (
        <details className="border-b border-border bg-card px-4 py-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-primary">Shared scenario</summary>
          <div className="space-y-2 border-t border-border pt-3 pb-3 text-sm">
            {detail.data.scenario.instructions?.trim() ? <p className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3"><strong>Instructions:</strong> {detail.data.scenario.instructions}</p> : null}
            {detail.data.scenario.content?.trim() ? <p className="whitespace-pre-wrap leading-relaxed">{detail.data.scenario.content}</p> : null}
          </div>
        </details>
      ) : null}
      {swr ? <SwrGradingWorkspace key={attemptId} questions={shown} scenario={detail.data.scenario} renderQuestion={question => <ReviewQuestion workspace key={question.attemptQuestionId} attemptId={attemptId} attemptSubmitted={detail.data!.attemptStatus === "Submitted"} question={question} codingResult={coding.data?.questions.find(item => item.questionId === question.attemptQuestionId)} codingLoading={coding.isPending} codingError={coding.isError} codingFailure={coding.error} onRetryCoding={() => void coding.refetch()} />} /> : (
      <div className="divide-y divide-border">
        {reviewList.items.map((question) => (
          <ReviewQuestion
            key={question.attemptQuestionId}
            attemptId={attemptId}
            attemptSubmitted={detail.data.attemptStatus === "Submitted"}
            question={question}
            codingResult={coding.data?.questions.find((item) => item.questionId === question.attemptQuestionId)}
            codingLoading={coding.isPending}
            codingError={coding.isError}
            codingFailure={coding.error}
            onRetryCoding={() => void coding.refetch()}
          />
        ))}
        {reviewList.pagination}
        {!shown.length ? <p className="p-6 text-sm text-muted-foreground">No questions match this filter.</p> : null}
      </div>
      )}
      <div className="border-t border-border p-4 sm:p-6">
        <AttemptRecordingsPanel attemptId={attemptId} />
      </div>
    </section>
  );
}

function GradebookContext({ scheduleId }: { scheduleId: string }) {
  const schedule = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"], queryFn: () => getExamSchedule(scheduleId), meta: { silent: true } });
  const shiftId = schedule.data?.examShiftId ?? "";
  const shift = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "shift"], queryFn: () => getSharedExamShift(shiftId), enabled: Boolean(shiftId), meta: { silent: true } });
  const item = schedule.data;
  if (!item) return <h1 className="text-3xl font-extrabold tracking-tight text-primary">{schedule.isPending ? "Loading exam…" : "Exam information unavailable"}</h1>;
  const formatTime = (value: string) => new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return <div aria-label="Gradebook exam information" className="min-w-0 space-y-3">
    <h1 className="break-words text-3xl font-extrabold tracking-tight text-primary">{item.examName ?? shift.data?.name ?? "Exam shift"}</h1>
    <dl className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
      {shift.data?.name && shift.data.name !== item.examName ? <div className="flex items-baseline gap-2"><dt className="text-muted-foreground">Shift</dt><dd className="font-semibold">{shift.data.name}</dd></div> : null}
      <div className="flex items-center gap-2"><dt><MapPin className="size-4 text-primary" aria-hidden /><span className="sr-only">Room</span></dt><dd className="font-semibold">{item.roomName ?? "Exam room"}</dd></div>
      <div className="flex items-center gap-2"><dt><CalendarDays className="size-4 text-primary" aria-hidden /><span className="sr-only">Date</span></dt><dd className="font-semibold tabular-nums">{new Date(item.startsAt).toLocaleDateString("en-GB")}</dd></div>
      <div className="flex items-center gap-2"><dt><Clock className="size-4 text-primary" aria-hidden /><span className="sr-only">Time</span></dt><dd className="font-semibold tabular-nums">{formatTime(item.startsAt)}–{formatTime(item.endsAt)}</dd></div>
    </dl>
  </div>;

}

export function GradeReleaseRoute() {
  const { scheduleId = "" } = useParams();
  const navigate = useNavigate();
  const [reviewAttemptId, setReviewAttemptId] = useState("");
  const [resultPage, setResultPage] = useState(1);
  const [resultSize, setResultSize] = useState("10");
  useEffect(() => { setResultPage(1); setReviewAttemptId(""); }, [scheduleId]);
  const reviewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reviewAttemptId) reviewRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [reviewAttemptId]);
  const client = useQueryClient();
  const gradebook = useQuery({
    queryKey: ["examiner", "gradebook", scheduleId, resultPage, resultSize],
    queryFn: () => getExamGradebook(scheduleId, resultPage, Number(resultSize)),
    enabled: Boolean(scheduleId),
    refetchInterval: (query) => query.state.data?.releasedAt ? false : 15_000,
  });
  useEffect(() => {
    if (gradebook.data && resultPage > Math.max(1, gradebook.data.results.totalPages)) setResultPage(Math.max(1, gradebook.data.results.totalPages));
  }, [gradebook.data, resultPage]);
  const initialGradebook = useQuery({ queryKey: ["examiner", "gradebook-summary", scheduleId], queryFn: () => getExamGradebook(scheduleId), enabled: Boolean(scheduleId), meta: { silent: true } });
  const sampleAttemptId = (initialGradebook.data ?? gradebook.data)?.results.items.find((row) => row.attemptId && row.attemptStatus === "Submitted")?.attemptId ?? "";
  const questionTypes = useQuery({ queryKey: ["examiner", "grading-detail", sampleAttemptId], queryFn: () => getAttemptGrading(sampleAttemptId), enabled: Boolean(sampleAttemptId), retry: false, meta: { silent: true } });
  const canAutoGrade = questionTypes.data?.questions.some((question) => ["Single", "Multiple", "Coding"].includes(question.questionType)) ?? false;
  const manualOnly = Boolean(questionTypes.data?.questions.length) && questionTypes.data!.questions.every((question) => question.questionType === "Essay");
  const needsInitialization = manualOnly && ((gradebook.data?.ungraded ?? 0) > 0 || (gradebook.data?.results.items.some((row) => row.attemptStatus === "Submitted" && (!row.gradingStatus || row.gradingStatus === "Pending")) ?? false));
  // No sample submission exists in an all-absent room. The server still needs
  // to run its participation/deadline policy; the client never fabricates 0s.
  const needsParticipationFinalization = (gradebook.data?.registered ?? 0) > (gradebook.data?.submitted ?? 0) || (gradebook.data?.active ?? 0) > 0;
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({
        queryKey: ["examiner", "gradebook", scheduleId],
      }),
      client.invalidateQueries({
        queryKey: ["examiner", "gradebook-summary", scheduleId],
      }),
      client.invalidateQueries({ queryKey: ["examiner", "grading-assignments", scheduleId] }),
      client.invalidateQueries({ queryKey: ["examiner", "grading-detail"] }),
      client.invalidateQueries({ queryKey: ["examiner", "coding-review"] }),
      client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "examiner" && typeof queryKey[1] === "string" && queryKey[1].startsWith("report") }),
    ]);
  const autoGrade = useMutation({
    mutationFn: () =>
      autoGradeExamSchedule(scheduleId, gradebook.data!.revision),
    onSuccess: async (result) => {
      toast({
        title: manualOnly ? "Manual grading ready" : "Automatic grading complete",
        description: `${result.graded} attempts graded; ${result.unchanged} unchanged; ${result.finalizedExpired ?? 0} expired attempts finalized.${manualOnly ? " Lecturers can now score the assigned answers." : ""}`,
      });
      await refresh();
    },
    onError: (error) =>
      toast({
        title: "Automatic grading could not finish",
        description: message(error, "Refresh the gradebook and try again."),
      }),
  });
  const [approvalProgress, setApprovalProgress] = useState({ done: 0, total: 0 });
  const release = useMutation({
    mutationFn: () => {
      setApprovalProgress({ done: 0, total: 0 });
      return approveAndReleaseResults(scheduleId, (done, total) => setApprovalProgress({ done, total }));
    },
    onSuccess: (result) => {
      toast({
        title: "Results released",
        description: `${result.submittedResults} results are now released.`,
      });
    },
    onSettled: refresh,
    onError: (error) =>
      toast({
        title: "Approval stopped",
        description: message(
          error,
          error instanceof Error && !(error instanceof ApiFailure) ? error.message : "Resolve the remaining blockers and try again. Saved reviews are kept.",
        ),
      }),
  });
  const data = gradebook.data;
  const releaseBlockers = data ? approvalBlockerMessages(data) : [];
  const notifiedReady = useRef(new Set<string>());
  const readyToApprove = Boolean(data && !gradebook.isError && (data.registered > 0 || data.submitted > 0) && !data.releasedAt && canApproveResults(data));
  useEffect(() => {
    if (!scheduleId || !readyToApprove || notifiedReady.current.has(scheduleId)) return;
    notifiedReady.current.add(scheduleId);
    toast({ title: "Results ready", description: "Results are ready to approve and release.", variant: "success" });
  }, [scheduleId, readyToApprove]);
  const metrics = data
    ? ([
        ["Registered", data.registered],
        ["Submitted", data.submitted],
        ["Need manual grading", data.needsManual],
        ["Unreviewed", data.unreviewed],
        ["Integrity reviews", data.pendingIntegrityReviews],
        ["Invalidated", data.invalidated],
      ] as const)
    : [];
  return (
    <main className="space-y-6">
      <header className={scheduleId ? "border-b border-border pb-5" : "space-y-2"}>
        {scheduleId ? <Link to="/examiner/results" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"><ArrowLeft className="size-4" aria-hidden />Back to grading queue</Link> : null}
        <div className="flex flex-wrap items-center justify-between gap-4">
        {scheduleId ? <GradebookContext key={scheduleId} scheduleId={scheduleId} /> : <h1 className="text-3xl font-extrabold tracking-tight text-primary">Grade review & release</h1>}
        {scheduleId && data && !gradebook.isError && !data.releasedAt && (canAutoGrade || needsInitialization || needsParticipationFinalization) ? <Button size="exam-compact" disabled={autoGrade.isPending || release.isPending} onClick={() => autoGrade.mutate()}><Calculator aria-hidden />{autoGrade.isPending ? manualOnly ? "Preparing…" : "Grading…" : manualOnly && !needsParticipationFinalization ? "Prepare manual grading" : "Run automatic grading"}</Button> : null}
        {sampleAttemptId && questionTypes.isError ? <Button size="exam-compact" variant="outline" onClick={() => void questionTypes.refetch()}>Retry grading checks</Button> : null}
        </div>
        {!scheduleId ? <p className="text-sm text-muted-foreground">Review completed exams, check outstanding marks and publish results.</p> : null}
      </header>
      {!scheduleId ? <GradingScheduleQueue selectedId="" onSelect={(value) => navigate(`/examiner/results/${encodeURIComponent(value)}`)} /> : null}
      {!scheduleId ? null : gradebook.isPending ? (
        <p role="status" className="rounded-xl border border-border p-6">
          Loading gradebook…
        </p>
      ) : gradebook.error || !data ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-6 text-destructive"
        >
          <p className="font-bold">
            {message(gradebook.error, "The gradebook could not be loaded.")}
          </p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => gradebook.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 overflow-hidden rounded-xl border-2 border-border bg-muted/30 sm:grid-cols-3 xl:grid-cols-6">
            {metrics.map(([label, value]) => (
              <div key={label} className="px-4 py-3">
                <dt className="text-sm font-semibold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {data.pendingIntegrityReviews > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-foreground/30 bg-warning/40 p-4">
              <p className="flex items-center gap-2 font-semibold text-warning-foreground">
                <ShieldAlert className="size-5" aria-hidden />
                Resolve {data.pendingIntegrityReviews} integrity review
                {data.pendingIntegrityReviews === 1 ? "" : "s"} before releasing
                results.
              </p>
              <Button variant="outline" asChild>
                <Link
                  to={`/examiner/reviews?scheduleId=${encodeURIComponent(scheduleId)}`}
                >
                  Open integrity reviews
                </Link>
              </Button>
            </div>
          ) : null}
          <ShiftGraderAssignmentPanel key={scheduleId} scheduleId={scheduleId} onChanged={refresh} />
          <section className="overflow-hidden rounded-xl border-2 border-border">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3"><h2 className="flex items-center gap-2 font-semibold text-primary"><Users className="size-5" aria-hidden />Student results</h2><Button variant="outline" onClick={() => void refresh()}>Refresh gradebook</Button></header>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Attempt</th>
                    <th className="p-3">Attendance</th>
                    <th className="p-3">Integrity</th>
                    <th className="p-3">Automatic</th>
                    <th className="p-3">Manual</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Grading</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.items.map((row) => (
                    <tr
                      key={row.enrollmentId}
                      className="border-t border-border"
                    >
                      <td className="p-3">
                        <p className="font-bold">{row.fullName}</p>
                        <p className="text-muted-foreground">{row.userCode}</p>
                      </td>
                      <td className="p-3">
                        {participationLabels[row.participationStatus ?? ""] ?? row.participationLabel ?? row.attemptStatus ?? "Not started"}
                      </td>
                      <td className="p-3">
                        {attendanceLabels[row.attendanceStatus ?? ""] ?? "Not available"}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">
                          {row.integrityStatus ?? "Clear"}
                        </Badge>
                      </td>
                      <td className="p-3">{row.autoScore ?? "—"}</td>
                      <td className="p-3">{row.manualScore ?? "—"}</td>
                      <td className="p-3 font-bold">
                        {row.totalScore ?? "—"}
                        {row.maxScore != null ? ` / ${row.maxScore}` : ""}
                      </td>
                      <td className="p-3">
                        {row.gradingStatus === "Complete" ? <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success px-2 py-0.5 text-xs font-medium text-success-foreground"><CheckCircle2 aria-hidden className="size-3" />Complete</span> : <Badge variant="outline">{row.gradingStatus ?? "Pending"}</Badge>}
                      </td>
                      <td className="p-3">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!row.attemptId}
                          onClick={() =>
                            setReviewAttemptId(row.attemptId ?? "")
                          }
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.results.totalCount > 10 ? <nav aria-label="Student result pages"><Pagination page={resultPage} pages={data.results.totalPages} size={resultSize} onPage={setResultPage} onSize={size => { setResultSize(size); setResultPage(1); }} /></nav> : null}
            {data.results.items.length === 0 ? (
              <p className="p-10 text-center text-muted-foreground">
                No enrolled students are available for grading.
              </p>
            ) : null}
          </section>
          {reviewAttemptId ? (
            <div ref={reviewRef} className="scroll-mt-6">
              <ResultReview
                key={reviewAttemptId}
                attemptId={reviewAttemptId}
                onClose={() => setReviewAttemptId("")}
              />
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {releaseBlockers.length ? <div role="status" id="result-release-blockers" className="w-full rounded-xl border border-warning-border bg-warning p-4 text-warning-foreground">
              <p className="font-semibold">Before you can approve and release results</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{releaseBlockers.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            </div> : null}
            <p className="text-sm text-muted-foreground">Review confirmation and publication are completed together.</p>
            <Button
              size="exam-compact"
              aria-describedby={releaseBlockers.length ? "result-release-blockers" : undefined}
              disabled={
                !canApproveResults(data) || autoGrade.isPending ||
                release.isPending ||
                Boolean(data.releasedAt)
              }
              onClick={() => release.mutate()}
            >
              <Send aria-hidden />
              {data.releasedAt
                ? "Results released"
                : release.isPending
                  ? `Approving… ${approvalProgress.done}/${approvalProgress.total}`
                  : "Approve & release results"}
            </Button>
            {release.isError ? <p role="alert" className="w-full text-sm text-destructive">{message(release.error, release.error instanceof Error ? release.error.message : "Approval stopped. Saved reviews are kept. Refresh and try again.")}</p> : null}
          </div>
        </>
      )}
    </main>
  );
}
