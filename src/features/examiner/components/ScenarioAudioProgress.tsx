import { Check, LoaderCircle, RefreshCw } from "lucide-react";
import type { ScenarioAudioInfo } from "@/api/exams";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";

type AudioState = Pick<ScenarioAudioInfo, "status" | "waitingReason" | "jobId" | "errorCode">;
const waitingMessages: Record<string, string> = {
  AGENT_OFFLINE: "Open your Local TTS Agent.",
  AGENT_BUSY: "Agent busy. Waiting for an available slot.",
  AGENT_NOT_COMPATIBLE: "Update your agent to support this audio model.",
  MODEL_NOT_CONFIGURED: "Audio model not configured. Check server settings.",
  RETRY_BACKOFF: "Retrying automatically after a failed attempt.",
  AWAITING_AGENT_CLAIM: "Waiting for agent.",
};
export function ScenarioAudioProgress({ audio, error, refreshing = false, onRefresh }: {
  audio?: AudioState; error?: string; refreshing?: boolean; onRefresh: () => void;
}) {
  const status = audio?.status;
  const label = status === "Pending" ? "Queued" : status === "Processing" ? "Generating" : status === "Ready" ? "Ready" : status === "Failed" ? "Failed" : status === "Cancelled" ? "Cancelled" : status === "Missing" ? "Not created" : "Checking...";
  const message = status === "Pending" ? waitingMessages[audio?.waitingReason ?? ""] ?? "Waiting for agent."
    : status === "Processing" ? "Agent is generating audio."
    : status === "Ready" ? "Audio is ready."
    : status === "Failed" ? "Check your agent and regenerate audio."
    : status === "Cancelled" ? "Generate audio again for the current scenario."
    : status === "Missing" ? "Generate scenario audio before sealing."
    : "Checking audio status.";
  return <div className="rounded-lg bg-muted/30 px-3 py-1">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p role="status" className={cn("flex shrink-0 items-center gap-2 text-sm font-semibold", status === "Ready" ? "text-success-foreground" : status === "Failed" ? "text-destructive" : "text-primary")}>
        {status === "Processing" ? <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : status === "Ready" ? <Check aria-hidden className="size-4" /> : null}
        Audio: <span>{label}</span>
      </p>
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">{message}</p>
      <Button type="button" size="icon-exam" variant="ghost" disabled={refreshing} aria-label="Refresh scenario audio status" title="Refresh audio status" onClick={onRefresh}><RefreshCw aria-hidden className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")} /></Button>
    </div>
    {status === "Failed" && audio?.errorCode && <p className="pb-1 text-xs text-destructive">{audio.errorCode}</p>}
    {error && <p role="alert" className="pb-1 text-sm text-destructive">Could not refresh status: {error}</p>}
  </div>;
}
