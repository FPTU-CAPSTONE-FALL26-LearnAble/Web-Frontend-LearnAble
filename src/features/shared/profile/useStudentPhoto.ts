import { useQuery } from "@tanstack/react-query";
import { getAccountPhoto } from "@/api/accountPhotos";
import { useAuthStore } from "@/features/auth/store/authStore";

/** Exam rosters do not carry the current ID photo. Signed read URLs last five minutes. */
export function useStudentPhoto(studentId?: string | null, fallback?: string | null) {
  const viewerId = useAuthStore((state) => state.user?.id);
  const photo = useQuery({
    queryKey: ["exam-student-photo", viewerId, studentId],
    queryFn: () => getAccountPhoto({ userId: studentId!, role: "Student" }),
    enabled: Boolean(studentId),
    staleTime: 60_000,
    refetchInterval: 4 * 60_000,
    retry: false,
    meta: { silent: true },
  });
  return photo.data?.url?.trim() || fallback?.trim() || undefined;
}
