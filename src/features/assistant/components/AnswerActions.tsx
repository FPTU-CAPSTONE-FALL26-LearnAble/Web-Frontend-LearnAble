import { Copy, Sparkles } from "lucide-react";
import type { AssistantMessage } from "@/api/learningAssistant";
import { announce } from "@/shared/a11y/announcer";
import { vi } from "@/shared/strings/vi";
import { Button } from "@/shared/ui/primitives/button";

const t = vi.assistant;

type Props = {
  message: AssistantMessage;
  /** Only the newest answer can be explained again more simply. */
  onSimpler?: () => void;
};

/** The row under an answer: copy it, and on the newest answer ask for a simpler one. */
export function AnswerActions({ message, onSimpler }: Props) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      announce(t.conversationUi.copied);
    } catch {
      announce(t.conversationUi.copyFailed, { assertive: true });
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t.conversationUi.copy}
        title={t.conversationUi.copy}
        onClick={() => void copy()}
      >
        <Copy aria-hidden />
      </Button>
      {onSimpler ? (
        <Button variant="ghost" size="icon-sm" aria-label={t.simpler} title={t.simpler} onClick={onSimpler}>
          <Sparkles aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
