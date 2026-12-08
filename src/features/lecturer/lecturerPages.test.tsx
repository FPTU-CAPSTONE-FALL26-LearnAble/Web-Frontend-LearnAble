import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LearningMaterialsRoute } from "./materials/routes/LearningMaterialsRoute";
import { UploadMaterialRoute, validateMaterialFile } from "./materials/routes/UploadMaterialRoute";
import { ExamScheduleRoute } from "./exams/routes/ExamScheduleRoute";
import { LecturerLayout } from "./shell/LecturerLayout";
import { useAuthStore } from "@/features/auth/store/authStore";
import { createLearningMaterial, getMaterials } from "@/api/lecturer";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { toast } from "@/shared/ui/primitives/toast";

vi.mock("@/shared/ui/primitives/toast", () => ({ toast: vi.fn() }));

vi.mock("@/api/lecturer", () => ({
  getSubjects: vi.fn(async () => ({ items: [{ subjectId: "s1", subjectCode: "SWE201", subjectNameEn: "Software Engineering" }] })),
  getTopics: vi.fn(async () => ({ items: [{ topicId: "t1", subjectId: "s1", topicName: "Architecture" }] })),
  getMaterials: vi.fn(async () => ({ items: [{ materialId: "m1", topicId: "t1", title: "Architecture Notes", fileName: "notes.pdf", fileSizeBytes: 2048000, materialType: "PDF", status: "Published", ocrStatus: "Done", isTtsReady: true }], totalCount: 11, totalPages: 2 })),
  createLearningMaterial: vi.fn(),
}));
vi.mock("@/api/exams", () => ({
  getMyExamSchedules: vi.fn(async () => ({
    items: [{
      schedule: {
        examScheduleId: "11111111-1111-4111-8111-111111111111",
        examSubjectId: "exam-subject-1",
        examName: "SWE201 – Software Engineering",
        examShiftId: "shift-1",
        examRoomId: "room-1",
        roomName: "Lab Alpha 302",
        startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        endsAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        entryOpensAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        entryClosesAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        status: "Open",
      },
      invigilatorRole: "Chief",
    }],
  })),
  getExamSeatMap: vi.fn(),
  getExamStudents: vi.fn(),
  checkInStudent: vi.fn(),
  undoCheckInStudent: vi.fn(),
  checkOutStudent: vi.fn(),
  openExamSchedule: vi.fn(),
}));
function view(element: React.ReactNode, path = "/") {
  useAuthStore.setState({ user: { id: "lecturer-test", fullName: "Lecturer One", email: "test@fpt.edu.vn", role: "Lecturer" } });
  const router = createMemoryRouter([{ path: path.includes("attendance") ? "/lecturer/exams/:examId/attendance" : path, element }, { path: "/lecturer/materials", element: <p>Material list destination</p> }, { path: "/lecturer/materials/:materialId/audio", element: <p>Audio studio destination</p> }], { initialEntries: [path] });
  return { ...render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>), router };
}
beforeEach(() => { vi.clearAllMocks(); });
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
it("selects a course from the filename and clears it for a different unrecognized file", async () => {
  const user = userEvent.setup();
  view(<UploadMaterialRoute />, "/lecturer/materials/new");
  await user.upload(screen.getByLabelText("Material file"), new File(["content"], "SWE201-lecture.pdf", { type: "application/pdf" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Course (required)" })).toHaveTextContent("SWE201"));
  await user.upload(screen.getByLabelText("Material file"), new File(["content"], "unrelated-notes.pdf", { type: "application/pdf" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Course (required)" })).not.toHaveTextContent("SWE201"));
  expect(screen.getByText("No unique course match in the file name. Choose a course.")).toBeInTheDocument();
});

it("keeps learning objectives optional and collapsed", async () => {
  const user = userEvent.setup();
  view(<UploadMaterialRoute />, "/lecturer/materials/new");
  const details = screen.getByText("Learning objectives (optional)").closest("details");
  expect(details).not.toHaveAttribute("open");
  await user.click(screen.getByText("Learning objectives (optional)"));
  expect(details).toHaveAttribute("open");
  expect(screen.getByRole("textbox", { name: "Objective 1" })).toBeVisible();
});
describe("Lecturer workspaces", { timeout: 30000 }, () => {
  it("reads user-scoped materials, searches, paginates and selects without writing", async () => {
    const user = userEvent.setup(); const result = view(<LearningMaterialsRoute />);
    expect(await screen.findByText("Architecture Notes")).toBeInTheDocument();
    expect(getMaterials).toHaveBeenCalledWith(expect.objectContaining({ UploadedBy: "lecturer-test", PageNumber: 1 }));
    await user.click(screen.getByLabelText("Select Architecture Notes")); expect(screen.getByText("1 materials selected")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search materials"), "Architecture"); await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ SearchTerm: "Architecture" })));
    await user.click(screen.getByRole("button", { name: "Next" })); await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ PageNumber: 2 })));
    await expectNoAxeViolations(result.container);
  });
  it("searches materials as the lecturer types: one request for the final keyword, back on page 1", async () => {
    const user = userEvent.setup(); view(<LearningMaterialsRoute />); await screen.findByText("Architecture Notes");
    await user.click(screen.getByRole("button", { name: "Next" })); await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ PageNumber: 2 })));
    const box = screen.getByLabelText("Search materials");
    await user.type(box, " Notes ");
    await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ SearchTerm: "Notes", PageNumber: 1 })));
    const terms = vi.mocked(getMaterials).mock.calls.map(([filters]) => filters?.SearchTerm).filter(Boolean);
    expect(terms).toEqual(["Notes"]);
    expect(box).toHaveFocus();
    await user.clear(box);
    await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ SearchTerm: "", PageNumber: 1 })));
  });
  it("filters by server status and resets material filters", async () => {
    const user = userEvent.setup(); view(<LearningMaterialsRoute />); await screen.findByText("Architecture Notes");
    await user.click(screen.getByLabelText("Material status")); await user.click(screen.getByRole("option", { name: "Archived" }));
    await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ Status: "Archived" })));
    await user.click(screen.getByRole("button", { name: "Reset filters" })); await waitFor(() => expect(getMaterials).toHaveBeenLastCalledWith(expect.objectContaining({ Status: undefined })));
  });
  it("shows file-specific icons and the material's own status", async () => {
    vi.mocked(getMaterials).mockResolvedValueOnce({
      items: [{ materialId: "m2", topicId: "t1", title: "Draft lecture", fileName: "lecture.docx", fileSizeBytes: 1024, materialType: "DOCX", status: "Draft", ocrStatus: "Pending", isTtsReady: false }],
      totalCount: 1,
      totalPages: 1,
    } as Awaited<ReturnType<typeof getMaterials>>);
    const result = view(<LearningMaterialsRoute />);
    expect(await screen.findByText("Draft lecture")).toBeInTheDocument();
    // The list shows the material's status only; text extraction progress is in the audio studio.
    expect(within(screen.getByRole("row", { name: /Draft lecture/ })).getByText("Draft")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(result.container.querySelector("svg.lucide-file-type-2.text-info-foreground")).toBeInTheDocument();
    expect(screen.queryByText("Manage lecture resources and their processing status.")).not.toBeInTheDocument();
  });
  it("supports backend material file extensions and rejects others", () => {
    for (const ext of ["pdf", "doc", "docx", "txt", "mp3", "png"]) expect(validateMaterialFile(new File(["data"], `lecture.${ext}`))).toBe("");
    expect(validateMaterialFile(new File(["data"], "program.exe"))).toContain("Choose a PDF");
  });
  it("selects a file locally, validates metadata and protects unsaved navigation", async () => {
    const user = userEvent.setup(); const result = view(<UploadMaterialRoute />);
    await user.upload(screen.getByLabelText("Material file"), new File(["sample"], "lecture.pdf", { type: "application/pdf" }));
    expect(screen.getByText("Selected locally · Not uploaded")).toBeInTheDocument(); expect(screen.getByLabelText("Material title (required)")).toHaveValue("lecture");
    await user.click(screen.getByRole("button", { name: "Upload material" }));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: "Material information is incomplete",
      description: expect.stringContaining("Select a file, enter a title"),
      variant: "error",
    }));
    await user.click(screen.getByRole("link", { name: "Back to list" })); expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" })); await expectNoAxeViolations(result.container);
  });
  it("keeps the selected file inside the upload area and supports replacing and removing it", async () => {
    const user = userEvent.setup();
    view(<UploadMaterialRoute />, "/lecturer/materials/new");
    const area = screen.getByRole("region", { name: "Material upload" });
    await user.upload(within(area).getByLabelText("Material file"), new File(["sample"], "first.pdf", { type: "application/pdf" }));
    expect(within(area).getByText("first.pdf")).toBeInTheDocument();
    expect(within(area).getByRole("button", { name: "Replace file" })).toBeInTheDocument();
    await user.upload(within(area).getByLabelText("Material file"), new File(["replacement"], "second.pdf", { type: "application/pdf" }));
    expect(within(area).queryByText("first.pdf")).not.toBeInTheDocument();
    expect(within(area).getByText("second.pdf")).toBeInTheDocument();
    await user.click(within(area).getByRole("button", { name: "Remove selected file" }));
    expect(within(area).queryByRole("region", { name: "Selected file" })).not.toBeInTheDocument();
    expect(within(area).getByRole("button", { name: "Choose a file from your computer" })).toBeInTheDocument();
  });
  it("opens Audio Studio after upload without warning about unsaved changes", async () => {
    const NativeRequest = globalThis.Request;
    vi.stubGlobal("Request", class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, init ? { ...init, signal: undefined } : undefined);
      }
    });
    vi.mocked(createLearningMaterial).mockResolvedValueOnce({ materialId: "material-1" } as Awaited<ReturnType<typeof createLearningMaterial>>);
    const user = userEvent.setup();
    const { router } = view(<UploadMaterialRoute />, "/lecturer/materials/new");
    await user.upload(screen.getByLabelText("Material file"), new File(["sample"], "lecture.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("combobox", { name: "Course (required)" }));
    await user.click(screen.getByRole("option", { name: /SWE201/ }));
    await user.click(screen.getByRole("combobox", { name: "Topic (required)" }));
    await user.click(screen.getByRole("option", { name: "Architecture" }));
    await user.click(screen.getByRole("button", { name: "Upload material" }));
    expect(await screen.findByText("Audio studio destination")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/lecturer/materials/material-1/audio");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.queryByText("Leave without saving?")).not.toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Material uploaded successfully", variant: "success" }));
    vi.unstubAllGlobals();
  });
  it("renders weekly schedule and links to the correct attendance room", async () => {
    const result = view(<ExamScheduleRoute />); expect(await screen.findByText("SWE201 – Software Engineering")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Take attendance" })).toHaveAttribute("href", "/lecturer/exams/11111111-1111-4111-8111-111111111111/attendance"); await expectNoAxeViolations(result.container);
  });
  it("opens the shared mobile navigation and closes it with the keyboard", async () => {
    const user = userEvent.setup(); const result = view(<LecturerLayout />);
    await user.click(screen.getByRole("button", { name: "Open navigation" })); expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Learning Materials" }).at(-1)).toHaveAttribute("href", "/lecturer/materials");
    await user.keyboard("{Escape}"); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(result.container.querySelector('img[alt="FPT University"]')).not.toBeInTheDocument();
  });
});
