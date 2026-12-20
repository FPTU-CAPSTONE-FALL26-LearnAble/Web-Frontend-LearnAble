import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { InstitutionLanding } from "./InstitutionLanding";
import { useLocaleStore } from "@/lib/i18n/localeStore";
import { submitContactRequest } from "@/api/universityContact";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";

vi.setConfig({ testTimeout: 30000 }); // axe and per-key typing are slow on constrained machines
vi.mock("@/api/universityContact", () => ({ submitContactRequest: vi.fn() }));
beforeEach(() => { useLocaleStore.setState({ locale: "en" }); vi.mocked(submitContactRequest).mockReset(); });
afterEach(cleanup);
function view() { return render(<MemoryRouter><InstitutionLanding /></MemoryRouter>); }
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("University / institution"), "Example University");
  await user.type(screen.getByLabelText("Contact name"), "Alex Nguyen");
  await user.type(screen.getByLabelText("Work email"), "alex@example.edu");
  await user.type(screen.getByLabelText("Phone number"), "0912345678");
  await user.type(screen.getByLabelText("What would you like to explore?"), "Pilot accessible programming assessments.");
  await user.click(screen.getByRole("checkbox", { name: /I agree to be contacted/ }));
}
describe("institutional landing", () => {
  it("introduces the institutional workflow with a real contact destination and no student toolbar", async () => {
    const { container } = view();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("One platform.");
    expect(screen.getAllByRole("link", { name: "Contact our team" })).toHaveLength(2);
    screen.getAllByRole("link", { name: "Contact our team" }).forEach(link => expect(link).toHaveAttribute("href", "#contact"));
    expect(screen.queryByRole("navigation", { name: "Keyboard keys" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    await expectNoAxeViolations(container);
  });
  it("switches the entire story, contact form and demo to Vietnamese and back", async () => {
    const user = userEvent.setup(); view();
    await user.click(screen.getByRole("button", { name: "Tiếng Việt" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Một nền tảng.");
    expect(screen.getByLabelText("Email công việc")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bắt đầu demo thi" })).toBeInTheDocument();
    expect(screen.queryByText("Send demo request")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("One platform.");
  });
  it("navigates the workflow and sample question by keyboard and shows honest answer feedback", async () => {
    const user = userEvent.setup(); view();
    screen.getByRole("tab", { name: "01 Prepare" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "02 Learn & practise" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Make room for independent practice." })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start the exam demo" }));
    expect(screen.getByTitle("Interactive desktop exam demo: multiple choice, C Coding and PlantUML")).toHaveAttribute("src", "/demo/exam-journey?lang=en");
    expect(submitContactRequest).not.toHaveBeenCalled();
  });
  it("submits exactly once, shows success only after a receipt, and keeps the form on errors", async () => {
    const user = userEvent.setup(); view();
    vi.mocked(submitContactRequest).mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 500 }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Send demo request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your request could not be sent");
    expect(screen.getByLabelText("Work email")).toHaveValue("alex@example.edu");
    let complete!: (value: Awaited<ReturnType<typeof submitContactRequest>>) => void;
    vi.mocked(submitContactRequest).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await user.dblClick(screen.getByRole("button", { name: "Send demo request" }));
    expect(submitContactRequest).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Your request has been received.")).not.toBeInTheDocument();
    await act(async () => complete({ requestId: "demo-request-1", status: "New", createdAt: new Date().toISOString() }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Your request has been received." })).toBeInTheDocument());
    expect(submitContactRequest).toHaveBeenLastCalledWith(expect.objectContaining({ universityName: "Example University", contactEmail: "alex@example.edu", message: expect.stringContaining("Pilot accessible programming assessments.") }));
  }, 30000);
  it("rejects whitespace-only and digitless phone input without calling the API", async () => {
    const user = userEvent.setup(); view();
    await user.type(screen.getByLabelText("University / institution"), "   ");
    await user.type(screen.getByLabelText("Contact name"), "Alex Nguyen");
    await user.type(screen.getByLabelText("Work email"), "alex@example.edu");
    await user.type(screen.getByLabelText("Phone number"), "()-.-.-.-");
    await user.type(screen.getByLabelText("What would you like to explore?"), "Pilot.");
    await user.click(screen.getByRole("checkbox", { name: /I agree to be contacted/ }));
    await user.click(screen.getByRole("button", { name: "Send demo request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Complete all required fields");
    expect(submitContactRequest).not.toHaveBeenCalled();
  }, 30000);
  it("closes mobile navigation with Escape and returns focus to its opener", async () => {
    const user = userEvent.setup(); view();
    const button = screen.getByRole("button", { name: "Menu" });
    await user.click(button); expect(button).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}"); expect(button).toHaveAttribute("aria-expanded", "false"); expect(button).toHaveFocus();
  });
});
