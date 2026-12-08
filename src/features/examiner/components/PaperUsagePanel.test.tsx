import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ getPaperUsageSource: vi.fn() }));
vi.mock("../workflow/paperUsage", async original => ({ ...await original<typeof import("../workflow/paperUsage")>(), ...api }));
import { PaperUsagePanel } from "./PaperUsagePanel";
function view() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PaperUsagePanel paperId="paper" versionId="version" /></QueryClientProvider>); }
describe("paper usage panel", () => {
  it("checks on demand and shows the linked exam name and rooms", async () => {
    api.getPaperUsageSource.mockResolvedValue({ schedules: [{ examShiftId: "shift", examScheduleId: "schedule", examName: "CSD201 Final Fall 2026", roomName: "Room 201", status: "Published", startsAt: "2026-12-10T01:00:00Z" }], selections: { shift: { versionId: "version", releasedAt: null, consumedAt: null } } });
    const before = api.getPaperUsageSource.mock.calls.length;
    view();
    expect(api.getPaperUsageSource).toHaveBeenCalledTimes(before);
    fireEvent.click(screen.getByRole("button", { name: "Exam usage" }));
    expect(await screen.findByText("CSD201 Final Fall 2026")).toBeInTheDocument();
    expect(screen.getByText("Room 201")).toBeInTheDocument();
    expect(screen.getByText("Assigned to this shift")).toBeInTheDocument();
    expect(screen.queryByText("Package consumed by this shift")).not.toBeInTheDocument();
  });
  it("shows a verification error rather than a false unused status", async () => {
    api.getPaperUsageSource.mockRejectedValue(new Error("Forbidden"));
    view(); fireEvent.click(screen.getByRole("button", { name: "Exam usage" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be verified");
    expect(screen.getByRole("button", { name: "Retry exam usage" })).toBeInTheDocument();
    expect(screen.queryByText(/No linked exam shift found/)).not.toBeInTheDocument();
  });
});
