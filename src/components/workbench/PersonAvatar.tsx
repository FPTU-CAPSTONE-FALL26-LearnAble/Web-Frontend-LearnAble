import { UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/primitives/avatar";

/** Decorative identity beside a visible name; missing/broken photos retain initials. */
export function PersonAvatar({ name, avatarUrl, size = "sm" }: {
  name?: string | null;
  avatarUrl?: string | null;
  size?: "sm" | "default" | "lg";
}) {
  const initials = (name?.trim().split(/\s+/).filter(Boolean) ?? []).slice(-2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  return <Avatar size={size} aria-hidden="true">
    <AvatarImage src={avatarUrl?.trim() || undefined} alt="" />
    <AvatarFallback>{initials || <UserRound aria-hidden className="size-4" />}</AvatarFallback>
  </Avatar>;
}

export function PersonOption({ name, code, avatarUrl }: {
  name?: string | null;
  code?: string | null;
  avatarUrl?: string | null;
}) {
  return <span className="flex min-w-0 items-center gap-2">
    <PersonAvatar name={name} avatarUrl={avatarUrl} />
    <span className="truncate">{name || "Lecturer"}{code ? ` · ${code}` : ""}</span>
  </span>;
}
