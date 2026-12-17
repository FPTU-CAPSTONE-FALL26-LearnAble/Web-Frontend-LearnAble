import type { Ref } from "react";
import { Keyboard, MessageSquarePlus } from "lucide-react";
import type { AssistantConversation } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { ConversationHistory } from "@/features/assistant/components/ConversationHistory";
import { ACTION, type AssistantCourse } from "@/features/assistant/ui";

const t = vi.assistant;

type Props = {
  /** The New conversation button; focus returns here after a delete. */
  newButtonRef?: Ref<HTMLButtonElement>;
  conversations: AssistantConversation[] | undefined;
  courses: AssistantCourse[];
  courseId: string | null;
  isPending: boolean;
  isError: boolean;
  errorDetail?: string | null;
  selectedId: string | null;
  onNewConversation: () => void;
  onRetry: () => void;
  onSelect: (conversationId: string) => void;
  onDelete: (conversation: AssistantConversation) => void;
  onDeleteAll: () => void;
  onOpenShortcuts: () => void;
  className?: string;
};

/** New conversation at the top, the course's conversations under it, the shortcuts at the foot. */
export function AssistantSidebar({
  newButtonRef,
  conversations,
  courses,
  courseId,
  isPending,
  isError,
  errorDetail,
  selectedId,
  onNewConversation,
  onRetry,
  onSelect,
  onDelete,
  onDeleteAll,
  onOpenShortcuts,
  className,
}: Props) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-5", className)}>
      <Button
        ref={newButtonRef}
        size="exam"
        className={cn(ACTION, "w-full justify-start whitespace-normal")}
        onClick={onNewConversation}
        aria-keyshortcuts="Control+Shift+E"
      >
        <MessageSquarePlus aria-hidden />
        {t.newConversation}
      </Button>

      <ConversationHistory
        conversations={conversations}
        courses={courses}
        courseId={courseId}
        isPending={isPending}
        isError={isError}
        errorDetail={errorDetail}
        onRetry={onRetry}
        selectedId={selectedId}
        onSelect={onSelect}
        onDelete={onDelete}
        onDeleteAll={onDeleteAll}
      />

      <div className="mt-auto border-t-2 border-border pt-4">
        <Button
          variant="ghost"
          size="exam"
          className={cn(ACTION, "w-full justify-start")}
          onClick={onOpenShortcuts}
          aria-keyshortcuts="Control+/"
        >
          <Keyboard aria-hidden />
          {t.shortcuts.open}
        </Button>
      </div>
    </div>
  );
}
