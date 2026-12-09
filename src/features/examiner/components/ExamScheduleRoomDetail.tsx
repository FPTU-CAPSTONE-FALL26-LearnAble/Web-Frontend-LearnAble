import { useListPagination } from "@/components/workbench/useListPagination";
import { ExamStudentStatus } from "./ExamStudentStatus";
import { ChoiceSelect } from "@/components/workbench/Fields";
import { saveRoomPeopleDraft, useRoomPeopleDraft } from "@/features/examiner/workflow/roomPeopleDraft";
import { useIsMutating } from "@tanstack/react-query";
import { PersonAvatar } from "@/components/workbench/PersonAvatar";
import { StudentPortrait } from "./StudentPortrait";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Armchair, ArrowLeft, CalendarDays, CheckCircle2, Clock, DoorOpen, Upload, UserRound, Users, XCircle } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { getRoomSeats } from "@/api/admin";
import { getExamGradebook } from "@/api/grading";
import { fetchAllPages } from "@/api/pagination";
import {
  addExamEnrollments,
  updateExamEnrollment,
  cancelExamEnrollment,
  autoAssignSeats,
  cancelExamSchedule,
  getExamEnrollments,
  getExamInvigilators,
  getExamSchedule,
  getExamSeating,
  getExamShifts,
  getScheduleValidation,
  publishExamSchedule,
  setExamInvigilators,
  updateExamSchedule,
  validateInvigilatorImport,
  downloadInvigilatorImportTemplate,
} from "@/api/exams";
import { downloadStudentImportTemplate, validateStudentImport } from "@/api/invigilation";
import { assertExcelImportFile, saveImportTemplate } from "@/lib/excelImport";
import { importReportMessages } from "@/features/examiner/workflow/importReport";
import { ApiFailure } from "@/api/client";
import { describeError } from "@/app/providers";
import { useExpiredSession } from "@/features/auth/hooks/useExpiredSession";
import { ScheduleTimeline, clock, minutesBetween } from "@/features/examiner/components/ScheduleTimeline";
import { ShiftPackagePanel } from "@/features/examiner/components/ShiftPackagePanel";
import { requireSelectedPackage } from "@/features/examiner/workflow/packageSelection";
import { SeatingPlan } from "@/features/examiner/components/SeatingPlan";
import type { BulkExamSchedulePlan } from "@/api/exams";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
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
import { toast } from "@/shared/ui/primitives/toast";
import { useEffect, useRef, useState } from "react";

type ConfirmAction = "cancel" | null;

const formatDateTime = (value: string) => new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
}).format(new Date(value));
const toLocalInput = (value: string) => {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const longDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const importErrorText = (reason: unknown) => reason instanceof ApiFailure ? describeError(reason) : reason instanceof Error ? reason.message : describeError(reason);

/** How each status of a schedule is named and coloured, with what it means for the examiner. */
const statusLook: Record<string, { label: string; className: string; note: string }> = {
  Draft: { label: "Draft", className: "border-warning-foreground/30 bg-warning text-warning-foreground", note: "Only you can see this schedule. Publish it when it is ready." },
  Published: { label: "Published", className: "border-success-border bg-success text-success-foreground", note: "Assigned students and lecturers can see this schedule." },
  Open: { label: "Room open", className: "border-primary/40 bg-primary/10 text-primary", note: "The assigned Chief closes this room after the scheduled end and once no students are still taking the exam." },
  Closed: { label: "Finished", className: "border-border bg-muted text-muted-foreground", note: "The exam room is closed." },
  Cancelled: { label: "Cancelled", className: "border-destructive/40 bg-destructive/10 text-destructive", note: "This schedule was cancelled and is kept for the record." },
};


function when(startsAt: string, now = new Date()) {
  const start = new Date(startsAt).getTime();
  const days = Math.round((start - now.getTime()) / 86_400_000);
  if (start < now.getTime()) return "Already started";
  if (days <= 0) return "Today";
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

function StatTile({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <span className="shrink-0 text-primary">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="text-base font-semibold tabular-nums">{value}</dd>
        {detail ? <p className="break-words text-xs text-muted-foreground">{detail}</p> : null}
      </div>
    </div>
  );
}

export function ExamScheduleRoomDetail({ roomScheduleId, embedded = false }: { roomScheduleId?: string; embedded?: boolean }) {
  const params = useParams();
  const scheduleId = roomScheduleId ?? params.scheduleId ?? "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [editShiftId, setEditShiftId] = useState("");
  const [entryOpensAt, setEntryOpensAt] = useState("");
  const [entryClosesAt, setEntryClosesAt] = useState("");
  const draft = useRoomPeopleDraft((state) => state.rooms[scheduleId]);
  const selectedStudents = draft?.students ?? null;
  const selectedInvigilators = draft?.invigilators ?? null;
  const setSelectedStudents = (value: Set<string> | null) => useRoomPeopleDraft.getState().set(scheduleId, "students", value);
  const setSelectedInvigilators = (value: Set<string> | null) => useRoomPeopleDraft.getState().set(scheduleId, "invigilators", value);
  const studentFileRef = useRef<HTMLInputElement>(null);
  const invigilatorFileRef = useRef<HTMLInputElement>(null);
  const template = useMutation({
    mutationFn: async (kind: "students" | "lecturers") => {
      const result = kind === "students"
        ? await downloadStudentImportTemplate(schedule.data!.examSubjectId)
        : await downloadInvigilatorImportTemplate(schedule.data!.examShiftId);
      saveImportTemplate(result, `exam-${kind}-template.xlsx`);
    },
    onError: (reason) => toast({ title: "Template could not be downloaded", description: importErrorText(reason), variant: "error" }),
  });
  const schedule = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"], queryFn: () => getExamSchedule(scheduleId), enabled: Boolean(scheduleId), refetchInterval: (query) => query.state.data?.status === "Open" ? 15_000 : false });
  const roomPackage = useQuery({ queryKey: ["examiner", "room-package", scheduleId, schedule.data?.examShiftId], queryFn: async () => {
    const verified = await requireSelectedPackage(schedule.data!.examShiftId);
    if (verified.configuration.examSubjectId !== schedule.data!.examSubjectId) throw new Error("This room and its package use different exam configurations. Reload the shift before publishing.");
    return verified;
  }, enabled: !embedded && schedule.data?.status === "Draft", retry: false, meta: { silent: true } });
  const enrollments = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "enrollments"], queryFn: () => getExamEnrollments(scheduleId), enabled: Boolean(scheduleId), refetchInterval: 15_000 });
  // Older enrollment responses omit MSSV; the schedule gradebook includes each
  // enrolled student's userCode even before they start an attempt.
  const missingStudentIds = (enrollments.data ?? []).filter(student => !/cancel/i.test(student.status) && !student.studentCode?.trim()).map(student => student.studentId).sort();
  const needsStudentCodes = missingStudentIds.length > 0;
  const studentCodes = useQuery({
    queryKey: ["examiner", "shared-room", scheduleId, "student-codes", missingStudentIds],
    queryFn: () => fetchAllPages(async (page, size) => (await getExamGradebook(scheduleId, page, size)).results),
    enabled: Boolean(scheduleId) && needsStudentCodes,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { silent: true },
  });
  const codeByStudent = new Map(studentCodes.data?.items.map(student => [student.studentId, student.userCode?.trim()]));
  const invigilators = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "invigilators"], queryFn: () => getExamInvigilators(scheduleId), enabled: Boolean(scheduleId), refetchInterval: 15_000 });
  const seating = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "seating"], queryFn: () => getExamSeating(scheduleId), enabled: Boolean(scheduleId), refetchInterval: 15_000 });
  const validation = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "validation"], queryFn: () => getScheduleValidation(scheduleId), enabled: Boolean(scheduleId) && schedule.data?.status === "Draft", refetchInterval: 15_000 });
  const shifts = useQuery({ queryKey: ["examiner", "exam-shifts", "planned"], queryFn: () => getExamShifts({ Status: "Planned" }), enabled: schedule.data?.status === "Draft" });
  const roomId = schedule.data?.examRoomId ?? "";
  const roomSeats = useQuery({ queryKey: ["exam-room-seats", roomId], queryFn: () => getRoomSeats(roomId), enabled: Boolean(roomId), staleTime: 60_000, retry: false, meta: { silent: true } });
  const error = schedule.error || enrollments.error || invigilators.error || seating.error || roomSeats.error || validation.error;
  useExpiredSession(error);
  useEffect(() => {
    if (!schedule.data) return;
    setEditShiftId(schedule.data.examShiftId);
    setEntryOpensAt(toLocalInput(schedule.data.entryOpensAt));
    setEntryClosesAt(toLocalInput(schedule.data.entryClosesAt));
  }, [schedule.data]);

  const refreshSchedules = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["examiner", "exam-schedules"] }),
      queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"] }),
    ]);
  };
  const publish = useMutation({
    mutationKey: ["examiner", "room-people", scheduleId],
    mutationFn: async () => {
      await saveRoomPeopleDraft(scheduleId);
      await queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId] });
      const readiness = await getScheduleValidation(scheduleId);
      if (!readiness.isValid) throw new Error(readiness.errors.join(" ") || "Complete room setup before publishing.");
      const verified = await requireSelectedPackage(schedule.data!.examShiftId, roomPackage.data?.selection.versionId);
      if (verified.configuration.examSubjectId !== schedule.data!.examSubjectId) throw new Error("This room and its package use different exam configurations.");
      return publishExamSchedule(scheduleId);
    },
    onSuccess: async () => { await refreshSchedules(); toast({ title: "Schedule published", description: "Assigned students and lecturers can now see this exam schedule." }); },
    onError: (reason) => toast({ title: "Schedule could not be published", description: reason instanceof Error ? reason.message : "Resolve the readiness issues and try again." }),
  });
  const update = useMutation({
    mutationFn: () => updateExamSchedule(scheduleId, {
      examSubjectId: schedule.data!.examSubjectId,
      examShiftId: editShiftId,
      entryOpensAt: new Date(entryOpensAt).toISOString(),
      entryClosesAt: new Date(entryClosesAt).toISOString(),
    }),
    onSuccess: async () => {
      await Promise.all([
        refreshSchedules(),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "validation"] }),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "seating"] }),
      ]);
      toast({ title: "Draft schedule updated", description: "The shift and entry window were revalidated by the Backend." });
    },
    onError: (reason) => toast({ title: "Draft schedule could not be updated", description: reason instanceof Error ? reason.message : "Review the time window and try again." }),
  });
  const lifecycle = useMutation({
    mutationFn: () => cancelExamSchedule(scheduleId),
    onSuccess: async () => {
      setConfirmAction(null);
      await queryClient.invalidateQueries({ queryKey: ["examiner", "exam-schedules"] });
      toast({ title: "Schedule cancelled" });
      navigate("/examiner/schedule");
    },
    onError: (reason) => toast({ title: "Schedule could not be updated", description: reason instanceof Error ? reason.message : "Refresh and try again." }),
  });
  const importStudents = useMutation({
    mutationKey: ["examiner", "room-people", scheduleId],
    mutationFn: async (file: File) => {
      assertExcelImportFile(file);
      const report = await validateStudentImport(schedule.data!.examSubjectId, file);
      if (!report.canContinue || report.invalidRows > 0) throw new Error(importReportMessages(report).join("\n") || "No students were imported. Correct the invalid rows using the student template.");
      const students = report.rows.flatMap((row) => row.isValid && row.studentId
        ? [{ studentId: row.studentId, extraTimeMinutes: row.extraTimeMinutes, accommodationNotes: row.accommodationNotes }]
        : []);
      if (!students.length) throw new Error("The file contains no valid students. The current list has not been changed.");
      const uniqueStudents = [...new Map(students.map((student) => [student.studentId, student])).values()];
      const current = (await getExamEnrollments(scheduleId)).filter((student) => !/cancel/i.test(student.status));
      const existing = new Map(current.map((student) => [student.studentId, student]));
      const incomingIds = new Set(uniqueStudents.map((student) => student.studentId));
      const additions = uniqueStudents.filter((student) => !existing.has(student.studentId));
      for (const student of uniqueStudents) {
        const previous = existing.get(student.studentId);
        if (previous && (previous.extraTimeMinutes !== student.extraTimeMinutes || (previous.accommodationNotes ?? null) !== (student.accommodationNotes ?? null))) {
          await updateExamEnrollment(scheduleId, previous.enrollmentId, { extraTimeMinutes: student.extraTimeMinutes, accommodationNotes: student.accommodationNotes });
        }
      }
      for (const previous of current) {
        if (!incomingIds.has(previous.studentId)) await cancelExamEnrollment(scheduleId, previous.enrollmentId);
      }
      // Release removed students before adding replacements, including when the room is full.
      if (additions.length) await addExamEnrollments(scheduleId, additions);
      await autoAssignSeats(scheduleId);
      return uniqueStudents.length;
    },
    onSuccess: (count) => {
      setSelectedStudents(null);
      toast({ title: `${count} students imported`, description: "The student list now follows the latest file. Accommodations were updated and seats assigned automatically." });
    },
    onError: (reason) => toast({ title: "Student import was not completed", description: `${importErrorText(reason)} Review the refreshed list before retrying; some changes may have been saved.`, variant: "error" }),
    onSettled: async () => {
      if (studentFileRef.current) studentFileRef.current.value = "";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "enrollments"] }),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "seating"] }),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "validation"] }),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-shift"] }),
      ]);
    },
  });
  const importInvigilators = useMutation({
    mutationKey: ["examiner", "room-people", scheduleId],
    mutationFn: async (file: File) => {
      assertExcelImportFile(file);
      const report = await validateInvigilatorImport(schedule.data!.examShiftId, file);
      if (!report.canContinue || report.invalidRows > 0) throw new Error(importReportMessages(report).join("\n") || "No lecturers were imported. Correct the invalid rows using the lecturer template.");
      const lecturerIds = [...new Set(report.rows.flatMap((row) => row.isValid && row.lecturerId ? [row.lecturerId] : []))];
      if (!lecturerIds.length) throw new Error("The file contains no valid lecturer.");
      await setExamInvigilators(scheduleId, lecturerIds.map((lecturerId, index) => ({ lecturerId, assignmentRole: index === 0 ? "Chief" : "Assistant" })));
      return lecturerIds.length;
    },
    onSuccess: (count) => {
      setSelectedInvigilators(null);
      toast({ title: `${count} invigilators imported`, description: "The first lecturer is Chief; the remaining lecturers are Assistants." });
    },
    onError: (reason) => toast({ title: "Lecturer list could not be imported", description: importErrorText(reason), variant: "error" }),
    onSettled: async () => {
      if (invigilatorFileRef.current) invigilatorFileRef.current.value = "";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "invigilators"] }),
        queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", scheduleId, "validation"] }),
      ]);
    },
  });

  const savePeople = { isPending: useIsMutating({ mutationKey: ["examiner", "room-people"] }) > 0 };
  const saveSelection = (kind: "students" | "invigilators", selection: Set<string>) => {
    if (kind === "students") setSelectedStudents(selection); else setSelectedInvigilators(selection);
  };

  const students = enrollments.isError ? [] : (enrollments.data ?? []).filter((student) => !/cancel/i.test(student.status));
  const activeInvigilators = (invigilators.data ?? []).filter(lecturer => !/cancel/i.test(lecturer.status ?? ""));
  // Drafts retain deselected candidates for re-selection; published rooms show active assignments only.
  const visibleInvigilators = schedule.data?.status === "Draft" ? invigilators.data ?? [] : activeInvigilators;
  const studentList = useListPagination(students, scheduleId, "Enrolled student pages");
  const invigilatorList = useListPagination(visibleInvigilators, scheduleId, "Invigilator pages");

  if (schedule.isPending) return <p role="status" className="rounded-xl border border-border p-6">Loading exam schedule…</p>;
  if (schedule.error || !schedule.data) return <div role="alert" className="rounded-xl border border-destructive p-6 text-destructive"><p className="font-bold">This exam schedule could not be loaded.</p><Button size="exam-compact" variant="outline" onClick={() => void schedule.refetch()}>Retry</Button></div>;

  const item = schedule.data;
  const startsInFuture = new Date(item.startsAt) > new Date();
  const canCancel = startsInFuture && (item.status === "Draft" || item.status === "Published");
  const canPublish = item.status === "Draft" && roomPackage.isSuccess && !roomPackage.isFetching && (validation.data?.isValid || Boolean(draft && (draft.students?.size ?? 1) > 0 && (draft.invigilators?.size ?? 1) > 0)) && !validation.isFetching && !savePeople.isPending && !importStudents.isPending && !importInvigilators.isPending;
  const look = statusLook[item.status] ?? { label: item.status, className: "border-border bg-muted text-muted-foreground", note: "" };
  const statusByStudent = new Map(students.map(student => [student.studentId, student.status]));
  const seatByStudent = new Map((seating.data ?? []).map((seat) => [seat.studentId, seat]));
  // Publication checks describe draft readiness, not problems with a running room.
  const problems = item.status === "Draft" ? validation.data?.errors ?? [] : [];
  const planRoom: BulkExamSchedulePlan["rooms"][number] = {
    roomId: item.examRoomId,
    roomCode: null,
    roomName: item.roomName,
    capacity: roomSeats.data?.length ?? seating.data?.length ?? 0,
    students: (seating.data ?? []).map((seat) => {
      const enrollment = students.find((student) => student.studentId === seat.studentId);
      return { studentId: seat.studentId, studentName: enrollment?.studentName ?? null, seatId: seat.seatId, seatCode: seat.seatCode ?? null, rowNumber: seat.rowNumber, columnNumber: seat.columnNumber, extraTimeMinutes: enrollment?.extraTimeMinutes ?? 0, accommodationNotes: enrollment?.accommodationNotes ?? null };
    }),
    invigilators: activeInvigilators.map((lecturer) => ({ lecturerId: lecturer.lecturerId, lecturerName: lecturer.lecturerName, isChief: lecturer.assignmentRole === "Chief" })),
  };
  const withExtra = students.filter((student) => student.extraTimeMinutes > 0).length;
  const editSection = item.status === "Draft" ? (
        <section className={embedded ? "space-y-4" : "rounded-xl border border-border p-5"}>
          <div><h2 className="flex items-center gap-2 text-lg font-bold text-primary"><CalendarDays className="size-5 shrink-0" aria-hidden />Edit draft schedule</h2><p className="mt-1 text-sm text-muted-foreground">{embedded ? "Update this room’s entry window before publishing the shift." : "Draft schedules can be edited before publication. Moving to another shift clears its seating allocation."}</p></div>
          <div className={embedded ? "grid gap-4" : "mt-5 grid gap-4 lg:grid-cols-3"}>
            {!embedded ? <Label>Planned shift<ChoiceSelect label="Planned shift" disabled={embedded} value={editShiftId} onChange={setEditShiftId} placeholder="Select a planned shift" options={(shifts.data?.items ?? []).map((shift) => ({ value: shift.examShiftId, label: `${shift.name ?? "Unnamed shift"} · ${formatDateTime(shift.startsAt)}` }))} /></Label> : null}
            <Label>Entry opens<Input size="exam" type="datetime-local" value={entryOpensAt} onChange={(event) => setEntryOpensAt(event.target.value)} /></Label>
            <Label>Entry closes<Input size="exam" type="datetime-local" value={entryClosesAt} onChange={(event) => setEntryClosesAt(event.target.value)} /></Label>
          </div>
          <div className="mt-5 flex justify-end"><Button size="exam-compact" disabled={!editShiftId || !entryOpensAt || !entryClosesAt || update.isPending} onClick={() => update.mutate()}>{update.isPending ? "Saving…" : "Save draft changes"}</Button></div>
        </section>
  ) : null;
  return (
    <section id={embedded ? "selected-room-details" : undefined} aria-label={embedded ? "Selected room details" : "Exam room details"} className="space-y-5">
      {embedded ? null : <header className="space-y-4">
        <Button size="exam-compact" variant="ghost" asChild><Link to="/examiner/schedule"><ArrowLeft aria-hidden />Back to schedules</Link></Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight text-primary">{item.examName ?? "Exam schedule"}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><DoorOpen aria-hidden className="size-4" />{item.roomName ?? "Room not named"}</span>
              <span className="flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4" />{longDate.format(new Date(item.startsAt))}</span>
            </p>
          </div>
          <span className={`inline-flex min-h-9 items-center rounded-full border px-4 text-sm font-bold ${look.className}`}>{look.label}</span>
        </div>
      </header>}

      {embedded ? <details className="rounded-lg border border-border px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">Entry window & timing</summary>
        <div className="pb-4"><ScheduleTimeline startsAt={item.startsAt} endsAt={item.endsAt} entryOpensAt={item.entryOpensAt} entryClosesAt={item.entryClosesAt} /></div>
      </details> : null}

      {error ? <p role="alert" className="rounded-xl border border-destructive bg-destructive/10 p-4 text-sm text-destructive">Some room details are temporarily unavailable. <Button size="exam-compact" variant="outline" onClick={() => { void enrollments.refetch(); void invigilators.refetch(); void seating.refetch(); void roomSeats.refetch(); if (validation.isError) void validation.refetch(); }}>Retry room details</Button></p> : null}

      {!embedded ? <ShiftPackagePanel
        shiftId={item.examShiftId}
        scheduleStatus={item.status}
        scheduleLabel={look.label}
        scheduleNote={look.note}
        scheduleProblems={problems}
        overview={<>
          <div className="grid items-center gap-4 lg:grid-cols-[1fr_1.5fr]">
          <section aria-label="When" className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock aria-hidden className="size-3.5" />Shift overview</h2>
              <p className="mt-1 text-2xl font-bold tabular-nums">{clock(item.startsAt)} – {clock(item.endsAt)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.status === "Closed" ? "Room closed" : new Date() >= new Date(item.endsAt) ? "Scheduled time ended" : when(item.startsAt)}</p>
            </div>
            <div className="text-sm sm:text-right">
              <p className="font-semibold">{item.roomName ?? "Room not named"}</p>
              <p className="text-muted-foreground">{minutesBetween(item.startsAt, item.endsAt)} minutes in the room</p>
            </div>
          </section>
          <dl aria-label="Summary" className="grid grid-cols-3 gap-3 lg:border-l lg:border-border lg:pl-5">
            <StatTile icon={<Users aria-hidden className="size-4" />} label="Students" value={enrollments.isPending ? "…" : String(students.length)} detail={withExtra ? `${withExtra} with extra time` : undefined} />
            <StatTile icon={<UserRound aria-hidden className="size-4" />} label="Invigilators" value={invigilators.isPending ? "…" : String(activeInvigilators.length)} detail={activeInvigilators.find((lecturer) => lecturer.assignmentRole === "Chief")?.lecturerName ?? undefined} />
            <StatTile icon={<Armchair aria-hidden className="size-4" />} label="Seats" value={seating.isPending ? "…" : String(seating.data?.length ?? 0)} detail={roomSeats.data ? `of ${roomSeats.data.length} in the room` : undefined} />
          </dl>
          </div>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">Entry window: {clock(item.entryOpensAt)}–{clock(item.entryClosesAt)}</summary>
            <ScheduleTimeline startsAt={item.startsAt} endsAt={item.endsAt} entryOpensAt={item.entryOpensAt} entryClosesAt={item.entryClosesAt} />
          </details>
        </>}
      /> : null}

      {!embedded && item.status === "Draft" ? <section aria-label="Readiness" className={`flex flex-wrap items-start gap-4 rounded-2xl border p-5 ${validation.data?.isValid ? "border-success-border bg-success/40" : "border-warning-foreground/30 bg-warning/40"}`}>
        {validation.data?.isValid ? <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-success-foreground" /> : <AlertTriangle aria-hidden className="mt-0.5 size-6 shrink-0 text-warning-foreground" />}
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">
            {validation.isPending ? "Checking the schedule…" : validation.data?.isValid ? "Ready to publish" : "A few things to fix before publishing"}
          </h2>
          {roomPackage.isError ? <p role="alert" className="mt-2 text-sm text-destructive">The package could not be verified for this room. Check the package in the shift details before publishing.</p> : null}
          {problems.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{problems.map((message) => <li key={message}>{message}</li>)}</ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{validation.data?.isValid ? "Students, invigilators, seats and times all pass the checks." : look.note}</p>
          )}
        </div>
        <Button size="exam-compact" disabled={!canPublish || publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? "Publishing…" : "Publish schedule"}</Button>
      </section> : null}

      <section aria-label="People" className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div aria-busy={importStudents.isPending} className="overflow-hidden rounded-2xl border border-border bg-card">
          <header className="space-y-4 border-b border-border px-5 py-4">
            <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-bold text-primary"><Users className="size-5 shrink-0" aria-hidden />Students</h2><span className="text-sm text-muted-foreground">{enrollments.isError ? "Not available" : students.length} in total</span></div>
            {item.status === "Draft" ? <>
              <div className="flex flex-wrap gap-2"><Button size="sm" className="min-h-11" type="button" variant="outline" disabled={template.isPending || importStudents.isPending} onClick={() => template.mutate("students")}>Student template</Button><input ref={studentFileRef} className="sr-only" type="file" accept=".xlsx" aria-label="Choose student import file" disabled={importStudents.isPending} onChange={(event) => { const file = event.target.files?.[0]; if (file) importStudents.mutate(file); }} /><button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50" type="button" disabled={importStudents.isPending || !enrollments.isSuccess} onClick={() => studentFileRef.current?.click()}><Upload aria-hidden className="size-4" />{importStudents.isPending ? "Importing…" : "Import students"}</button></div>
            </> : null}
            {importStudents.isPending ? <p role="status" className="text-sm font-medium text-primary">Updating students and assigning seats…</p> : null}
            {needsStudentCodes && studentCodes.isError ? <p role="status" className="text-sm text-muted-foreground">Some student codes are unavailable. <Button size="exam-compact" variant="outline" onClick={() => void studentCodes.refetch()}>Retry student codes</Button></p> : null}
            {importStudents.isSuccess ? <p role="status" className="break-words text-sm font-medium text-success-foreground">Student list saved from {importStudents.variables?.name ?? "the latest file"}.</p> : null}
          </header>
          {importStudents.isError ? <div role="alert" className="max-h-64 overflow-auto whitespace-pre-line border-b border-destructive p-5 text-sm text-destructive">{importErrorText(importStudents.error)}</div> : null}
          {students.length ? (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <caption className="sr-only">Students of this schedule, with their seat and status</caption>
              <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">{item.status === "Draft" ? <th scope="col" className="pl-5"><input type="checkbox" aria-label="Select all students" checked={students.every((student) => selectedStudents?.has(student.studentId) ?? true)} disabled={savePeople.isPending || importStudents.isPending || importInvigilators.isPending} onChange={(event) => saveSelection("students", new Set(event.target.checked ? students.map((student) => student.studentId) : []))} className="size-4 accent-primary" /></th> : null}<th scope="col" className="px-5 py-2 font-semibold">Student</th><th scope="col" className="px-3 py-2 font-semibold">Seat</th><th scope="col" className="px-5 py-2 text-right font-semibold">Status</th></tr></thead>
              <tbody>
                {studentList.items.map((student) => {
                  const seat = seatByStudent.get(student.studentId);
                  const studentCode = student.studentCode?.trim() || codeByStudent.get(student.studentId);
                  return (
                    <tr key={student.enrollmentId} className="border-b border-border last:border-0">
                      {item.status === "Draft" ? <td className="pl-5"><label className="flex min-h-11 min-w-11 items-center"><input type="checkbox" aria-label={`Include ${student.studentName ?? student.studentCode ?? "student"}`} checked={selectedStudents?.has(student.studentId) ?? true} disabled={savePeople.isPending || importStudents.isPending || importInvigilators.isPending} onChange={(event) => { const next = new Set(selectedStudents ?? students.map((entry) => entry.studentId)); if (event.target.checked) next.add(student.studentId); else next.delete(student.studentId); saveSelection("students", next); }} className="size-4 accent-primary" /></label></td> : null}
                      <td className="px-5 py-4"><div className="flex items-center gap-4"><StudentPortrait studentId={student.studentId} name={student.studentName} src={student.avatarUrl} /><div className="min-w-0 space-y-1"><p className="font-semibold">{student.studentName ?? "Student"}</p><p className="text-xs text-muted-foreground">{studentCode && studentCode !== "Not available" ? studentCode : studentCodes.isFetching ? "Loading student code…" : "Student code unavailable"}</p>{student.extraTimeMinutes > 0 ? <p className="text-xs font-medium text-primary">+{student.extraTimeMinutes} min</p> : null}{student.accommodationNotes ? <p className="max-w-xs break-words text-xs leading-relaxed text-muted-foreground">{student.accommodationNotes}</p> : null}</div></div></td>
                      <td className="px-3 py-3 font-semibold tabular-nums">{seat?.seatCode ?? "—"}</td>
                      <td className="px-5 py-3 text-right"><ExamStudentStatus status={student.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {studentList.pagination}</div>
          ) : <p className="p-5 text-sm text-muted-foreground">{enrollments.isError ? "Student list unavailable." : enrollments.isPending ? "Loading students…" : "No students assigned."}</p>}
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <header className="space-y-3 border-b border-border px-5 py-4"><div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold text-primary"><UserRound className="size-5 shrink-0" aria-hidden />Invigilators</h2><span className="text-sm text-muted-foreground">{invigilators.isError ? "Not available" : activeInvigilators.length} in total</span></div>{item.status === "Draft" ? <div className="flex flex-wrap gap-2"><Button size="sm" className="min-h-11" type="button" variant="outline" disabled={template.isPending} onClick={() => template.mutate("lecturers")}>Lecturer template</Button><input ref={invigilatorFileRef} className="sr-only" type="file" accept=".xlsx" aria-label="Choose lecturer import file" onChange={(event) => { const file = event.target.files?.[0]; if (file) importInvigilators.mutate(file); }} /><Button size="sm" className="min-h-11" type="button" variant="outline" disabled={importInvigilators.isPending} onClick={() => invigilatorFileRef.current?.click()}><Upload aria-hidden />{importInvigilators.isPending ? "Importing…" : "Import lecturers"}</Button></div> : null}</header>
          {importInvigilators.isError ? <div role="alert" className="max-h-64 overflow-auto whitespace-pre-line border-b border-destructive p-5 text-sm text-destructive">{importErrorText(importInvigilators.error)}</div> : null}
          {visibleInvigilators.length ? (<>
            <ul className="divide-y divide-border">
              {invigilatorList.items.map((lecturer) => (
                <li key={lecturer.assignmentId} className="flex items-center gap-3 px-5 py-3 text-sm">
                  {item.status === "Draft" ? <label className="flex min-h-11 min-w-11 items-center"><input type="checkbox" aria-label={`Include ${lecturer.lecturerName ?? "lecturer"}`} checked={selectedInvigilators?.has(lecturer.lecturerId) ?? !/cancel/i.test(lecturer.status ?? "")} disabled={savePeople.isPending || importStudents.isPending || importInvigilators.isPending} onChange={(event) => { const next = new Set(selectedInvigilators ?? (invigilators.data ?? []).filter((entry) => !/cancel/i.test(entry.status ?? "")).map((entry) => entry.lecturerId)); if (event.target.checked) next.add(lecturer.lecturerId); else next.delete(lecturer.lecturerId); saveSelection("invigilators", next); }} className="size-4 accent-primary" /></label> : null}
                  <PersonAvatar name={lecturer.lecturerName} />
                  <span className="min-w-0 flex-1 truncate font-medium">{lecturer.lecturerName ?? "Lecturer"}</span>
                  <Badge variant={lecturer.assignmentRole === "Chief" ? "default" : "outline"}>{lecturer.assignmentRole === "Chief" ? "Chief" : "Assistant"}</Badge>
                </li>
              ))}
            </ul>
            {invigilatorList.pagination}</>
          ) : <p className="p-5 text-sm text-muted-foreground">{invigilators.isError ? "Invigilator list unavailable." : invigilators.isPending ? "Loading invigilators…" : "No lecturers assigned."}</p>}
        </div>
      </section>

      {!seating.isError && !roomSeats.isError && !seating.isPending ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <SeatingPlan
            studentStatus={student => statusByStudent.get(student.studentId)}
            rooms={[planRoom]}
            seatsByRoom={{ [item.examRoomId]: roomSeats.data }}
            studentName={(student) => student.studentName ?? "Student"}
            roomName={(room) => room.roomName ?? "Room"}
          />
        </section>
      ) : null}

      {!embedded ? editSection : null}

      {!embedded ? <footer className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
        {canCancel ? <Button size="exam-compact" variant="outline" onClick={() => setConfirmAction("cancel")}><XCircle />Cancel schedule</Button> : null}
      </footer> : null}

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => { if (!open && !lifecycle.isPending) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Cancel this schedule?</AlertDialogTitle><AlertDialogDescription>The schedule remains in history, but its active student and lecturer assignments will be cancelled.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={lifecycle.isPending}>Keep schedule</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={!confirmAction || lifecycle.isPending} onClick={() => { if (confirmAction) lifecycle.mutate(); }}>{lifecycle.isPending ? "Updating…" : "Cancel schedule"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
