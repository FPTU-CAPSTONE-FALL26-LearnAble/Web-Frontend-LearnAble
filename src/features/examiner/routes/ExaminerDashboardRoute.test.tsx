import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth/store/authStore";

const exams = vi.hoisted(() => ({
  getExamPaperBank: vi.fn(),
  getExamRooms: vi.fn(),
  getExamSchedules: vi.fn(),
  getSealedExamPapers: vi.fn(),
}));
vi.mock("@/api/exams", () => exams);
vi.mock("@/shared/a11y/useRouteAnnouncer", () => ({
  useRouteAnnouncer: vi.fn(),
}));

import { ExaminerDashboardRoute } from "./ExaminerDashboardRoute";

const page = <T,>(items: T[]) => ({
  items,
  pageNumber: 1,
  pageSize: 100,
  totalCount: items.length,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});
const iso = (value: string) => new Date(value).toISOString();
const shift = (
  examScheduleId: string,
  examName: string,
  start: string,
  end: string,
  status: string,
  roomName = "Lab Alpha 302",
) => ({
  examScheduleId,
  examShiftId: `shift-${examScheduleId}`,
  examName,
  roomName,
  examRoomId: roomName === "Lab Beta 204" ? "r2" : "r1",
  startsAt: iso(start),
  endsAt: iso(end),
  status,
});
const paper = (
  examPaperId: string,
  name: string,
  status: string,
  createdAt: string,
) => ({
  examPaperId,
  name,
  paperCode: `${examPaperId}-CODE`,
  status,
  createdAt,
  examSubject: { name: "Software Engineering" },
});
const sealedPackage = (versionId: string, name: string, status = "Available") => ({
  versionId,
  name,
  status,
  versionNumber: 1,
  questionCount: 12,
  publishedToPoolAt: "2026-11-08T08:00:00Z",
});
const room = (
  examRoomId: string,
  roomCode: string,
  name: string,
  capacity: number,
  isActive = true,
) => ({
  examRoomId,
  roomCode,
  name,
  building: "Alpha",
  floor: 3,
  capacity,
  isActive,
});

function renderDashboard() {
  useAuthStore.setState({
    user: {
      id: "e1",
      universityId: "uni-1",
      isSuperAdmin: false,
      fullName: "Mai Chi",
      email: "mai@fpt.edu.vn",
      role: "Examiner",
    },
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ExaminerDashboardRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const panel = (name: string) => screen.getByRole("region", { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-09T10:00"));
  Object.values(exams).forEach((mock) => mock.mockReset());
  exams.getExamSchedules.mockResolvedValue(
    page([
      shift(
        "morning",
        "SWE201 Final",
        "2026-11-09T09:30",
        "2026-11-09T11:00",
        "Open",
      ),
      shift(
        "afternoon",
        "PRF192 Practical",
        "2026-11-09T14:00",
        "2026-11-09T15:30",
        "Published",
        "Lab Beta 204",
      ),
      shift(
        "tomorrow",
        "MAD101 Final",
        "2026-11-10T09:00",
        "2026-11-10T10:30",
        "Draft",
      ),
      shift(
        "thursday",
        "DBI202 Final",
        "2026-11-12T07:10",
        "2026-11-12T08:40",
        "Published",
      ),
      shift(
        "old",
        "Last week",
        "2026-11-02T09:00",
        "2026-11-02T10:30",
        "Closed",
      ),
      shift(
        "cancelled",
        "Dropped exam",
        "2026-11-11T09:00",
        "2026-11-11T10:30",
        "Cancelled",
      ),
    ]),
  );
  exams.getExamRooms.mockResolvedValue(
    page([
      room("r1", "A302", "Lab Alpha 302", 35),
      room("r2", "B204", "Lab Beta 204", 30),
      room("r3", "C101", "Hall C", 99, false),
    ]),
  );
  exams.getExamPaperBank.mockResolvedValue([
    paper("p1", "SWE201 Final Paper", "Draft", "2026-11-08T08:00:00Z"),
    paper("p2", "PRF192 Practical Paper", "Published", "2026-11-05T08:00:00Z"),
    paper("p3", "MAD101 Final Paper", "Published", "2026-11-01T08:00:00Z"),
  ]);
  exams.getSealedExamPapers.mockResolvedValue([
    sealedPackage("v1", "SWE201 Final Package"),
    sealedPackage("v2", "PRF192 Used Package", "Consumed"),
  ]);
});
afterEach(() => vi.useRealTimers());

describe("ExaminerDashboardRoute", () => {
  it("shows the dashboard title and summarises today", async () => {
    renderDashboard();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Exam operations",
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        /Monday, 9 November 2026 · 2 exam shifts today · 1 open now · 1 still to start/,
      ),
    ).toBeInTheDocument();
  });

  it("opens with three headline numbers that link to where they are managed", async () => {
    renderDashboard();
    const overview = await screen.findByRole("region", { name: "Overview" });
    await waitFor(() =>
      expect(within(overview).getByRole("link", { name: /Received exam packages/ })).toHaveTextContent("3"),
    );
    expect(within(overview).queryByText(/published ·/)).not.toBeInTheDocument();
    expect(
      within(overview).getByRole("link", { name: /Exam shifts, next 30 days/ }),
    ).toHaveTextContent("4");
    expect(
      within(overview).queryByText(/registration/i),
    ).not.toBeInTheDocument();
    expect(
      within(overview).getByText("Active exam rooms").closest("li"),
    ).toHaveTextContent("2");
    expect(within(overview).queryByText("of 10")).not.toBeInTheDocument();
  });

  it("walks through the preparation stages with how far each has got", async () => {
    renderDashboard();
    const flow = await screen.findByRole("region", { name: "Exam readiness" });
    const steps = await within(flow).findAllByRole("listitem");
    expect(steps).toHaveLength(3);
    expect(
      within(steps[0]).getByRole("heading", { name: "Review received papers" }),
    ).toBeInTheDocument();
    expect(within(steps[0]).getByText("Available")).toBeInTheDocument();
    expect(
      within(steps[0]).getByText(
        "2 available to schedule · 1 paper still with lecturers",
      ),
    ).toBeInTheDocument();
    expect(
      within(steps[1]).getByText(
        "4 shifts in the next 30 days · 1 not published",
      ),
    ).toBeInTheDocument();
    expect(within(steps[2]).getByText("Live")).toBeInTheDocument();
    expect(
      within(steps[2]).getByRole("link", { name: "Live monitoring" }),
    ).toHaveAttribute("href", "/examiner/monitoring");
    expect(
      within(steps[2]).getByRole("link", { name: "Grade release" }),
    ).toHaveAttribute("href", "/examiner/results");
  });

  it("stays full of useful content when nothing is scheduled yet", async () => {
    exams.getExamSchedules.mockResolvedValue(page([]));
    renderDashboard();
    const overview = await screen.findByRole("region", { name: "Overview" });
    await waitFor(() =>
      expect(
        within(overview).getByRole("link", {
          name: /Exam shifts, next 30 days/,
        }),
      ).toHaveTextContent("0"),
    );
    const flow = panel("Exam readiness");
    expect(
      await within(flow).findByText(
        "No exam shifts planned in the next 30 days. Pick a published paper, rooms and candidates.",
      ),
    ).toBeInTheDocument();
    expect(within(flow).getAllByText("Not started")).toHaveLength(1);
    const shifts = panel("Exam shifts");
    expect(
      within(shifts).getByText("No shifts in the next 30 days"),
    ).toBeInTheDocument();
    expect(
      within(shifts).getByRole("link", { name: "Create schedule" }),
    ).toHaveAttribute("href", "/examiner/schedule/new/details");
    expect(
      await within(panel("Packages from lecturers")).findByText(
        "SWE201 Final Package",
      ),
    ).toBeInTheDocument();
    expect(
      await within(panel("Exam rooms")).findByText("A302 · Lab Alpha 302"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Lecturer registration" }),
    ).not.toBeInTheDocument();
  });

  it("lists today's shifts with where they run and how they stand", async () => {
    renderDashboard();
    const shifts = await screen.findByRole("region", { name: "Exam shifts" });
    expect(await within(shifts).findByText("SWE201 Final")).toBeInTheDocument();
    expect(within(shifts).getByText("09:30")).toBeInTheDocument();
    expect(within(shifts).getByText("to 11:00")).toBeInTheDocument();
    expect(
      within(shifts).getByText("In progress · ends 11:00"),
    ).toBeInTheDocument();
    expect(within(shifts).getByText("Starts in 4h")).toBeInTheDocument();
    expect(within(shifts).getByText("Lab Beta 204")).toBeInTheDocument();
    expect(
      within(shifts).getByRole("link", { name: "Details: SWE201 Final" }),
    ).toHaveAttribute("href", "/examiner/schedule/shared/shift-morning?room=morning");
  });

  it("groups the days ahead and leaves out cancelled and past shifts", async () => {
    renderDashboard();
    const shifts = await screen.findByRole("region", { name: "Exam shifts" });
    expect(
      await within(shifts).findByRole("heading", {
        level: 4,
        name: "Tomorrow",
      }),
    ).toBeInTheDocument();
    expect(
      within(shifts).getByRole("heading", { level: 4, name: "Thu 12 Nov" }),
    ).toBeInTheDocument();
    expect(within(shifts).getByText("MAD101 Final")).toBeInTheDocument();
    expect(within(shifts).getByText("DBI202 Final")).toBeInTheDocument();
    expect(within(shifts).queryByText("Dropped exam")).not.toBeInTheDocument();
    expect(within(shifts).queryByText("Last week")).not.toBeInTheDocument();
  });

  it("asks only for the shifts of the next 30 days, in pages the Backend accepts", async () => {
    renderDashboard();
    await screen.findByText("SWE201 Final");
    const filters = exams.getExamSchedules.mock.calls[0][0];
    expect(filters).toMatchObject({
      Page: 1,
      PageSize: 100,
      From: iso("2026-11-09T00:00"),
    });
    expect(
      new Date(filters.To).getTime() - new Date(filters.From).getTime(),
    ).toBe(31 * 86_400_000);
  });

  it("says when there is nothing today and points to the next shift", async () => {
    exams.getExamSchedules.mockResolvedValue(
      page([
        shift(
          "tomorrow",
          "MAD101 Final",
          "2026-11-10T09:00",
          "2026-11-10T10:30",
          "Published",
        ),
      ]),
    );
    renderDashboard();
    expect(
      await screen.findByText(
        /No exam shifts today\. Next: Tomorrow, 09:00 · MAD101 Final\./,
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Monday, 9 November 2026 · No exam shifts today/),
    ).toBeInTheDocument();
  });

  it("shows what needs attention and where to fix it", async () => {
    renderDashboard();
    const attention = await screen.findByRole("region", {
      name: "Needs attention",
    });
    await waitFor(() =>
      expect(
        within(attention).getByRole("link", {
          name: /Schedules not published/,
        }),
      ).toHaveAttribute("href", "/examiner/schedule"),
    );
    expect(
      within(attention).queryByRole("link", { name: /Exam papers in draft/ }),
    ).not.toBeInTheDocument();
    expect(
      within(attention).queryByText(/registration/i),
    ).not.toBeInTheDocument();
  });

  it("offers a quick jump to what needs attention", async () => {
    renderDashboard();
    expect(
      await screen.findByRole("link", { name: "1 item needs attention" }),
    ).toHaveAttribute("href", "#needs-attention");
    expect(
      screen.getByRole("region", { name: "Needs attention" }),
    ).toHaveAttribute("id", "needs-attention");
  });

  it("reassures when nothing needs attention", async () => {
    exams.getExamSchedules.mockResolvedValue(page([]));
    exams.getExamPaperBank.mockResolvedValue([
      paper("p1", "Only paper", "Published", "2026-11-05T08:00:00Z"),
    ]);
    renderDashboard();
    expect(
      await screen.findByText("Nothing needs your attention right now."),
    ).toBeInTheDocument();
  });

  it("shows only unused handed-over packages", async () => {
    renderDashboard();
    const papers = await screen.findByRole("region", {
      name: "Packages from lecturers",
    });
    expect(await within(papers).findByText("SWE201 Final Package")).toBeInTheDocument();
    expect(within(papers).queryByText("PRF192 Used Package")).not.toBeInTheDocument();
    expect(within(papers).getByText("Only unused packages available for a new shift are shown.")).toBeInTheDocument();
  });

  it("shows the rooms with their seats and state", async () => {
    renderDashboard();
    const rooms = screen.getByRole("region", { name: "Exam rooms" });
    expect(
      await within(rooms).findByText("A302 · Lab Alpha 302"),
    ).toBeInTheDocument();
    expect(within(rooms).getByText("Alpha · 35 seats")).toBeInTheDocument();
    expect(within(rooms).getByText("In use now", { selector: "span" })).toBeInTheDocument();
    expect(within(rooms).getByText("Ready to schedule", { selector: "span" })).toBeInTheDocument();
    expect(within(rooms).getByText("Inactive", { selector: "span" })).toBeInTheDocument();
  });

  it("filters and paginates a large room list", async () => {
    exams.getExamRooms.mockResolvedValue(page(
      Array.from({ length: 12 }, (_, index) => room(`room-${index}`, `R${index + 1}`, `Room ${index + 1}`, 30)),
    ));
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderDashboard();
    const rooms = panel("Exam rooms");
    expect(await within(rooms).findByText("R1 · Room 1")).toBeInTheDocument();
    expect(within(rooms).queryByText("R6 · Room 6")).not.toBeInTheDocument();
    await user.click(within(rooms).getByRole("button", { name: "Next" }));
    expect(within(rooms).getByText("R6 · Room 6")).toBeInTheDocument();
    await user.type(within(rooms).getByRole("searchbox", { name: "Search rooms" }), "R12");
    expect(within(rooms).getByText("R12 · Room 12")).toBeInTheDocument();
    expect(within(rooms).queryByText("R6 · Room 6")).not.toBeInTheDocument();
  });

  it("keeps the rest of the page working when schedules fail, and can retry", async () => {
    exams.getExamSchedules
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(
        page([
          shift(
            "morning",
            "SWE201 Final",
            "2026-11-09T09:30",
            "2026-11-09T11:00",
            "Open",
          ),
        ]),
      );
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderDashboard();
    const shifts = await screen.findByRole("region", { name: "Exam shifts" });
    expect(
      await within(shifts).findByText(
        "Exam schedules are temporarily unavailable.",
      ),
    ).toBeInTheDocument();
    expect(await within(panel("Packages from lecturers")).findByText("SWE201 Final Package")).toBeInTheDocument();
    expect(
      await within(panel("Exam readiness")).findByText(
        "Exam schedules could not be loaded.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/exam shifts? today/)).not.toBeInTheDocument();
    await user.click(within(shifts).getByRole("button", { name: "Try again" }));
    expect(await within(shifts).findByText("SWE201 Final")).toBeInTheDocument();
  });

  it("keeps schedules visible when the package list fails", async () => {
    exams.getSealedExamPapers.mockRejectedValue(new Error("down"));
    renderDashboard();
    expect(await screen.findByText("SWE201 Final")).toBeInTheDocument();
    expect(
      await within(panel("Packages from lecturers")).findByText(
        "Packages from lecturers are temporarily unavailable.",
      ),
    ).toBeInTheDocument();
    expect(within(panel("Needs attention")).queryByText("Some items could not be checked.")).not.toBeInTheDocument();
  });

  it("announces loading while data is on its way", () => {
    exams.getExamSchedules.mockReturnValue(new Promise(() => undefined));
    renderDashboard();
    expect(within(panel("Exam shifts")).getByRole("status")).toHaveTextContent(
      "Loading…",
    );
    expect(within(panel("Overview")).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("lets examiners create schedules without offering paper authoring", async () => {
    renderDashboard();
    expect(
      await screen.findByRole("link", { name: "Create schedule" }),
    ).toHaveAttribute("href", "/examiner/schedule/new/details");
    expect(
      screen.queryByRole("link", { name: "Create exam paper" }),
    ).not.toBeInTheDocument();
  });
});

it("keeps a published shift waiting for opening when its start time arrives", async () => {
  exams.getExamSchedules.mockResolvedValue(page([
    shift("waiting", "Waiting exam", "2026-11-09T09:30", "2026-11-09T11:00", "Published"),
  ]));
  renderDashboard();
  const shifts = await screen.findByRole("region", { name: "Exam shifts" });
  expect(await within(shifts).findByText("Waiting for examiner to open")).toBeInTheDocument();
  expect(within(shifts).getByText("Published")).toBeInTheDocument();
  expect(within(shifts).queryByText(/In progress/)).not.toBeInTheDocument();
});

it("distinguishes elapsed exam time from the room's actual status", async () => {
  exams.getExamSchedules.mockResolvedValue(page([
    shift("elapsed", "Elapsed exam", "2026-11-09T07:00", "2026-11-09T08:00", "Open"),
    shift("closed", "Closed exam", "2026-11-09T07:00", "2026-11-09T08:00", "Closed"),
  ]));
  renderDashboard();
  const shifts = await screen.findByRole("region", { name: "Exam shifts" });
  expect(await within(shifts).findByText("Scheduled time ended · Room still open")).toBeInTheDocument();
  expect(within(shifts).getByText("Room closed")).toBeInTheDocument();
  expect(within(shifts).getByText("Open")).toBeInTheDocument();
  expect(within(shifts).getByText("Closed")).toBeInTheDocument();
  expect(within(shifts).queryByText("Ended", { exact: true })).not.toBeInTheDocument();
});
