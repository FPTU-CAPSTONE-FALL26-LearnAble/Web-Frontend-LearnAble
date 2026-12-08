import { ShiftImagePanel } from "../components/ShiftImagePanel";
import { useEffect, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Clock3, CheckCircle2, CircleDashed } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { getExamEnrollments, getExamInvigilators, cancelSharedExamShift, endSharedExamShiftEarly, getExamSchedule, getSharedExamShift, getShiftPaperSelection, releaseShiftPaper } from "@/api/exams";
import { describeError } from "@/app/providers";
import { ShiftPackagePanel } from "@/features/examiner/components/ShiftPackagePanel";
import { useSchedulePreparationDraft } from "@/features/examiner/workflow/examPreparation";
import { ExamStatusLabel } from "@/features/examiner/components/ExamStatusLabel";
import { ShiftRoomsPanel } from "@/features/examiner/components/ShiftRoomsPanel";
import { ExamScheduleRoomDetail } from "@/features/examiner/components/ExamScheduleRoomDetail";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { useNow } from "@/components/workbench/useNow";
import { clock } from "@/features/examiner/components/ScheduleTimeline";
import { Button } from "@/shared/ui/primitives/button";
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
import "./shared-shift.css";


/**
 * One shared shift for an exam that must be sealed: attach a package first, then add the people,
 * then publish. Only then does the examiner open every room at once.
 */
export function SharedShiftRoute() {
  const { shiftId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const now = useNow();
  const { setDraft } = useSchedulePreparationDraft();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const [endingEarly, setEndingEarly] = useState(false);
  const [publishTarget, setPublishTarget] = useState<HTMLDivElement | null>(null);
  const shift = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "shift"], queryFn: () => getSharedExamShift(shiftId), enabled: Boolean(shiftId), refetchInterval: 15_000, meta: { silent: true } });
  useRouteAnnouncer(`${shift.data?.name ?? "Exam shift"} — LearnAble`, "Exam shift details");
  const selection = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "selection"], queryFn: () => getShiftPaperSelection(shiftId), enabled: Boolean(shiftId), meta: { silent: true } });
  const schedules = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"], queryFn: () => getExamSchedule(scheduleId), refetchInterval: 15_000, meta: { silent: true } })),
  });
  const roomEnrollments = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "enrollments"], queryFn: () => getExamEnrollments(scheduleId), refetchInterval: 15_000, meta: { silent: true } })),
  });
  const roomInvigilators = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "invigilators"], queryFn: () => getExamInvigilators(scheduleId), refetchInterval: 15_000, meta: { silent: true } })),
  });
  const roomRows = (shift.data?.scheduleIds ?? []).map((id, index) => {
    const room = schedules[index]; const students = roomEnrollments[index]; const people = roomInvigilators[index];
    return { scheduleId: id, name: room?.data?.roomName ?? `Room ${index + 1}`, status: room?.data?.status, entryOpensAt: room?.data?.entryOpensAt, entryClosesAt: room?.data?.entryClosesAt,
      students: students?.isSuccess ? students.data.filter((item) => !/cancel/i.test(item.status)).length : null,
      invigilators: people?.isSuccess ? people.data.filter((item) => !/cancel/i.test(item.status)).length : null,
      chief: people?.isSuccess ? people.data.find((item) => item.assignmentRole === "Chief" && !/cancel/i.test(item.status))?.lecturerName : null,
      loading: Boolean(room?.isPending || students?.isPending || people?.isPending),
      failed: Boolean(room?.isError || students?.isError || people?.isError),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }) || a.scheduleId.localeCompare(b.scheduleId));
  const roomsSettled = schedules.every((query) => !query.isPending);
  const requestedRoom = searchParams.get("room");
  const selectedId = roomRows.find((room) => room.scheduleId === requestedRoom)?.scheduleId ?? (roomsSettled ? roomRows[0]?.scheduleId ?? null : null);
  useEffect(() => {
    if (!shift.isSuccess || !roomsSettled) return;
    if (selectedId && requestedRoom !== selectedId) setSearchParams((previous) => { const next = new URLSearchParams(previous); next.set("room", selectedId); return next; }, { replace: true });
    else if (!selectedId && requestedRoom) setSearchParams((previous) => { const next = new URLSearchParams(previous); next.delete("room"); return next; }, { replace: true });
  }, [shift.isSuccess, roomsSettled, selectedId, requestedRoom, setSearchParams]);
  const selectRoom = (id: string) => setSearchParams((previous) => { const next = new URLSearchParams(previous); next.set("room", id); return next; });
  const retryRoom = (id: string) => { void queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", id] }); };
  const completeStudents = roomEnrollments.length > 0 && roomEnrollments.every((query) => query.isSuccess);
  const completePeople = roomInvigilators.length > 0 && roomInvigilators.every((query) => query.isSuccess);
  const studentTotal = completeStudents ? new Set(roomEnrollments.flatMap((query) => (query.data ?? []).filter((item) => !/cancel/i.test(item.status)).map((item) => item.studentId))).size : null;
  const invigilatorTotal = completePeople ? new Set(roomInvigilators.flatMap((query) => (query.data ?? []).filter((item) => !/cancel/i.test(item.status)).map((item) => item.lecturerId))).size : null;
  const cancelShift = useMutation({
    mutationFn: async () => {
      // Attaching a package changes the shift revision. Release it first and use the fresh ETag
      // returned by that command; cancelling with the older ETag otherwise produces a 409.
      if (shift.data?.status === "Draft" && selection.data) {
        const released = await releaseShiftPaper(shiftId, shift.data.eTag);
        return cancelSharedExamShift(shiftId, released.eTag);
      }
      return cancelSharedExamShift(shiftId, shift.data?.eTag);
    },
    onSuccess: async () => {
      setCancelling(false);
      toast({ title: "Shift cancelled", description: "Its rooms are free again and its package is back in the pool." });
      await queryClient.invalidateQueries({ queryKey: ["examiner"] });
      void navigate("/examiner/schedule");
    },
    onError: (error) => {
      setCancelling(false);
      toast({ title: "The shift could not be cancelled", description: describeError(error), variant: "error" });
    },
  });
  const endEarly = useMutation({
    mutationFn: () => endSharedExamShiftEarly(shiftId, shift.data?.eTag),
    onSuccess: async (updated) => {
      setEndingEarly(false);
      queryClient.setQueryData(["examiner", "shift-package", shiftId, "shift"], updated);
      await queryClient.invalidateQueries({ queryKey: ["examiner"] });
      toast({ title: "Exam ended", description: "Student attempts were finalized and all rooms were closed." });
    },
    onError: (error) => toast({ title: "The exam could not be ended", description: describeError(error), variant: "error" }),
  });
  if (shift.isPending) return <div role="status" aria-label="Loading the shift" className="h-40 animate-pulse rounded-xl bg-muted" />;
  if (shift.isError || !shift.data) {
    return (
      <div role="alert" className="rounded-xl border border-destructive p-6 text-destructive">
        <p className="font-bold">This shift could not be loaded.</p>
        <p className="mt-1 text-sm">{describeError(shift.error)}</p>
        <Button size="exam-compact" className="mt-3" variant="outline" onClick={() => void shift.refetch()}>Retry</Button>
      </div>
    );
  }
  const data = shift.data;
  const rooms = schedules.flatMap((query) => (query.data ? [query.data] : []));
  const hasPackage = Boolean(selection.data);
  const isDraft = data.status === "Draft";
  const canChange = data.status === "Draft" || data.status === "Published";
  const canEndEarly = schedules.every((query) => query.isSuccess) && rooms.length === data.scheduleIds.length && rooms.length > 0 && rooms.every((room) => room.status === "Open") && data.status === "Open" && now.getTime() > new Date(data.startsAt).getTime() && now.getTime() < new Date(data.endsAt).getTime();
  const hasPeopleInEveryRoom = data.scheduleIds.length > 0
    && roomEnrollments.every((query) => query.data?.some((item) => !/cancel/i.test(item.status)))
    && roomInvigilators.every((query) => query.data?.some((item) => !/cancel/i.test(item.status)));
  const peopleAdded = hasPeopleInEveryRoom || data.status === "Published" || data.status === "Open" || data.status === "Closed";
  const addPeople = () => {
    setDraft((current) => ({
      ...current,
      sharedShiftId: data.shiftId,
      examSubjectId: data.examSubjectId,
      shiftName: data.name ?? current.shiftName,
      examRoomIds: rooms.map((room) => room.examRoomId),
      examRoomId: rooms[0]?.examRoomId ?? "",
      studentIds: [],
      lecturerIds: [],
    }));
    void navigate("/examiner/schedule/new/candidates");
  };
  const steps = [
    { label: "Attach a package", done: hasPackage },
    { label: "Add students and invigilators", done: peopleAdded },
    { label: "Publish the shift", done: data.status === "Published" || data.status === "Open" || data.status === "Closed" },
    { label: "Open the exam", done: data.status === "Open" || data.status === "Closed" },
  ];
  return (
    <main className="shared-shift-page space-y-4">
      <Button size="exam-compact" variant="ghost" asChild><Link to="/examiner/schedule"><ArrowLeft aria-hidden />Back to schedules</Link></Button>
      {isDraft || data.status === "Published" ? <ol aria-label="Shift progress" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {steps.map((step) => (
          <li key={step.label} className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${step.done ? "border-success-border bg-success text-success-foreground" : "border-border text-muted-foreground"}`}>
            {step.done ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <CircleDashed className="size-4 shrink-0" aria-hidden />}
            {step.label}
          </li>
        ))}
      </ol> : null}
      <ShiftPackagePanel shiftId={shiftId} scheduleStatus={data.status ?? "Draft"} compact publishTarget={publishTarget} overview={
        <header className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-base font-bold text-primary"><CalendarDays className="size-5 shrink-0" aria-hidden />Shift name</p>
              <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-foreground">{data.name?.trim() || "Unnamed exam shift"}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2"><p className="flex items-center gap-2 text-sm font-medium"><CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />{new Date(data.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p><p className="flex items-center gap-2 text-base font-bold tabular-nums"><Clock3 className="size-4 shrink-0 text-primary" aria-hidden />{clock(data.startsAt)}–{clock(data.endsAt)}</p></div>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <ExamStatusLabel status={data.status} prefix="Shift" />
            </div>
          </div>
          <dl aria-label="Shift totals" className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border bg-muted/20">{[["Rooms", data.scheduleIds.length], ["Students", data.scheduleIds.length ? studentTotal : 0], ["Invigilators", data.scheduleIds.length ? invigilatorTotal : 0]].map(([label, value]) => <div key={String(label)} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 px-3 py-2"><dt className="break-words text-xs font-semibold text-muted-foreground">{label}</dt><dd className="text-base font-bold tabular-nums">{value ?? "Not available"}</dd></div>)}</dl>
          {now.getTime() >= new Date(data.endsAt).getTime() ? <p className="text-xs text-muted-foreground">Scheduled time ended · <strong className="font-semibold">{schedules.every((query) => query.isSuccess) ? `${rooms.filter((room) => room.status === "Closed").length}/${data.scheduleIds.length} rooms closed` : "Room status unavailable"}</strong></p> : null}
          {canChange ? <div className="flex flex-wrap gap-2 border-t border-border pt-3">{isDraft ? <Button size="exam-compact" variant="outline" asChild><Link to={`/examiner/schedule/new/details?edit=${shiftId}`}>Edit rooms and times</Link></Button> : null}<Button size="exam-compact" variant="outline" onClick={() => setCancelling(true)}>Cancel the shift</Button></div> : null}
          {canEndEarly ? <Button size="exam-compact" variant="destructive" onClick={() => setEndingEarly(true)}>End entire shift now</Button> : null}
        </header>
      } />
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-2">
        <div className="min-w-0 border-b border-border lg:border-r lg:border-b-0"><ShiftImagePanel shift={data} embedded /></div>
        <ShiftRoomsPanel rooms={roomRows} selectedId={selectedId} onSelect={selectRoom} onRetry={retryRoom} canAdd={hasPackage && isDraft && rooms.length === data.scheduleIds.length && rooms.length > 0} onAdd={addPeople} isDraft={isDraft} embedded />
      </div>
      {selectedId ? <ExamScheduleRoomDetail key={`${shiftId}:${selectedId}`} roomScheduleId={selectedId} embedded /> : null}
      {isDraft && hasPackage ? <section aria-label="Publish shift" className="flex flex-col gap-4 rounded-xl border border-primary/30 bg-primary/5 p-6"><div><h2 className="text-xl font-bold text-primary">Publish this shift</h2><p className="mt-1 text-sm text-muted-foreground">Review the package, rooms, students and invigilators above before publishing.</p></div><div ref={setPublishTarget} /></section> : null}
      <AlertDialog open={cancelling} onOpenChange={(open) => { if (!open && !cancelShift.isPending) setCancelling(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this shift?</AlertDialogTitle>
            <AlertDialogDescription>The package is released first, then the shift is cancelled. Students and invigilators are released from every room. Cancelled shifts remain in history and cannot be deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="exam-compact" disabled={cancelShift.isPending}>Keep the shift</AlertDialogCancel>
            <AlertDialogAction size="exam-compact" disabled={cancelShift.isPending} onClick={(event) => { event.preventDefault(); cancelShift.mutate(); }}>{cancelShift.isPending ? "Cancelling…" : "Cancel the shift"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={endingEarly} onOpenChange={(open) => { if (!endEarly.isPending) setEndingEarly(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>End this entire shift now?</AlertDialogTitle><AlertDialogDescription>All active student attempts will be submitted and every room will close. Students will not be able to continue the exam.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel size="exam-compact" disabled={endEarly.isPending}>Keep exam running</AlertDialogCancel><AlertDialogAction size="exam-compact" variant="destructive" disabled={endEarly.isPending} onClick={(event) => { event.preventDefault(); endEarly.mutate(); }}>{endEarly.isPending ? "Ending exam…" : "End entire shift now"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
