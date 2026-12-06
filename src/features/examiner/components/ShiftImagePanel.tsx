import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSharedExamShiftImage, uploadSharedExamShiftImage, removeSharedExamShiftImage, type SharedExamShift } from "@/api/exams";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/shared/ui/primitives/card";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/shared/ui/primitives/alert-dialog";

export function ShiftImagePanel({ shift }: { shift: SharedExamShift }) {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [wanted, setWanted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [url, setUrl] = useState("");
  const [fileError, setFileError] = useState("");
  const image = useQuery({ queryKey: ["examiner", "shift-image", shift.shiftId, shift.imageUrl], queryFn: () => getSharedExamShiftImage(shift.shiftId), enabled: wanted && Boolean(shift.imageUrl), retry: false, meta: { silent: true } });
  useEffect(() => {
    if (!image.data) { setUrl(""); return; }
    const objectUrl = URL.createObjectURL(image.data.blob); setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image.data]);
  const save = useMutation({
    mutationFn: (file: File | null) => file ? uploadSharedExamShiftImage(shift.shiftId, file, shift.eTag) : removeSharedExamShiftImage(shift.shiftId, shift.eTag),
    onSuccess: async (updated) => {
      client.setQueryData(["examiner", "shift-package", shift.shiftId, "shift"], updated);
      setWanted(Boolean(updated.imageUrl)); setConfirmDelete(false);
      await client.invalidateQueries({ queryKey: ["examiner", "shift-image", shift.shiftId] });
      await client.invalidateQueries({ queryKey: ["examiner", "shift-package", shift.shiftId] });
    },
    onError: () => { void client.invalidateQueries({ queryKey: ["examiner", "shift-package", shift.shiftId] }); },
  });
  const editable = shift.status === "Draft";
  return <Card><CardHeader><CardTitle>Shift image</CardTitle></CardHeader><CardContent><div className="flex flex-col gap-3">
    {shift.imageUrl ? <>{url ? <img src={url} alt="Exam shift illustration" className="max-h-80 max-w-full object-contain" onError={() => setFileError("The shift image could not be displayed.")} /> : null}<Button size="exam" variant="outline" disabled={image.isFetching || save.isPending} onClick={() => { setWanted(true); if (wanted) void image.refetch(); }}>{image.isFetching ? "Loading…" : url ? "Refresh image" : "View image"}</Button></> : <p className="text-sm text-muted-foreground">No image attached to this shift.</p>}
    {editable ? <div className="flex flex-wrap gap-2"><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose shift image" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setFileError("Choose a JPEG, PNG or WebP image."); return; } setFileError(""); save.mutate(file); }} /><Button size="exam" variant="outline" disabled={save.isPending} onClick={() => input.current?.click()}>{save.isPending ? "Saving…" : shift.imageUrl ? "Replace image" : "Upload image"}</Button>{shift.imageUrl ? <Button size="exam" variant="destructive" disabled={save.isPending} onClick={() => setConfirmDelete(true)}>Delete image</Button> : null}</div> : null}
    {fileError || image.isError || save.isError ? <p role="alert" className="text-sm text-destructive">{fileError || describeError(save.error ?? image.error)}</p> : null}
    <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete shift image?</AlertDialogTitle><AlertDialogDescription>The image will be removed from this shift.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={save.isPending}>Keep image</AlertDialogCancel><AlertDialogAction disabled={save.isPending} onClick={(event) => { event.preventDefault(); save.mutate(null); }}>Delete image</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div></CardContent></Card>;
}
