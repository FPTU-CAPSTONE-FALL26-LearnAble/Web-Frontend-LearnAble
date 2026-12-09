import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiFailure } from "@/api/client";
import { parseRequestMessage, submitContactRequest } from "@/api/universityContact";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { UniversityRequestSection } from "./UniversityRequestSection";

vi.mock("@/api/universityContact", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/universityContact")>();
  return { ...actual, submitContactRequest: vi.fn() };
});

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => vi.mocked(submitContactRequest).mockClear());

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  const type = (label: RegExp, value: string) => user.type(screen.getByLabelText(label), value);
  await type(/^University name/, "Trường Đại học Thử nghiệm");
  await type(/^University code or short name/, "TDHTN");
  await type(/^Full name/, "Trần Văn Minh");
  await type(/^Email/, "minh@tdhtn.edu.vn");
  await type(/^Phone number/, "0987 654 321");
  await user.click(screen.getByRole("checkbox", { name: /I agree that LearnAble may use these details/ }));
}

describe("Register your university (FR-62)", { timeout: 30000 }, () => {
  it("shows each problem next to its field, moves focus to the first, and sends nothing", async () => {
    const user = userEvent.setup();
    const result = render(<UniversityRequestSection />);
    await user.click(screen.getByRole("button", { name: "Send registration request" }));

    const name = screen.getByLabelText(/^University name/);
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription("Enter your university's name.");
    expect(screen.getByText("Enter a 10-digit Vietnamese phone number that starts with 0.")).toBeInTheDocument();
    expect(screen.getByText("Tick the box to agree before sending the request.")).toBeInTheDocument();
    expect(submitContactRequest).not.toHaveBeenCalled();
    await expectNoAxeViolations(result.container);
  });

  it("asks only for the details needed to set the university up", () => {
    render(<UniversityRequestSection />);
    expect(screen.getAllByRole("textbox").map((box) => box.getAttribute("id"))).toEqual([
      "register-universityName",
      "register-universityCode",
      "register-contactName",
      "register-contactEmail",
      "register-contactPhone",
    ]);
    for (const gone of [/^Address/, /^Website/, /^Position or department/, /^Expected number/, /^Subjects/, /^Anything else/]) {
      expect(screen.queryByLabelText(gone)).not.toBeInTheDocument();
    }
  });

  it("sends the request with the code and consent in the message and shows the confirmation", async () => {
    vi.mocked(submitContactRequest).mockResolvedValueOnce({
      requestId: "c72a28f5-0000-4000-8000-000000000000",
      status: "New",
      createdAt: "2026-12-02T10:00:00Z",
    });
    const user = userEvent.setup();
    render(<UniversityRequestSection />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Send registration request" }));

    const heading = await screen.findByRole("heading", { name: "Request sent" });
    expect(heading).toHaveFocus();
    expect(screen.getByText(/reply to minh@tdhtn.edu.vn/)).toBeInTheDocument();
    expect(screen.queryByText(/Request reference/)).not.toBeInTheDocument();
    expect(screen.queryByText("C72A28F5")).not.toBeInTheDocument();

    const body = vi.mocked(submitContactRequest).mock.calls[0][0];
    expect(body).toMatchObject({
      universityName: "Trường Đại học Thử nghiệm",
      contactName: "Trần Văn Minh",
      contactEmail: "minh@tdhtn.edu.vn",
      contactPhone: "0987654321",
    });
    expect(parseRequestMessage(body.message)).toEqual({
      universityCode: "TDHTN",
      address: "",
      website: "",
      contactPosition: "",
      expectedStudents: "",
      subjects: "",
      consent: true,
      notes: "",
    });

    await user.click(screen.getByRole("button", { name: "Send another request" }));
    expect(screen.getByLabelText(/^University name/)).toHaveValue("");
  });

  it("explains a rate limit in words and keeps what was typed", async () => {
    vi.mocked(submitContactRequest).mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 429 }, "Too many requests."));
    const user = userEvent.setup();
    render(<UniversityRequestSection />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Send registration request" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The request was not sent")).toBeInTheDocument();
    expect(within(alert).getByText(/Too many requests were sent from this connection/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^University code or short name/)).toHaveValue("TDHTN");
  });
});
