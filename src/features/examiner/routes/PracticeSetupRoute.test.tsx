import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { StrictMode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { ExamSetupRoute } from "./ExamSetupRoute";
const api = vi.hoisted(() => ({ getSubjects: vi.fn(), getSemesters: vi.fn(), getQuestions: vi.fn(), getExamTypes: vi.fn(), createExamSubject: vi.fn(), createExamPaper: vi.fn(), getExamSubject: vi.fn() }));
vi.mock("@/api/catalog", async original => ({ ...await original<typeof import("@/api/catalog")>(), getSubjects: api.getSubjects, getSemesters: api.getSemesters, getQuestions: api.getQuestions }));
vi.mock("@/api/exams", async original => ({ ...await original<typeof import("@/api/exams")>(), ...api }));
const page = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false });
function show(entry = "/lecturer/exam-papers/new/setup") { return render(<StrictMode><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[entry]}><ExamSetupRoute /></MemoryRouter></QueryClientProvider></StrictMode>); }
beforeEach(() => {
  sessionStorage.clear(); vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.getSubjects.mockResolvedValue(page([{ subjectId: "prf", subjectCode: "PRF192", subjectNameEn: "Programming Fundamentals" }]));
  api.getSemesters.mockResolvedValue(page([{ semesterId: "fall", semesterCode: "FA26", semesterName: "Fall", academicYear: "2026" }]));
  api.getExamTypes.mockResolvedValue([{ examTypeId: "fe", code: "FE", name: "Final Exam", isActive: true }, { examTypeId: "pe", code: "PE", name: "Practical Exam", isActive: true }]);
  api.getQuestions.mockResolvedValue(page([{ examTypeId: "fe" }]));
  api.createExamSubject.mockResolvedValue({ examSubjectId: "config" }); api.createExamPaper.mockResolvedValue({ examPaperId: "paper" }); api.getExamSubject.mockResolvedValue(null);
});
function seed(extra = {}) { sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ purpose: "Practice", subjectId: "prf", semesterId: "fall", ...extra })); }
it("uses one practice title, a PRAC code and automatically chooses the only question source for the subject", async () => {
  seed(); show();
  expect(await screen.findByLabelText("Practice title")).toHaveValue("PRF192 Practice 1");
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Question source" })).toHaveTextContent("FE question bank"));
  expect(screen.queryByLabelText("Exam name")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Advanced settings"));
  expect(screen.getByLabelText("Practice code")).toHaveValue("PRF192-PRAC-01");
  fireEvent.change(screen.getByLabelText("Practice title"), { target: { value: "C arrays practice" } });
  fireEvent.click(screen.getByRole("button", { name: "Create practice and select questions" }));
  await waitFor(() => expect(api.createExamSubject).toHaveBeenCalledWith(expect.objectContaining({ name: "C arrays practice", purpose: "Practice", examTypeId: "fe", cameraRequired: false })));
  expect(api.createExamPaper).toHaveBeenCalledWith("config", expect.objectContaining({ paperCode: "PRF192-PRAC-01", name: "C arrays practice" }));
});
it("keeps manually entered practice identifiers", async () => {
  seed({ name: "My drills", paperName: "Custom paper", paperCode: "CUSTOM-PRF" }); show();
  expect(await screen.findByLabelText("Practice title")).toHaveValue("My drills");
  fireEvent.click(screen.getByText("Advanced settings"));
  expect(screen.getByLabelText("Practice code")).toHaveValue("CUSTOM-PRF");
  expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2")!).paperName).toBe("Custom paper");
});
it("leaves official exam labels and FE naming unchanged", async () => {
  seed({ purpose: "Official", examTypeId: "fe" }); show();
  expect(await screen.findByLabelText("Paper code")).toHaveValue("PRF192-FE-FA26-01");
  expect(screen.getByLabelText("Paper name")).toHaveValue("PRF192 Final Exam FA26 Paper 1");
  expect(screen.getByLabelText("Exam name")).toBeInTheDocument();
});

it("preserves saved identifiers when editing an existing practice paper", async () => {
  seed({ editingPaper: true, examSubjectId: "old-config", examPaperId: "old-paper", examTypeId: "pe", name: "Saved config title", paperName: "Saved paper title", paperCode: "OLD-PE-01" });
  show("/lecturer/exam-papers/new/setup?edit=1");
  expect(await screen.findByLabelText("Practice title")).toHaveValue("Saved config title");
  fireEvent.click(screen.getByText("Advanced settings"));
  expect(screen.getByLabelText("Practice code")).toHaveValue("OLD-PE-01");
  expect(screen.getByLabelText("Saved paper name")).toHaveValue("Saved paper title");
});
it("replaces generated names when changing purpose while keeping a manually typed title", async () => {
  seed(); show();
  const title = await screen.findByLabelText("Practice title");
  fireEvent.change(title, { target: { value: "My custom title" } });
  fireEvent.click(screen.getByRole("combobox", { name: "Paper purpose" }));
  fireEvent.click(await screen.findByRole("option", { name: "Official exam" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Exam type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Final Exam" }));
  expect(screen.getByLabelText("Exam name")).toHaveValue("My custom title");
  expect(screen.getByLabelText("Paper name")).toHaveValue("My custom title");
  expect(screen.getByLabelText("Paper code")).toHaveValue("PRF192-FE-FA26-01");
});
it("requires a choice when a subject has both FE and PE questions", async () => {
  api.getQuestions.mockResolvedValue(page([{ examTypeId: "fe" }, { examTypeId: "pe" }]));
  seed(); show();
  await screen.findByLabelText("Practice title");
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Question source" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Question source" }));
  expect(await screen.findByRole("option", { name: "FE question bank" })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "PE question bank" })).toBeInTheDocument();
  expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2")!).examTypeId).toBe("");
});

it("remembers generated identifiers after leaving setup and returning", async () => {
  seed(); const view = show();
  expect(await screen.findByLabelText("Practice title")).toHaveValue("PRF192 Practice 1");
  view.unmount(); show();
  await screen.findByLabelText("Practice title");
  fireEvent.click(screen.getByRole("combobox", { name: "Paper purpose" }));
  fireEvent.click(await screen.findByRole("option", { name: "Official exam" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Exam type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Final Exam" }));
  expect(screen.getByLabelText("Paper code")).toHaveValue("PRF192-FE-FA26-01");
  expect(screen.getByLabelText("Paper name")).toHaveValue("PRF192 Final Exam FA26 Paper 1");
  expect(screen.getByLabelText("Exam name")).toHaveValue("PRF192 Final Exam");
});
it("allows creating an empty practice draft for importing questions in the builder", async () => {
  api.getQuestions.mockResolvedValue(page([])); seed({ examTypeId: "fe" }); show();
  expect(await screen.findByRole("button", { name: "Create practice and select questions" })).toBeEnabled();
});
it("waits for a failed source check to be retried before creating a practice draft", async () => {
  api.getQuestions.mockRejectedValueOnce(new Error("offline")); seed({ examTypeId: "fe" }); show();
  const retry = await screen.findByRole("button", { name: "Retry sources" });
  expect(screen.getByRole("button", { name: "Create practice and select questions" })).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole("button", { name: "Create practice and select questions" })).toBeEnabled());
});

it("offers PE even when the subject currently has only FE practice questions", async () => {
  api.getQuestions.mockResolvedValue(page([{ examTypeId: "fe" }]));
  seed(); show();
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Question source" })).toHaveTextContent("FE question bank"));
  fireEvent.click(screen.getByRole("combobox", { name: "Question source" }));
  fireEvent.click(await screen.findByRole("option", { name: "PE question bank" }));
  expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2")!).examTypeId).toBe("pe");
});
