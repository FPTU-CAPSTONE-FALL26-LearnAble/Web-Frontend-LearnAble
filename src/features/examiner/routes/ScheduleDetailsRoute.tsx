import { ChoiceSelect } from "@/components/workbench/Fields";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, CalendarRange, MapPin } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getRoomSeats } from "@/api/admin";
import { ApiFailure } from "@/api/client";
import { useAuthStore } from "@/features/auth/store/authStore";
import { clearPendingShiftCreate, findShiftCreateCandidates, outcomeUnknown, readPendingShiftCreate, readShiftSchedules, storePendingShiftCreate, type PendingShiftCreate, type ShiftRecoveryRecord } from "@/features/examiner/workflow/shiftCreateRecovery";
import { fetchAllPages } from "@/api/pagination";
import { getSemesters, getSubjects } from "@/api/catalog";
import { createSharedExamShift, getExamRooms, getExamSchedule, getExamSubject, getExamSubjects, getExamTypes, getSealedExamPapers, getSharedExamShift, previewSharedExamShift, selectShiftPaper, updateSharedExamShift, type SharedExamShiftInput } from "@/api/exams";
import { eligiblePackages, examRuleKey, packageMatchProblem, resolveSchedulingConfiguration, sealedConfiguration, verifySelectedPackage } from "@/features/examiner/workflow/packageSelection";
import { describeError } from "@/app/providers";
import { toast } from "@/shared/ui/primitives/toast";
import { useSchedulePreparationDraft } from "@/features/examiner/workflow/examPreparation";
import { ApiNotice, Field, PreparationHeader, PreparationSteps } from "@/features/examiner/workflow/PreparationShell";
import { getScheduleTimeError } from "@/features/examiner/workflow/scheduleValidation";
import { copyLocalDate, toLocalInput } from "@/features/examiner/workflow/dateTime";
import { DateTimeField } from "@/features/examiner/workflow/DateEntryFields";
import { SubjectSearchPicker } from "@/features/examiner/components/SubjectSearchPicker";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";

/** How many seats a room has, from its seat list; rooms without seats cannot seat anyone. */
function SeatCount({ query }: { query?: { isPending: boolean; isError: boolean; data?: Array<{ isAvailable?: boolean | null }> } }) {
  if (!query || query.isPending) return <span>Counting seats…</span>;
  if (query.isError || !query.data) return <span>Seat count unavailable</span>;
  const total = query.data.length;
  const usable = query.data.filter((seat) => seat.isAvailable !== false).length;
  if (total === 0) return <span className="font-semibold text-destructive">No seats set up</span>;
  return <span>{usable === total ? `${total} seats` : `${usable} of ${total} seats usable`}</span>;
}

const steps = ["Exam rules & rooms", "Selected paper & people", "Publish & open"];
function ruleLabel(rule: { durationMinutes: number; passScore: number; totalScore?: number; cameraRequired?: boolean }) {
  return `${rule.durationMinutes} min${rule.totalScore != null ? ` · ${rule.totalScore} points` : ""} · pass ${rule.passScore}${rule.cameraRequired ? " · camera required" : ""}`;
}

function formatDateOnly(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export function ScheduleDetailsRoute() {
  const owner = useAuthStore(state => state.user?.id ?? "");
  return <ScheduleDetails key={owner} owner={owner} />;
}

function ScheduleDetails({ owner }: { owner: string }) {
  const navigate = useNavigate();
  const { draft, setDraft } = useSchedulePreparationDraft();
  // With ?edit=<shift id> the page changes a shift that has no package-bound people yet instead of creating one.
  const [params] = useSearchParams();
  const editId = params.get("edit") ?? "";
  const [subjectFilter, setSubjectFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const subjectCatalog = useQuery({ queryKey: ["catalog", "subjects", "schedule-filter"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSubjects({ PageNumber, PageSize })) });
  const attachOperationId = useRef(crypto.randomUUID());
  const [pendingCreate, setPendingCreate] = useState<ShiftRecoveryRecord | null>(() => readPendingShiftCreate(owner));
  const recoveryRecord = pendingCreate && !("unreadable" in pendingCreate) ? pendingCreate : null;
  const unreadableRecovery = Boolean(pendingCreate && "unreadable" in pendingCreate);
  const mutationLock = useRef(false);
  const [recovery, setRecovery] = useState<{ ids: string[]; failed: boolean } | null>(null);
  const [checkingRecovery, setCheckingRecovery] = useState(false);
  const recoveryLock = useRef(false);
  const checkRecovery = async (pending: PendingShiftCreate) => {
    if (recoveryLock.current) return;
    recoveryLock.current = true;
    setCheckingRecovery(true);
    try { setRecovery({ ids: await findShiftCreateCandidates(pending), failed: false }); }
    catch { setRecovery({ ids: [], failed: true }); }
    finally { setCheckingRecovery(false); recoveryLock.current = false; }
  };
  const [createdWithoutPackage, setCreatedWithoutPackage] = useState<{ shiftId: string; message: string } | null>(null);
  const editShift = useQuery({ queryKey: ["examiner", "shift-package", editId, "shift"], queryFn: () => getSharedExamShift(editId), enabled: Boolean(editId), meta: { silent: true } });
  const savedExamId = editShift.data?.examSubjectId;
  const savedExam = useQuery({ queryKey: ["exam-subject", savedExamId], queryFn: () => getExamSubject(savedExamId!), enabled: Boolean(editId && savedExamId), meta: { silent: true } });
  const editSchedules = useQueries({ queries: (editShift.data?.scheduleIds ?? []).map((id) => ({ queryKey: ["examiner", "shared-room", id, "schedule"], queryFn: () => getExamSchedule(id), meta: { silent: true } })) });
  const loadedEdit = useRef("");
  useEffect(() => {
    if (!editId || !editShift.data || editSchedules.length === 0 || editSchedules.some((query) => !query.data) || loadedEdit.current === editId) return;
    loadedEdit.current = editId;
    const first = editSchedules[0].data!;
    setDraft((current) => ({
      ...current,
      sharedShiftId: editId,
      examSubjectId: editShift.data.examSubjectId,
      shiftName: editShift.data.name ?? "",
      startsAt: toLocalInput(editShift.data.startsAt),
      endsAt: toLocalInput(editShift.data.endsAt),
      entryOpensAt: toLocalInput(first.entryOpensAt),
      entryClosesAt: toLocalInput(first.entryClosesAt),
      examRoomIds: editSchedules.map((query) => query.data!.examRoomId),
      examRoomId: first.examRoomId,
    }));
  }, [editId, editSchedules, editShift.data, setDraft]);
  const subjects = useQuery({ queryKey: ["exam-subjects", "schedule"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getExamSubjects({ PageNumber, PageSize })) });
  const examTypes = useQuery({ queryKey: ["exam-types"], queryFn: getExamTypes });
  const handedOverPapers = useQuery({ queryKey: ["examiner", "sealed-papers"], queryFn: getSealedExamPapers });
  const semesters = useQuery({ queryKey: ["catalog", "semesters"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSemesters({ PageNumber, PageSize })) });
  const rooms = useQuery({ queryKey: ["exam-rooms", "schedule"], queryFn: () => getExamRooms() });
  // The room list has no capacity; the seats of each room are the real number.
  const activeRooms = (rooms.data?.items ?? []).filter((room) => room.isActive);
  const seatQueries = useQueries({
    queries: activeRooms.map((room) => ({
      queryKey: ["exam-room-seats", room.examRoomId],
      queryFn: () => getRoomSeats(room.examRoomId),
      staleTime: 60_000,
      meta: { silent: true },
    })),
  });
  const seatsByRoom = new Map(activeRooms.map((room, index) => [room.examRoomId, seatQueries[index]]));
  // Browse configurations independently; handover and availability are checked at creation.
  const usablePapers = (handedOverPapers.data ?? []).filter((paper) => paper.publishedToPoolAt && paper.status?.toLowerCase() === "available");
  // Catalog choices must remain browsable even when no unused package is available.
  // Package availability is checked separately before creating the shift.
  const catalogExams = [...new Map(usablePapers.map((paper) => {
    const configuration = subjects.data?.items.find((item) => item.examSubjectId === paper.examSubjectId);
    return [paper.examSubjectId, { ...configuration, ...sealedConfiguration(paper) }] as const;
  })).values()];
  const schedulableExams = catalogExams.filter((configuration) => eligiblePackages(configuration, usablePapers).length > 0);
  // An assigned package can leave the available pool. Editing must resolve the
  // saved configuration independently of the packages offered for new shifts.
  const existingExam = savedExam.data ?? subjects.data?.items.find((item) => item.examSubjectId === savedExamId);
  const examOptions = editId && existingExam ? [existingExam] : schedulableExams;
  // These are independent catalogs. Missing/archived configurations must not hide a semester.
  const semesterOptions = semesters.data?.items ?? [];
  const typeOptions = examTypes.data ?? [];
  const packageCatalogPending = handedOverPapers.isPending;
  const visibleExams = examOptions.filter((exam) => Boolean(subjectFilter && semesterFilter && typeFilter) && exam.subjectId === subjectFilter && exam.semesterId === semesterFilter && exam.examTypeId === typeFilter);
  const ruleProfiles = [...new Map([...visibleExams].reverse().map((configuration) => [examRuleKey(configuration), configuration])).values()].reverse();
  const selectedExam = examOptions.find((item) => item.examSubjectId === draft.examSubjectId);
  const referenceId = ruleProfiles[0]?.examSubjectId ?? "";
  const referenceInScope = visibleExams.some((item) => item.examSubjectId === draft.examSubjectId);
  useEffect(() => {
    if (!editId && handedOverPapers.isSuccess && subjectFilter && semesterFilter && typeFilter && !referenceInScope && draft.examSubjectId !== referenceId) setDraft((value) => ({ ...value, examSubjectId: referenceId }));
  }, [editId, handedOverPapers.isSuccess, subjectFilter, semesterFilter, typeFilter, referenceInScope, referenceId, draft.examSubjectId, setDraft]);
  useEffect(() => {
    if (editId && existingExam?.subjectId) setSubjectFilter(existingExam.subjectId);
    else if (!subjectFilter && selectedExam?.subjectId) setSubjectFilter(selectedExam.subjectId);
  }, [editId, existingExam?.subjectId, subjectFilter, selectedExam?.subjectId]);
  useEffect(() => {
    if (selectedExam) {
      setSemesterFilter(selectedExam.semesterId);
      setTypeFilter(selectedExam.examTypeId);
    }
  }, [selectedExam]);
  const selectedPackageCount = selectedExam ? eligiblePackages(selectedExam, usablePapers).length : 0;
  const selectedSemester = semesters.data?.items.find((item) => item.semesterId === selectedExam?.semesterId);
  const timeError = getScheduleTimeError({
    startsAt: draft.startsAt,
    endsAt: draft.endsAt,
    entryOpensAt: draft.entryOpensAt,
    entryClosesAt: draft.entryClosesAt,
    durationMinutes: selectedExam?.durationMinutes ?? 0,
  });
  const shiftStartDate = draft.startsAt.slice(0, 10);
  const shiftEndDate = draft.endsAt.slice(0, 10);
  const semesterError = selectedSemester && shiftStartDate && shiftEndDate
    && (shiftStartDate < selectedSemester.startDate.slice(0, 10) || shiftEndDate > selectedSemester.endDate.slice(0, 10))
    ? `Shift must fit the semester (${formatDateOnly(selectedSemester.startDate)}–${formatDateOnly(selectedSemester.endDate)}).`
    : null;
  const validationError = !draft.examSubjectId || (!editId && !visibleExams.some((exam) => exam.examSubjectId === draft.examSubjectId))
    ? "Select a subject, semester, exam type and exam configuration with an available package."
    : !editId && (handedOverPapers.isError || examTypes.isError || semesters.isError)
      ? "The eligible package pool could not be verified. Reload the page before creating this shift."
    : !editId && !selectedPackageCount
      ? "No unused handed-over package is available for this configuration. Choose another configuration or ask the lecturer to hand over a new version."
    : !draft.shiftName.trim()
      ? "Enter a shift name."
      : draft.examRoomIds.length === 0
        ? "Select at least one active room."
        : timeError ?? semesterError;
  const ready = validationError === null;
  const shiftInput = (): SharedExamShiftInput => ({
    examSubjectId: draft.examSubjectId,
    name: draft.shiftName.trim(),
    startsAt: new Date(draft.startsAt).toISOString(),
    endsAt: new Date(draft.endsAt).toISOString(),
    entryOpensAt: new Date(draft.entryOpensAt).toISOString(),
    entryClosesAt: new Date(draft.entryClosesAt).toISOString(),
    roomIds: draft.examRoomIds,
  });
  const saveShift = useMutation({
    mutationFn: async () => {
      if (editId) {
        const shift = await updateSharedExamShift(editId, shiftInput(), editShift.data?.eTag);
        return { shift, packageAttached: false, attachError: null };
      }
      const latestPool = await getSealedExamPapers();
      const latestConfiguration = await resolveSchedulingConfiguration(draft.examSubjectId, latestPool);
      const unusedPool = latestPool;
      if (latestConfiguration.examSubjectId !== draft.examSubjectId || latestConfiguration.subjectId !== subjectFilter || latestConfiguration.semesterId !== semesterFilter || latestConfiguration.examTypeId !== typeFilter || ("status" in latestConfiguration && latestConfiguration.status === "Archived") || !eligiblePackages(latestConfiguration, unusedPool).length) {
        throw new Error("No matching package is available for this configuration. Reload the pool and choose an available configuration.");
      }
      const input = shiftInput();
      const previous = await readShiftSchedules();
      if ((useAuthStore.getState().user?.id ?? "") !== owner) throw new Error("Your account changed. Open the schedule again.");
      const pending: PendingShiftCreate = { input, previousShiftIds: [...new Set(previous.map(row => row.examShiftId))] };
      storePendingShiftCreate(owner, pending);
      setPendingCreate(pending);
      let shift;
      try { shift = await createSharedExamShift(input); }
      catch (error) {
        if (!outcomeUnknown(error)) { clearPendingShiftCreate(owner); setPendingCreate(null); throw error; }
        await checkRecovery(pending);
        return null;
      }
      const known = { ...pending, knownShiftId: shift.shiftId };
      storePendingShiftCreate(owner, known);
      setPendingCreate(known);
      try {
        if ((useAuthStore.getState().user?.id ?? "") !== owner) throw new Error("Your account changed. Review the created shift after signing in again.");
        if (shift.examSubjectId !== latestConfiguration.examSubjectId) throw new Error("The created shift has a different exam configuration. Open the shift and check its details.");
        const selected = await selectShiftPaper(shift.shiftId, shift.eTag, attachOperationId.current);
        const selectedShift = await getSharedExamShift(shift.shiftId);
        const verified = await verifySelectedPackage(selectedShift, selected);
        const mismatch = packageMatchProblem(latestConfiguration, verified.paper);
        if (mismatch) throw new Error(mismatch);
        return { shift: selectedShift, packageAttached: true, attachError: null };
      } catch (attachError) {
        return { shift, packageAttached: false, attachError };
      }
    },
    onSuccess: (result) => {
      if (!result) return;
      const { shift, packageAttached, attachError } = result;
      setDraft((current) => ({ ...current, sharedShiftId: shift.shiftId, examSubjectId: shift.examSubjectId }));
      if (editId) {
        toast({ title: "Shift updated", description: "Continue to the package and people step." });
      } else if (packageAttached) {
        clearPendingShiftCreate(owner);
        setPendingCreate(null);
        toast({ title: "Paper drawn and reserved", description: "Review the selected paper and version, then add students and invigilators." });
        void navigate(`/examiner/schedule/shared/${shift.shiftId}`);
      } else {
        const noUnusedPackage = attachError instanceof ApiFailure && attachError.detail.kind === "server" && attachError.detail.status === 409;
        const message = noUnusedPackage
          ? "No unused package is available for this exam. Release its package from another Draft shift, or ask the lecturer to seal and hand over a new version."
          : attachError instanceof Error && !(attachError instanceof ApiFailure) ? attachError.message : describeError(attachError);
        setCreatedWithoutPackage({ shiftId: shift.shiftId, message });
        toast({
          title: "Shift created, but its package could not be attached",
          description: message,
          variant: "error",
        });
      }
      if (editId) void navigate("/examiner/schedule/new/candidates");
    },
    onError: (error) => toast({ title: editId ? "The shift could not be updated" : "The shift could not be created", description: error instanceof Error && !(error instanceof ApiFailure) ? error.message : describeError(error), variant: "error" }),
    onSettled: () => { mutationLock.current = false; },
  });
  // Ask the Backend what the chosen rooms can offer, and whether they are free, before anything is created.
  const roomCheck = useQuery({
    queryKey: ["examiner", "shift-room-preview", draft.examSubjectId, draft.examRoomIds, draft.startsAt, draft.endsAt, draft.entryOpensAt, draft.entryClosesAt],
    queryFn: () => previewSharedExamShift(shiftInput()),
    enabled: ready && !editId,
    retry: false,
    meta: { silent: true },
  });
  return <main className="space-y-6"><PreparationHeader title={editId ? "Edit the exam shift" : "Create an exam schedule"} /><PreparationSteps steps={steps} current={0} />
    {!editId && handedOverPapers.isSuccess && schedulableExams.length === 0 ? <ApiNotice>No unused handed-over package is ready to schedule. Ask a lecturer to hand over a new version.</ApiNotice> : null}
    {editId && savedExam.isError ? <ApiNotice tone="error">The saved exam configuration could not be loaded. <Button type="button" variant="outline" onClick={() => void savedExam.refetch()}>Try again</Button></ApiNotice> : null}
    {subjects.error || handedOverPapers.error || rooms.error || examTypes.error || semesters.error ? <ApiNotice tone="error">We couldn’t load the exam configurations, package pool or rooms. Reload the page to try again.</ApiNotice> : null}
    {createdWithoutPackage ? <ApiNotice tone="error"><strong>The shift was created, but no package was attached.</strong> {createdWithoutPackage.message} <Link className="font-semibold underline" to={`/examiner/schedule/shared/${createdWithoutPackage.shiftId}`}>Open this shift</Link>.</ApiNotice> : null}
    {!editId && recoveryRecord && !createdWithoutPackage && !saveShift.isPending ? <ApiNotice tone="error">
      <strong>The shift creation outcome needs confirmation.</strong> The server may already have created the shift. Do not create it again until you have checked the schedule list.
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="exam" disabled={checkingRecovery} onClick={() => void checkRecovery(recoveryRecord!)}>{checkingRecovery ? "Checking…" : "Check for the existing shift"}</Button>
        <Link className="font-semibold underline" to="/examiner/schedule">Open schedule list</Link>
      </div>
      {recoveryRecord?.knownShiftId ? <p className="mt-2"><Link className="font-semibold underline" to={`/examiner/schedule/shared/${recoveryRecord!.knownShiftId}`}>Open the created shift</Link>.</p> : recovery?.failed ? <p role="status">The schedule list could not be verified. Check again when connected.</p> : recovery?.ids.length === 1 ? <p role="status">One new shift matches the requested details. Verify it before continuing: <Link className="font-semibold underline" to={`/examiner/schedule/shared/${recovery.ids[0]}`}>Review possible matching shift</Link>.</p> : recovery ? <p role="status">{recovery.ids.length > 1 ? "More than one possible matching shift was found. Review the schedule list." : "No new matching shift is visible yet. This does not prove creation failed."}</p> : null}
      <Button type="button" variant="outline" size="exam" className="mt-3" disabled={checkingRecovery || (!recovery && !recoveryRecord?.knownShiftId) || Boolean(recovery?.failed)} onClick={() => {
        if (!window.confirm("Only clear this recovery after manually verifying the previous shift was created or definitely failed. Continue?")) return;
        clearPendingShiftCreate(owner); setPendingCreate(null); setRecovery(null);
      }}>I have verified and resolved this creation</Button>
    </ApiNotice> : null}
    {!editId && unreadableRecovery ? <ApiNotice tone="error"><strong>The previous creation record cannot be read.</strong> Check the schedule list before creating any shift again. <Link className="font-semibold underline" to="/examiner/schedule">Open schedule list</Link>. <Button type="button" size="exam" variant="outline" onClick={() => {
      if (!window.confirm("Only clear the record after confirming the previous shift outcome. Continue?")) return;
      try { clearPendingShiftCreate(owner); setPendingCreate(readPendingShiftCreate(owner)); }
      catch { toast({ title: "Browser storage is unavailable", description: "Restore browser storage before creating a shift.", variant: "error" }); }
    }}>I have verified the previous creation</Button></ApiNotice> : null}
    <form className="grid grid-cols-1 gap-6 xl:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      if (mutationLock.current || (!editId && (pendingCreate || readPendingShiftCreate(owner)))) return;
      if (editId && (!savedExam.isSuccess || draft.sharedShiftId !== editId)) return;
      if (validationError) {
        toast({ title: "Complete the schedule", description: validationError, variant: "error" });
        return;
      }
      mutationLock.current = true;
      saveShift.mutate();
    }}>
      <section className="examiner-major min-w-0 p-6">
        <div className="flex items-center gap-3"><CalendarClock className="size-5 text-primary" /><h2 className="text-xl font-semibold">Exam and time window</h2></div>
        <div className="mt-6 grid grid-cols-1 items-start gap-5 sm:grid-cols-2 [&_label]:grid-cols-1 [&_[data-slot=select-trigger]]:min-w-0 [&_[data-slot=select-trigger]]:max-w-full [&_[data-slot=select-value]]:min-w-0">
          <div className="sm:col-span-2"><Field required label="Subject"><SubjectSearchPicker subjects={subjectCatalog.data?.items ?? []} value={subjectFilter || existingExam?.subjectId || ""} disabled={Boolean(editId) || Boolean(createdWithoutPackage) || subjectCatalog.isPending} onChange={(subjectId) => {
            setSubjectFilter(subjectId);
            setSemesterFilter("");
            setTypeFilter("");
            setDraft((value) => ({ ...value, examSubjectId: "" }));
          }} />{subjectCatalog.error ? <span role="alert" className="text-xs text-destructive">Subjects could not be loaded. Reload to try again.</span> : null}</Field></div>
          <Field required label="Semester"><ChoiceSelect label="Semester" size="exam" value={semesterFilter} disabled={!subjectFilter || Boolean(editId) || Boolean(createdWithoutPackage)} onChange={(semesterId) => { if (!semesterId) return; setSemesterFilter(semesterId); setTypeFilter(""); setDraft((value) => ({ ...value, examSubjectId: "" })); }} placeholder="Select a semester" options={semesterOptions.map((semester) => ({ value: semester.semesterId, label: `${semester.semesterName} · ${semester.academicYear}` }))} /></Field>
          <Field required label="Exam type"><ChoiceSelect label="Exam type" size="exam" value={typeFilter} disabled={!semesterFilter || Boolean(editId) || Boolean(createdWithoutPackage)} onChange={(examTypeId) => { if (!examTypeId) return; setTypeFilter(examTypeId); setDraft((value) => ({ ...value, examSubjectId: "" })); }} placeholder="Select FE, PE or another type" options={typeOptions.map((type) => ({ value: type.examTypeId, label: [type.code, type.name].filter(Boolean).join(" · ") || "Unnamed exam type" }))} /></Field>
          <div className="sm:col-span-2"><Field required label="Exam rules"><ChoiceSelect label="Exam rules" value={selectedExam ? ruleProfiles.find((item) => examRuleKey(item) === examRuleKey(selectedExam))?.examSubjectId ?? draft.examSubjectId : draft.examSubjectId} disabled={!typeFilter || Boolean(editId) || Boolean(createdWithoutPackage) || packageCatalogPending} onChange={(examSubjectId) => { if (!examSubjectId) return; setCreatedWithoutPackage(null); setDraft((value) => ({ ...value, examSubjectId })); }} size="exam" aria-label="Exam rules" placeholder="Choose exam rules" options={ruleProfiles.map((item, index) => ({ value: item.examSubjectId, label: `${ruleLabel(item)}${ruleProfiles.filter((rule) => ruleLabel(rule) === ruleLabel(item)).length > 1 ? ` · Rule set ${index + 1}` : ""}` }))} /></Field></div>
          {!editId && subjectFilter && semesterFilter && typeFilter ? <div className="text-sm sm:col-span-2">
            {packageCatalogPending ? <p role="status">Checking available papers…</p> : handedOverPapers.isError ? <div className="space-y-2"><p role="alert" className="text-destructive">Available papers could not be loaded.</p><Button type="button" size="exam-compact" variant="outline" onClick={() => void handedOverPapers.refetch()}>Retry papers</Button></div> : !ruleProfiles.length ? <p role="status">No available paper matches this subject, semester and exam type.</p> : null}
          </div> : null}
          <div className="sm:col-span-2"><Field required label="Shift name" hint="A short name for this room-bound exam shift."><Input size="exam" value={draft.shiftName} onChange={(event) => setDraft((value) => ({ ...value, shiftName: event.target.value }))} placeholder="Morning shift · Room A302" /></Field></div>
          <DateTimeField
            size="exam"
            required
            label="Shift starts"
            value={draft.startsAt}
            onChange={(startsAt) => setDraft((value) => ({
              ...value,
              startsAt,
              endsAt: copyLocalDate(startsAt, value.endsAt),
              entryOpensAt: copyLocalDate(startsAt, value.entryOpensAt),
              entryClosesAt: copyLocalDate(startsAt, value.entryClosesAt),
            }))}
          />
          <DateTimeField size="exam" required label="Shift ends" value={draft.endsAt} onChange={(endsAt) => setDraft((value) => ({ ...value, endsAt }))} />
          <DateTimeField size="exam" required label="Entry opens" value={draft.entryOpensAt} onChange={(entryOpensAt) => setDraft((value) => ({ ...value, entryOpensAt }))} />
          <DateTimeField size="exam" required label="Entry closes" value={draft.entryClosesAt} onChange={(entryClosesAt) => setDraft((value) => ({ ...value, entryClosesAt }))} />
        </div>
        {selectedSemester ? <div className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-secondary/50 p-4"><CalendarRange className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /><div><strong className="block">{selectedSemester.semesterName} · {selectedSemester.academicYear}</strong><span className="text-sm text-muted-foreground">Valid scheduling period: {formatDateOnly(selectedSemester.startDate)} – {formatDateOnly(selectedSemester.endDate)}</span></div></div> : null}
      </section>
      <aside className="examiner-panel min-w-0 p-6">
        <div className="flex items-center gap-3"><MapPin className="size-5 text-primary" /><h2 className="text-xl font-semibold">Exam rooms</h2></div>
        <fieldset className="mt-6 space-y-2">
          <legend className="font-semibold">Select one or more active rooms</legend>
          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
            {rooms.data?.items.filter((room) => room.isActive).map((room) => {
              const checked = draft.examRoomIds.includes(room.examRoomId);
              const checkboxId = `room-${room.examRoomId}`;
              return <label key={room.examRoomId} htmlFor={checkboxId} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border p-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5">
                <Checkbox id={checkboxId} checked={checked} onCheckedChange={(next) => setDraft((value) => {
                  const examRoomIds = next === true ? [...new Set([...value.examRoomIds, room.examRoomId])] : value.examRoomIds.filter((id) => id !== room.examRoomId);
                  return { ...value, examRoomIds, examRoomId: examRoomIds[0] ?? "" };
                })} />
                <span className="min-w-0"><span className="block font-semibold">{room.roomCode} · {room.name ?? "Exam room"}</span><span className="block text-sm text-muted-foreground">{room.building ?? "Building not provided"} · <SeatCount query={seatsByRoom.get(room.examRoomId)} /></span></span>
              </label>;
            })}
          </div>
        </fieldset>
        {ready && !editId ? (
          <section aria-label="Room check" className="mt-4 space-y-2">
            {roomCheck.isPending ? <div role="status" aria-label="Checking the rooms" className="h-12 animate-pulse rounded-lg bg-muted" /> : null}
            {roomCheck.isError ? <ApiNotice tone="error">{describeError(roomCheck.error)}</ApiNotice> : null}
            {roomCheck.data ? (
              <ul className="divide-y divide-border rounded-lg border border-border text-sm">
                {roomCheck.data.map((room) => <li key={room.roomId} className="flex flex-wrap items-center justify-between gap-2 p-3"><span className="font-semibold">{room.name ?? "Exam room"}</span><span className="text-muted-foreground">{room.availableComputerSeats} computer seats · {room.availableCameraSeats} with camera</span></li>)}
              </ul>
            ) : null}
          </section>
        ) : null}
        {validationError
          ? <ApiNotice tone="error">{validationError}</ApiNotice>
          : <ApiNotice>{`${draft.examRoomIds.length} room${draft.examRoomIds.length === 1 ? "" : "s"} selected. Each room remains independently assignable and publishable.`}</ApiNotice>}
        <Button type="submit" size="exam-compact" className="mt-6 w-full" disabled={saveShift.isPending || Boolean(!editId && pendingCreate) || Boolean(createdWithoutPackage) || Boolean(editId && (!editShift.data || !savedExam.isSuccess || draft.sharedShiftId !== editId))}>{saveShift.isPending ? "Creating shift and drawing paper…" : createdWithoutPackage ? "Shift created — resolve package" : !editId && pendingCreate ? "Confirm previous creation first" : editId ? "Save and continue" : "Create shift & draw paper"}<ArrowRight /></Button>
      </aside>
    </form>
  </main>;
}
