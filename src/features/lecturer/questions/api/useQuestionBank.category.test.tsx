import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useQuestionBank } from "./useQuestionBank";
const api = vi.hoisted(() => ({ getQuestions: vi.fn(), getSubjects: vi.fn(), getTopics: vi.fn(), setQuestionStatus: vi.fn() }));
vi.mock("@/api/lecturer", () => api);
vi.mock("@/api/exams", () => ({ getExamTypes: vi.fn(async () => []) }));
const page = (items: unknown[], pageNumber = 1, totalPages = 1) => ({ items, pageNumber, pageSize: 100, totalCount: 4, totalPages, hasNextPage: pageNumber < totalPages, hasPreviousPage: pageNumber > 1 });
beforeEach(() => {
 vi.clearAllMocks(); api.getSubjects.mockResolvedValue(page([])); api.getTopics.mockResolvedValue(page([]));
 api.getQuestions.mockImplementation(async ({ PageNumber }: { PageNumber: number }) => page(PageNumber === 1 ? [{ questionId: "single", questionType: "Single" }, { questionId: "essay", questionType: "Essay", answerFormat: "Text" }] : [{ questionId: "multi", questionType: "Multiple" }, { questionId: "diagram", questionType: "Essay", answerFormat: "PlantUml" }], PageNumber, 2));
});
it.each([["Multiple", ["single", "multi"]], ["Essay", ["essay"]], ["Diagram", ["diagram"]]])("filters %s across all server pages without changing API types", async (questionType, ids) => {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
 const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
 const { result } = renderHook(() => useQuestionBank("exam", { examTypeId: "pe", questionType, page: 1, pageSize: 10, search: "", topicId: "", difficulty: "", status: "" }), { wrapper });
 await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
 expect(result.current.list.data?.items.map((question) => question.questionId)).toEqual(ids);
 expect(result.current.list.data?.totalCount).toBe(ids.length);
 expect(api.getQuestions.mock.calls.every(([query]) => query.QuestionType === undefined)).toBe(true);
});
