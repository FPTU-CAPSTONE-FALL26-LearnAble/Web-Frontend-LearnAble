import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { CurriculumLookupFailure } from "@/api/learningAssistant";
import { saveProgress } from "@/features/learn/learnProgress";
import { material } from "@/features/learn/testing/fakes";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { LearnRoute } from "./LearnRoute";

const api = vi.hoisted(() => ({
  getPublishedMaterials: vi.fn(),
  getMyCurriculumSubjectIds: vi.fn(),
}));
vi.mock("@/api/studentLearning", () => ({ getPublishedMaterials: api.getPublishedMaterials }));
vi.mock("@/api/learningAssistant", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/learningAssistant")>()),
  getMyCurriculumSubjectIds: api.getMyCurriculumSubjectIds,
}));
vi.mock("@/api/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/catalog")>()),
  getSubjects: vi.fn(async () => ({
    items: [
      { subjectId: "subject-1", subjectCode: "PRO192", subjectNameEn: "Object-Oriented Programming" },
      { subjectId: "subject-2", subjectCode: "MAD101", subjectNameEn: "Discrete Mathematics" },
      { subjectId: "subject-3", subjectCode: "ENG111", subjectNameEn: "Elementary English" },
    ],
  })),
  getTopics: vi.fn(async () => ({
    items: [
      { topicId: "topic-1", subjectId: "subject-1", topicName: "Classes and objects" },
      { topicId: "topic-2", subjectId: "subject-2", topicName: "Tập hợp" },
      { topicId: "topic-3", subjectId: "subject-3", topicName: "Greetings" },
    ],
  })),
}));

const materials = [
  material({ materialId: "sets", topicId: "topic-2", title: "Lý thuyết tập hợp", materialType: "DOCX", pageCount: null }),
  material(),
  // Neither is part of the student's curriculum.
  material({ materialId: "orphan", topicId: null, title: "Campus guide", pageCount: 1 }),
  material({ materialId: "english", topicId: "topic-3", title: "Saying hello", pageCount: 2 }),
];

function view() {
  const router = createMemoryRouter(
    [
      { path: "/learn", element: <main><LearnRoute /></main> },
      { path: "/learn/:materialId", element: <h1>Reader page</h1> },
    ],
    { initialEntries: ["/learn"] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("LearnRoute", () => {
  beforeEach(() => {
    localStorage.clear();
    api.getPublishedMaterials.mockReset().mockResolvedValue(materials);
    api.getMyCurriculumSubjectIds.mockReset().mockResolvedValue(["subject-1", "subject-2"]);
  });

  it("lists only the materials of the student's curriculum, by subject, each as one link that says it all", async () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Learn" })).toHaveFocus();
    expect(await screen.findByText("2 materials")).toHaveRole("status");
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "MAD101 — Discrete Mathematics",
      "PRO192 — Object-Oriented Programming",
    ]);
    expect(screen.queryByRole("link", { name: /Saying hello/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Campus guide/ })).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Introduction to objects/ });
    expect(link).toHaveAttribute("href", "/learn/material-1");
    // jsdom puts a space before each hidden full stop; a browser does not.
    expect(link).toHaveAccessibleName(
      /^Introduction to objects ?\. Topic: Classes and objects ?\. PDF · 3 pages ?\. Not started$/,
    );
    // A material that was never split into pages only names its kind.
    expect(screen.getByRole("link", { name: /Lý thuyết tập hợp/ })).toHaveAccessibleName(
      /^Lý thuyết tập hợp ?\. Topic: Tập hợp ?\. DOCX ?\. Not started$/,
    );
    expect(
      within(screen.getByRole("combobox", { name: "Subject" }))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["All subjects (2)", "MAD101 — Discrete Mathematics (1)", "PRO192 — Object-Oriented Programming (1)"]);
    await expectNoAxeViolations(document.body);
  });

  it("finds a material by words typed without accents, and by subject", async () => {
    view();
    const search = await screen.findByRole("searchbox", { name: "Search materials" });
    await userEvent.type(search, "tap hop");
    // The list waits for the typing to pause, so the count is spoken once, not once a key.
    expect(screen.getByRole("status")).toHaveTextContent("2 materials");
    expect(await screen.findByText("1 material")).toHaveRole("status");
    expect(search).toHaveFocus();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/learn/sets"]);

    await userEvent.clear(search);
    await userEvent.type(search, "zzz");
    expect(await screen.findByText("No materials found")).toHaveRole("status");
    expect(screen.getByText("No material matches. Try another word or another subject.")).toBeInTheDocument();

    await userEvent.clear(search);
    expect(await screen.findByText("2 materials")).toHaveRole("status");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Subject" }), "subject-1");
    expect(screen.getByRole("status")).toHaveTextContent("1 material");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
  });

  it("offers to continue where the student left off, and shows how far they got", async () => {
    saveProgress("material-1", { page: 2, title: "Introduction to objects", pages: 3, done: 1 });
    view();
    const resume = await screen.findByRole("link", { name: "Introduction to objects — page 2 of 3" });
    expect(resume).toHaveAttribute("href", "/learn/material-1");
    expect(screen.getByRole("link", { name: /You are on page 2 of 3/ })).toBeInTheDocument();
    await userEvent.click(resume);
    expect(await screen.findByRole("heading", { name: "Reader page" })).toBeInTheDocument();
  });

  it("explains a curriculum with no subjects, without loading any material", async () => {
    api.getMyCurriculumSubjectIds.mockResolvedValue([]);
    view();
    expect(
      await screen.findByText("There are no subjects in your curriculum yet, so there are no materials to show."),
    ).toBeInTheDocument();
    expect(screen.getByText("Ask your university's staff to add your subjects to your curriculum.")).toBeInTheDocument();
    expect(api.getPublishedMaterials).not.toHaveBeenCalled();
  });

  it("treats a student with no curriculum the same way", async () => {
    api.getMyCurriculumSubjectIds.mockResolvedValue(null);
    view();
    expect(await screen.findByText(/no subjects in your curriculum/)).toBeInTheDocument();
  });

  it("says which step failed when the curriculum cannot be read, and tries again on request", async () => {
    api.getMyCurriculumSubjectIds.mockRejectedValueOnce(new CurriculumLookupFailure("profile", new Error("x")));
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The materials could not be loaded.");
    expect(alert).toHaveTextContent("Your student profile could not be read.");
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("2 materials")).toHaveRole("status");
  });

  it("says so in words when nothing is published for the student's subjects", async () => {
    api.getPublishedMaterials.mockResolvedValueOnce([materials[3]]);
    view();
    expect(
      await screen.findByText("Your lecturers have not published materials for your subjects yet."),
    ).toBeInTheDocument();
  });

  it("explains a failure and tries again on request", async () => {
    api.getPublishedMaterials.mockRejectedValueOnce(new Error("offline"));
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The materials could not be loaded.");
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("2 materials")).toHaveRole("status");
  });
});
