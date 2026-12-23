import { useEffect, useId, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp, Trash2, UserRound } from "lucide-react";
import { describeError } from "@/app/providers";
import {
  accountPhotoTypes,
  getAccountPhoto,
  removeAccountPhoto,
  uploadAccountPhoto,
  type AccountPhoto,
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

export type PhotoPerson = { userId: string; fullName: string; userCode: string; role?: string | null };

const roleNames: Record<string, string> = {
  Student: "Student",
  Lecturer: "Lecturer",
  Examiner: "Examiner",
  Staff: "Staff",
  Admin: "Admin",
};

/** Why the photo matters, in words for the dialog. */
const purpose = (person: PhotoPerson) =>
  person.role === "Student"
    ? `The ID photo of ${person.fullName} (${person.userCode}) helps examiners confirm who is taking an exam. It is also used for face sign-in in the desktop exam app.`
    : `The photo of ${person.fullName} (${person.userCode}) is shown with their account, so colleagues and students can recognise them.`;

/** What the Backend's face check found wrong with a photo. */
const faceProblems: Record<string, string> = {
  NoFace: "No face found.",
  MultipleFaces: "More than one face found.",
  TooSmall: "The face is too small.",
};

/** The save message, with a warning when face sign-in cannot use the photo. The photo is saved either way. */
function savedMessage(person: PhotoPerson, saved: AccountPhoto | null) {
  const problem = person.role === "Student" && saved?.faceCheck ? faceProblems[saved.faceCheck] : undefined;
  return problem
    ? `${problem} The photo is saved, but the student can't use it for face sign-in.`
    : "Photo saved.";
}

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

type EditorProps = {
  person: PhotoPerson;
  /** Show the photo without the controls that change it. */
  readOnly?: boolean;
  /**
   * Where the action buttons go. A dialog places them in its footer; without
   * this they sit under the file field.
   */
  renderActions?: (actions: ReactNode, pending: boolean) => ReactNode;
};

/**
 * The photo of an account, with the controls to upload, replace or remove it.
 * Each change is saved at once, on its own: it does not wait for a surrounding
 * form to be saved.
 */
export function AccountPhotoEditor({ person, readOnly = false, renderActions }: EditorProps) {
  const { userId } = person;
  const owner = { userId, role: person.role };
  const ids = { file: useId(), hint: useId() };
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const preview = useFilePreview(file);
  const photo = useQuery({
    queryKey: accountPhotoKey(userId),
    queryFn: () => getAccountPhoto(owner),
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
    onSuccess: (saved) => done(savedMessage(person, saved)),
    onError: (failure) => setError(describeError(failure)),
  });
  const remove = useMutation({
    mutationFn: () => removeAccountPhoto(owner, current?.revision),
    onSuccess: () => done("Photo removed."),
    onError: (failure) => setError(describeError(failure)),
  });
  const pending = upload.isPending || remove.isPending;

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

  const actions = readOnly ? null : (
    <>
      {current ? (
        <Button type="button" variant="ghost" disabled={pending} onClick={() => remove.mutate()}>
          <Trash2 aria-hidden />
          {remove.isPending ? "Removing…" : "Remove photo"}
        </Button>
      ) : null}
      <Button type="button" disabled={!file || pending} onClick={() => file && upload.mutate(file)}>
        <ImageUp aria-hidden />
        {upload.isPending ? "Saving…" : "Save photo"}
      </Button>
    </>
  );

  return (
    <>
      <div className="flex flex-wrap gap-6">
        <figure className="space-y-2">
          <PhotoFrame src={current?.url} alt={`Current photo of ${person.fullName}`} />
          <figcaption className="text-xs text-muted-foreground">
            {photo.isPending ? "Loading photo…" : current ? "Current photo" : "No photo uploaded"}
          </figcaption>
        </figure>
        {file ? (
          <figure className="space-y-2">
            <PhotoFrame src={preview} alt={`New photo for ${person.fullName}`} />
            <figcaption className="text-xs text-muted-foreground">New photo, not saved yet</figcaption>
          </figure>
        ) : null}
      </div>
      {readOnly ? null : (
        <div className="space-y-2">
          <Label htmlFor={ids.file}>{current ? "Replace photo" : "Upload photo"}</Label>
          <Input
            id={ids.file}
            type="file"
            accept={accountPhotoTypes.join(",")}
            aria-describedby={ids.hint}
            disabled={pending}
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />
          <p id={ids.hint} className="text-xs text-muted-foreground">
            JPEG, PNG or WebP. Use a clear, front-facing photo.
          </p>
        </div>
      )}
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
      {renderActions ? renderActions(actions, pending) : actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </>
  );
}

/** Upload, replace or remove the photo of an account the viewer manages. */
export function AccountPhotoDialog({
  person,
  onOpenChange,
}: {
  person: PhotoPerson | null;
  onOpenChange: (open: boolean) => void;
}) {
  // The footer buttons block closing while a photo is being saved or removed.
  const [busy, setBusy] = useState(false);
  const close = (open: boolean) => {
    if (open || busy) return;
    onOpenChange(false);
  };

  return (
    <Dialog open={person !== null} onOpenChange={close}>
      {person ? (
        <DialogContent className="w-[min(94vw,560px)]">
          <DialogHeader>
            <DialogTitle>{person.role && roleNames[person.role] ? `${roleNames[person.role]} photo` : "Account photo"}</DialogTitle>
            <DialogDescription>{purpose(person)}</DialogDescription>
          </DialogHeader>
          <AccountPhotoEditor
            key={person.userId}
            person={person}
            renderActions={(actions, pending) => (
              <PhotoDialogFooter pending={pending} onPending={setBusy} onClose={() => onOpenChange(false)}>
                {actions}
              </PhotoDialogFooter>
            )}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function PhotoDialogFooter({
  pending,
  onPending,
  onClose,
  children,
}: {
  pending: boolean;
  onPending: (pending: boolean) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    onPending(pending);
    return () => onPending(false);
  }, [pending, onPending]);
  return (
    <DialogFooter>
      {children}
      <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
        Close
      </Button>
    </DialogFooter>
  );
}

/**
 * The photo editor as a part of an account's Edit form. The photo has its own
 * endpoint, so it is saved by its own button and says so.
 */
export function AccountPhotoSection({ person, readOnly = false }: { person: PhotoPerson; readOnly?: boolean }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-lg border border-border p-4">
      <h3 id={titleId} className="text-sm font-semibold">
        {person.role === "Student" ? "ID photo" : "Photo"}
      </h3>
      {readOnly ? null : (
        <p className="text-xs text-muted-foreground">
          The photo is saved with its own button, separately from the other details.
        </p>
      )}
      <AccountPhotoEditor key={person.userId} person={person} readOnly={readOnly} />
    </section>
  );
}
