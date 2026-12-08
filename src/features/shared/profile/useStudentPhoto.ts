import { useQuery } from "@tanstack/react-query";
import { getAccountPhoto } from "@/api/accountPhotos";
import { useAuthStore } from "@/features/auth/store/authStore";

const refreshWindow = 4 * 60_000;
const noPhotoWindow = 10 * 60_000;

/** Exam rosters do not carry the current ID photo. Signed read URLs last five minutes. */
export function useStudentPhoto(studentId?: string | null, fallback?: string | null) {
  const viewerId = useAuthStore((state) => state.user?.id);
  const photo = useQuery({
    queryKey: ["exam-student-photo", viewerId, studentId],
    queryFn: () => getAccountPhoto({ userId: studentId!, role: "Student" }),
    enabled: Boolean(studentId),
    // Both portraits share this cache. Attendance changes must not renew a
    // still-valid signed URL and make the browser download the same image again.
    staleTime: (query) => {
      if (query.state.data === null) return noPhotoWindow;
      const expires = Date.parse(query.state.data?.expiresAt ?? "");
      return Number.isFinite(expires)
        ? Math.max(0, expires - query.state.dataUpdatedAt - 30_000)
        : refreshWindow;
    },
    refetchInterval: (query) => {
      if (query.state.data === null) return noPhotoWindow;
      const expires = Date.parse(query.state.data?.expiresAt ?? "");
      return Number.isFinite(expires)
        ? Math.max(1000, expires - Date.now() - 30_000)
        : refreshWindow;
    },
    gcTime: noPhotoWindow,
    retry: false,
    meta: { silent: true },
  });
  return photo.data?.url?.trim() || fallback?.trim() || undefined;
}
