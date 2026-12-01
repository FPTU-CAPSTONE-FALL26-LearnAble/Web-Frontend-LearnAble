import { useEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, ImagePlus, Users } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { getExamEnrollments, getExamInvigilators, cancelSharedExamShift, endSharedExamShiftEarly, getExamSchedule, getScheduleValidation, getSharedExamShift, getSharedExamShiftImage, getShiftPaperSelection, releaseShiftPaper, removeSharedExamShiftImage, uploadSharedExamShiftImage } from "@/api/exams";
import { describeError } from "@/app/providers";
import { ShiftPackagePanel } from "@/features/examiner/components/ShiftPackagePanel";
import { useSchedulePreparationDraft } from "@/features/examiner/workflow/examPreparation";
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

const when = (value: string) => new Date(value).toLocaleString();

function RoomRow({ scheduleId, roomName, status }: { scheduleId: string; roomName: string; status: string }) {
  const enrollments = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "enrollments"], queryFn: () => getExamEnrollments(scheduleId), meta: { silent: true } });
  const invigilators = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "invigilators"], queryFn: () => getExamInvigilators(scheduleId), meta: { silent: true } });
  const validation = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "validation"], queryFn: () => getScheduleValidation(scheduleId), meta: { silent: true } });
  const students = enrollments.data?.filter((item) => !/cancel/i.test(item.status)).length;
  const people = invigilators.data?.filter((item) => !/cancel/i.test(item.status)).length;
  return (
    <li className="space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold">{roomName}</p>
          <p className="text-sm text-muted-foreground">{students ?? "…"} students · {people ?? "…"} invigilators</p>
        </div>
        <div className="flex items-center gap-2">
          {status === "Closed" ? <Badge variant="outline">Closed</Badge> : validation.isPending ? <Badge variant="outline">Checking…</Badge> : validation.data?.isValid ? <Badge>Ready</Badge> : <Badge variant="destructive">Needs attention</Badge>}
          <Button variant="outline" asChild><Link to={`/examiner/schedule/${scheduleId}`}>Details</Link></Button>
        </div>
      </div>
      {validation.data && !validation.data.isValid ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {validation.data.errors.slice(0, 4).map((error) => <li key={error}>{error}</li>)}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * One shared shift for an exam that must be sealed: attach a package first, then add the people,
 * then publish. Only then does the examiner open every room at once.
 */
export function SharedShiftRoute() {
  const { shiftId = "" } = useParams();
  const navigate = useNavigate();
  const { setDraft } = useSchedulePreparationDraft();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const [endingEarly, setEndingEarly] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const shift = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "shift"], queryFn: () => getSharedExamShift(shiftId), enabled: Boolean(shiftId), refetchInterval: 15_000, meta: { silent: true } });
  const image = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "image"], queryFn: () => getSharedExamShiftImage(shiftId), enabled: Boolean(shift.data?.imageUrl), retry: false, meta: { silent: true } });
  useEffect(() => {
    if (!image.data?.blob) { setImagePreview(null); return; }
    const url = URL.createObjectURL(image.data.blob);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image.data?.blob]);
  const selection = useQuery({ queryKey: ["examiner", "shift-package", shiftId, "selection"], queryFn: () => getShiftPaperSelection(shiftId), enabled: Boolean(shiftId), meta: { silent: true } });
  const schedules = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"], queryFn: () => getExamSchedule(scheduleId), refetchInterval: 15_000, meta: { silent: true } })),
  });
  const roomEnrollments = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "enrollments"], queryFn: () => getExamEnrollments(scheduleId), meta: { silent: true } })),
  });
  const roomInvigilators = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({ queryKey: ["examiner", "shared-room", scheduleId, "invigilators"], queryFn: () => getExamInvigilators(scheduleId), meta: { silent: true } })),
  });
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
  const uploadImage = useMutation({
    mutationFn: (file: File) => uploadSharedExamShiftImage(shiftId, file, shift.data?.eTag),
    onSuccess: async (updated) => {
      setImageFile(null);
      if (imageInputRef.current) imageInputRef.current.value = "";
      queryClient.setQueryData(["examiner", "shift-package", shiftId, "shift"], updated);
      await queryClient.invalidateQueries({ queryKey: ["examiner", "shift-package", shiftId, "image"] });
      toast({ title: "Shift image saved" });
    },
    onError: (error) => toast({ title: "The image could not be saved", description: describeError(error), variant: "error" }),
  });
  const removeImage = useMutation({
    mutationFn: () => removeSharedExamShiftImage(shiftId, shift.data?.eTag),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["examiner", "shift-package", shiftId, "shift"], updated);
      queryClient.removeQueries({ queryKey: ["examiner", "shift-package", shiftId, "image"] });
      toast({ title: "Shift image removed" });
    },
    onError: (error) => toast({ title: "The image could not be removed", description: describeError(error), variant: "error" }),
  });
  if (shift.isPending) return <div role="status" aria-label="Loading the shift" className="h-40 animate-pulse rounded-xl bg-muted" />;
  if (shift.isError || !shift.data) {
    return (
      <div role="alert" className="rounded-xl border border-destructive p-6 text-destructive">
        <p className="font-bold">This shift could not be loaded.</p>
        <p className="mt-1 text-sm">{describeError(shift.error)}</p>
        <Button className="mt-3" variant="outline" onClick={() => void shift.refetch()}>Retry</Button>
      </div>
    );
  }
  const data = shift.data;
  const rooms = schedules.flatMap((query) => (query.data ? [query.data] : []));
  const hasPackage = Boolean(selection.data);
  const isDraft = data.status === "Draft";
  const canChange = data.status === "Draft" || data.status === "Published";
  const canEndEarly = data.status === "Open" && Date.now() > new Date(data.startsAt).getTime() && Date.now() < new Date(data.endsAt).getTime();
  const hasPeopleInEveryRoom = data.scheduleIds.length > 0
    && roomEnrollments.every((query) => query.data?.some((item) => !/cancel/i.test(item.status)))
    && roomInvigilators.every((query) => query.data?.some((item) => !/cancel/i.test(item.status)));
  const peopleAdded = hasPeopleInEveryRoom || data.status === "Published" || data.status === "Open";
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
    { label: "Publish the shift", done: data.status === "Published" || data.status === "Open" },
    { label: "Open the exam", done: data.status === "Open" },
  ];
  return (
    <main className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-3xl font-semibold tracking-tight text-primary">{data.name ?? "Exam shift"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{when(data.startsAt)} to {new Date(data.endsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {data.scheduleIds.length} room{data.scheduleIds.length === 1 ? "" : "s"} · {data.status ?? "Draft"}</p>
      </header>
      {canChange ? (
        <div className="flex flex-wrap gap-2">
          {isDraft ? <Button variant="outline" asChild><Link to={`/examiner/schedule/new/details?edit=${shiftId}`}>Edit rooms and times</Link></Button> : null}
          <Button variant="outline" onClick={() => setCancelling(true)}>Cancel the shift</Button>
        </div>
      ) : null}
      {canEndEarly ? <Button variant="destructive" onClick={() => setEndingEarly(true)}>End exam now</Button> : null}
      <section aria-label="Shift image" className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2"><ImagePlus className="size-5 text-info-foreground" aria-hidden /><h2 className="text-lg font-bold">Shift image</h2></div>
        {imagePreview ? <img src={imagePreview} alt={`${data.name ?? "Exam shift"} cover`} className="max-h-64 max-w-full rounded-lg border border-border object-contain" /> : data.imageUrl ? <p role={image.isError ? "alert" : "status"} className="text-sm text-muted-foreground">{image.isError ? "The image could not be opened. Try again." : "Loading image…"}</p> : <p className="text-sm text-muted-foreground">No image added.</p>}
        {image.isError ? <Button variant="outline" onClick={() => void image.refetch()}>Try again</Button> : null}
        {isDraft ? <div className="flex flex-wrap items-end gap-3"><div className="min-w-56 flex-1"><Label htmlFor="shift-image-file">Choose an image</Label><Input ref={imageInputRef} id="shift-image-file" className="mt-2" type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          if (file && (file.size > 5 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
            setImageFile(null);
            event.target.value = "";
            toast({ title: "Choose a JPEG, PNG or WebP image under 5 MB", variant: "error" });
            return;
          }
          setImageFile(file);
        }} /></div><Button disabled={!imageFile || uploadImage.isPending || removeImage.isPending} onClick={() => { if (imageFile) uploadImage.mutate(imageFile); }}>{uploadImage.isPending ? "Uploading…" : data.imageUrl ? "Replace image" : "Upload image"}</Button>{data.imageUrl ? <Button variant="outline" disabled={uploadImage.isPending || removeImage.isPending} onClick={() => removeImage.mutate()}>{removeImage.isPending ? "Removing…" : "Remove image"}</Button> : null}</div> : null}
      </section>
      <ol aria-label="Shift progress" className="grid gap-2 md:grid-cols-4">
        {steps.map((step) => (
          <li key={step.label} className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${step.done ? "border-success-border bg-success text-success-foreground" : "border-border text-muted-foreground"}`}>
            {step.done ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <CircleDashed className="size-4 shrink-0" aria-hidden />}
            {step.label}
          </li>
        ))}
      </ol>
      <ShiftPackagePanel shiftId={shiftId} scheduleStatus={data.status ?? "Draft"} />
      <section aria-label="Rooms and people" className="space-y-3 rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-0">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-primary" aria-hidden />Rooms and people</h2>
          <Button disabled={!hasPackage || !isDraft || rooms.length === 0} onClick={addPeople}>Add students and invigilators</Button>
        </div>
        {!hasPackage && isDraft ? <p className="px-5 text-sm text-muted-foreground">Attach a package first. The Backend only accepts a package while no student or invigilator is assigned.</p> : null}
        {data.status === "Open" || rooms.some((room) => room.status === "Closed") ? <p role="status" className="px-5 text-sm text-muted-foreground">{rooms.filter((room) => room.status === "Closed").length}/{data.scheduleIds.length} rooms closed. Each chief invigilator ends the exam and closes their room after all attempts have finished and the scheduled end time has passed.</p> : null}
        <ul className="divide-y divide-border">
          {rooms.map((room) => <RoomRow key={room.examScheduleId} scheduleId={room.examScheduleId} roomName={room.roomName ?? "Exam room"} status={room.status} />)}
        </ul>
      </section>
      <AlertDialog open={cancelling} onOpenChange={(open) => { if (!open && !cancelShift.isPending) setCancelling(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this shift?</AlertDialogTitle>
            <AlertDialogDescription>The package is released first, then the shift is cancelled. Students and invigilators are released from every room. Cancelled shifts remain in history and cannot be deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelShift.isPending}>Keep the shift</AlertDialogCancel>
            <AlertDialogAction disabled={cancelShift.isPending} onClick={(event) => { event.preventDefault(); cancelShift.mutate(); }}>{cancelShift.isPending ? "Cancelling…" : "Cancel the shift"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={endingEarly} onOpenChange={(open) => { if (!endEarly.isPending) setEndingEarly(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>End this exam now?</AlertDialogTitle><AlertDialogDescription>All active student attempts will be submitted and every room will close. Students will not be able to continue the exam.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={endEarly.isPending}>Keep exam running</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={endEarly.isPending} onClick={(event) => { event.preventDefault(); endEarly.mutate(); }}>{endEarly.isPending ? "Ending exam…" : "End exam now"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
