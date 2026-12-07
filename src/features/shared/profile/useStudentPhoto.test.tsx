import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getAccountPhoto } from "@/api/accountPhotos";
import { useStudentPhoto } from "./useStudentPhoto";

vi.mock("@/api/accountPhotos", () => ({ getAccountPhoto: vi.fn() }));
const getPhoto = vi.mocked(getAccountPhoto);
function Portrait({ id = "student-1", fallback }: { id?: string; fallback?: string }) {
  const url = useStudentPhoto(id, fallback);
  return <span data-testid="photo">{url ?? "No photo"}</span>;
}
function show(children: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
  return client;
}
beforeEach(() => vi.resetAllMocks());
it("loads the student photo endpoint and shares a request across seating and attendance", async () => {
  getPhoto.mockResolvedValue({ url: "https://photos.example/id.jpg", expiresAt: null });
  show(<><Portrait /><Portrait /></>);
  await waitFor(() => expect(screen.getAllByTestId("photo").every((node) => node.textContent === "https://photos.example/id.jpg")).toBe(true));
  expect(getPhoto).toHaveBeenCalledExactlyOnceWith({ userId: "student-1", role: "Student" });
});
it("prefers the current signed photo and updates all portraits when refreshed", async () => {
  getPhoto.mockResolvedValueOnce({ url: "https://photos.example/first" }).mockResolvedValue({ url: "https://photos.example/renewed" });
  const client = show(<Portrait fallback="/old-avatar.jpg" />);
  await screen.findByText("https://photos.example/first");
  await act(async () => { await client.invalidateQueries({ queryKey: ["exam-student-photo"] }); });
  expect(await screen.findByText("https://photos.example/renewed")).toBeInTheDocument();
});
it("keeps the roster photo as fallback when no ID photo is available", async () => {
  getPhoto.mockResolvedValue(null);
  show(<Portrait fallback="/roster-photo.jpg" />);
  await waitFor(() => expect(getPhoto).toHaveBeenCalledTimes(1));
  expect(screen.getByTestId("photo")).toHaveTextContent("/roster-photo.jpg");
});
it("does not call the endpoint without a student ID", () => {
  show(<Portrait id="" />);
  expect(getPhoto).not.toHaveBeenCalled();
  expect(screen.getByText("No photo")).toBeInTheDocument();
});
