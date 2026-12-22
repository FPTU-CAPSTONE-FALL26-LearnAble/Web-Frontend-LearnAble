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
  it("preserves the entire unsent contact draft and consent across language switches", async () => {
    const user = userEvent.setup(); view();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Tiếng Việt" }));
    expect(screen.getByLabelText("Trường / cơ sở đào tạo")).toHaveValue("Example University");
    expect(screen.getByLabelText("Người liên hệ")).toHaveValue("Alex Nguyen");
    expect(screen.getByLabelText("Email công việc")).toHaveValue("alex@example.edu");
    expect(screen.getByLabelText("Số điện thoại")).toHaveValue("0912345678");
    expect(screen.getByLabelText("Bạn muốn tìm hiểu điều gì?")).toHaveValue("Pilot accessible programming assessments.");
    expect(screen.getByRole("checkbox", { name: /Tôi đồng ý được liên hệ/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByLabelText("What would you like to explore?")).toHaveValue("Pilot accessible programming assessments.");
    expect(screen.getByRole("checkbox", { name: /I agree to be contacted/ })).toBeChecked();
    expect(submitContactRequest).not.toHaveBeenCalled();
  });
  it("keeps an in-flight contact request locked and the same receipt across language switches", async () => {
    const user = userEvent.setup(); view();
    let complete!: (value: Awaited<ReturnType<typeof submitContactRequest>>) => void;
    vi.mocked(submitContactRequest).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Send demo request" }));
    expect(submitContactRequest).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Tiếng Việt" }));
    expect(screen.getByRole("form", { name: "Yêu cầu demo hoặc trao đổi triển khai" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Đang gửi yêu cầu…" })).toBeDisabled();
    expect(screen.getByLabelText("Email công việc")).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Đang gửi yêu cầu…" }));
    expect(submitContactRequest).toHaveBeenCalledTimes(1);
    await act(async () => complete({ requestId: "locale-receipt", status: "New", createdAt: new Date().toISOString() }));
    expect(await screen.findByRole("status")).toHaveTextContent("Mã yêu cầu: locale-receipt");
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("status")).toHaveTextContent("Request reference: locale-receipt");
    expect(submitContactRequest).toHaveBeenCalledTimes(1);
  });
  it("translates a late contact error using the current language and retains the draft", async () => {
    const user = userEvent.setup(); view();
    let rejectRequest!: (reason: unknown) => void;
    vi.mocked(submitContactRequest).mockImplementationOnce(() => new Promise((_, reject) => { rejectRequest = reject; }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Send demo request" }));
    await user.click(screen.getByRole("button", { name: "Tiếng Việt" }));
    await act(async () => rejectRequest(new ApiFailure({ kind: "server", status: 429 })));
    expect(await screen.findByRole("alert")).toHaveTextContent("Có quá nhiều yêu cầu.");
    expect(screen.getByLabelText("Email công việc")).toHaveValue("alex@example.edu");
    expect(screen.getByRole("button", { name: "Gửi yêu cầu demo" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Too many requests.");
    expect(screen.getByLabelText("Work email")).toHaveValue("alex@example.edu");
    expect(submitContactRequest).toHaveBeenCalledTimes(1);
  });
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
