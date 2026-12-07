import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, LoaderCircle, Maximize2, RefreshCw, Trash2, Upload } from "lucide-react";
import { getSharedExamShiftImage, uploadSharedExamShiftImage, removeSharedExamShiftImage, type SharedExamShift } from "@/api/exams";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent } from "@/shared/ui/primitives/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/shared/ui/primitives/alert-dialog";

export function ShiftImagePanel({ shift, embedded = false }: { shift: SharedExamShift; embedded?: boolean }) {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [url, setUrl] = useState("");
  const [fileError, setFileError] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const editable = shift.status === "Draft";
  const image = useQuery({
    queryKey: ["examiner", "shift-image", shift.shiftId, shift.imageUrl],
    queryFn: () => getSharedExamShiftImage(shift.shiftId),
    enabled: Boolean(shift.imageUrl), retry: false, meta: { silent: true },
  });
  useEffect(() => {
    setPreviewFailed(false);
    if (!shift.imageUrl || !image.data) { setUrl(""); return; }
    const objectUrl = URL.createObjectURL(image.data.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image.data, shift.imageUrl]);
  const save = useMutation({
    mutationFn: (file: File | null) => file ? uploadSharedExamShiftImage(shift.shiftId, file, shift.eTag) : removeSharedExamShiftImage(shift.shiftId, shift.eTag),
    onSuccess: async (updated) => {
      client.setQueryData(["examiner", "shift-package", shift.shiftId, "shift"], updated);
      setConfirmDelete(false); setFileError(""); setExpanded(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["examiner", "shift-image", shift.shiftId] }),
        client.invalidateQueries({ queryKey: ["examiner", "shift-package", shift.shiftId] }),
      ]);
    },
    onError: () => { void client.invalidateQueries({ queryKey: ["examiner", "shift-package", shift.shiftId] }); },
  });
  const chooseFile = (file?: File) => {
    if (!file || !editable || save.isPending) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFileError("Choose a JPEG, PNG or WebP image."); return;
    }
    setFileError(""); save.mutate(file);
  };
  const previewError = Boolean(shift.imageUrl && (image.isError || previewFailed));
  const visible = Boolean(shift.imageUrl && url && !previewFailed);
  const retry = () => { setPreviewFailed(false); void image.refetch(); };
  const Container = embedded ? "section" : Card;
  const Content = embedded ? "div" : CardContent;
  return <Container>
    <Content className={embedded ? "space-y-4 p-4" : "space-y-4"}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-primary"><ImageIcon aria-hidden className="size-5 shrink-0" />Shift image</h2>
        <div className="flex flex-wrap items-center gap-2">
          {editable ? <Button size="exam-compact" variant={shift.imageUrl ? "outline" : "default"} disabled={save.isPending} onClick={() => input.current?.click()}><Upload aria-hidden />{shift.imageUrl ? "Replace image" : "Upload image"}</Button> : null}
          {visible ? <Button size="exam-compact" variant="outline" onClick={() => setExpanded(true)}><Maximize2 aria-hidden />View full image</Button> : null}
          {previewError ? <Button size="exam-compact" variant="outline" disabled={image.isFetching || save.isPending} onClick={retry}><RefreshCw aria-hidden />Retry preview</Button> : null}
          {editable && shift.imageUrl ? <Button size="icon-exam" variant="outline" aria-label="Delete image" disabled={save.isPending} onClick={() => setConfirmDelete(true)}><Trash2 aria-hidden className="text-destructive" /></Button> : null}
        </div>
      </header>
      <div
        className={`relative flex min-h-32 items-center justify-center overflow-hidden rounded-lg bg-muted/30 ${visible ? "border border-border" : "border border-dashed border-border"}`}
        onDragOver={(event) => { if (editable && !save.isPending) event.preventDefault(); }}
        onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]); }}
        aria-busy={image.isFetching || save.isPending}
      >
        {visible ? <img src={url} alt="Exam shift illustration" className="max-h-60 w-full object-contain" onError={() => setPreviewFailed(true)} />
          : <div className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground">
              {image.isFetching ? <LoaderCircle aria-hidden className="size-7 animate-spin motion-reduce:animate-none" /> : <ImageIcon aria-hidden className="size-8" />}
              <span>{image.isFetching ? "Loading image…" : previewError ? "Preview unavailable" : "No image attached"}</span>
              {!shift.imageUrl && editable ? <span className="text-xs">Drop an image here or choose a file</span> : null}
            </div>}
        {save.isPending ? <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-background/90 text-sm font-semibold"><LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />Saving image…</div> : null}
      </div>
      <div className="space-y-2">
        {editable ? <p className="text-xs text-muted-foreground">JPEG, PNG or WebP. Drag an image into the frame to upload.</p> : null}
        {editable ? <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose shift image" tabIndex={-1} disabled={save.isPending} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; chooseFile(file); }} /> : null}
        {fileError || save.isError ? <p role="alert" className="text-sm text-destructive">{fileError || describeError(save.error)}</p> : null}
        {previewError ? <p role="alert" className="text-sm text-destructive">The image preview could not be loaded. Try again to refresh it.</p> : null}
      </div>
    </Content>
    <Dialog open={expanded} onOpenChange={setExpanded}>
      <DialogContent className="sm:max-w-4xl" closeButtonSize="icon-exam">
        <DialogHeader><DialogTitle variant="accent"><span className="flex items-center gap-2"><ImageIcon aria-hidden className="size-5 shrink-0" />Shift image</span></DialogTitle><DialogDescription>Full image preview</DialogDescription></DialogHeader>
        {visible ? <img src={url} alt="Full exam shift illustration" className="max-h-[70vh] w-full object-contain" /> : null}
      </DialogContent>
    </Dialog>
    <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!save.isPending) setConfirmDelete(open); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete shift image?</AlertDialogTitle><AlertDialogDescription>The image will be removed from this shift.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={save.isPending}>Keep image</AlertDialogCancel><AlertDialogAction disabled={save.isPending} onClick={(event) => { event.preventDefault(); save.mutate(null); }}>Delete image</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </Container>;
}
