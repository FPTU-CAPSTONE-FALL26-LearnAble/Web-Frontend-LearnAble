import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getUnreadNotificationCount } from "@/api/notifications";
import { LecturerSidebar } from "./LecturerSidebar";

vi.mock("@/api/notifications", () => ({ getUnreadNotificationCount: vi.fn().mockResolvedValue({ unreadCount: 0 }) }));

const user = {
  id: "lecturer-1",
  fullName: "Lecturer One",
  email: "lecturer@fpt.edu.vn",
  role: "Lecturer",
};

function renderSidebar(activePath: string, extra: Partial<Parameters<typeof LecturerSidebar>[0]> = {}, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[activePath]}>
        <LecturerSidebar
          activePath={activePath}
          user={user}
          campus="Hoa Lac"
          semester="Fall 2026"
          onSignOut={() => {}}
          onUnavailable={() => {}}
          {...extra}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LecturerSidebar question audio activity", () => {
  it("tracks processing question audio and clears the activity when it becomes ready", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = ["question-audio-generation", "question", "q1"];
    client.setQueryData(key, { segments: [{ generationStatus: "Processing" }] });
    renderSidebar("/lecturer/questions/exam", {}, client);
    expect(await screen.findByLabelText("TTS device: Audio job in progress")).toBeInTheDocument();
    act(() => { client.setQueryData(key, { segments: [{ generationStatus: "Ready" }] }); });
    await waitFor(() => expect(screen.queryByLabelText("TTS device: Audio job in progress")).not.toBeInTheDocument());
  });
  it.each(["Pending", "Ready", "Failed"])("does not describe %s question audio as running", (generationStatus) => {
    const client = new QueryClient();
    client.setQueryData(["question-audio-generation", "question", "q1"], { segments: [{ generationStatus }] });
    renderSidebar("/lecturer/questions/exam", {}, client);
    expect(screen.queryByLabelText("TTS device: Audio job in progress")).not.toBeInTheDocument();
  });
  it("ignores a stale processing state", () => {
    const client = new QueryClient();
    client.setQueryData(["question-audio-generation", "question", "q1"], { segments: [{ generationStatus: "Processing" }] }, { updatedAt: Date.now() - 20_000 });
    renderSidebar("/lecturer/questions/exam", {}, client);
    expect(screen.queryByLabelText("TTS device: Audio job in progress")).not.toBeInTheDocument();
  });
});

describe("LecturerSidebar collapsed", () => {
  afterEach(() => vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 }));

  const destinations = ["Dashboard", "Exam Questions", "Practice Questions", "Learning Materials", "Exam Papers", "Sealed Packages", "Exam Schedule", "Exam Grading", "Notifications"];

  it("keeps every destination one click away as an icon with a name", () => {
    renderSidebar("/lecturer/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    const nav = screen.getByRole("navigation", { name: "Lecturer navigation" });
    for (const label of destinations) {
      expect(within(nav).getByRole("link", { name: label })).toHaveTextContent("");
    }
    expect(screen.getByRole("link", { name: "Open Lecturer One's profile" })).toBeInTheDocument();
  });

  it("marks the current page", () => {
    renderSidebar("/lecturer/questions/practice", { collapsed: true, onToggleCollapsed: vi.fn() });
    expect(screen.getByRole("link", { name: "Practice Questions" })).toHaveAttribute("aria-current", "page");
  });

  it("opens again from the toggle and can be folded from the full sidebar", async () => {
    const actor = userEvent.setup();
    const onToggle = vi.fn();
    const { unmount } = renderSidebar("/lecturer/dashboard", { collapsed: true, onToggleCollapsed: onToggle });
    await actor.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    unmount();
    renderSidebar("/lecturer/dashboard", { onToggleCollapsed: onToggle });
    await actor.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("offers no fold button where the sidebar cannot be folded", () => {
    renderSidebar("/lecturer/dashboard", { collapsed: true });
    expect(screen.queryByRole("button", { name: /sidebar$/ })).not.toBeInTheDocument();
    expect(screen.getByText("Learning Materials")).toBeInTheDocument();
  });

  it("shows unread notifications in both forms", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 5 });
    const { unmount } = renderSidebar("/lecturer/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    expect(await screen.findByRole("link", { name: "Notifications, 5 unread" })).toBeInTheDocument();
    unmount();
    renderSidebar("/lecturer/dashboard");
    expect(await screen.findByLabelText("5 unread notifications")).toBeInTheDocument();
  });
});

describe("LecturerSidebar question bank", () => {
  it.each(["/lecturer/questions", "/lecturer/questions/new", "/lecturer/questions/import", "/lecturer/questions/exam"])("marks the exam bank active at %s", (path) => {
    renderSidebar(path);
    expect(screen.getByRole("link", { name: "Exam Questions" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Exam Questions" })).toHaveAttribute("href", "/lecturer/questions/exam");
    expect(screen.getByRole("link", { name: "Practice Questions" })).not.toHaveAttribute("aria-current");
  });

  it.each(["/lecturer/questions/practice", "/lecturer/questions/new?purpose=practice", "/lecturer/questions/import?purpose=practice"])("marks only the practice bank active at %s", (path) => {
    renderSidebar(path);
    expect(screen.getByRole("link", { name: "Practice Questions" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Exam Questions" })).not.toHaveAttribute("aria-current");
  });

  it("groups both banks under Question Manager and can collapse them", async () => {
    renderSidebar("/lecturer/dashboard");
    const user = userEvent.setup();
    const group = screen.getByRole("button", { name: "Question Manager" });
    expect(group).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Exam Questions" })).not.toBeInTheDocument();
    await user.click(group);
    expect(group).toHaveAttribute("aria-expanded", "true");
    const children = document.getElementById(group.getAttribute("aria-controls")!)!;
    expect(within(children).getByRole("link", { name: "Exam Questions" })).toBeVisible();
    expect(within(children).getByRole("link", { name: "Practice Questions" })).toBeVisible();
    await user.click(group);
    expect(screen.queryByRole("link", { name: "Practice Questions" })).not.toBeInTheDocument();
  });

  it("opens Topics, where lecturers add and import topics, from Question Manager", () => {
    renderSidebar("/lecturer/topics");
    expect(screen.getByRole("button", { name: "Question Manager" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Topics" })).toHaveAttribute("aria-current", "page");
  });

  it.each(["/lecturer/questions/exam", "/lecturer/questions/practice"])("opens Question Manager automatically at %s", (path) => {
    renderSidebar(path);
    expect(screen.getByRole("button", { name: "Question Manager" })).toHaveAttribute("aria-expanded", "true");
  });

});

describe("LecturerSidebar exam operations", () => {
  it("keeps exam tools compact and opens the active group automatically", async () => {
    const actor = userEvent.setup();
    renderSidebar("/lecturer/dashboard");
    const group = screen.getByRole("button", { name: "Exam operations" });
    expect(group).toHaveAttribute("aria-expanded", "false");
    await actor.click(group);
    expect(screen.getByRole("link", { name: "Sealed Packages" })).toBeVisible();
  });

  it("shows the current exam destination without another click", () => {
    renderSidebar("/lecturer/sealed-papers");
    expect(screen.getByRole("button", { name: "Exam operations" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Sealed Packages" })).toHaveAttribute("aria-current", "page");
  });
});

it("separates Practice papers and activities from Exam operations in both sidebar modes", () => {
 const expanded = renderSidebar("/lecturer/practice-activities");
 const group = screen.getByRole("button", { name: "Practice" });
 expect(group).toHaveAttribute("aria-expanded", "true");
 const children = document.getElementById(group.getAttribute("aria-controls")!)!;
 expect(within(children).getByRole("link", { name: "Practice Papers" })).toHaveAttribute("href", "/lecturer/practice-papers");
 expect(within(children).getByRole("link", { name: "Activities" })).toHaveAttribute("href", "/lecturer/practice-activities");
 expect(screen.getByRole("button", { name: "Exam operations" })).toHaveAttribute("aria-expanded", "false");
 expanded.unmount();
 renderSidebar("/lecturer/practice-activities", { collapsed: true, onToggleCollapsed: vi.fn() });
 expect(screen.getByRole("link", { name: "Practice Papers" })).toBeInTheDocument();
 expect(screen.getByRole("link", { name: "Activities" })).toHaveAttribute("aria-current", "page");
});
