import { localDateFormat } from "@/shared/strings/catalog";
import type { AssistantConversation } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";

/** 44×44 CSS-pixel target for every control on this student surface. */
export const TARGET = "min-h-11 min-w-11";

export const FIELD =
  "min-h-14 w-full rounded-lg border-2 border-foreground bg-background px-4 py-2 text-xl text-foreground focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:border-border";

/**
 * Questions and answers. One large size; the student makes it larger still
 * with the text size in the Accessibility menu, which scales the whole page.
 */
export const READING = "text-xl leading-relaxed md:text-2xl";

/** The text of a main action button, used with the primitive's `exam` size. */
export const ACTION = "text-lg font-bold";

export type AssistantCourse = { courseId: string; name: string };

const dateFormat = localDateFormat({
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
export const formatActivity = (iso: string) => dateFormat.format(new Date(iso));

export const courseNameOf = (
  conversation: AssistantConversation,
  courses: AssistantCourse[],
): string | null =>
  conversation.courseName ??
  courses.find((course) => course.courseId === conversation.courseId)?.name ??
  null;

export const conversationTitle = (
  conversation: AssistantConversation,
  courses: AssistantCourse[],
): string =>
  conversation.title ?? courseNameOf(conversation, courses) ?? vi.assistant.untitledConversation;
