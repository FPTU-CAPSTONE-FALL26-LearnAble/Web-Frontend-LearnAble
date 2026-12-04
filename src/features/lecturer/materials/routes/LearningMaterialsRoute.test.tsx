import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getMaterials } from "@/api/lecturer";
import { useAuthStore } from "@/features/auth/store/authStore";
import { LearningMaterialsRoute } from "./LearningMaterialsRoute";

vi.mock("@/api/lecturer", async (original) => ({ ...await original<typeof import("@/api/lecturer")>(), getMaterials: vi.fn() }));
vi.mock("@/features/lecturer/shared/api/useLecturerData", () => ({ useAcademicOptions: () => ({ subjects: { data: { items: [] } }, topics: { data: { items: [] } } }) }));
vi.mock("@/shared/a11y/useRouteAnnouncer", () => ({ useRouteAnnouncer: vi.fn() }));

const material = (id: string, status: string, topicId: string | null = "t1") => ({ materialId: id, title: `Notes ${id}`, status, topicId, materialType: "PDF", fileName: "notes.pdf", fileSizeBytes: 1024, ocrStatus: "Done", uploadedAt: "2026-12-04" });
const page = (items: unknown[], pageNumber = 1, totalPages = 1, totalCount = items.length) => ({ items, pageNumber, totalPages, totalCount, pageSize: 100, hasNextPage: pageNumber < totalPages, hasPreviousPage: pageNumber > 1 });
function view() {
  useAuthStore.setState({ user: { id: "lecturer-counts", fullName: "Lecturer", email: "test@example.com", role: "Lecturer" } });
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><LearningMaterialsRoute /></MemoryRouter></QueryClientProvider>);
}
const tile = (name: string) => screen.getByRole("heading", { name }).closest("article")!;
beforeEach(() => vi.mocked(getMaterials).mockReset());

it("counts the entire user library across pages instead of only the visible page", async () => {
  vi.mocked(getMaterials).mockImplementation(async (filters = {}) => {
    const rows = filters.PageSize === 100
      ? filters.PageNumber === 2 ? [material("3", "Draft", null)] : [material("1", "Published"), material("2", "Archived")]
      : [material("1", "Published")];
    return page(rows, Number(filters.PageNumber), filters.PageSize === 100 ? 2 : 1, 3) as Awaited<ReturnType<typeof getMaterials>>;
  });
  view();
  await waitFor(() => expect(within(tile("Total materials")).getByText("3")).toBeInTheDocument());
  for (const name of ["Published", "Archived", "Needs metadata"]) expect(within(tile(name)).getByText("1")).toBeInTheDocument();
  expect(getMaterials).toHaveBeenCalledWith({ UploadedBy: "lecturer-counts", PageNumber: 2, PageSize: 100 });
});

it("shows zeroes when no materials exist", async () => {
  vi.mocked(getMaterials).mockResolvedValue(page([]) as Awaited<ReturnType<typeof getMaterials>>);
  view();
  await waitFor(() => expect(within(tile("Total materials")).getByText("0")).toBeInTheDocument());
  expect(within(screen.getByRole("region", { name: "Learning material summary" })).getAllByText("0")).toHaveLength(4);
});

it("keeps the list available and retries a failed summary without displaying false counts", async () => {
  vi.mocked(getMaterials).mockImplementation(async (filters = {}) => {
    if (filters.PageSize === 100) throw new Error("Summary offline");
    return page([material("1", "Published")]) as Awaited<ReturnType<typeof getMaterials>>;
  });
  view();
  expect(await screen.findByText("Notes 1")).toBeInTheDocument();
  const retry = await screen.findByRole("button", { name: "Retry material counts" });
  expect(within(tile("Published")).getByText("Could not load")).toBeInTheDocument();
  vi.mocked(getMaterials).mockResolvedValue(page([material("1", "Published")]) as Awaited<ReturnType<typeof getMaterials>>);
  await userEvent.click(retry);
  await waitFor(() => expect(within(tile("Published")).getByText("1")).toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "Retry material counts" })).not.toBeInTheDocument();
});
