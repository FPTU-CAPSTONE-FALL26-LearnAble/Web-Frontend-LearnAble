import { useState } from "react";
import { UserRound } from "lucide-react";
import { useStudentPhoto } from "@/features/shared/profile/useStudentPhoto";

/** The name is displayed alongside the photo, so the portrait is decorative. */
export function StudentPortrait({ name, src, studentId, compact = false }: { name?: string | null; src?: string | null; studentId?: string | null; compact?: boolean }) {
  const photo = useStudentPhoto(studentId, src);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return <span aria-hidden="true" className={`flex ${compact ? "h-15 w-12" : "h-20 w-16"} shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40`}>
    {photo && photo !== failedSource
      ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setFailedSource(photo)} />
      : <span className="flex flex-col items-center gap-1 text-muted-foreground"><UserRound className="size-6" /><span className="text-xs font-semibold">{name?.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toUpperCase() || "—"}</span></span>}
  </span>;
}
