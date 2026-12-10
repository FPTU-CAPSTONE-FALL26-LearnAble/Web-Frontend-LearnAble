/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex -- The resizable ARIA separator is keyboard and pointer operated. */
import { questionTtsInput } from "@/features/lecturer/questions/model/questionTtsPreferences";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useBlocker, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Save,
  ListChecks,
  FileText,
  Terminal,
  Sigma,
  AudioLines,
  PencilLine,
  Bold,
  Italic,
  Underline,
  ImagePlus,
  FileUp,
} from "lucide-react";
import "../components/lecturer-studio.css";
import { Button } from "@/shared/ui/primitives/button";
import { CardContent } from "@/shared/ui/primitives/card";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/ui/primitives/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import { ChoiceField, TextField } from "@/features/lecturer/questions/components/QuestionFields";
import { QuestionTypeForm } from "@/features/lecturer/questions/components/QuestionTypeForm";
import { QuestionPreview } from "@/features/lecturer/questions/components/QuestionPreview";
import { readingOrder } from "@/features/lecturer/questions/components/accessibilityReview";
import {
  createDraft,
  draftKey,
  essayLoadFields,
  essaySaveFields,
  activeExamTypes,
  readDraft,
  validateDraft,
  type QuestionDraft,
  type QuestionType,
} from "@/features/lecturer/questions/model";
import { buildExamTypeOptions } from "@/lib/examTypeLabel";
import { useAcademicOptions } from "@/features/lecturer/shared/api/useLecturerData";
import { ReadState, ScrollRegion } from "@/features/lecturer/shared/components/Workbench";
import { useAuthStore } from "@/features/auth/store/authStore";
import { describeError } from "@/app/providers";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { toast } from "@/shared/ui/primitives/toast";
import { createQuestionOption, createQuestionWithOptions, deleteQuestionOption, generateLocalQuestionAudio, getQuestion, getQuestionImages, queueQuestionAudioGeneration, updateQuestion, updateQuestionOption, uploadQuestionAudio, uploadQuestionOptionAudio, type CreateQuestionInput } from "@/api/lecturer";
import { ApiFailure } from "@/api/client";
import { getExamTypes } from "@/api/exams";
import { QuestionAudioActions, QuestionAudioStatus } from "@/features/lecturer/questions/components/AudioGenerationStatus";
import { QuestionSequenceAudio } from "@/features/lecturer/questions/components/QuestionSequenceAudio";
import { QuestionImagesManager } from "@/features/lecturer/questions/components/QuestionImagesManager";
import { getCodingLanguages, getCodingQuestion, saveCodingQuestion, validateCodingQuestion } from "@/api/coding";
import { codingConfiguration, loadCodingConfiguration } from "../model/codingConfiguration";
import { questionPromptWithoutGeneratedDetails } from "@/features/lecturer/questions/model/codingSpokenContent";

export function CreateQuestionRoute() {
  const queryClient = useQueryClient();
  const studioBodyRef = useRef<HTMLDivElement>(null);
  const [editorWidth, setEditorWidth] = useState(52);
  const [resizing, setResizing] = useState(false);
  const [activeFormats, setActiveFormats] = useState<string[]>([]);
  const [searchParams] = useSearchParams();
  const purpose =
    searchParams.get("purpose") === "practice" ? "practice" : "exam";
  const editingId = searchParams.get("edit") ?? "";
  const desktopExamOnly = searchParams.get("purpose") === "exam";
  const purposeLabel = "Question";
  const bankPath = purpose === "practice" ? "/lecturer/questions/practice" : "/lecturer/questions/exam";
  const navigate = useNavigate();
  useRouteAnnouncer(`${editingId ? "Edit" : "Create"} question`, `${editingId ? "Edit" : "Create"} question`);
  const userId = useAuthStore((state) => state.user?.id) ?? "anonymous";
  const [draft, setDraft] = useState<QuestionDraft>(
    () => editingId ? createDraft() : readDraft(userId, purpose) ?? createDraft(),
  );
  const editQuestion = useQuery({ queryKey: ["question", editingId], queryFn: () => getQuestion(editingId), enabled: Boolean(editingId) });
  const editCoding = useQuery({ queryKey: ["coding-question", editingId], queryFn: () => getCodingQuestion(editingId), enabled: Boolean(editingId) && editQuestion.data?.questionType === "Coding", retry: false, meta: { silent: true } });
  const editImages = useQuery({ queryKey: ["question-images", editingId], queryFn: () => getQuestionImages(editingId), enabled: Boolean(editingId), retry: false, meta: { silent: true } });
  const codingLanguages = useQuery({ queryKey: ["coding-languages"], queryFn: getCodingLanguages, enabled: draft.type === "code", retry: false });
  const availableCodingLanguages = useMemo(() => desktopExamOnly
    ? (codingLanguages.data ?? []).filter((language) => language.startsWith("c-"))
    : codingLanguages.data ?? [], [codingLanguages.data, desktopExamOnly]);
  useEffect(() => {
    if (editingId || draft.type !== "code" || draft.starterCode.trim() || !availableCodingLanguages.length || availableCodingLanguages.includes(draft.language)) return;
    setDraft((current) => current.type === "code" ? { ...current, language: availableCodingLanguages[0], starterCode: "" } : current);
  }, [availableCodingLanguages, draft, editingId]);
  const academic = useAcademicOptions();
  const examTypes = useQuery({
    queryKey: ["exam-types", "active"],
    queryFn: getExamTypes,
  });
  const purposeExamTypes = useMemo(
    () => activeExamTypes(examTypes.data ?? []),
    [examTypes.data],
  );
  const subjects = useMemo(() => academic.subjects.data?.items ?? [], [academic.subjects.data?.items]);
  const courseOptions = subjects.map((subject) => ({
    value: subject.subjectCode,
    label: `${subject.subjectCode} · ${subject.subjectNameEn ?? "Not available"}`,
  }));
  const subjectId = subjects.find(
    (subject) => subject.subjectCode === draft.course,
  )?.subjectId;
  const topicOptions = [
    ...new Set(
      (academic.topics.data?.items ?? [])
        .filter((topic) => topic.subjectId === subjectId)
        .map((topic) => topic.topicName),
    ),
  ];
  const requiresPE = purpose === "exam" && (draft.type === "code" || draft.type === "essay" && draft.answerFormat === "PlantUml");
  const allowedExamTypes = useMemo(() => requiresPE ? purposeExamTypes.filter((type) => type.code?.trim().toUpperCase() === "PE") : purposeExamTypes, [requiresPE, purposeExamTypes]);
  const examTypeOptions = buildExamTypeOptions(allowedExamTypes);
  useEffect(() => {
    if (!examTypes.isSuccess) return;
    setDraft((current) => {
      if (
        (requiresPE ? allowedExamTypes : purposeExamTypes).some(
          (examType) => examType.examTypeId === current.examTypeId,
        )
      ) {
        return current;
      }
      return { ...current, examTypeId: allowedExamTypes[0]?.examTypeId ?? "" };
    });
  }, [examTypes.isSuccess, purposeExamTypes, requiresPE, allowedExamTypes]);
  const selectedTopicId = (academic.topics.data?.items ?? []).find(
    (topic) => topic.subjectId === subjectId && topic.topicName === draft.topic,
  )?.topicId;
  const [saved, setSaved] = useState(() => JSON.stringify(draft));
  const [restored, setRestored] = useState(() => !!readDraft(userId, purpose));
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [files, setFiles] = useState({ image: "", audio: "" });
  const fileRefs = useRef(files);
  const selectedFiles = useRef<{ image?: File; audio?: File }>({});
  const selectedOptionAudio = useRef(new Map<number, File>());
  const [optionAudioNames, setOptionAudioNames] = useState<Record<number, string>>({});
  const errorRef = useRef<HTMLDivElement>(null);
  const loadedEditRef = useRef("");
  const savedNavigation = useRef(false);
  const dirty =
    JSON.stringify(draft) !== saved || !!files.image || !!files.audio || selectedOptionAudio.current.size > 0;
  const blocker = useBlocker(() => dirty && !savedNavigation.current);
  useEffect(() => {
    if (!editingId || !editQuestion.data || loadedEditRef.current === editingId || (editQuestion.data.questionType === "Coding" && (editCoding.isPending || editCoding.isError))) return;
    const topic = (academic.topics.data?.items ?? []).find((item) => item.topicId === editQuestion.data?.topicId);
    const subject = subjects.find((item) => item.subjectId === topic?.subjectId);
    if (!topic || !subject) return;
    const source = editQuestion.data;
    const common = {
      examTypeId: source.examTypeId,
      course: subject.subjectCode,
      topic: topic.topicName,
      difficulty: (["Easy", "Medium", "Hard"].includes(source.difficulty) ? source.difficulty : "Medium") as "Easy" | "Medium" | "Hard",
      points: String(source.defaultScore),
      content: source.content,
    };
    const type: QuestionType = source.questionType === "Multiple" ? "multiple" : source.questionType === "Essay" ? "essay" : source.questionType === "Coding" ? "code" : "single";
    const loaded = type === "essay"
      ? { ...createDraft("essay", common), instructions: source.referenceAnswer ?? "", ...essayLoadFields(source) }
      : type === "code" ? (() => { const base = createDraft("code", { ...common, content: questionPromptWithoutGeneratedDetails(source.content) }); return base.type === "code" ? loadCodingConfiguration(base, editCoding.data) : base; })()
      : { ...createDraft(type, common), options: source.options.map((option) => ({ text: option.content, description: "", correct: option.isCorrect })) };
    setDraft(loaded);
    setSaved(JSON.stringify(loaded));
    setRestored(false);
    loadedEditRef.current = editingId;
  }, [academic.topics.data?.items, editCoding.data, editCoding.isPending, editCoding.isError, editQuestion.data, editingId, subjects]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  useEffect(
    () => () => {
      Object.values(fileRefs.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    },
    [],
  );
  const update = (value: QuestionDraft) => {
    savedNavigation.current = false;
    setDraft(value);
    setErrors([]);
    setMessage("");
  };
  const resizeFromPointer = (clientX: number) => {
    const bounds = studioBodyRef.current?.getBoundingClientRect();
    if (!bounds?.width) return;
    const next = ((clientX - bounds.left) / bounds.width) * 100;
    setEditorWidth(Math.min(70, Math.max(35, next)));
  };
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing(true);
    resizeFromPointer(event.clientX);
  };
  const onFile = (kind: "image" | "audio", file?: File) => {
    if (
      file &&
      (file.size > 10 * 1024 * 1024 ||
        (kind === "image"
          ? !["image/png", "image/jpeg", "image/webp"].includes(file.type)
          : file.type !== "audio/mpeg" && !file.name.toLowerCase().endsWith(".mp3")))
    ) {
      setMessage("Choose a supported file smaller than 10 MB.");
      return;
    }
    if (fileRefs.current[kind]) URL.revokeObjectURL(fileRefs.current[kind]);
    selectedFiles.current[kind] = file;
    const value = {
      ...fileRefs.current,
      [kind]: file ? URL.createObjectURL(file) : "",
    };
    fileRefs.current = value;
    setFiles(value);
  };
  const onOptionAudio = (index: number, file?: File) => {
    if (file && (file.size > 10 * 1024 * 1024 || (file.type !== "audio/mpeg" && !file.name.toLowerCase().endsWith(".mp3")))) {
      setMessage("Choose an MP3 file smaller than 10 MB.");
      return;
    }
    if (file) selectedOptionAudio.current.set(index, file);
    else selectedOptionAudio.current.delete(index);
    setOptionAudioNames((current) => {
      const next = { ...current };
      if (file) next[index] = file.name;
      else delete next[index];
      return next;
    });
  };
  const removeOptionAudio = (removedIndex: number) => {
    const nextFiles = new Map<number, File>();
    selectedOptionAudio.current.forEach((file, index) => {
      if (index < removedIndex) nextFiles.set(index, file);
      if (index > removedIndex) nextFiles.set(index - 1, file);
    });
    selectedOptionAudio.current = nextFiles;
    setOptionAudioNames(Object.fromEntries([...nextFiles].map(([index, file]) => [index, file.name])));
  };
  const unavailable = (label: string) =>
    toast({
      title: "Option not available",
      description: `${label} isn’t available yet. Your work is still here and has not been submitted.`,
    });
  const saveDraft = () => {
    try {
      localStorage.setItem(draftKey(userId, purpose), JSON.stringify(draft));
      setSaved(JSON.stringify(draft));
      setMessage(
        "Draft saved on this browser only. Image and audio files are not saved.",
      );
    } catch {
      setMessage(
        "Unable to save this draft. Browser storage may be full or unavailable. Keep this page open and copy your content.",
      );
    }
  };
  const saveQuestion = useMutation({
    mutationFn: async () => {
      if (!selectedTopicId) throw new Error("Topic not found");
      if (requiresPE && !allowedExamTypes.some((type) => type.examTypeId === draft.examTypeId)) throw new Error("Coding and PlantUML questions require an active PE exam type. Choose PE before saving.");
      if (!["single", "multiple", "essay", "code"].includes(draft.type)) {
        throw new Error("Unsupported question type");
      }
      const questionType = draft.type === "single" ? "Single" : draft.type === "multiple" ? "Multiple" : draft.type === "essay" ? "Essay" : "Coding";
      const input: Omit<CreateQuestionInput, "topicId" | "sourceType"> = {
          ...(!editingId ? { purpose: purpose === "practice" ? "Practice" as const : "Official" as const } : {}),
          examTypeId: draft.examTypeId,
          content: draft.type === "code" ? questionPromptWithoutGeneratedDetails(draft.content) : draft.content.trim(),
          questionType,
          difficulty: draft.difficulty,
          defaultScore: Number(draft.points),
          referenceAnswer: draft.type === "essay" ? draft.instructions : null,
          ...(draft.type === "essay" ? essaySaveFields(draft) : { gradingCriteria: null, maxWords: null }),
        };
      const optionInputs = draft.type === "single" || draft.type === "multiple"
        ? draft.options.map((option, index) => ({ content: option.text.trim(), isCorrect: option.correct, displayOrder: index + 1 }))
        : [];
      const question = editingId
        ? await (async () => {
            const existing = editQuestion.data?.options ?? [];
            if (questionType === "Essay" && existing.length) {
              await Promise.all(existing.map((option) => deleteQuestionOption(option.optionId)));
            }
            await updateQuestion(editingId, input);
            const optionIds: string[] = [];
            for (let index = 0; index < optionInputs.length; index += 1) {
              const option = optionInputs[index];
              const current = existing[index];
              if (current) {
                await updateQuestionOption(current.optionId, option);
                optionIds.push(current.optionId);
              } else {
                const created = await createQuestionOption({ ...option, questionId: editingId });
                optionIds.push(created.optionId);
              }
            }
            if (questionType !== "Essay") {
              await Promise.all(existing.slice(optionInputs.length).map((option) => deleteQuestionOption(option.optionId)));
            }
            return { questionId: editingId, createdOptions: optionIds.map((optionId) => ({ optionId })) };
          })()
        : await createQuestionWithOptions({ ...input, topicId: selectedTopicId }, optionInputs);
      if (selectedFiles.current.audio) {
        await uploadQuestionAudio(question.questionId, selectedFiles.current.audio);
      }
      await Promise.all(
        (question.createdOptions ?? []).map((option, index) => {
          const file = selectedOptionAudio.current.get(index);
          return file ? uploadQuestionOptionAudio(option.optionId, file) : Promise.resolve();
        }),
      );
      if (draft.type === "code") {
        try {
          await saveCodingQuestion(question.questionId, codingConfiguration(draft));
          await validateCodingQuestion(question.questionId);
        } catch (error) {
          throw new Error(`The question was saved, but its Coding setup needs attention. ${describeError(error)}`);
        }
      }
      // Audio generation is asynchronous. Older environments still use the server worker.
      // A queue failure must never turn a successfully saved question into a failed save.
      try {
        const jobs = await generateLocalQuestionAudio(question.questionId, questionTtsInput());
        return { ...question, audioGenerationQueued: jobs.filter((job) => job.status === "Pending").length };
      } catch (error) {
        if (!(error instanceof ApiFailure) || error.detail.kind !== "not_found") {
          return { ...question, audioGenerationQueued: null };
        }
        try {
          const audioGeneration = await queueQuestionAudioGeneration(question.questionId);
          return { ...question, audioGenerationQueued: audioGeneration.queued + audioGeneration.requeued };
        } catch {
          return { ...question, audioGenerationQueued: null };
        }
      }
    },
    onSuccess: (question) => {
      void queryClient.invalidateQueries({ queryKey: ["exam-paper"] });
      void queryClient.invalidateQueries({ queryKey: ["question", question.questionId] });
      localStorage.removeItem(draftKey(userId, purpose));
      savedNavigation.current = true;
      setSaved(JSON.stringify(draft));
      const audioMessage = question.audioGenerationQueued == null
        ? "The question was saved, but automatic audio could not be queued. You can save again to retry."
        : question.audioGenerationQueued > 0
          ? "Audio generation was added to the queue."
          : "Audio is already queued or ready.";
      toast({
        title: editingId ? "Question updated" : "Question saved",
        description: `${editingId ? "The question and its answer options were updated." : "The question is now available in the question bank."} ${audioMessage}`,
      });
      void navigate(bankPath);
    },
    onError: (error) => {
      toast({
        title: "Question needs attention",
        description: error instanceof Error && error.message === "Unsupported question type"
          ? "This question type cannot be submitted yet. Your work remains saved in this browser."
          : error instanceof Error && error.message.startsWith("The question was saved,")
            ? error.message
            : `We couldn’t save this question. ${describeError(error)} Your editor content has been preserved.`,
        variant: "error",
      });
    },
  });
  const submit = () => {
    if (editingId && editQuestion.data?.questionType === "Coding" && (editCoding.isPending || editCoding.isError)) {
      setMessage("Load the existing Coding settings before saving this question.");
      return;
    }
    if (draft.type === "code" && !availableCodingLanguages.includes(draft.language)) {
      setMessage(desktopExamOnly ? "Choose a C runtime supported by the Desktop exam app before saving." : "Choose an available coding runtime before saving. Refresh when the execution service is ready.");
      return;
    }
    const problems = validateDraft(draft);
    setErrors(problems);
    if (problems.length) {
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    saveQuestion.mutate();
  };
  return (
    <div className="question-studio">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-6 py-2">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
        >
          <Link
            className="inline-flex min-h-11 items-center hover:underline"
            to="/lecturer/dashboard"
          >
            Home
          </Link>
          <span aria-hidden>/</span>
          <Link
            className="inline-flex min-h-11 items-center hover:underline"
            to={bankPath}
          >
            Question Bank
          </Link>
          <span aria-hidden>/</span>
          <span aria-current="page" className="font-semibold text-primary">
            {editingId ? `Edit ${purposeLabel}` : purposeLabel}
          </span>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to={`/lecturer/questions/import?purpose=${purpose}`}>
              <FileUp aria-hidden />
              Import question file
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={bankPath}>Cancel</Link>
          </Button>
        </div>
      </header>
      {restored && (
        <Alert>
          <AlertTitle>Local draft restored</AlertTitle>
          <AlertDescription>
            Your draft was restored from this browser. Select image and audio
            files again if needed.
          </AlertDescription>
        </Alert>
      )}
      {editingId && editQuestion.data?.questionType === "Coding" && editCoding.isError ? <div role="alert" className="space-y-3 rounded-xl border border-destructive p-4 text-sm text-destructive"><p>Coding settings could not be loaded. Retry before saving to keep the existing test cases.</p><Button type="button" variant="outline" onClick={() => void editCoding.refetch()}>Retry coding settings</Button></div> : null}
      {message && (
        <Alert role="status">
          <AlertTitle>Question Studio</AlertTitle>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {!!errors.length && (
        <div ref={errorRef} tabIndex={-1} className="outline-none">
          <Alert variant="destructive">
            <AlertTitle>Review your question</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-5">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        </div>
      )}
      {examTypes.isSuccess && purposeExamTypes.length === 0 && (
        <Alert variant="destructive">
          <AlertTitle>Exam type unavailable</AlertTitle>
          <AlertDescription>
            No active exam type is available. Ask an administrator to enable an exam type before creating questions.
          </AlertDescription>
        </Alert>
      )}
      <div
        ref={studioBodyRef}
        className="studio-body"
        style={{
          gridTemplateColumns: `minmax(0, ${editorWidth}fr) 0.75rem minmax(0, ${100 - editorWidth}fr)`,
        }}
      >
        <section
          aria-label="Question authoring canvas"
          className="studio-pane studio-editor flex flex-col gap-6"
        >
          <header className="pb-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="flex items-center gap-2 text-xl font-bold text-primary">
                <PencilLine aria-hidden className="size-5 text-primary" />
                {editingId ? "Edit" : "Create"} question
              </h1>
            </div>
          </header>
          <CardContent className="space-y-6 px-0">
            <div className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2 xl:grid-cols-3">
              <ChoiceField
                size="exam"
                label="Course"
                required
                value={draft.course}
                options={courseOptions}
                placeholder="Select course"
                disabled={Boolean(editingId)}
                onChange={(course) => update({ ...draft, course, topic: "" })}
              />
              <ChoiceField
                size="exam"
                label="Topic"
                required
                value={draft.topic}
                options={topicOptions}
                placeholder={subjectId ? "Select topic" : "Select a course first"}
                disabled={!subjectId || Boolean(editingId)}
                onChange={(topic) => update({ ...draft, topic })}
              />
              <ChoiceField
                size="exam"
                label="Exam type"
                required
                value={draft.examTypeId}
                options={examTypeOptions}
                placeholder="Select exam type"
                onChange={(examTypeId) => update({ ...draft, examTypeId })}
              />
              {requiresPE ? <p className="text-sm text-muted-foreground">Coding and PlantUML questions belong to PE (Practical Exam).{!allowedExamTypes.length ? " No active PE exam type is available. Ask the academic coordinator to enable it before saving." : ""}</p> : null}
              <ChoiceField
                size="exam"
                label="Difficulty"
                value={draft.difficulty}
                options={["Easy", "Medium", "Hard"]}
                onChange={(difficulty) => update({ ...draft, difficulty: difficulty as "Easy" | "Medium" | "Hard" })}
              />
              <TextField
                size="exam"
                label="Points"
                required
                error={errors.find((error) => error.startsWith("Points"))}
                type="number"
                min="0.1"
                step="0.5"
                value={draft.points}
                onChange={(points) => update({ ...draft, points })}
              />
            </div>
            <ReadState
              pending={academic.subjects.isPending || academic.topics.isPending || examTypes.isPending}
              error={academic.subjects.error || academic.topics.error || examTypes.error}
              retry={() => {
                void academic.subjects.refetch();
                void academic.topics.refetch();
                void examTypes.refetch();
              }}
            />
            <fieldset>
              <legend className="mb-3 text-sm font-semibold">
                Question type
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { value: "choice", label: "Multiple choice", icon: ListChecks },
                  { value: "essay", label: "Essay", icon: FileText },
                  { value: "diagram", label: "Diagram (PlantUML)", icon: PencilLine },
                  { value: "code", label: "Coding", icon: Terminal },
                ].map(({ value, label, icon: Icon }) => {
                  const current = draft.type === "single" || draft.type === "multiple" ? "choice" : draft.type === "essay" && draft.answerFormat === "PlantUml" ? "diagram" : draft.type;
                  return <Button key={value} type="button" variant={current === value ? "default" : "outline"} size="exam-compact" className="justify-start whitespace-normal text-left" aria-pressed={current === value} onClick={() => {
                    if (current === value) return;
                    const next = draft.type === "essay" && (value === "essay" || value === "diagram") ? draft : createDraft(value === "choice" ? "single" : value === "diagram" ? "essay" : value as QuestionType, draft);
                    update(next.type === "essay" ? { ...next, answerFormat: value === "diagram" ? "PlantUml" : "Text" } : next);
                  }}><Icon aria-hidden /><span>{label}</span></Button>;
                })}
              </div>
              {draft.type === "single" || draft.type === "multiple" ? <div className="mt-3"><ChoiceField label="Answer selection" value={draft.type} options={[{ value: "single", label: "Single answer" }, { value: "multiple", label: "Multiple answers" }]} onChange={(value) => {
                if (value === draft.type) return;
                let keptCorrect = false;
                update({ ...draft, type: value as "single" | "multiple", options: draft.options.map((option) => {
                  const correct = value === "multiple" ? option.correct : option.correct && !keptCorrect;
                  if (correct) keptCorrect = true;
                  return { ...option, correct };
                }) });
              }} /></div> : null}
            </fieldset>
            <div className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                  <PencilLine aria-hidden className="size-5 stroke-[2.5] text-primary" />
                  Question content
                </h2>
              </div>
              <div
                className="flex flex-wrap gap-1 rounded-t-xl border border-border p-1"
                role="toolbar"
                aria-label="Question content tools"
              >
                {[
                  { label: "Bold", icon: Bold },
                  { label: "Italic", icon: Italic },
                  { label: "Underline", icon: Underline },
                  { label: "Insert image", icon: ImagePlus },
                  { label: "Code block", icon: Terminal },
                  { label: "MathML", icon: Sigma },
                ].map(({ label, icon: Icon }) => {
                  const toggleable = ["Bold", "Italic", "Underline"].includes(label);
                  const selected = activeFormats.includes(label);
                  return (
                    <Button
                      key={label}
                      variant="ghost"
                      size="icon"
                      aria-label={label}
                      aria-pressed={toggleable ? selected : undefined}
                      className={selected ? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground" : ""}
                      onClick={() => {
                        if (!toggleable) {
                          unavailable(label);
                          return;
                        }
                        setActiveFormats((current) =>
                          current.includes(label)
                            ? current.filter((item) => item !== label)
                            : [...current, label],
                        );
                      }}
                    >
                      <Icon aria-hidden />
                    </Button>
                  );
                })}
              </div>
              <TextField
                label="Question content"
                required
                error={errors.find((error) =>
                  error.startsWith("Question content"),
                )}
                multiline
                value={draft.content}
                onChange={(content) => update({ ...draft, content })}
              />
              <p className="text-right text-xs text-muted-foreground">
                {draft.content.length} characters
              </p>
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-2">
                  <AudioLines className="size-4 text-primary" aria-hidden />
                  <h3 className="text-sm font-bold">Question audio</h3>
                </div>
                {editingId ? <QuestionAudioStatus questionId={editingId} showActions={false} /> : null}
                <div className="space-y-2 border-t border-border pt-3">
                  <Label htmlFor="question-audio">Or upload MP3</Label>
                  <Input id="question-audio" type="file" accept="audio/mpeg,.mp3" onChange={(event) => onFile("audio", event.target.files?.[0])} />
                  {selectedFiles.current.audio ? <p className="text-xs text-muted-foreground">{selectedFiles.current.audio.name} selected for upload.</p> : null}
                </div>
              </div>
            </div>
            {editingId ? <QuestionImagesManager questionId={editingId} /> : <p className="rounded-xl border border-border bg-secondary p-4 text-sm text-muted-foreground">Save the question first, then reopen it to add images and accessible descriptions.</p>}
            <QuestionTypeForm
              draft={draft}
              codingLanguages={availableCodingLanguages}
              backendCodingLanguages={codingLanguages.data ?? []}
              desktopExamOnly={desktopExamOnly}
              currentLanguage={draft.type === "code" ? draft.language : undefined}
              codingLanguagesPending={codingLanguages.isPending}
              codingLanguagesError={codingLanguages.error ? describeError(codingLanguages.error) : undefined}
              onRetryCodingLanguages={() => void codingLanguages.refetch()}
              onChange={update}
              onOptionAudio={onOptionAudio}
              onRemoveOption={removeOptionAudio}
              optionAudioNames={optionAudioNames}
            />
            <div className="border-t border-border pt-4">
              <TextField
                label="Pedagogical explanation"
                multiline
                value={draft.rationale ?? ""}
                onChange={(rationale) => update({ ...draft, rationale })}
              />
            </div>
          </CardContent>
        </section>
        <div
          role="separator"
          aria-label="Resize question editor and live review"
          aria-orientation="vertical"
          aria-valuemin={35}
          aria-valuemax={70}
          aria-valuenow={Math.round(editorWidth)}
          tabIndex={0}
          className="studio-resizer"
          data-dragging={resizing}
          onPointerDown={startResize}
          onPointerMove={(event) => {
            if (resizing && event.currentTarget.hasPointerCapture(event.pointerId)) {
              resizeFromPointer(event.clientX);
            }
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            setResizing(false);
          }}
          onPointerCancel={() => setResizing(false)}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              setEditorWidth((current) =>
                Math.min(
                  70,
                  Math.max(35, current + (event.key === "ArrowRight" ? 2 : -2)),
                ),
              );
            }
          }}
        />
        <ScrollRegion
          label="Live student review"
          className="studio-pane space-y-6"
        >
          <QuestionPreview
            key={draft.type}
            draft={draft}
            images={editImages.data?.images ?? []}
            reviewUnavailable={Boolean(editingId) && (editImages.isError || editImages.isPending)}
            audio={editingId && editQuestion.data ? {
              question: <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">Audio plays the last saved version. Save text or answer changes to regenerate it.</p>
                  <Button type="button" size="exam-compact" variant="outline" onClick={() => void queryClient.invalidateQueries({ queryKey: ["question-audio-link"] })}>Refresh audio</Button>
                </div>
                <QuestionSequenceAudio questionId={editingId} optionIds={draft.type === "single" || draft.type === "multiple" ? editQuestion.data.options.map((option) => option.optionId) : []} />
              </div>,
            } : undefined}
          />
          <section aria-label="Screen reader reading order" className="space-y-2 rounded-xl border border-border p-4">
            <h3 className="text-sm font-bold">How a screen reader reads this</h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              {readingOrder(draft, editImages.data?.images ?? []).map((line, index) => <li key={index}>{line}</li>)}
            </ol>
          </section>
        </ScrollRegion>
      </div>

      <footer className="z-20 flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-border bg-background px-6 py-3">
        {editingId ? <QuestionAudioActions questionId={editingId} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={saveDraft}>
            <Save aria-hidden />
            Save draft
          </Button>
          <Button
            disabled={
              saveQuestion.isPending ||
              (Boolean(editingId) && editQuestion.isPending) ||
              (draft.type === "code" && (codingLanguages.isPending || !availableCodingLanguages.length)) ||
              (Boolean(editingId) && editQuestion.data?.questionType === "Coding" && (editCoding.isPending || editCoding.isError))
            }
            onClick={submit}
          >
            {saveQuestion.isPending ? "Saving…" : editingId ? "Save changes" : "Save to Question Bank"}
          </Button>
        </div>
      </footer>
      <AlertDialog open={blocker.state === "blocked"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your unsaved changes and session files will be lost. Save a local
              draft before leaving to keep text content.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => blocker.state === "blocked" && blocker.reset()}
            >
              Keep editing
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blocker.state === "blocked" && blocker.proceed()}
            >
              Leave page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
