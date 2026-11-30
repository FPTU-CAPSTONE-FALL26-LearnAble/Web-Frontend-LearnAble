import { Trash2 } from "lucide-react";
import type { AssistantConversation } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import {
  ACTION,
  conversationTitle,
  formatActivity,
  type AssistantCourse,
} from "@/features/assistant/ui";

const t = vi.assistant;

type Props = {
  conversations: AssistantConversation[] | undefined;
  courses: AssistantCourse[];
  /** The course whose conversations are listed; the Backend lists one course at a time. */
  courseId: string | null;
  isPending: boolean;
  isError: boolean;
  /** The Backend's own explanation of a failed load, when it sent one. */
  errorDetail?: string | null;
  onRetry: () => void;
  selectedId: string | null;
  onSelect: (conversationId: string) => void;
  onDelete: (conversation: AssistantConversation) => void;
};

/** Earlier conversations of the chosen course: reopen one, or delete one. */
export function ConversationHistory({
  conversations,
  courses,
  courseId,
  isPending,
  isError,
  errorDetail,
  onRetry,
  selectedId,
  onSelect,
  onDelete,
}: Props) {
  return (
    <nav aria-label={t.historyLabel} className="flex flex-col gap-3 border-t-2 border-border pt-4">
      <h3 className="text-xl font-bold">{t.pastConversations}</h3>

      {courseId && isPending ? <p role="status" className="text-lg">{t.historyLoading}</p> : null}

      {isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border-2 border-destructive p-4 text-lg">
          <p className="font-bold text-destructive">{t.historyError}</p>
          {errorDetail ? <p>{errorDetail}</p> : null}
          <Button variant="outline-strong" size="exam" className={ACTION} onClick={onRetry}>
            {vi.common.retry}
          </Button>
        </div>
      ) : null}

      {!courseId ? <p className="text-lg">{t.historyChooseCourse}</p> : null}

      {conversations && conversations.length === 0 ? (
        <p className="text-lg">{t.historyEmpty}</p>
      ) : null}

      {conversations && conversations.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {conversations.map((conversation) => {
            const title = conversationTitle(conversation, courses);
            const selected = conversation.conversationId === selectedId;
            return (
              <li
                key={conversation.conversationId}
                className={cn(
                  "flex items-stretch gap-2 rounded-xl border-2",
                  selected ? "border-foreground bg-muted" : "border-border",
                )}
              >
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  aria-label={t.openConversation(title)}
                  onClick={() => onSelect(conversation.conversationId)}
                  className="min-h-14 min-w-0 flex-1 rounded-xl px-4 py-2 text-left hover:bg-muted focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="block text-xl font-bold break-words">{title}</span>
                  <span className="block text-base">
                    {selected ? `${t.current} · ` : null}
                    {conversation.updatedAt ? t.lastActive(formatActivity(conversation.updatedAt)) : null}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="exam"
                  className={cn(ACTION, "self-center")}
                  aria-label={t.deleteConversationFor(title)}
                  onClick={() => onDelete(conversation)}
                >
                  <Trash2 aria-hidden />
                  {t.deleteConversation}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </nav>
  );
}
