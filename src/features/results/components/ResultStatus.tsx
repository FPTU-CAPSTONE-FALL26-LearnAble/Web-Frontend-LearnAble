import { CircleCheck, CircleHelp, Clock } from "lucide-react";
import { StatusTag, type StatusTone } from "@/features/shared/StatusTag";
import { vi } from "@/shared/strings/vi";

export type ResultState = "graded" | "pending" | "notReleased";

const icons: Record<ResultState, typeof CircleCheck> = {
  graded: CircleCheck,
  pending: CircleHelp,
  notReleased: Clock,
};

const tones: Record<ResultState, StatusTone> = {
  graded: "info",
  pending: "attention",
  notReleased: "neutral",
};

/** State is an icon plus words in a tag, never colour alone (§8.1). */
export function ResultStatus({ status }: { status: ResultState }) {
  return (
    <StatusTag tone={tones[status]} icon={icons[status]}>
      {vi.results.state[status]}
    </StatusTag>
  );
}


export { PassTag } from "@/features/shared/StatusTag";
