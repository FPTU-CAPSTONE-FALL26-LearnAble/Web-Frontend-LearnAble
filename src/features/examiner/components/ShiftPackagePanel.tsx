import { createPortal } from "react-dom";
import { saveRoomPeopleDraft, useRoomPeopleDraft } from "@/features/examiner/workflow/roomPeopleDraft";
import { useRef, type ReactNode } from "react";
import { useIsMutating, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, FileQuestion, PackageCheck, Star, Tag } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { getScheduleValidation, getSealedExamPapers, getSharedExamShift, getShiftPaperSelection, openSharedExamShift, publishSharedExamShift, selectShiftPaper } from "@/api/exams";
import { describeError } from "@/app/providers";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";

const when = (value: string) => new Date(value).toLocaleString();

/**
 * The exam package of a shift. Examiners only attach a sealed package; they never edit it.
 * The Backend picks the package, checks that it is intact, and refuses a damaged one.
 */
export function ShiftPackagePanel({
  shiftId,
  scheduleStatus,
  scheduleLabel,
  scheduleNote,
  scheduleProblems = [],
  topContent,
  overview,
  compact = false,
  publishTarget,
}: {
  shiftId: string;
  scheduleStatus: string;
  scheduleLabel?: string;
  scheduleNote?: string;
  scheduleProblems?: string[];
  topContent?: ReactNode;
  overview?: ReactNode;
  compact?: boolean;
  publishTarget?: HTMLElement | null;
}) {
  const compactLayout = Boolean(overview || compact);
  const savingPeople = useIsMutating({ mutationKey: ["examiner", "room-people"] }) > 0;
  const peopleDrafts = useRoomPeopleDraft((state) => state.rooms);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const operationId = useRef(crypto.randomUUID());
  const key = ["examiner", "shift-package", shiftId];
  const shift = useQuery({ queryKey: [...key, "shift"], queryFn: () => getSharedExamShift(shiftId), meta: { silent: true } });
  const selection = useQuery({ queryKey: [...key, "selection"], queryFn: () => getShiftPaperSelection(shiftId), meta: { silent: true } });
  const pool = useQuery({ queryKey: ["examiner", "sealed-papers"], queryFn: getSealedExamPapers, meta: { silent: true } });
  const roomValidations = useQueries({
    queries: (shift.data?.scheduleIds ?? []).map((scheduleId) => ({
      queryKey: ["examiner", "shared-room", scheduleId, "validation"],
      queryFn: () => getScheduleValidation(scheduleId),
      enabled: shift.data?.status === "Draft",
      meta: { silent: true },
    })),
  });
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ["examiner", "sealed-papers"] })]);
  const attach = useMutation({
    mutationFn: () => selectShiftPaper(shiftId, shift.data?.eTag, operationId.current),
    onSuccess: async () => {
      operationId.current = crypto.randomUUID();
      toast({ title: "Package attached", description: "The package passed the integrity check and is attached to this shift." });
      await refresh();
    },
    onError: (error) => toast({ title: "The package could not be attached", description: describeError(error), variant: "error" }),
  });
  const publishShift = useMutation({
    mutationKey: ["examiner", "room-people", shiftId],
    mutationFn: async () => {
      for (const id of shift.data?.scheduleIds ?? []) {
        await saveRoomPeopleDraft(id);
        await queryClient.invalidateQueries({ queryKey: ["examiner", "shared-room", id] });
        const readiness = await getScheduleValidation(id);
        if (!readiness.isValid) throw new Error(readiness.errors.join(" ") || "Complete people setup for every room before publishing.");
      }
      const latest = await getSharedExamShift(shiftId);
      return publishSharedExamShift(shiftId, latest.eTag);
    },
    onSuccess: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["examiner", "exam-schedules"] });
      void navigate("/examiner/schedule");
      window.setTimeout(() => toast({
        title: "Shift published successfully",
        description: "The shift is ready. Open the exam from its details when the entry window begins.",
      }), 0);
    },
    onError: (error) => toast({ title: "The shift could not be published", description: describeError(error), variant: "error" }),
  });
  const openShift = useMutation({
    mutationFn: () => openSharedExamShift(shiftId, shift.data?.eTag),
    onSuccess: async () => {
      toast({ title: "Exam opened", description: "Every room of this shift is open. Students who checked in can start." });
      await refresh();
    },
    onError: (error) => toast({ title: "The exam could not be opened", description: describeError(error), variant: "error" }),
  });
  const shiftStatus = shift.data?.status ?? "";
  const attached = selection.data ?? null;
  const details = attached ? pool.data?.find((paper) => paper.versionId === attached.versionId) : undefined;
  const locked = scheduleStatus === "Open" || scheduleStatus === "Closed" || scheduleStatus === "Cancelled";
  const loading = selection.isPending || shift.isPending;
  const checkingReadiness = savingPeople || roomValidations.length === 0 || roomValidations.some((query) => query.isPending || query.isFetching);
  const readyToPublish = !checkingReadiness && roomValidations.every((query, index) => {
    const draft = peopleDrafts[shift.data!.scheduleIds[index]];
    if (draft?.students?.size === 0 || draft?.invigilators?.size === 0) return false;
    return query.data?.isValid === true || Boolean(draft);
  });
  const readinessProblems = [...new Set(roomValidations.flatMap((query) => query.data?.errors ?? []))];
  const packageState = shiftStatus === "Open"
    ? "Exam open"
    : shiftStatus === "Published"
      ? "Published · ready to open"
      : shiftStatus === "Closed"
        ? "Exam closed"
        : shiftStatus === "Cancelled"
          ? "Shift cancelled"
          : attached
            ? "Attached to draft"
            : "Waiting for package";
  const publishAction = attached && shiftStatus === "Draft" ? (<div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {readyToPublish ? <Button size={publishTarget !== undefined ? "xl" : "exam"} disabled={publishShift.isPending} onClick={() => publishShift.mutate()}>{publishShift.isPending ? "Publishing…" : "Publish shift"}</Button> : <Button size={publishTarget !== undefined ? "xl" : "exam"} disabled>{checkingReadiness ? "Checking people setup…" : "Complete people setup first"}</Button>}
            <span className="text-sm text-muted-foreground">{readyToPublish ? "Publishing locks the package for this shift." : "Import students and invigilators for every room before publishing."}</span>
          </div>
          {!checkingReadiness && readinessProblems.length ? <ul role="status" className="list-disc space-y-1 pl-5 text-sm text-warning-foreground">{readinessProblems.slice(0, 4).map((problem) => <li key={problem}>{problem}</li>)}</ul> : null}
        </div>) : null;
  return (
    <section aria-label="Exam package" className={`overflow-hidden rounded-2xl border border-border bg-card ${overview ? "grid lg:grid-cols-2" : ""}`}>
      {topContent ? <div className="border-b border-border p-4 sm:p-5 lg:col-span-2">{topContent}</div> : null}
      {overview ? <div className="min-w-0 border-b border-border p-4 sm:p-5 lg:border-b-0 lg:border-r">{overview}</div> : null}
      <div className={`min-w-0 ${overview ? "flex flex-col bg-muted/10 p-4 sm:p-5" : ""}`}>
      <div className={`flex flex-wrap items-center justify-between gap-3 ${overview ? "mb-3" : compactLayout ? "px-4 pt-3" : "border-b border-border p-5"}`}>
        <div className="flex items-center gap-3">
          <span className={compactLayout ? "text-primary" : "grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"}>
            <PackageCheck className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className={compactLayout ? "text-base font-bold text-primary" : "text-lg font-bold"}>Exam package</h2>
            {!compactLayout ? <p className="text-sm font-medium text-muted-foreground">{packageState}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {selection.isError ? <Badge variant="outline">Status unknown</Badge> : attached ? !compactLayout ? <Badge>Package attached</Badge> : null : <Badge variant="outline">No package</Badge>}
          {shift.data && location.pathname !== `/examiner/schedule/shared/${shiftId}` ? <Button size="exam" variant="outline" asChild><Link to={`/examiner/schedule/shared/${shiftId}`}>Manage whole shift</Link></Button> : null}
        </div>
      </div>
      {loading ? <div role="status" aria-label="Loading the package" className="m-5 h-24 animate-pulse rounded-xl bg-muted" /> : null}
      {selection.isError || shift.isError ? (
        <p role="alert" className="p-5 text-sm text-destructive">The package of this shift could not be loaded. {selection.isError ? describeError(selection.error) : describeError(shift.error)}</p>
      ) : null}
      {!loading && !selection.isError ? (
        attached ? (
          <div className={overview ? "pb-4" : compactLayout ? "px-4 pb-4 pt-2" : "p-5"}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className={compactLayout ? "break-words text-xl font-bold" : "text-xl font-bold"}>{details?.name ?? "Sealed package"}</p>
                {!compactLayout ? <p className="mt-1 text-sm text-muted-foreground">Attached {when(attached.selectedAt)}</p> : null}
              </div>
              {details ? <Badge variant="outline">Version {details.versionNumber}</Badge> : null}
            </div>
            {details && compactLayout ? <>
              <dl aria-label="Package summary" className="mt-3 grid grid-cols-3 gap-3 border-y border-border py-3">
                <div><dt className="text-xs font-medium text-muted-foreground">Questions</dt><dd className="mt-1 font-bold tabular-nums">{details.questionCount}</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground">Total score</dt><dd className="mt-1 font-bold tabular-nums">{details.totalScore} points</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground">Duration</dt><dd className="mt-1 font-bold tabular-nums">{details.durationMinutes} minutes</dd></div>
              </dl>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-success-foreground"><CheckCircle2 className="size-4" aria-hidden />Verified package</p>
            </> : details ? (
              <dl className="mt-5 grid border-y border-border sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex items-center gap-3 py-4 sm:pr-4 xl:border-r xl:border-border">
                  <FileQuestion className="size-5 shrink-0 text-primary" aria-hidden />
                  <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Questions</dt><dd className="font-bold">{details.questionCount}</dd></div>
                </div>
                <div className="flex items-center gap-3 py-4 sm:pl-4 xl:border-r xl:border-border">
                  <Star className="size-5 shrink-0 text-primary" aria-hidden />
                  <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Total score</dt><dd className="font-bold">{details.totalScore} points</dd></div>
                </div>
                <div className="flex items-center gap-3 py-4 sm:pr-4 xl:border-r xl:border-border xl:pl-4">
                  <Clock3 className="size-5 shrink-0 text-primary" aria-hidden />
                  <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Duration</dt><dd className="font-bold">{details.durationMinutes} minutes</dd></div>
                </div>
                <div className="flex items-center gap-3 py-4 sm:pl-4">
                  <Tag className="size-5 shrink-0 text-primary" aria-hidden />
                  <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Package state</dt><dd className="flex items-center gap-1.5 font-bold"><CheckCircle2 className="size-4 text-success-foreground" aria-hidden />Verified</dd></div>
                </div>
              </dl>
            ) : null}
          </div>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">
            {locked
              ? "This exam has started or ended, so you can no longer change its package."
              : "Attach a package that a lecturer handed over. The Backend checks that it is intact before it accepts it."}
          </p>
        )
      ) : null}
      {publishTarget === undefined ? publishAction : publishTarget && publishAction ? createPortal(publishAction, publishTarget) : null}
      {attached && shiftStatus === "Published" ? (
        <div className={overview ? "mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3" : "flex flex-wrap items-center gap-2 border-t border-border p-5"}>
          <Button disabled={openShift.isPending} onClick={() => openShift.mutate()}>{openShift.isPending ? "Opening…" : "Open exam for every room"}</Button>
        </div>
      ) : null}
      {!attached && !locked && shiftStatus !== "Published" ? (
        <div className={overview ? "mt-3 flex flex-wrap gap-2 border-t border-border pt-3" : "flex flex-wrap gap-2 border-t border-border p-5"}>
          {!attached ? <Button disabled={attach.isPending || loading || selection.isError || !shift.data} onClick={() => attach.mutate()}>{attach.isPending ? "Checking the package…" : "Attach a package"}</Button> : null}
        </div>
      ) : null}
      {overview && scheduleStatus !== "Draft" && scheduleLabel ? <details className="border-t border-border px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">{scheduleStatus === "Open" ? "Room closing information" : "Schedule information"}</summary>
        <p className="pb-4 text-sm leading-relaxed text-muted-foreground">{scheduleNote}</p>
      </details> : scheduleStatus !== "Draft" && scheduleLabel ? (
        <div className="flex items-start gap-3 border-t border-border p-5">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success-foreground" aria-hidden />
          <div className="min-w-0">
            <h3 className="font-bold">{scheduleLabel}</h3>
            {scheduleNote ? <p className="mt-1 text-sm text-muted-foreground">{scheduleNote}</p> : null}
            {scheduleProblems.length ? (
              <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-warning-foreground/30 bg-warning p-3 text-warning-foreground">
                <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
                <ul className="space-y-1 text-sm font-bold">
                  {scheduleProblems.map((problem) => <li key={problem}>{problem}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      </div>
    </section>
  );
}
