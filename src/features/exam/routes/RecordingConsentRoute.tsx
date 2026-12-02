import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ShieldCheck } from "lucide-react";
import { useParams } from "react-router";
import { getRecordingPolicy, submitRecordingConsent } from "@/api/proctoring";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";
import { localized } from "@/shared/strings/catalog";

/** In the chosen language: students reach this page from their exam schedule. */
const t = localized(
  {
    saved: "Recording consent saved",
    savedHint: "You can continue to the exam entry check.",
    saveFailed: "Consent could not be saved",
    loading: "Loading recording policy",
    loadFailed: "The recording policy could not be loaded.",
    title: "Exam recording",
    intro: "Review how this exam uses camera recording before entering.",
    disabled: "Recording is disabled for this exam.",
    policy: "Recording policy",
    required: "Required",
    yes: "Yes",
    no: "No",
    retention: "Retention",
    days: (n: number) => `${n} days`,
    cameraUnavailable: "Camera unavailable",
    notSpecified: "Not specified",
    segment: "Segment duration",
    seconds: (n: number) => `${n} seconds`,
    accepted: "You already accepted this recording policy.",
    saving: "Saving consent…",
    consent: "I understand and consent",
  },
  {
    saved: "Đã lưu đồng ý ghi hình",
    savedHint: "Bạn có thể tiếp tục bước kiểm tra vào phòng thi.",
    saveFailed: "Không lưu được đồng ý",
    loading: "Đang tải quy định ghi hình",
    loadFailed: "Không tải được quy định ghi hình.",
    title: "Ghi hình bài thi",
    intro: "Xem cách bài thi này dùng camera để ghi hình trước khi vào thi.",
    disabled: "Bài thi này không ghi hình.",
    policy: "Quy định ghi hình",
    required: "Bắt buộc",
    yes: "Có",
    no: "Không",
    retention: "Thời gian lưu",
    days: (n: number) => `${n} ngày`,
    cameraUnavailable: "Khi không có camera",
    notSpecified: "Chưa quy định",
    segment: "Độ dài mỗi đoạn ghi",
    seconds: (n: number) => `${n} giây`,
    accepted: "Bạn đã đồng ý quy định ghi hình này.",
    saving: "Đang lưu đồng ý…",
    consent: "Tôi đã hiểu và đồng ý",
  },
);

/** Student acknowledgement shown before a recording-required exam. */
export function RecordingConsentRoute() {
  const { scheduleId = "" } = useParams();
  const queryClient = useQueryClient();
  const policy = useQuery({ queryKey: ["recording-policy", scheduleId], queryFn: () => getRecordingPolicy(scheduleId), enabled: Boolean(scheduleId) });
  const consent = useMutation({
    mutationFn: () => submitRecordingConsent(scheduleId, true, policy.data?.policyVersion),
    onSuccess: async () => {
      toast({ title: t.saved, description: t.savedHint });
      await queryClient.invalidateQueries({ queryKey: ["recording-policy", scheduleId] });
    },
    onError: (error) => toast({ title: t.saveFailed, description: describeError(error), variant: "error" }),
  });
  if (policy.isPending) return <div role="status" aria-label={t.loading} className="h-48 animate-pulse rounded-xl bg-muted" />;
  if (policy.isError || !policy.data) return <div role="alert" className="rounded-xl border border-destructive p-6 text-destructive">{t.loadFailed} {describeError(policy.error)}</div>;
  return (
    <main className="mx-auto max-w-2xl space-y-6">
      <header className="flex items-start gap-3 border-b border-border pb-5">
        <Camera className="mt-1 size-7 text-primary" aria-hidden />
        <div><h1 className="text-3xl font-semibold tracking-tight text-primary">{t.title}</h1><p className="mt-1 text-muted-foreground">{t.intro}</p></div>
      </header>
      {!policy.data.enabled ? <p className="rounded-xl border border-border p-5">{t.disabled}</p> : (
        <section className="space-y-4 rounded-xl border border-border p-5">
          <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-primary" aria-hidden /><h2 className="text-lg font-semibold">{t.policy}</h2></div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">{t.required}</dt><dd className="font-semibold">{policy.data.recordingRequired ? t.yes : t.no}</dd></div>
            <div><dt className="text-muted-foreground">{t.retention}</dt><dd className="font-semibold">{t.days(policy.data.retentionDays)}</dd></div>
            <div><dt className="text-muted-foreground">{t.cameraUnavailable}</dt><dd className="font-semibold">{policy.data.cameraUnavailablePolicy ?? t.notSpecified}</dd></div>
            <div><dt className="text-muted-foreground">{t.segment}</dt><dd className="font-semibold">{t.seconds(policy.data.segmentDurationSeconds)}</dd></div>
          </dl>
          {policy.data.consentAccepted ? <p role="status" className="rounded-lg border border-success-border bg-success p-4 font-semibold text-success-foreground">{t.accepted}</p> : <Button disabled={consent.isPending} onClick={() => consent.mutate()}>{consent.isPending ? t.saving : t.consent}</Button>}
        </section>
      )}
    </main>
  );
}
