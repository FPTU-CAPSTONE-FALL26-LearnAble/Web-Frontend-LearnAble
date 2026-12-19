import { Trash2 } from "lucide-react";
import type { AssistantConversation } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import {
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
    <nav aria-label={t.historyLabel} className="flex min-w-0 flex-col gap-1 text-sm">
      <h2 className="px-2 py-1 text-muted-foreground">{t.pastConversations}</h2>

      {courseId && isPending ? <p role="status" className="px-2">{t.historyLoading}</p> : null}

      {isError ? (
        <div role="alert" className="flex flex-col items-start gap-2 px-2">
          <p className="font-medium text-destructive">{t.historyError}</p>
          {errorDetail ? <p>{errorDetail}</p> : null}
          <Button variant="outline" size="sm" onClick={onRetry}>
            {vi.common.retry}
          </Button>
        </div>
      ) : null}

      {!courseId ? <p className="px-2">{t.historyChooseCourse}</p> : null}

      {conversations && conversations.length === 0 ? (
        <p className="px-2 text-muted-foreground">{t.historyEmpty}</p>
      ) : null}

      {conversations && conversations.length > 0 ? (
        <ul className="flex flex-col gap-0.5">
          {conversations.map((conversation) => {
            const title = conversationTitle(conversation, courses);
            const selected = conversation.conversationId === selectedId;
            return (
              <li
                key={conversation.conversationId}
                className={cn(
                  "group/row flex items-center rounded-lg hover:bg-muted",
                  // The open one is shaded, and its second line says "Current" in words.
                  selected && "bg-muted",
                )}
              >
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  aria-label={t.openConversation(title)}
                  onClick={() => onSelect(conversation.conversationId)}
                  className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="block truncate">{title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {selected ? `${t.current} · ` : null}
                    {conversation.updatedAt ? t.lastActive(formatActivity(conversation.updatedAt)) : null}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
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
        <Button variant="ghost" size="sm" className="justify-start" onClick={onDeleteAll}>
          <Trash2 aria-hidden data-icon="inline-start" />
          {t.deleteAll}
        </Button>
      ) : null}
    </nav>
  );
}
