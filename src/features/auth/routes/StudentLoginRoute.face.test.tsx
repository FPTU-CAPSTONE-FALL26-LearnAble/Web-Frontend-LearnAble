import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { FaceCaptureOptions, FaceCaptureResult } from "@/lib/vision/faceCapture";

const calls = vi.hoisted(() => ({
  announce: vi.fn(),
  matchFace: vi.fn(),
  confirmFace: vi.fn(),
  getCurrentUser: vi.fn(),
  login: vi.fn(),
  capture: vi.fn(),
  listCameras: vi.fn(),
  release: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/shared/a11y/announcer", async (original) => ({
  ...(await original<typeof import("@/shared/a11y/announcer")>()),
  announce: calls.announce,
}));
vi.mock("@/api/auth", async (original) => ({
  ...(await original<typeof import("@/api/auth")>()),
  matchFace: calls.matchFace,
  confirmFace: calls.confirmFace,
  getCurrentUser: calls.getCurrentUser,
  login: calls.login,
}));
// A real navigation needs an AbortSignal that Node 24 and jsdom do not agree on.
vi.mock("react-router", async (original) => ({
  ...(await original<typeof import("react-router")>()),
  useNavigate: () => calls.navigate,
}));
vi.mock("@/lib/vision/faceCapture", () => ({ captureFaceFrames: calls.capture, listFaceCameras: calls.listCameras }));

import { ApiFailure } from "@/api/client";
import { StudentLoginRoute } from "@/features/auth/routes/StudentLoginRoute";
import { useAuthStore } from "@/features/auth/store/authStore";
import { tokenStore } from "@/lib/auth/tokenStore";
import { setLocale } from "@/shared/strings/catalog";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";

const refusal = (status: number, code: string) =>
  new ApiFailure(status === 401 ? { kind: "unauthorized" } : { kind: "server", status }, undefined, [code]);
const noMatch = () => refusal(401, "FACE_NO_MATCH");
const busy = () => refusal(429, "FACE_RATE_LIMITED");
const found = { ticket: "T".repeat(64), displayName: "Nguyen Van A", universityName: "FPT University", userCode: "SE1234" };
const tokens = { accessToken: "a", refreshToken: "r", accessTokenExpiresAt: "2099-01-01T00:00:00Z" };
const QUESTION = "Are you Nguyen Van A, student code SE1234, from FPT University?";

const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await advance();
};
const said = () => calls.announce.mock.calls.map(([text]) => text as string);
const identifier = () => screen.getByLabelText("University email or student ID");
const faceButton = () => screen.queryByRole("button", { name: "Sign in with face" });

function renderPage(from?: string) {
  const router = createMemoryRouter(
    [{ path: "/student/login", element: <StudentLoginRoute /> }],
    { initialEntries: [{ pathname: "/student/login", state: from ? { from } : null }] },
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("VITE_FACE_SIGN_IN", "true");
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn() } });
  for (const mock of Object.values(calls)) mock.mockReset();
  calls.listCameras.mockResolvedValue([{ deviceId: "a", label: "Front" }]);
  calls.capture.mockImplementation(async ({ onStatus }: FaceCaptureOptions): Promise<FaceCaptureResult> => {
    onStatus?.("framing");
    return { kind: "captured", frames: [new Blob(["x"])], release: calls.release };
  });
  calls.matchFace.mockResolvedValue(found);
  calls.confirmFace.mockResolvedValue(tokens);
  calls.getCurrentUser.mockResolvedValue({ id: "1", fullName: "Nguyen Van A", email: "a@fpt.edu.vn", role: "Student" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, "mediaDevices");
  tokenStore.clear();
  useAuthStore.getState().logout();
  setLocale("en");
});

describe("where it is offered", () => {
  it("comes before the password form and leaves focus on the page heading", async () => {
    const { container } = renderPage();
    await advance(100);
    expect(faceButton()).toHaveAccessibleDescription(/pictures are not kept/);
    expect(faceButton()!.compareDocumentPosition(identifier()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(calls.capture).not.toHaveBeenCalled();
    vi.useRealTimers();
    await expectNoAxeViolations(container);
  });

  it("is absent unless the build turns it on and the browser has a camera API", () => {
    vi.stubEnv("VITE_FACE_SIGN_IN", "");
    renderPage().unmount();
    vi.stubEnv("VITE_FACE_SIGN_IN", "true");
    Reflect.deleteProperty(navigator, "mediaDevices");
    renderPage();
    expect(faceButton()).toBeNull();
    expect(identifier()).toBeInTheDocument();
  });

  it("speaks Vietnamese when the student chose it", async () => {
    setLocale("vi");
    renderPage();
    calls.matchFace.mockRejectedValue(noMatch());
    await press("Đăng nhập bằng khuôn mặt");
    expect(said()).toContain("Không nhận ra bạn. Hãy thử lại hoặc dùng mật khẩu.");
  });
});

describe("signing in", () => {
  it("asks for the name first, then signs in for this tab and opens the page asked for", async () => {
    renderPage("/results");
    await press("Sign in with face");
    expect(said()[0]).toBe("Opening the camera. If your browser asks to use it, choose Allow.");
    expect(screen.getByRole("heading", { name: QUESTION })).toHaveFocus();
    expect(calls.release).toHaveBeenCalledTimes(1);
    expect(tokenStore.get()).toBeNull();

    await press("Yes, sign me in");
    expect(calls.confirmFace).toHaveBeenCalledWith(found.ticket);
    expect(calls.navigate.mock.calls).toEqual([["/results", { replace: true }]]);
    expect(tokenStore.get()).toBe("a");
    expect(localStorage.getItem("learnable.auth.tokens")).toBeNull();
    expect(useAuthStore.getState().user?.email).toBe("a@fpt.edu.vn");
  });

  it("forgets the match on No and goes to the password form", async () => {
    renderPage();
    await press("Sign in with face");
    await press("No, that's not me");
    expect(identifier()).toHaveFocus();
    expect(calls.confirmFace).not.toHaveBeenCalled();
    expect(faceButton()).toBeInTheDocument();
  });

  it("turns away an account that is not a student and keeps nothing", async () => {
    calls.getCurrentUser.mockResolvedValue({ id: "2", fullName: "B", email: "b@fpt.edu.vn", role: "Lecturer" });
    renderPage();
    await press("Sign in with face");
    await press("Yes, sign me in");
    expect(calls.navigate).not.toHaveBeenCalled();
    expect(tokenStore.get()).toBeNull();
    expect(said().some((text) => text.startsWith("This sign-in page is for Student"))).toBe(true);
  });

  it("keeps nothing when the account cannot be read", async () => {
    calls.getCurrentUser.mockRejectedValue(new ApiFailure({ kind: "network" }));
    renderPage();
    await press("Sign in with face");
    await press("Yes, sign me in");
    expect(tokenStore.get()).toBeNull();
    expect(said()).toContain("We could not reach the server. Check your connection. Try again, or use your password.");
  });

  it("sends the confirmation once however often Yes is pressed, and holds the password form", async () => {
    calls.confirmFace.mockReturnValue(new Promise(() => {}));
    renderPage();
    await press("Sign in with face");
    await press("Yes, sign me in");
    await press("Yes, sign me in");
    expect(calls.confirmFace).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
  });

  it("asks again after 55 seconds without an answer", async () => {
    renderPage();
    await press("Sign in with face");
    await advance(54_000);
    expect(screen.getByRole("heading", { name: QUESTION })).toBeInTheDocument();
    await advance(2_000);
    expect(said()).toContain("That took too long. Try again, or use your password.");
  });
});

describe("when it fails", () => {
  it.each([
    ["not recognised", noMatch, "We couldn't recognise you. Try again, or use your password."],
    ["not clear", () => refusal(422, "FACE_NOT_CLEAR"), "Your face was not clear enough. Try again, or use your password."],
    ["offline", () => new ApiFailure({ kind: "network" }), "We could not reach the server. Check your connection. Try again, or use your password."],
    ["a server fault", () => new ApiFailure({ kind: "server", status: 500 }), "The server could not complete sign-in. Try again, or use your password."],
  ])("says why, once, and moves to Try again: %s", async (_, error, words) => {
    calls.matchFace.mockRejectedValue(error());
    renderPage();
    await press("Sign in with face");
    expect(said().filter((text) => text === words)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
    expect(calls.release).toHaveBeenCalledTimes(1);
    await advance(1_000);
    expect(said()).not.toContain("Checking your face.");
  });

  it.each([
    ["unavailable", () => refusal(503, "FACE_UNAVAILABLE")],
    ["unknown to an older backend", () => new ApiFailure({ kind: "not_found" })],
  ])("offers only the password when the feature is %s", async (_, error) => {
    calls.matchFace.mockRejectedValue(error());
    renderPage();
    await press("Sign in with face");
    expect(said()).toContain("Face sign-in is not available. Use your password.");
    expect(identifier()).toHaveFocus();
    expect(faceButton()).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("stops offering it after three failures, and the password still works", async () => {
    calls.matchFace.mockRejectedValue(noMatch());
    calls.login.mockResolvedValue(tokens);
    renderPage();
    await press("Sign in with face");
    await press("Try again");
    await press("Try again");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(said().at(-1)).toBe("We couldn't recognise you. Use your password.");
    expect(identifier()).toHaveFocus();

    fireEvent.change(identifier(), { target: { value: "SE1234" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    await press("Sign in");
    await advance(100);
    expect(calls.navigate.mock.calls).toEqual([["/home", { replace: true }]]);
  });

  it("explains a refused camera and does not count it as a try", async () => {
    calls.capture.mockResolvedValue({ kind: "camera-blocked" });
    renderPage();
    await press("Sign in with face");
    for (let i = 0; i < 4; i += 1) await press("Try again");
    expect(said().at(-1)).toMatch(/^The browser is not allowed to use the camera\./);
    expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
  });

  it.each([
    ["camera-error", "The camera could not be opened."],
    ["timeout", "I couldn't get a clear view."],
  ])("moves to the password form after %s, still offering another try", async (kind, words) => {
    calls.capture.mockResolvedValue({ kind });
    renderPage();
    await press("Sign in with face");
    expect(said().at(-1)).toBe(`${words} Try again, or use your password.`);
    expect(identifier()).toHaveFocus();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("waits for a busy server, and resends the same ticket", async () => {
    calls.matchFace.mockRejectedValueOnce(busy()).mockRejectedValueOnce(busy()).mockResolvedValue(found);
    calls.confirmFace.mockRejectedValueOnce(busy()).mockResolvedValue(tokens);
    renderPage();
    await press("Sign in with face");
    expect(screen.getByText("The server is busy. Please wait.")).toBeInTheDocument();
    await advance(5_000);
    await press("Yes, sign me in");
    await advance(5_000);
    expect(calls.confirmFace.mock.calls).toEqual([[found.ticket], [found.ticket]]);
    expect(calls.navigate.mock.calls).toEqual([["/home", { replace: true }]]);
  });
});

describe("while the camera is on", () => {
  it("guides by voice, says when it is checking, and puts focus on Cancel", async () => {
    calls.matchFace.mockReturnValue(new Promise(() => {}));
    calls.capture.mockImplementation(async ({ onStatus, onFraming }: FaceCaptureOptions) => {
      onStatus?.("framing");
      onFraming?.("tooSmall", 0);
      onFraming?.("tooSmall", 1_000);
      return { kind: "captured", frames: [new Blob(["x"])], release: calls.release };
    });
    const { container } = renderPage();
    await press("Sign in with face");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await advance(500);
    expect(said()).toEqual(expect.arrayContaining(["Move closer.", "Checking your face."]));
    expect(container.querySelector("video")).toHaveAttribute("aria-hidden", "true");
    expect(calls.release).not.toHaveBeenCalled();
  });

  it.each([
    ["Cancel", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
    ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
  ])("stops on %s, ignores a late answer and returns to the button", async (_, stop) => {
    let answer!: (match: typeof found) => void;
    calls.matchFace.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    renderPage();
    await press("Sign in with face");
    stop();
    await advance();
    expect(calls.capture.mock.calls[0][0].signal.aborted).toBe(true);
    expect(faceButton()).toHaveFocus();
    answer(found);
    await advance(1_000);
    expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();
  });

  it("turns the camera off when the student leaves the page", async () => {
    calls.capture.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderPage();
    await press("Sign in with face");
    unmount();
    expect(calls.capture.mock.calls[0][0].signal.aborted).toBe(true);
  });

  it("offers a choice only when there are several cameras", async () => {
    calls.listCameras.mockResolvedValue([{ deviceId: "a", label: "Front" }, { deviceId: "b", label: "" }]);
    calls.matchFace.mockReturnValue(new Promise(() => {}));
    renderPage();
    await press("Sign in with face");
    expect(screen.getByRole("combobox", { name: "Camera" })).toHaveTextContent("Front");
  });
});
