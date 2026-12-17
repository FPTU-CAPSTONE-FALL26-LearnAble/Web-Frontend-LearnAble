import type { ReactNode } from "react";
import { X } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { Button } from "@/shared/ui/primitives/button";
import { ACTION } from "@/features/assistant/ui";

const t = vi.assistant;

type Props = {
  /** The orb, large, at the centre. */
  orb: ReactNode;
  /** Turn-based controls (Start speaking, Stop all) and live voice. */
  children: ReactNode;
  onClose: () => void;
};

/**
 * Voice takes the place of the question box: the orb, what it is doing in
 * words, and the controls. The conversation stays above it, so what was said
 * can still be read.
 */
export function VoiceView({ orb, children, onClose }: Props) {
  return (
    <div className="flex flex-col items-center gap-5">
      {orb}
      <div className="flex w-full max-w-2xl flex-col gap-5">{children}</div>
      <Button
        variant="outline-strong"
        size="exam"
        className={ACTION}
        onClick={onClose}
        aria-keyshortcuts="Control+Shift+M"
      >
        <X aria-hidden />
        {t.conversationUi.closeVoice}
      </Button>
    </div>
  );
}
