import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp, Trash2, UserRound } from "lucide-react";
import { describeError } from "@/app/providers";
import {
  accountPhotoTypes,
  getAccountPhoto,
  removeAccountPhoto,
  uploadAccountPhoto,
} from "@/api/accountPhotos";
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

export const accountPhotoKey = (userId: string) => ["account-photo", userId] as const;

type Person = { userId: string; fullName: string; userCode: string; role?: string | null };

const roleNames: Record<string, string> = {
  Student: "Student",
  Lecturer: "Lecturer",
  Examiner: "Examiner",
  Staff: "Staff",
  Admin: "Admin",
};

/** Why the photo matters, in words for the dialog. */
const purpose = (person: Person) =>
  person.role === "Student"
    ? `The ID photo of ${person.fullName} (${person.userCode}) helps examiners confirm who is taking an exam.`
    : `The photo of ${person.fullName} (${person.userCode}) is shown with their account, so colleagues and students can recognise them.`;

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

/** Upload, replace or remove the photo of an account the viewer manages. */
export function AccountPhotoDialog({
  person,
  onOpenChange,
}: {
  person: Person | null;
  onOpenChange: (open: boolean) => void;
}) {
  const userId = person?.userId ?? "";
  const owner = { userId, role: person?.role };
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const preview = useFilePreview(file);
  const photo = useQuery({
    queryKey: accountPhotoKey(userId),
    queryFn: () => getAccountPhoto(owner),
    enabled: Boolean(person),
  });
  const current = photo.data ?? null;
  const done = (message: string) => {
    setFile(null);
    setError("");
    setStatus(message);
    void queryClient.invalidateQueries({ queryKey: accountPhotoKey(userId) });
  };
  const upload = useMutation({
    mutationFn: (chosen: File) => uploadAccountPhoto(owner, chosen, current?.revision),
    onSuccess: () => done("Photo saved."),
    onError: (failure) => setError(describeError(failure)),
  });
  const remove = useMutation({
    mutationFn: () => removeAccountPhoto(owner, current?.revision),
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
    if (next && !(accountPhotoTypes as readonly string[]).includes(next.type)) {
      setFile(null);
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    setError("");
    setFile(next);
  };

  return (
    <Dialog open={person !== null} onOpenChange={close}>
      {person ? (
        <DialogContent className="w-[min(94vw,560px)]">
          <DialogHeader>
            <DialogTitle>{person.role && roleNames[person.role] ? `${roleNames[person.role]} photo` : "Account photo"}</DialogTitle>
            <DialogDescription>{purpose(person)}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-6">
            <figure className="space-y-2">
              <PhotoFrame
                src={current?.url}
                alt={`Current photo of ${person.fullName}`}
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
                <PhotoFrame src={preview} alt={`New photo for ${person.fullName}`} />
                <figcaption className="text-xs text-muted-foreground">New photo, not saved yet</figcaption>
              </figure>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="account-photo-file">{current ? "Replace photo" : "Upload photo"}</Label>
            <Input
              id="account-photo-file"
              type="file"
              accept={accountPhotoTypes.join(",")}
              aria-describedby="account-photo-hint"
              disabled={pending}
              onChange={(event) => choose(event.target.files?.[0] ?? null)}
            />
            <p id="account-photo-hint" className="text-xs text-muted-foreground">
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
