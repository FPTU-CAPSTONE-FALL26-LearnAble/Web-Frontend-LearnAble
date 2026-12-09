import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { User } from "@/api/auth";
import { StaffSidebar } from "./StaffSidebar";

const user = { id: "s1", fullName: "Staff One", email: "s@x.vn", role: "Staff" } as User;
/** In setup order: what a record refers to comes before it. */
const destinations = [
  "Dashboard",
  "Setup Guide",
  "Departments", "Majors",
  "Subjects", "Topics", "Curriculums", "Semesters", "Exam Types", "Default Exam Policy",
  "Exam Rooms & Seats",
  "Import Accounts", "User Accounts", "Student Records", "Lecturer Records", "Examiner Records",
];

function renderSidebar(path: string, extra: Partial<Parameters<typeof StaffSidebar>[0]> = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StaffSidebar activePath={path} user={user} onSignOut={vi.fn()} {...extra} />
    </MemoryRouter>,
  );
}

describe("StaffSidebar collapsed", () => {
  it("keeps every destination one click away as an icon with a name", () => {
    renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    const nav = screen.getByRole("navigation", { name: "Staff navigation" });
    for (const label of destinations) {
      expect(within(nav).getByRole("link", { name: label })).toHaveTextContent("");
    }
  });

  it("lists the destinations in the order a university is set up", () => {
    renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    const nav = screen.getByRole("navigation", { name: "Staff navigation" });
    expect(within(nav).getAllByRole("link").map((link) => link.getAttribute("aria-label") ?? link.textContent)).toEqual(destinations);
  });

  it("shows the full page name when an icon is hovered", async () => {
    const person = userEvent.setup();
    renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    await person.hover(screen.getByRole("link", { name: "Exam Rooms & Seats" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Exam Rooms & Seats");
  });

  it("marks the current page", () => {
    renderSidebar("/staff/curriculums", { collapsed: true, onToggleCollapsed: vi.fn() });
    expect(screen.getByRole("link", { name: "Curriculums" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Subjects" })).not.toHaveAttribute("aria-current");
  });

  it("opens topic management from the academic structure group", async () => {
    const person = userEvent.setup();
    renderSidebar("/staff/topics");
    const academic = screen.getByRole("button", { name: /Academic Structure/ });
    expect(academic).toHaveAttribute("aria-expanded", "true");
    const topics = screen.getByRole("link", { name: "Topics" });
    expect(topics).toHaveAttribute("href", "/staff/topics");
    expect(topics).toHaveAttribute("aria-current", "page");
    await person.click(topics);
  });

  it("reaches semesters and exam types from the academic structure group", () => {
    renderSidebar("/staff/exam-types");
    expect(screen.getByRole("link", { name: "Semesters" })).toHaveAttribute("href", "/staff/semesters");
    const examTypes = screen.getByRole("link", { name: "Exam Types" });
    expect(examTypes).toHaveAttribute("href", "/staff/exam-types");
    expect(examTypes).toHaveAttribute("aria-current", "page");
  });

  it("opens again from the toggle and can be folded from the full sidebar", async () => {
    const person = userEvent.setup();
    const onToggle = vi.fn();
    const { unmount } = renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: onToggle });
    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    await person.click(expand);
    expect(onToggle).toHaveBeenCalledTimes(1);
    unmount();
    renderSidebar("/staff/dashboard", { onToggleCollapsed: onToggle });
    const collapse = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    await person.click(collapse);
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("stays fully open where it cannot be folded, such as the phone menu", () => {
    renderSidebar("/staff/dashboard", { collapsed: true });
    expect(screen.queryByRole("button", { name: /sidebar$/ })).not.toBeInTheDocument();
    expect(screen.getByText("Organisation")).toBeInTheDocument();
  });

  it("keeps sign out in the rail", async () => {
    const person = userEvent.setup();
    const onSignOut = vi.fn();
    renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: vi.fn(), onSignOut });
    await person.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("links to change password from the full sidebar and from the rail", () => {
    const full = renderSidebar("/staff/dashboard");
    expect(screen.getByRole("link", { name: "Change password" })).toHaveAttribute("href", "/staff/account/password");
    full.unmount();
    renderSidebar("/staff/dashboard", { collapsed: true, onToggleCollapsed: vi.fn() });
    expect(screen.getByRole("link", { name: "Change password" })).toHaveAttribute("href", "/staff/account/password");
  });
});
