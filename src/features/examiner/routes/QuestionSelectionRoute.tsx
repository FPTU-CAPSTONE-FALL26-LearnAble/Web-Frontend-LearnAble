import { useListPagination } from "@/components/workbench/useListPagination";
/* eslint-disable jsx-a11y/label-has-associated-control -- Radix checkbox rows and score controls are explicitly named. */
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, AudioLines, Check, CheckCheck, ChevronDown, CircleAlert, ClipboardList, Eye, FileQuestion, RotateCcw, Search, Sigma } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { getQuestion, getQuestions, getSubjects, getTopics } from "@/api/catalog";
import { setQuestionStatus } from "@/api/lecturer";
import { fetchAllPages } from "@/api/pagination";
import { getAvailableExamQuestions, getExamPaper, getExamPaperScenarioAudio, retryExamPaperScenarioAudio, setExamPaperQuestions } from "@/api/exams";
import { describeError } from "@/app/providers";
import { QuestionPreviewDialog } from "@/features/lecturer/questions/components/QuestionPreviewDialog";
import { useQuestionAudio, type QuestionAudio } from "@/features/lecturer/questions/audioStatus";
import { audioGenerationKey } from "@/features/lecturer/questions/components/AudioGenerationStatus";
import { questionTtsInput } from "@/features/lecturer/questions/model/questionTtsPreferences";
import { requestQuestionAudio } from "@/features/lecturer/questions/model/requestQuestionAudio";
import { questionListPrompt } from "@/features/lecturer/questions/model/codingSpokenContent";
import { ScenarioAudioPlayer } from "@/features/examiner/components/ScenarioAudioPlayer";
import { ScenarioAudioProgress } from "@/features/examiner/components/ScenarioAudioProgress";
import { PaperBalance } from "@/features/examiner/components/PaperBalance";
import { QuestionImportDialog } from "@/features/examiner/components/QuestionImportDialog";
import { computePaperBalance } from "@/features/examiner/workflow/paperBalance";
import { autoPick } from "@/features/examiner/workflow/autoPick";
import { operation } from "@/features/examiner/workflow/operationProgress";
import { PREPARATION_STEPS, practicePreparationSteps, usePreparationPaths } from "@/features/examiner/workflow/preparationPaths";
import { useExamPreparationDraft } from "@/features/examiner/workflow/examPreparation";
import { ApiNotice, PreparationHeader, PreparationSteps } from "@/features/examiner/workflow/PreparationShell";
import { Badge } from "@/shared/ui/primitives/badge";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Progress } from "@/shared/ui/primitives/progress";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { toast } from "@/shared/ui/primitives/toast";
import { formatQuestionId } from "@/shared/strings/questionId";
import { questionCategory, matchesQuestionCategory, questionCategoryLabel, questionCategoryOptions } from "@/features/examiner/workflow/questionCategory";

const recentImportKey = (paperId: string) => `learnable:paper:${paperId}:recent-import`;
function readRecentImport(paperId: string): string[] {
  try {
    const ids = JSON.parse(sessionStorage.getItem(recentImportKey(paperId)) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}
function audioProgress(audio: QuestionAudio | undefined) {
  if (!audio || !("total" in audio)) return "Checking status…";
  const label = audio.state === "ready" ? "Ready" : audio.state === "failed" ? "Failed" : audio.state === "waiting" ? "Generating" : "Not started";
  return `${label} · ${audio.ready}/${audio.total} segments`;
}

function eligibilityReasons(
  question: { examTypeId: string; reasons: string[] },
  examTypeId: string,
) {
  const reasons = question.reasons.map((reason) => {
    const normalized = reason.toLowerCase();
    if (normalized.includes("every option") && normalized.includes("audio")) {
      return "Every option needs audio";
    }
    if (normalized.includes("question") && normalized.includes("audio")) {
      return "Question needs audio";
    }
    return reason.replace(/\.$/, "");
  });

  if (question.examTypeId !== examTypeId) {
    reasons.push("Question does not match the exam type");
  }

  return [...new Set(reasons)];
}

export function QuestionSelectionRoute() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const paths = usePreparationPaths();
  const { draft, setDraft } = useExamPreparationDraft();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [readinessFilter, setReadinessFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [recentImportIds, setRecentImportIds] = useState<string[]>(() => readRecentImport(draft.examPaperId));
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [activationSelection, setActivationSelection] = useState<string[]>([]);
  const [activationProgress, setActivationProgress] = useState(0);
  const [activationResult, setActivationResult] = useState<{ succeeded: number; failures: { id: string; reason: string }[] } | null>(null);
  const scenarioAudioInput = questionTtsInput();
  const [scenarioExpanded, setScenarioExpanded] = useState(false);
  const recentQuestions = useQueries({ queries: recentImportIds.map((id) => ({
    queryKey: ["exam-paper", draft.examPaperId, "imported-question", id],
    queryFn: () => getQuestion(id),
    retry: false,
  })) });
  const recentAudio = useQuestionAudio(recentImportIds);
  const recentAudioReady = recentImportIds.filter((id) => recentAudio.get(id)?.state === "ready").length;
  const recentAudioGenerating = recentImportIds.filter((id) => recentAudio.get(id)?.state === "waiting").length;
  const recentAudioFailed = recentImportIds.filter((id) => recentAudio.get(id)?.state === "failed").length;
  const recentAudioPercent = recentImportIds.length ? Math.round(recentAudioReady / recentImportIds.length * 100) : 0;
  const paper = useQuery({ queryKey: ["exam-paper", draft.examPaperId, "details"], queryFn: () => getExamPaper(draft.examPaperId), enabled: Boolean(draft.examPaperId) });
  const hasScenario = Boolean(paper.data?.scenario?.trim());
  const scenarioAudioKey = ["exam-paper", draft.examPaperId, "scenario-audio"];
  const scenarioAudio = useQuery({
    queryKey: scenarioAudioKey,
    queryFn: () => getExamPaperScenarioAudio(draft.examPaperId),
    enabled: hasScenario,
    refetchInterval: (query) => query.state.data?.status === "Pending" || query.state.data?.status === "Processing" ? 3_000 : false,
  });
  const retryScenarioAudio = useMutation({
    mutationFn: () => retryExamPaperScenarioAudio(draft.examPaperId, scenarioAudioInput),
    onSuccess: (result) => { queryClient.setQueryData(scenarioAudioKey, result); toast({ title: "Scenario audio requested" }); },
    onError: (error) => toast({ title: "Scenario audio could not be requested", description: describeError(error), variant: "error" }),
  });
  const activateImportedQuestion = useMutation({
    mutationFn: (questionId: string) => setQuestionStatus(questionId, "Active"),
    onSuccess: async (_, questionId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["exam-paper", draft.examPaperId, "available-questions"] }),
        queryClient.invalidateQueries({ queryKey: ["exam-paper", draft.examPaperId, "imported-question", questionId] }),
        queryClient.invalidateQueries({ queryKey: ["question", questionId] }),
      ]);
      setPreviewId(null);
      toast({ title: "Question activated", description: "Its paper eligibility is being refreshed." });
    },
    onError: (error) => toast({ title: "Question could not be activated", description: describeError(error), variant: "error" }),
  });
  const requestImportedAudio = useMutation({
    mutationFn: async () => {
      const ids = [...new Set(recentImportIds)].filter((id) => recentAudio.get(id)?.state !== "ready");
      let failed = 0;
      let serverQueued = 0;
      let firstError = "";
      for (const id of ids) {
        try {
          if (await requestQuestionAudio(id) === "server") serverQueued++;
        } catch (error) {
          failed++;
          firstError ||= describeError(error);
        }
      }
      let scenarioResult = "";
      let scenarioError = "";
      if (hasScenario) {
        try {
          const current = await getExamPaperScenarioAudio(draft.examPaperId);
          const result = ["Missing", "Failed", "Cancelled"].includes(current.status)
            ? await retryExamPaperScenarioAudio(draft.examPaperId, scenarioAudioInput)
            : current;
          queryClient.setQueryData(scenarioAudioKey, result);
          if (!["Ready", "Pending", "Processing"].includes(result.status)) {
            throw new Error(`Scenario audio is still ${result.status.toLowerCase()}. Please retry.`);
          }
          scenarioResult = result.status === "Ready" ? "Scenario audio is ready." : "Scenario audio is queued or generating.";
        } catch (error) {
          scenarioError = `Scenario audio could not be requested: ${describeError(error)}`;
        }
      }
      return { total: ids.length, failed, serverQueued, firstError, scenarioResult, scenarioError };
    },
    onSuccess: ({ total, failed, serverQueued, firstError, scenarioResult, scenarioError }) => {
      void queryClient.invalidateQueries({ queryKey: audioGenerationKey });
      if (failed || scenarioError) toast({ title: "Some audio requests failed", description: [`${total - failed} of ${total} imported questions were sent.`, firstError, scenarioError, scenarioResult].filter(Boolean).join(" "), variant: "error" });
      else if (serverQueued) toast({ title: "Audio sent to the server queue", description: `The Local TTS endpoint was unavailable for ${serverQueued} question${serverQueued === 1 ? "" : "s"}. Your desktop Agent will remain idle for those requests. ${scenarioResult}`.trim() });
      else toast({ title: "Audio requested", description: `Checked ${total} newly imported question${total === 1 ? "" : "s"} for missing or failed audio. ${scenarioResult}`.trim() });
    },
  });
  const available = useQuery({
    queryKey: ["exam-paper", draft.examPaperId, "available-questions"],
    queryFn: () => fetchAllPages((PageNumber, PageSize) =>
      getAvailableExamQuestions(draft.examPaperId, { EligibleOnly: false, PageNumber, PageSize })),
    enabled: Boolean(draft.examPaperId),
    refetchInterval: (query) => {
      if (recentAudioReady === 0) return false;
      return query.state.data?.items.some((item) =>
        recentImportIds.includes(item.questionId) &&
        recentAudio.get(item.questionId)?.state === "ready" &&
        item.reasons.some((reason) => reason.toLowerCase().includes("question needs audio"))) ? 10_000 : false;
    },
  });
  useEffect(() => {
    if (recentAudioReady > 0) {
      void queryClient.invalidateQueries({ queryKey: ["exam-paper", draft.examPaperId, "available-questions"] });
    }
  }, [recentAudioReady, draft.examPaperId, queryClient]);
  const subjectTopics = useQuery({
    queryKey: ["exam-paper", draft.subjectId, "topics"],
    queryFn: () => getTopics({ SubjectId: draft.subjectId }),
    enabled: Boolean(draft.subjectId),
  });
  const subjects = useQuery({ queryKey: ["catalog", "subjects"], queryFn: () => getSubjects() });
  const subjectCode = subjects.data?.items.find((item) => item.subjectId === draft.subjectId)?.subjectCode ?? "";
  const topicIdList = (subjectTopics.data?.items ?? []).map((topic) => topic.topicId);
  // Every Active question of this subject, topic by topic, so each question can be labelled with its topic.
  const activeQuestions = useQuery({
    queryKey: ["exam-paper", draft.subjectId, "active-questions", draft.purpose, topicIdList.join(",")],
    queryFn: async () => ({
      items: (await Promise.all(topicIdList.map((topicId) => fetchAllPages((PageNumber, PageSize) => getQuestions({ Purpose: draft.purpose === "Practice" ? "Practice" : "Official", Status: "Active", TopicId: topicId, PageNumber, PageSize }))))).flatMap((page) => page.items),
    }),
    enabled: Boolean(draft.subjectId) && subjectTopics.isSuccess,
  });
  const topicNames = new Map((subjectTopics.data?.items ?? []).map((topic) => [topic.topicId, topic.topicName]));
  const topicOfQuestion = new Map((activeQuestions.data?.items ?? []).map((question) => [question.questionId, question.topicId]));
  // The plan from the setup step: points per question replaces each question's own default score.
  const scoreFor = (question: { defaultScore: number }) => draft.pointsPerQuestion > 0 ? draft.pointsPerQuestion : question.defaultScore;
  const selected = new Map(draft.selectedQuestions.map((item) => [item.questionId, item.maxScore]));
  const allRows = useMemo(() => {
    const bankQuestions = new Map((activeQuestions.data?.items ?? []).map((item) => [item.questionId, item]));
    const exactMatches = (available.data?.items ?? []).map((item) => ({ ...item, answerFormat: item.answerFormat ?? bankQuestions.get(item.questionId)?.answerFormat }));
    const exactIds = new Set(exactMatches.map((item) => item.questionId));
    const topicIds = new Set((subjectTopics.data?.items ?? []).map((topic) => topic.topicId));
    const wrongExamType = (activeQuestions.data?.items ?? [])
      .filter(
        (question) =>
          question.topicId &&
          topicIds.has(question.topicId) &&
          question.examTypeId !== draft.examTypeId &&
          !exactIds.has(question.questionId),
      )
      .map((question) => ({
        questionId: question.questionId,
        content: question.content,
        questionType: question.questionType,
        answerFormat: question.answerFormat,
        difficulty: question.difficulty,
        defaultScore: question.defaultScore,
        eligible: false,
        reasons: ["Question does not match the exam type"],
        examTypeId: question.examTypeId,
      }));
    return [...exactMatches, ...wrongExamType];
  }, [activeQuestions.data, available.data, draft.examTypeId, subjectTopics.data]);
  const recentRows = recentQuestions.map((result, index) => {
    const question = result.data;
    const questionId = recentImportIds[index];
    const availableRow = allRows.find((item) => item.questionId === questionId);
    if (availableRow) return { ...availableRow, answerFormat: availableRow.answerFormat ?? question?.answerFormat };
    return {
      questionId,
      content: question?.content ?? (result.isPending ? "Loading question details…" : "Question details unavailable"),
      questionType: question?.questionType ?? "Unknown",
      answerFormat: question?.answerFormat,
      difficulty: question?.difficulty ?? "Unknown",
      defaultScore: question?.defaultScore ?? 0,
      eligible: false,
      reasons: [result.isError ? "Question details could not be loaded" : question?.status === "Draft" ? "Activate this question after its audio is ready" : "Checking question eligibility…"],
      examTypeId: question?.examTypeId ?? draft.examTypeId,
    };
  });
  const difficulties = useMemo(
    () => [...new Set(allRows.map((item) => item.difficulty).filter(Boolean))].sort(),
    [allRows],
  );
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (sourceFilter === "imported" ? recentRows : allRows).filter((item) => {
      const eligible = item.eligible && eligibilityReasons(item, draft.examTypeId).length === 0;
      return (
        (!query || item.content?.toLowerCase().includes(query) || item.questionId.toLowerCase().includes(query)) &&
        matchesQuestionCategory(item, typeFilter) &&
        (difficultyFilter === "all" || item.difficulty === difficultyFilter) &&
        (readinessFilter === "all" || (readinessFilter === "eligible" ? eligible : !eligible))
      );
    });
  }, [allRows, recentRows, sourceFilter, difficultyFilter, draft.examTypeId, readinessFilter, search, typeFilter]);
  const eligibleRows = useMemo(() => rows.filter(
    (item) => item.eligible && eligibilityReasons(item, draft.examTypeId).length === 0,
  ), [rows, draft.examTypeId]);
  const list = useListPagination(rows, JSON.stringify([draft.examPaperId, search, typeFilter, difficultyFilter, readinessFilter, sourceFilter]), "Available question pages");
  const eligibleCount = eligibleRows.length;
  const awaitingActivation = (question: (typeof rows)[number]) => !question.eligible &&
    recentQuestions.some((result) => result.data?.questionId === question.questionId && result.data.status === "Draft") &&
    recentAudio.get(question.questionId)?.state === "ready";
  const activationRows = rows.filter(awaitingActivation);
  const activationIds = new Set(activationRows.map((question) => question.questionId));
  const selectedActivationIds = activationSelection.filter((id) => activationIds.has(id));
  const allActivationSelected = activationRows.length > 0 && activationRows.every((question) => activationSelection.includes(question.questionId));
  const activateSelected = useMutation({
    mutationFn: async (ids: string[]) => {
      const succeeded: string[] = [];
      const failures: { id: string; reason: string }[] = [];
      setActivationProgress(0);
      setActivationResult(null);
      for (const id of [...new Set(ids)]) {
        try { await setQuestionStatus(id, "Active"); succeeded.push(id); }
        catch (error) { failures.push({ id, reason: describeError(error) }); }
        setActivationProgress(succeeded.length + failures.length);
      }
      return { succeeded, failures };
    },
    onSuccess: async ({ succeeded, failures }) => {
      setActivationSelection((current) => current.filter((id) => !succeeded.includes(id)));
      setActivationResult({ succeeded: succeeded.length, failures });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["exam-paper", draft.examPaperId, "available-questions"] }),
        queryClient.invalidateQueries({ queryKey: ["exam-paper", draft.examPaperId, "imported-question"] }),
        ...succeeded.map((id) => queryClient.invalidateQueries({ queryKey: ["question", id] })),
      ]);
    },
  });
  const activationBusy = activateSelected.isPending || activateImportedQuestion.isPending;
  const allVisibleEligibleSelected = eligibleRows.length > 0 && eligibleRows.every((item) => selected.has(item.questionId));
  const filtersActive = Boolean(search.trim()) || typeFilter !== "all" || difficultyFilter !== "all" || readinessFilter !== "all" || sourceFilter !== "all";
  const toggleAllEligible = () => {
    setDraft((current) => {
      const visibleIds = new Set(eligibleRows.map((item) => item.questionId));
      if (allVisibleEligibleSelected) {
        return { ...current, selectedQuestions: current.selectedQuestions.filter((item) => !visibleIds.has(item.questionId)) };
      }
      const existingIds = new Set(current.selectedQuestions.map((item) => item.questionId));
      return {
        ...current,
        selectedQuestions: [
          ...current.selectedQuestions,
          ...eligibleRows
            .filter((item) => !existingIds.has(item.questionId))
            .map((item) => ({ questionId: item.questionId, maxScore: scoreFor(item) })),
        ],
      };
    });
  };
  const resetFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setDifficultyFilter("all");
    setReadinessFilter("all");
    setSourceFilter("all");
  };
  const [autoResult, setAutoResult] = useState<{ summary: string; warnings: string[] } | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<typeof draft.selectedQuestions | null>(null);
  const runAutoPick = (target: Record<string, number>, mode: "fill" | "restart") => {
    const byId = new Map(allRows.map((item) => [item.questionId, item]));
    const base = mode === "restart" ? [] : draft.selectedQuestions;
    const result = autoPick({
      candidates: eligibleRows,
      selected: base.map((item) => ({ questionId: item.questionId, difficulty: byId.get(item.questionId)?.difficulty })),
      total: draft.plannedQuestionCount,
      target,
    });
    if (result.alreadyFull) {
      setAutoResult({ summary: `The paper already has ${draft.plannedQuestionCount} questions. Use Pick again to choose new ones.`, warnings: [] });
      return;
    }
    setUndoSnapshot(draft.selectedQuestions);
    setDraft((current) => ({
      ...current,
      selectedQuestions: [...base, ...result.picks.map((id) => ({ questionId: id, maxScore: scoreFor(byId.get(id) ?? { defaultScore: 1 }) }))],
    }));
    const mix = (["Easy", "Medium", "Hard"] as const).filter((level) => result.added[level] > 0).map((level) => `${result.added[level]} ${level}`).join(", ");
    setAutoResult({
      summary: result.picks.length ? `Added ${result.picks.length} question${result.picks.length === 1 ? "" : "s"}: ${mix}.` : "No question could be added.",
      warnings: [
        ...result.shortages.map((shortage) => `Only ${shortage.got} of ${shortage.wanted} ${shortage.level} questions were eligible, so other levels filled the gap.`),
        ...(result.unfilled > 0 ? [`${result.unfilled} place${result.unfilled === 1 ? "" : "s"} could not be filled because there are not enough eligible questions.`] : []),
      ],
    });
  };
  const balance = useMemo(
    () => computePaperBalance(draft.selectedQuestions, allRows, eligibleRows),
    [allRows, eligibleRows, draft.selectedQuestions],
  );
  const totalScore = draft.selectedQuestions.reduce((sum, item) => sum + item.maxScore, 0);
  const save = useMutation({
    mutationFn: () => {
      const count = draft.selectedQuestions.length;
      operation.start("Saving the paper", [
        `Saving ${count} question${count === 1 ? "" : "s"} and their scores`,
        "Confirming the saved paper revision",
      ]);
      return setExamPaperQuestions(draft.examPaperId, draft.selectedQuestions, draft.paperETag);
    },
    onError: (error) => operation.fail(describeError(error)),
    onSuccess: (paper) => {
      operation.step(1);
      setDraft((current) => ({ ...current, paperETag: paper.eTag ?? current.paperETag }));
      operation.finish(`${paper.questions.length} questions · ${paper.totalScore} total points saved.`);
      toast({ title: "Question set saved", description: `${paper.questions.length} questions · ${paper.totalScore} total points.` });
      navigate(paths.operations);
    },
  });
  if (!draft.examPaperId) return <ApiNotice tone="error">Create an exam configuration and draft paper before selecting questions. <Link className="font-semibold underline" to={paths.setup}>Return to setup</Link>.</ApiNotice>;
  return <main className="space-y-6">
    <PreparationHeader title="Build the exam paper" />
    <PreparationSteps steps={draft.purpose === "Practice" ? practicePreparationSteps : PREPARATION_STEPS} current={1} />
    {available.error ? <ApiNotice tone="error"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">Questions could not be loaded.</p><p className="mt-1">{describeError(available.error)}</p></div><Button type="button" variant="outline" disabled={available.isFetching} onClick={() => void available.refetch()}><RotateCcw className="size-4" aria-hidden />{available.isFetching ? "Retrying…" : "Retry questions"}</Button></div></ApiNotice> : null}
    {subjectTopics.error || activeQuestions.error || save.error ? <ApiNotice tone="error">{describeError(subjectTopics.error || activeQuestions.error || save.error)}</ApiNotice> : null}
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <section className="examiner-major overflow-hidden">
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1"><label htmlFor="paper-question-search" className="mb-2 block text-sm font-semibold">Search questions</label><div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="paper-question-search" className="pl-10" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by content or question ID" aria-label="Search questions" />
            </div></div>
            <Button type="button" variant="outline" onClick={toggleAllEligible} disabled={!eligibleRows.length}>
              <CheckCheck className="size-4" aria-hidden />
              {allVisibleEligibleSelected ? "Clear visible selection" : "Select all eligible"}
            </Button>
            <QuestionImportDialog
              subjectId={draft.subjectId}
              subjectCode={subjectCode}
              examPaperId={draft.examPaperId}
              onImported={async (questionIds) => {
                setRecentImportIds(questionIds);
                sessionStorage.setItem(recentImportKey(draft.examPaperId), JSON.stringify(questionIds));
                setSearch(""); setTypeFilter("all"); setDifficultyFilter("all"); setReadinessFilter("all");
                setSourceFilter(questionIds.length ? "imported" : "all");
                await Promise.all([available.refetch(), activeQuestions.refetch(), paper.refetch()]);
              }}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto_auto] xl:items-end">
            <div className="space-y-2"><label htmlFor="paper-source-filter" className="text-sm font-semibold">Filter by import</label><Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger id="paper-source-filter" aria-label="Filter by import"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup><SelectItem value="all">All questions</SelectItem><SelectItem value="imported" disabled={!recentImportIds.length}>Just imported ({recentImportIds.length})</SelectItem></SelectGroup></SelectContent>
            </Select></div>
            <div className="space-y-2"><label htmlFor="paper-readiness-filter" className="text-sm font-semibold">Readiness</label><Select value={readinessFilter} onValueChange={setReadinessFilter}>
              <SelectTrigger id="paper-readiness-filter" aria-label="Filter by readiness"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All readiness</SelectItem><SelectItem value="eligible">Eligible only</SelectItem><SelectItem value="blocked">Needs attention</SelectItem></SelectContent>
            </Select></div>
            <div className="space-y-2"><label htmlFor="paper-type-filter" className="text-sm font-semibold">Question type</label><Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger id="paper-type-filter" aria-label="Filter by question type"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All question types</SelectItem>{questionCategoryOptions.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}</SelectContent>
            </Select></div>
            <div className="space-y-2"><label htmlFor="paper-difficulty-filter" className="text-sm font-semibold">Difficulty</label><Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
              <SelectTrigger id="paper-difficulty-filter" aria-label="Filter by difficulty"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All difficulties</SelectItem>{difficulties.map((difficulty) => <SelectItem key={difficulty} value={difficulty}>{difficulty}</SelectItem>)}</SelectContent>
            </Select></div>
            <Badge variant="outline" className="h-11 justify-center whitespace-nowrap px-3" aria-live="polite">{rows.length} shown · {eligibleCount} eligible</Badge>
            <Button type="button" variant="outline" onClick={resetFilters} disabled={!filtersActive}>
              <RotateCcw className="size-4" aria-hidden />Reset
            </Button>
          </div>
          {sourceFilter === "imported" || activationRows.length ? <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {sourceFilter === "imported" ? <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">

                <p role="status" className="text-xs text-muted-foreground">Audio: {recentAudioReady}/{recentImportIds.length} ready{recentAudioGenerating ? ` · ${recentAudioGenerating} generating` : ""}{recentAudioFailed ? ` · ${recentAudioFailed} failed` : ""}</p>
                {recentAudioReady !== recentImportIds.length || (hasScenario && scenarioAudio.data?.status !== "Ready") ? <Button type="button" size="exam-compact" variant="outline" aria-label={hasScenario ? "Create audio for imported questions and scenario" : "Create audio for imported questions"} disabled={!recentImportIds.length || requestImportedAudio.isPending || retryScenarioAudio.isPending || paper.isPending} onClick={() => requestImportedAudio.mutate()}><AudioLines aria-hidden />{requestImportedAudio.isPending ? "Requesting…" : "Create audio"}</Button> : null}
              </div> : null}
              {activationRows.length ? <div className="ml-auto flex flex-wrap items-center gap-2" aria-label="Bulk question activation">
                <span className="text-xs tabular-nums text-muted-foreground">{selectedActivationIds.length} selected</span>
                <Button type="button" size="exam-compact" variant="ghost" aria-label={allActivationSelected ? "Clear activation selection" : `Select all awaiting activation (${activationRows.length})`} disabled={activationBusy} onClick={() => setActivationSelection((current) => allActivationSelected ? current.filter((id) => !activationIds.has(id)) : [...new Set([...current, ...activationIds])])}>
                  <CheckCheck aria-hidden />{allActivationSelected ? "Clear" : `Select all (${activationRows.length})`}
                </Button>
                <Button type="button" size="exam-compact" aria-label={activateSelected.isPending ? `Activating ${activationProgress}/${activateSelected.variables?.length ?? 0}` : `Activate selected (${selectedActivationIds.length})`} disabled={!selectedActivationIds.length || activationBusy} onClick={() => activateSelected.mutate(selectedActivationIds)}><Check aria-hidden />{activateSelected.isPending ? `${activationProgress}/${activateSelected.variables?.length ?? 0}…` : `Activate (${selectedActivationIds.length})`}</Button>
              </div> : null}
            </div>
            {sourceFilter === "imported" && recentAudioReady < recentImportIds.length ? <Progress value={recentAudioPercent} aria-valuenow={recentAudioPercent} aria-label="Imported question audio ready" /> : null}
          </div> : null}
          {activationResult ? <div role="status" className="space-y-2 rounded-lg border border-border p-3 text-sm"><p className="font-semibold">{activationResult.succeeded} activated · {activationResult.failures.length} failed</p>{activationResult.failures.length ? <ul className="space-y-1 text-destructive">{activationResult.failures.map(({ id, reason }) => <li key={id}>{formatQuestionId(id)}: {reason}</li>)}</ul> : null}</div> : null}
          {hasScenario ? <section aria-labelledby="shared-scenario-heading" className="flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="shared-scenario-heading" className="font-semibold">Shared scenario</h2>
                <Button type="button" size="exam-compact" variant="outline" aria-label={scenarioExpanded ? "Collapse" : "Expand"} aria-expanded={scenarioExpanded} aria-controls="shared-scenario-content" onClick={() => setScenarioExpanded((value) => !value)}>
                  <ChevronDown aria-hidden className={cn("transition-transform", scenarioExpanded && "rotate-180")} />
                  <span className="sr-only">{scenarioExpanded ? "Collapse" : "Expand"}</span>
                </Button>
              </div>
            <ScenarioAudioPlayer audio={scenarioAudio.data} refreshing={scenarioAudio.isFetching} onRefresh={() => { void scenarioAudio.refetch(); }} />
              <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="exam-compact" variant="outline" aria-label="Regenerate scenario audio" disabled={retryScenarioAudio.isPending || requestImportedAudio.isPending || scenarioAudio.isPending || scenarioAudio.data?.status === "Pending" || scenarioAudio.data?.status === "Processing"} onClick={() => retryScenarioAudio.mutate()}><AudioLines aria-hidden />{retryScenarioAudio.isPending ? "Requesting…" : "Regenerate"}</Button>
              </div>
            </div>

            <ScenarioAudioProgress audio={scenarioAudio.data} error={scenarioAudio.error ? describeError(scenarioAudio.error) : undefined} refreshing={scenarioAudio.isFetching} onRefresh={() => { void scenarioAudio.refetch(); }} />
            <p id="shared-scenario-content" className={cn("whitespace-pre-wrap rounded-lg border border-border bg-card p-3 text-sm leading-relaxed", scenarioExpanded ? "overflow-visible" : "max-h-40 overflow-y-auto")}>{paper.data?.scenario}</p>
          </section> : null}
        </div>
        {sourceFilter === "all" && available.isPending ? <p role="status" className="p-6">Checking question eligibility…</p> : null}
        {sourceFilter === "imported" && recentQuestions.some((result) => result.isPending) ? <p role="status" className="p-6">Loading imported questions…</p> : null}
        {(sourceFilter === "imported" ? !recentQuestions.some((result) => result.isPending) : available.isSuccess) && rows.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-semibold">{filtersActive ? "No questions match these filters." : "No questions are available for this paper."}</p>
            <p className="mt-2 text-sm text-muted-foreground">{filtersActive ? "Try another question type or reset the filters." : "Check that questions belong to this subject and exam type."}</p>
          </div>
        ) : null}
        <div className="space-y-3 bg-muted/30 p-3">{list.items.map((question) => {
          const checked = selected.has(question.questionId);
          const reasons = eligibilityReasons(question, draft.examTypeId);
          const eligible = question.eligible && reasons.length === 0;
          const canActivate = awaitingActivation(question);
          const activationChecked = selectedActivationIds.includes(question.questionId);
          const activationMessage = "Audio is ready. Select this question to activate it, or open Preview to review it first.";
          const displayedReasons = canActivate
            ? [activationMessage, ...reasons.filter((reason) => !["Question needs audio", "Question must be Active", "Activate this question after its audio is ready"].includes(reason))]
            : reasons;
          const topicName = topicNames.get(topicOfQuestion.get(question.questionId) ?? "");
          return <article key={question.questionId} data-selected={eligible && checked ? "true" : undefined} className={`grid gap-4 rounded-xl border border-border bg-card p-5 transition-colors md:grid-cols-[auto_1fr_120px] md:items-start ${eligible && checked ? "border-success-border bg-success/35" : ""}`}>
            <Checkbox aria-label={canActivate ? `Select question ${question.questionId} for activation` : `Select question ${question.questionId}`} disabled={canActivate ? activationBusy : !eligible} checked={canActivate ? activationChecked : eligible && checked} onCheckedChange={() => {
              if (canActivate) { setActivationSelection((current) => activationChecked ? current.filter((id) => id !== question.questionId) : [...new Set([...current, question.questionId])]); return; }
              setDraft((current) => ({ ...current, selectedQuestions: checked ? current.selectedQuestions.filter((item) => item.questionId !== question.questionId) : [...current.selectedQuestions, { questionId: question.questionId, maxScore: scoreFor(question) }] }));
            }} />
            <div className="min-w-0"><p className="mb-2 text-sm font-bold text-primary" title={question.questionId} aria-label={`Question ID ${question.questionId}`}>{formatQuestionId(question.questionId)}</p><div className="flex flex-wrap gap-2"><Badge variant="outline">{questionCategoryLabel(question)}</Badge><Badge variant="outline">{question.difficulty}</Badge>{eligible ? <Badge variant={checked ? "outline" : "secondary"}>Eligible</Badge> : canActivate ? <Badge variant="secondary">Awaiting activation</Badge> : <Badge variant="destructive">Needs attention</Badge>}</div><h2 className={`mt-3 break-words font-semibold leading-relaxed ${question.questionType === "Coding" ? "line-clamp-3" : ""}`}>{questionListPrompt(question.content, question.questionType)}</h2>{sourceFilter === "imported" ? <p className="mt-2 text-sm font-semibold" aria-label={`Audio progress for question ${question.questionId}`}>Audio: {audioProgress(recentAudio.get(question.questionId))}</p> : null}{displayedReasons.length ? <ul className="mt-3 space-y-1" aria-label="Question eligibility issues">{displayedReasons.map((reason) => <li key={reason} className={cn("flex items-start gap-2 text-sm", reason === activationMessage ? "text-muted-foreground" : "text-destructive")}><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{reason === "Question needs audio" && sourceFilter === "imported" && recentAudio.get(question.questionId)?.state === "ready" ? "Audio job is ready, but the question bank still reports no attached audio." : reason}</span></li>)}</ul> : null}{subjectCode || topicName ? <p className="mt-2 text-sm"><span className="font-semibold text-primary">{subjectCode}</span>{subjectCode && topicName ? " · " : ""}{topicName ? <span className="text-muted-foreground">{topicName}</span> : null}</p> : null}<Button type="button" variant="outline" className="mt-3" onClick={() => setPreviewId(question.questionId)}><Eye aria-hidden />Preview<span className="sr-only"> question {formatQuestionId(question.questionId)}</span></Button></div>
            <div className="space-y-3"><label className="grid gap-2 text-sm font-semibold">Max score<Input type="number" min={0.01} step="any" disabled={!eligible || !checked} value={checked ? selected.get(question.questionId) : scoreFor(question)} onChange={(event) => setDraft((current) => ({ ...current, selectedQuestions: current.selectedQuestions.map((item) => item.questionId === question.questionId ? { ...item, maxScore: Number(event.target.value) } : item) }))} /></label>
              {draft.purpose !== "Practice" && question.examTypeId !== draft.examTypeId && (question.questionType === "Coding" || questionCategory(question) === "Diagram") ? <div className="space-y-2 text-sm"><p className="text-muted-foreground">This question must be saved as PE. Save its exam type, then return and refresh this list.</p><Button asChild variant="outline" size="exam-compact"><Link to={`/lecturer/questions/new?purpose=exam&edit=${encodeURIComponent(question.questionId)}`}>Fix exam type</Link></Button></div> : null}
            </div>
          </article>;
        })}</div>
        {list.pagination}
      </section>
      <aside className="min-w-0 space-y-4 xl:sticky xl:top-6 xl:self-start" aria-label="Paper summary">
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <header className="flex items-center gap-3 border-b border-border px-5 py-4">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <ClipboardList className="size-5" />
            </span>
            <h2 className="text-lg font-bold text-foreground">Paper summary</h2>
          </header>
          <dl className="divide-y divide-border px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <dt className="flex min-w-0 items-center gap-3 text-sm font-semibold text-muted-foreground">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <FileQuestion className="size-5" aria-hidden />
                </span>
                Selected questions
              </dt>
              <dd className="text-2xl font-extrabold tabular-nums text-foreground">{draft.selectedQuestions.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-4">
              <dt className="flex min-w-0 items-center gap-3 text-sm font-semibold text-muted-foreground">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Sigma className="size-5" aria-hidden />
                </span>
                Total score
              </dt>
              <dd className="text-2xl font-extrabold tabular-nums text-foreground">{totalScore}</dd>
            </div>
          </dl>
        </section>
        <PaperBalance
          balance={balance}
          autoPick={{
            plannedCount: draft.plannedQuestionCount,
            onPlannedCountChange: (plannedQuestionCount) => setDraft((current) => ({ ...current, plannedQuestionCount })),
            eligibleCount: eligibleRows.length,
            onAutoPick: runAutoPick,
            result: autoResult,
            canUndo: undoSnapshot !== null,
            onUndo: () => {
              if (!undoSnapshot) return;
              setDraft((current) => ({ ...current, selectedQuestions: undoSnapshot }));
              setUndoSnapshot(null);
              setAutoResult({ summary: "The auto-pick was undone.", warnings: [] });
            },
          }}
        />
        <ApiNotice><span className="flex gap-2"><Check className="size-5 shrink-0 text-success-foreground" /> Ineligible questions remain visible with the exact issue to resolve.</span></ApiNotice>
        <div className="grid grid-cols-2 gap-2"><Button variant="outline" className="w-full" asChild><Link to={draft.editingPaper ? `${paths.setup}?edit=1` : paths.setup}><ArrowLeft />Back</Link></Button><Button className="w-full" disabled={!draft.selectedQuestions.length || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save paper"}<ArrowRight /></Button></div>
      </aside>
    </div>
    <QuestionPreviewDialog purpose={draft.purpose === "Practice" ? "practice" : "exam"} questionId={previewId} course="" topic="" onClose={() => setPreviewId(null)} onActivate={previewId && recentImportIds.includes(previewId) && recentAudio.get(previewId)?.state === "ready" && !allRows.find((item) => item.questionId === previewId)?.eligible ? () => activateImportedQuestion.mutate(previewId) : undefined} activating={activationBusy} />
  </main>;
}
