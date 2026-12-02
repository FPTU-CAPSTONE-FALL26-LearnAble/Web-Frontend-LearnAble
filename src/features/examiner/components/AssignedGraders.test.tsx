import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AssignedGraders } from "./AssignedGraders";

vi.mock("@/api/grading", () => ({ getScheduleGradingAssignments: vi.fn(async () => ({ items: [
  { attemptId: "a1", lecturerId: "l1", assignedAt: "2026-11-20T01:00:00Z", markingCompletedAt: "2026-11-21T01:00:00Z", assignmentNote: "Check reasoning" },
  { attemptId: "a2", lecturerId: "l1", assignedAt: "2026-11-20T01:00:00Z", markingCompletedAt: null },
  { attemptId: "a3", lecturerId: "l2", markingCompletedAt: "2026-11-21T01:00:00Z" },
  { attemptId: "a4", lecturerId: null },
] })) }));

describe("Assigned graders summary", () => {
  it("shows lecturer identity and confirmation status without the repeated counts", async () => {
    render(<QueryClientProvider client={new QueryClient()}><AssignedGraders scheduleId="s1" candidates={[{ lecturerId: "l1", userCode: "LEC0002", fullName: "Lecturer Two", departmentId: null }]} /></QueryClientProvider>);
    expect(await screen.findByText("Lecturer Two")).toBeInTheDocument();
    expect(screen.getByText("LEC0002")).toBeInTheDocument();
    expect(screen.queryByText("2 assigned · 1 confirmed · 1 awaiting confirmation")).not.toBeInTheDocument();
    expect(screen.getByText("Awaiting confirmation")).toBeInTheDocument();
    expect(screen.getByText("Marking confirmed")).toBeInTheDocument();
    expect(screen.getByText("LT")).toBeInTheDocument();
    expect(screen.getByText("Lecturer code unavailable")).toBeInTheDocument();
    expect(screen.getByText("Check reasoning")).toBeInTheDocument();
    expect(screen.getByText("1 attempt(s) still have no assigned Lecturer.")).toBeInTheDocument();
  });
  it("loads the assigned lecturer photo and falls back to initials if it fails", async () => {
    const { container } = render(<QueryClientProvider client={new QueryClient()}><AssignedGraders scheduleId="s1" candidates={[{ lecturerId: "l1", userCode: "LEC0002", fullName: "Lecturer Two", departmentId: null, avatarUrl: "https://example.com/lecturer.jpg" }]} /></QueryClientProvider>);
    await screen.findByText("Lecturer Two");
    const photo = container.querySelector("img");
    expect(photo).toHaveAttribute("src", "https://example.com/lecturer.jpg");
    expect(photo).toHaveAttribute("alt", "");
    fireEvent.error(photo!);
    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(screen.getByText("LT")).toBeInTheDocument();
    expect(screen.getByText("Awaiting confirmation")).toBeInTheDocument();
  });
});
