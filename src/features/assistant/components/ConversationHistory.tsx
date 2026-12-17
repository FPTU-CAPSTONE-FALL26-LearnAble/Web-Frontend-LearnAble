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
  /** Asks to delete every conversation, in every course. */
  onDeleteAll: () => void;
};

/**
 * Earlier conversations of the chosen course, one row each: the row opens it,
 * the bin beside it deletes it. The bin is always shown, never only on hover,
 * so it is found by keyboard, touch and magnification alike.
 */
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
  onDeleteAll,
}: Props) {
  return (
    <nav aria-label={t.historyLabel} className="flex min-w-0 flex-col gap-3">
      <h2 className="px-1 text-lg font-bold text-muted-foreground">{t.pastConversations}</h2>

      {courseId && isPending ? <p role="status" className="px-1 text-lg">{t.historyLoading}</p> : null}

      {isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border-2 border-destructive p-4 text-lg">
          <p className="font-bold text-destructive">{t.historyError}</p>
          {errorDetail ? <p>{errorDetail}</p> : null}
          <Button variant="outline-strong" size="exam" className={ACTION} onClick={onRetry}>
            {vi.common.retry}
          </Button>
        </div>
      ) : null}

      {!courseId ? <p className="px-1 text-lg">{t.historyChooseCourse}</p> : null}

      {conversations && conversations.length === 0 ? (
        <p className="px-1 text-lg">{t.historyEmpty}</p>
      ) : null}

      {conversations && conversations.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {conversations.map((conversation) => {
            const title = conversationTitle(conversation, courses);
            const selected = conversation.conversationId === selectedId;
            return (
              <li
                key={conversation.conversationId}
                className={cn(
                  "flex items-center gap-1 rounded-lg border-2",
                  // The open one is marked by a border and a word, not by colour alone.
                  selected ? "border-foreground bg-background" : "border-transparent",
                )}
              >
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  aria-label={t.openConversation(title)}
                  onClick={() => onSelect(conversation.conversationId)}
                  className="min-h-14 min-w-0 flex-1 rounded-lg px-3 py-2 text-left hover:bg-background focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="block truncate text-lg font-semibold">{title}</span>
                  <span className="block truncate text-base text-muted-foreground">
                    {selected ? `${t.current} · ` : null}
                    {conversation.updatedAt ? t.lastActive(formatActivity(conversation.updatedAt)) : null}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon-exam"
                  aria-label={t.deleteConversationFor(title)}
                  title={t.deleteConversation}
                  onClick={() => onDelete(conversation)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {conversations && conversations.length > 0 ? (
        <Button variant="ghost" size="exam" className={cn(ACTION, "justify-start")} onClick={onDeleteAll}>
          <Trash2 aria-hidden />
          {t.deleteAll}
        </Button>
      ) : null}
    </nav>
  );
}
