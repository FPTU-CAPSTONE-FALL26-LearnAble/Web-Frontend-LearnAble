import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp, Trash2, UserRound } from "lucide-react";
import { describeError } from "@/app/providers";
import {
  getStudentPhoto,
  removeStudentPhoto,
  studentPhotoTypes,
  uploadStudentPhoto,
} from "@/api/studentPhotos";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";

export const studentPhotoKey = (studentId: string) => ["student-photo", studentId] as const;

type Student = { userId: string; fullName: string; userCode: string };

/** A local preview of the chosen file, released when it changes or closes. */
function useFilePreview(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function PhotoFrame({ src, alt }: { src: string | null | undefined; alt: string }) {
  return (
    <div className="flex h-40 w-32 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
      {src ? (
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <UserRound aria-hidden className="size-10 text-muted-foreground" />
      )}
    </div>
  );
}

/** Staff upload, replace or remove the ID photo of a Student in their university. */
export function StudentPhotoDialog({
  student,
  onOpenChange,
}: {
  student: Student | null;
  onOpenChange: (open: boolean) => void;
}) {
  const studentId = student?.userId ?? "";
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const preview = useFilePreview(file);
  const photo = useQuery({
    queryKey: studentPhotoKey(studentId),
    queryFn: () => getStudentPhoto(studentId),
    enabled: Boolean(student),
  });
  const current = photo.data ?? null;
  const done = (message: string) => {
    setFile(null);
    setError("");
    setStatus(message);
    void queryClient.invalidateQueries({ queryKey: studentPhotoKey(studentId) });
  };
  const upload = useMutation({
    mutationFn: (chosen: File) => uploadStudentPhoto(studentId, chosen, current?.revision),
    onSuccess: () => done("Photo saved."),
    onError: (failure) => setError(describeError(failure)),
  });
  const remove = useMutation({
    mutationFn: () => removeStudentPhoto(studentId, current?.revision),
    onSuccess: () => done("Photo removed."),
    onError: (failure) => setError(describeError(failure)),
  });
  const pending = upload.isPending || remove.isPending;

  const close = (open: boolean) => {
    if (open || pending) return;
    setFile(null);
    setError("");
    setStatus("");
    onOpenChange(false);
  };
  const choose = (next: File | null) => {
    setStatus("");
    if (next && !(studentPhotoTypes as readonly string[]).includes(next.type)) {
      setFile(null);
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    setError("");
    setFile(next);
  };

  return (
    <Dialog open={student !== null} onOpenChange={close}>
      {student ? (
        <DialogContent className="w-[min(94vw,560px)]">
          <DialogHeader>
            <DialogTitle>Student photo</DialogTitle>
            <DialogDescription>
              The ID photo of {student.fullName} ({student.userCode}) helps examiners
              confirm who is taking an exam.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-6">
            <figure className="space-y-2">
              <PhotoFrame
                src={current?.url}
                alt={`Current photo of ${student.fullName}`}
              />
              <figcaption className="text-xs text-muted-foreground">
                {photo.isPending
                  ? "Loading photo…"
                  : current
                    ? "Current photo"
                    : "No photo uploaded"}
              </figcaption>
            </figure>
            {file ? (
              <figure className="space-y-2">
                <PhotoFrame src={preview} alt={`New photo for ${student.fullName}`} />
                <figcaption className="text-xs text-muted-foreground">New photo, not saved yet</figcaption>
              </figure>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="student-photo-file">{current ? "Replace photo" : "Upload photo"}</Label>
            <Input
              id="student-photo-file"
              type="file"
              accept={studentPhotoTypes.join(",")}
              aria-describedby="student-photo-hint"
              disabled={pending}
              onChange={(event) => choose(event.target.files?.[0] ?? null)}
            />
            <p id="student-photo-hint" className="text-xs text-muted-foreground">
              JPEG, PNG or WebP. Use a clear, front-facing photo.
            </p>
          </div>
          {photo.isError ? (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {describeError(photo.error)}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : null}
          {status ? (
            <p role="status" className="text-sm font-semibold">
              {status}
            </p>
          ) : null}
          <DialogFooter>
            {current ? (
              <Button variant="ghost" disabled={pending} onClick={() => remove.mutate()}>
                <Trash2 aria-hidden />
                {remove.isPending ? "Removing…" : "Remove photo"}
              </Button>
            ) : null}
            <Button variant="outline" disabled={pending} onClick={() => close(false)}>
              Close
            </Button>
            <Button disabled={!file || pending} onClick={() => file && upload.mutate(file)}>
              <ImageUp aria-hidden />
              {upload.isPending ? "Saving…" : "Save photo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
