import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ApiFailure } from "@/api/client";
import {
  CurriculumLookupFailure,
  type AssistantConversation,
  type AssistantMessage,
} from "@/api/learningAssistant";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { AssistantRoute } from "./AssistantRoute";

const api = vi.hoisted(() => ({
  getAssistantConversations: vi.fn(),
  getAssistantMessages: vi.fn(),
  startAssistantConversation: vi.fn(),
  deleteAssistantConversation: vi.fn(),
  deleteAllAssistantConversations: vi.fn(),
  askAssistant: vi.fn(),
  getAssistantMessageAudio: vi.fn(),
  startAssistantRealtimeSession: vi.fn(),
  getMyCurriculumSubjectIds: vi.fn(),
}));
vi.mock("@/api/learningAssistant", async (importOriginal) => ({
  CurriculumLookupFailure: (await importOriginal<typeof import("@/api/learningAssistant")>())
    .CurriculumLookupFailure,
  ...api,
}));
vi.mock("@/api/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/catalog")>()),
  getSubjects: vi.fn(async () => ({
    items: [
      { subjectId: "course-1", subjectCode: "PRO192", subjectNameEn: "Object-Oriented Programming" },
      { subjectId: "course-2", subjectCode: "MAD101", subjectNameEn: "Discrete Mathematics" },
      { subjectId: "course-3", subjectCode: "ENG111", subjectNameEn: "Elementary English" },
    ],
  })),
}));

const conversation = (overrides: Partial<AssistantConversation> = {}): AssistantConversation => ({
  conversationId: "c1",
  courseId: "course-1",
  courseName: null,
  title: "What is encapsulation?",
  updatedAt: "2026-11-12T02:00:00Z",
  ...overrides,
});
const message = (overrides: Partial<AssistantMessage>): AssistantMessage => ({
  messageId: "m1",
  role: "user",
  text: "What is encapsulation?",
  sources: [],
  limitations: [],
  evidenceStatus: null,
  createdAt: null,
  ...overrides,
});
const answer = (overrides: Partial<AssistantMessage> = {}) =>
  message({
    messageId: "m2",
    role: "assistant",
    text: "Encapsulation hides state.",
    sources: [
      { key: "s1", title: "Course Book — Chapter 2", type: "Material", url: null, pageNumber: 34, slideNumber: null },
      { key: "s2", title: "Week 3 slides", type: "Material", url: "https://example.com/slides", pageNumber: null, slideNumber: 12 },
    ],
    ...overrides,
  });

// ── Browser speech and audio stand-ins ──────────────────────────────────────
class FakeAudio {
  static instances: FakeAudio[] = [];
  srcObject: unknown = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  error = null;
  paused = false;
  constructor(public src: string) {
    FakeAudio.instances.push(this);
  }
  play = vi.fn(async () => undefined);
  pause = vi.fn(() => {
    this.paused = true;
  });
}
class FakeRecognition {
  static instances: FakeRecognition[] = [];
  lang = "";
  continuous = true;
  interimResults = true;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.instances.push(this);
  }
  say(transcript: string) {
    this.onresult?.({ results: [[{ transcript }]] });
  }
}
const lastRecognition = () => FakeRecognition.instances.at(-1)!;

class FakeDataChannel {
  readyState = "connecting";
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  send = vi.fn();
  close = vi.fn();
}
class FakePeerConnection {
  static autoConnect = true;
  channel = new FakeDataChannel();
  createDataChannel = vi.fn(() => this.channel);
  iceConnectionState = "new";
  oniceconnectionstatechange: (() => void) | null = null;
  static instances: FakePeerConnection[] = [];
  iceGatheringState = "complete";
  connectionState = "new";
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  onconnectionstatechange: (() => void) | null = null;
  ontrack: ((event: unknown) => void) | null = null;
  addTrack = vi.fn();
  close = vi.fn();
  constructor() {
    FakePeerConnection.instances.push(this);
  }
  createOffer = vi.fn(async () => ({ type: "offer", sdp: "v=0 offer" }));
  setLocalDescription = vi.fn(async (description: { type: string; sdp: string }) => {
    this.localDescription = description;
  });
  setRemoteDescription = vi.fn(async (description: { type: string; sdp: string }) => {
    this.remoteDescription = description;
    if (FakePeerConnection.autoConnect) {
      this.connectionState = "connected";
      this.channel.readyState = "open";
      this.onconnectionstatechange?.();
      this.channel.onopen?.();
    }
  });
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
}
const micTrack = { stop: vi.fn(), enabled: true };
const getUserMedia = vi.fn();
function stubLiveVoice() {
  FakePeerConnection.instances = [];
  FakePeerConnection.autoConnect = true;
  micTrack.stop.mockClear();
  micTrack.enabled = true;
  getUserMedia.mockReset();
  getUserMedia.mockResolvedValue({ getTracks: () => [micTrack] });
  vi.stubGlobal("RTCPeerConnection", FakePeerConnection);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
}

function view(path = "/") {
  const router = createMemoryRouter([{ path: "/", element: <main><AssistantRoute /></main> }], {
    initialEntries: [path],
  });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
/** Call mode is one shortcut away, whatever else is open. */
async function chooseVoice() {
  await userEvent.keyboard("{Control>}{Shift>}m{/Shift}{/Control}");
}
/** Turns on one switch in the Options dialog, then closes it. */
async function setOption(name: string) {
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  const dialog = await screen.findByRole("dialog", { name: "Options" });
  await userEvent.click(within(dialog).getByRole("switch", { name }));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}
async function openConversation() {
  await userEvent.click(await screen.findByRole("button", { name: "Open conversation: What is encapsulation?" }));
  return screen.findByRole("log", { name: "Conversation" });
}

describe("AssistantRoute", () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.getAssistantConversations.mockResolvedValue([conversation()]);
    api.getMyCurriculumSubjectIds.mockResolvedValue(["course-1", "course-2"]);
    api.getAssistantMessages.mockResolvedValue([message({}), answer()]);
    api.getAssistantMessageAudio.mockResolvedValue("https://cdn.example.com/m2.mp3");
    FakeAudio.instances = [];
    FakeRecognition.instances = [];
    localStorage.clear();
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("opens on the course a Learn material asked for, when it is one of the student's courses", async () => {
    view("/?course=course-2");
    await vi.waitFor(() => expect(api.getAssistantConversations).toHaveBeenCalledWith("course-2"));
    expect(api.getAssistantConversations).not.toHaveBeenCalledWith("course-1");
  });

  it("ignores a course from the address that the student does not take", async () => {
    view("/?course=course-3");
    await vi.waitFor(() => expect(api.getAssistantConversations).toHaveBeenCalledWith("course-1"));
    expect(api.getAssistantConversations).not.toHaveBeenCalledWith("course-3");
  });

  it("names Call mode in words: in the top bar, and as a large button on an empty conversation", async () => {
    api.getAssistantConversations.mockResolvedValue([]);
    view();
    // Named like the box's own Call mode button; the explanation tells this one apart.
    const start = await screen.findByRole("button", { name: "Call mode", description: /Talk instead of typing/ });
    expect(start).toHaveAccessibleDescription("Talk instead of typing. Answers from the course knowledge base are read aloud.");
    expect(start).toHaveAttribute("aria-keyshortcuts", "Control+Shift+M");
    expect(screen.queryByRole("button", { name: "Voice" })).not.toBeInTheDocument();
    await userEvent.click(start);
    expect(await screen.findByRole("region", { name: /Call mode/ })).toBeInTheDocument();
  });

  it("explains an empty history and offers a new conversation", async () => {
    api.getAssistantConversations.mockResolvedValue([]);
    const { container } = view();
    const history = screen.getByRole("navigation", { name: "Conversation history" });
    expect(await within(history).findByText("No conversations yet")).toBeInTheDocument();
    // The Backend lists one course at a time; the first course is shown to start with.
    expect(screen.getByLabelText("Course")).toHaveValue("course-1");
    expect(api.getAssistantConversations).toHaveBeenCalledWith("course-1");
    // The new-conversation button sits beside the course, ahead of the conversation.
    expect(screen.getByRole("button", { name: /New conversation/ })).toBeInTheDocument();
    expect(within(screen.getByRole("log", { name: "Conversation" })).getByText("Ask anything about PRO192 — Object-Oriented Programming.")).toBeInTheDocument();
    // A question can be asked straight away: no separate "create" step.
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
    // No steps to get through: the question box is there from the start.
    expect(screen.getByLabelText("Your question")).toBeEnabled();
    expect(screen.queryByRole("navigation", { name: "Steps" })).not.toBeInTheDocument();
    expect(screen.queryByText("Type your question, then press Enter.")).not.toBeInTheDocument();
  });

  it("opens a conversation with labelled speakers, the course and cited sources", async () => {
    const { container } = view();
    const log = await openConversation();
    // Answers are spoken through the page's one announcement channel, not by the log.
    expect(log).toHaveAttribute("aria-live", "off");
    expect(within(log).getByRole("heading", { level: 3, name: "You — question 1" })).toBeInTheDocument();
    expect(within(log).getByRole("heading", { level: 3, name: "Assistant — answer 1, 2 sources" })).toBeInTheDocument();
    expect(within(log).getByText("Encapsulation hides state.")).toBeInTheDocument();
    const sources = within(log).getByRole("list", { name: "Sources" });
    expect(within(sources).getByText("Course Book — Chapter 2")).toBeInTheDocument();
    expect(within(sources).getByText(/page 34/)).toBeInTheDocument();
    expect(within(sources).getByRole("link", { name: /Week 3 slides/ })).toHaveAttribute("href", "https://example.com/slides");
    expect(screen.getByText("Course: PRO192 — Object-Oriented Programming")).toBeInTheDocument();
    // Opening a conversation puts focus in the question box.
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    await expectNoAxeViolations(container);
    expect(screen.getByRole("button", { name: "Open conversation: What is encapsulation?" })).toHaveAttribute("aria-current", "true");
  });

  it("starts the conversation with the first question, in the chosen course", async () => {
    api.getAssistantConversations.mockResolvedValue([]);
    const created = conversation({ conversationId: "c9", courseId: "course-2", title: null, updatedAt: null });
    api.startAssistantConversation.mockImplementation(async () => {
      api.getAssistantConversations.mockImplementation(async (courseId: string) => (courseId === "course-2" ? [created] : []));
      return created;
    });
    api.askAssistant.mockResolvedValue(answer());
    view();
    await screen.findByRole("option", { name: "MAD101 — Discrete Mathematics" });
    await userEvent.selectOptions(screen.getByLabelText("Course"), "course-2");
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /New conversation/ }));
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    await userEvent.type(screen.getByLabelText("Your question"), "What is a set?{Enter}");
    await waitFor(() => expect(api.askAssistant).toHaveBeenCalled());
    expect(api.startAssistantConversation).toHaveBeenCalledWith("course-2", "vi");
    expect(api.askAssistant.mock.calls[0].slice(0, 2)).toEqual(["c9", "What is a set?"]);
    expect(await screen.findByText("Encapsulation hides state.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "You — question 1" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Open conversation/ })).toHaveAttribute("aria-current", "true");
  });

  it("says in words when the conversation cannot be started", async () => {
    api.getAssistantConversations.mockResolvedValue([]);
    api.startAssistantConversation.mockRejectedValue(new ApiFailure({ kind: "server", status: 400 }, "A subject is required."));
    view();
    await userEvent.click(await screen.findByRole("button", { name: /New conversation/ }));
    await userEvent.type(await screen.findByLabelText("Your question"), "Hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("A subject is required.");
    expect(api.askAssistant).not.toHaveBeenCalled();
  });

  it("sends with Enter, shows that it is searching, then the answer with its sources", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    let resolve!: (value: AssistantMessage) => void;
    api.askAssistant.mockReturnValue(new Promise<AssistantMessage>((r) => (resolve = r)));
    view();
    const log = await openConversation();
    const input = screen.getByLabelText("Your question");
    // With nothing typed, Call mode stands where Send goes; Enter says what to do.
    expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
    expect(within(input.closest("form")!).getByRole("button", { name: "Call mode" })).toBeInTheDocument();
    await userEvent.type(input, "{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Type your question first.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(api.askAssistant).not.toHaveBeenCalled();

    await userEvent.type(input, "First line{Shift>}{Enter}{/Shift}second line");
    expect(api.askAssistant).not.toHaveBeenCalled();
    await userEvent.type(input, "{Enter}");

    expect(api.askAssistant).toHaveBeenCalledTimes(1);
    expect(api.askAssistant.mock.calls[0].slice(0, 2)).toEqual(["c1", "First line\nsecond line"]);
    // Focus stays in the question box; one line says what is happening.
    expect(input).toHaveFocus();
    expect(screen.getByText("Searching your course materials…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Stop waiting for the answer/ })).toBeInTheDocument();
    expect(within(log).getByText(/First line/)).toBeInTheDocument();
    // A second question cannot be sent while the first is waiting.
    await userEvent.type(screen.getByLabelText("Your question"), "Another{Enter}");
    expect(api.askAssistant).toHaveBeenCalledTimes(1);

    await act(async () => resolve(answer()));
    expect(await within(log).findByText("Encapsulation hides state.")).toBeInTheDocument();
    expect(within(log).getByRole("list", { name: "Sources" })).toBeInTheDocument();
    expect(screen.queryByText("Searching your course materials…")).not.toBeInTheDocument();
  });

  it("keeps the conversation going: a follow-up is typed in the same box, in the same conversation", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    api.askAssistant
      .mockResolvedValueOnce(answer())
      .mockResolvedValueOnce(answer({ messageId: "m4", text: "Here is an example in Java.", sources: [] }));
    const { container } = view();
    const log = await openConversation();
    await userEvent.type(screen.getByLabelText("Your question"), "What is encapsulation?{Enter}");
    expect(await within(log).findByText("Encapsulation hides state.")).toBeInTheDocument();

    // No detour: the same box, right under the answer.
    await userEvent.type(screen.getByLabelText("Your question"), "Give me an example{Enter}");
    expect(api.askAssistant).toHaveBeenCalledTimes(2);
    expect(api.askAssistant.mock.calls[1].slice(0, 2)).toEqual(["c1", "Give me an example"]);
    expect(await within(log).findByText("Here is an example in Java.")).toBeInTheDocument();
    expect(within(log).getByRole("heading", { level: 3, name: "You — question 2" })).toBeInTheDocument();
    // Focus stays in the box, ready for the next one.
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    expect(screen.getByLabelText("Your question")).toHaveValue("");
    await expectNoAxeViolations(container);
  });

  it("marks an answer that cites no sources in words", async () => {
    api.getAssistantMessages.mockResolvedValue([message({}), answer({ sources: [], limitations: ["Nothing was found in the materials."] })]);
    view();
    const log = await openConversation();
    expect(within(log).getByText(/No sources were cited for this answer/)).toBeInTheDocument();
    expect(within(log).getByText("Nothing was found in the materials.")).toBeInTheDocument();
  });

  it("shows the Backend's own words when a question is refused, and can retry", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    api.askAssistant.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 400 }, "This question is outside the scope of the course."));
    view();
    await openConversation();
    await userEvent.type(screen.getByLabelText("Your question"), "Tell me a joke{Enter}");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This question is outside the scope of the course.");

    api.askAssistant.mockResolvedValueOnce(answer());
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(api.askAssistant.mock.calls[1].slice(0, 2)).toEqual(["c1", "Tell me a joke"]);
    expect(await screen.findByText("Encapsulation hides state.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stops waiting for an answer on request", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    api.askAssistant.mockImplementation(
      (_id: string, _question: string, signal: AbortSignal) =>
        new Promise((_, reject) => signal.addEventListener("abort", () => reject(new ApiFailure({ kind: "network" })))),
    );
    view();
    await openConversation();
    await userEvent.type(screen.getByLabelText("Your question"), "Slow question{Enter}");
    await userEvent.click(await screen.findByRole("button", { name: /Stop waiting for the answer/ }));
    await waitFor(() => expect(screen.queryByText("Searching your course materials…")).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows no Listen button under an answer", async () => {
    view();
    const log = await openConversation();
    expect(within(log).getByText("Encapsulation hides state.")).toBeInTheDocument();
    expect(within(log).queryByRole("button", { name: /Listen to answer|Stop playing answer/ })).not.toBeInTheDocument();
  });

  it("deletes a conversation only after confirmation", async () => {
    api.deleteAssistantConversation.mockResolvedValue(undefined);
    view();
    await openConversation();
    await userEvent.click(screen.getByRole("button", { name: "Delete conversation: What is encapsulation?" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this conversation?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.deleteAssistantConversation).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete conversation: What is encapsulation?" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete conversation" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(api.deleteAssistantConversation).toHaveBeenCalledWith("c1");
    expect(screen.queryByRole("button", { name: /Open conversation/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /New conversation/ })).toHaveFocus();
  });

  it("deletes every conversation only after a confirmation that names all courses", async () => {
    api.deleteAllAssistantConversations.mockRejectedValueOnce(new Error("down")).mockResolvedValue(undefined);
    const { container } = view();
    await openConversation();
    await userEvent.click(screen.getByRole("button", { name: "Delete all conversations" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete all your conversations?" });
    expect(dialog).toHaveAccessibleDescription(/in all of your courses/);
    await expectNoAxeViolations(container);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.deleteAllAssistantConversations).not.toHaveBeenCalled();

    // A failure keeps the dialog and the conversations.
    await userEvent.click(screen.getByRole("button", { name: "Delete all conversations" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete all" }));
    expect(await within(screen.getByRole("alertdialog")).findByRole("alert")).toHaveTextContent(
      "The conversations could not be deleted. Try again.",
    );
    // Behind the open dialog, so hidden from the accessibility tree for now.
    expect(screen.getByRole("button", { name: /Open conversation/, hidden: true })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete all" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(api.deleteAllAssistantConversations).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: /Open conversation/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete all conversations" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /New conversation/ })).toHaveFocus();
  });

  it("voice call: takes the whole box, hears a question, speaks the answer, listens again, and writes the call in", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    api.askAssistant.mockResolvedValue(answer());
    const { container } = view();
    await openConversation();
    await chooseVoice();
    const call = screen.getByRole("region", { name: /Call mode/ });
    // A call stays in one conversation: no list, no question box.
    expect(screen.queryByRole("navigation", { name: "Conversation history" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Your question")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "End call" })).toHaveFocus();
    // It listens straight away, in the voice language.
    expect(lastRecognition().start).toHaveBeenCalled();
    expect(lastRecognition().lang).toBe("vi-VN");
    expect(within(call).getByRole("status")).toHaveTextContent("Listening — speak any time");
    await expectNoAxeViolations(container);

    act(() => lastRecognition().say("What is encapsulation?"));
    await waitFor(() => expect(api.askAssistant.mock.calls[0]?.slice(0, 2)).toEqual(["c1", "What is encapsulation?"]));
    // Captions show what was said.
    expect(await within(call).findByText("Encapsulation hides state.")).toBeInTheDocument();
    expect(within(call).getByRole("status")).toHaveTextContent("Answering — speak to interrupt");
    await waitFor(() => expect(FakeAudio.instances).toHaveLength(1));

    const before = FakeRecognition.instances.length;
    await act(async () => FakeAudio.instances[0].onended?.());
    await waitFor(() => expect(FakeRecognition.instances.length).toBe(before + 1));
    expect(within(call).getByRole("status")).toHaveTextContent("Listening");

    // Ending returns to the same conversation, with the call marked in it.
    await userEvent.click(screen.getByRole("button", { name: "End call" }));
    expect(lastRecognition().abort).toHaveBeenCalled();
    const log = await screen.findByRole("log", { name: "Conversation" });
    expect(within(log).getByRole("separator", { name: /^Voice call · \d\d:\d\d · \d+ s$/ })).toBeInTheDocument();
    expect(within(log).getByText("Spoken")).toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveFocus();
  });

  it("voice call: Mute stops listening until unmuted, Hold pauses it, Ctrl+Space mutes and Esc ends", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    view();
    await openConversation();
    await chooseVoice();
    const status = () => within(screen.getByRole("region", { name: /Call mode/ })).getByRole("status");
    const first = lastRecognition();
    const mute = screen.getByRole("button", { name: "Mute microphone" });
    await userEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "true");
    expect(first.abort).toHaveBeenCalled();
    expect(status()).toHaveTextContent("Microphone off");

    await userEvent.keyboard("{Control>} {/Control}");
    expect(mute).toHaveAttribute("aria-pressed", "false");
    expect(lastRecognition()).not.toBe(first);
    expect(status()).toHaveTextContent("Listening");

    // Silence does not end a call: it listens again.
    const quiet = lastRecognition();
    act(() => quiet.onerror?.({ error: "no-speech" }));
    expect(lastRecognition()).not.toBe(quiet);

    await userEvent.click(screen.getByRole("button", { name: "Hold" }));
    expect(status()).toHaveTextContent("On hold");
    expect(screen.getByText("On hold")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(status()).toHaveTextContent("Listening");

    await userEvent.keyboard("{Escape}");
    expect(screen.getByLabelText("Your question")).toHaveFocus();
  });
  it("voice call: explains a refused microphone, and can try again or go back to chat", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    view();
    await openConversation();
    await chooseVoice();
    act(() => lastRecognition().onerror?.({ error: "not-allowed" }));
    const alert = (await screen.findByText("The call could not start")).closest<HTMLElement>('[role="alert"]')!;
    expect(alert).toHaveTextContent(/Microphone access was refused/);
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(screen.queryByText("The call could not start")).not.toBeInTheDocument();

    act(() => lastRecognition().onerror?.({ error: "not-allowed" }));
    await userEvent.click(await screen.findByRole("button", { name: "Back to chat" }));
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    expect(api.askAssistant).not.toHaveBeenCalled();
  });
  it("locks voice mode and says why when the browser cannot recognise speech", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("Audio", FakeAudio);
    api.getAssistantConversations.mockResolvedValue([]);
    view();
    const voice = await screen.findByRole("button", { name: "Call mode", description: /this browser does not provide/ });
    expect(voice).toBeDisabled();
    expect(voice).toHaveAccessibleDescription(/this browser does not provide/);
    expect(screen.getByRole("button", { name: "Dictate" })).toBeDisabled();
  });

  it("lists the conversations of the chosen course and shows why a load failed", async () => {
    api.getAssistantConversations.mockImplementation(async (courseId: string) => {
      if (courseId === "course-2") throw new ApiFailure({ kind: "server", status: 400 }, "A subject is required.");
      return [conversation()];
    });
    view();
    await openConversation();
    await userEvent.selectOptions(screen.getByLabelText("Course"), "course-2");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your conversations could not be loaded.");
    expect(alert).toHaveTextContent("A subject is required.");
    // The open conversation belonged to the other course, so it is closed.
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();
  });

  it("shows the answer with the sources folded under one summary", async () => {
    view();
    const log = await openConversation();
    expect(within(log).getByText("Encapsulation hides state.")).toBeInTheDocument();
    // On screen the heading is just the speaker; the number and sources are for screen readers.
    const heading = within(log).getByRole("heading", { level: 3, name: "Assistant — answer 1, 2 sources" });
    expect(heading).toHaveTextContent(/^Assistant/);
    const summary = within(log).getByText("Grounded in 2 sources");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    // The page leaves text size and colours to the Accessibility menu.
    expect(screen.queryByRole("group", { name: "Text size" })).not.toBeInTheDocument();
  });

  it("reads a new answer aloud when the student asked for that", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    api.askAssistant.mockResolvedValue(answer());
    view();
    await openConversation();
    await setOption("Read answers aloud");
    await userEvent.type(screen.getByLabelText("Your question"), "What is encapsulation?{Enter}");
    await waitFor(() => expect(api.getAssistantMessageAudio).toHaveBeenCalledWith("c1", "m2"));
    await waitFor(() => expect(FakeAudio.instances).toHaveLength(1));
  });

  it("keeps the settings in Options, as switches, and has no Chat or Voice switch", async () => {
    view();
    await openConversation();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /mode/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { pressed: false, name: "Chat" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Options" }));
    const dialog = await screen.findByRole("dialog", { name: "Options" });
    const autoRead = within(dialog).getByRole("switch", { name: "Read answers aloud" });
    await userEvent.click(autoRead);
    expect(autoRead).toBeChecked();
    expect(localStorage.getItem("learnable.assistant.autoRead")).toBe("true");
  });

  it("copies an answer", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    view();
    const log = await openConversation();
    await userEvent.click(within(log).getByRole("button", { name: "Copy answer" }));
    expect(writeText).toHaveBeenCalledWith("Encapsulation hides state.");
  });

  it("voice call: captions can be turned off, and stay off next time", async () => {
    api.getAssistantMessages.mockResolvedValue([]);
    view();
    await openConversation();
    await chooseVoice();
    const captions = screen.getByRole("button", { name: "Captions" });
    expect(captions).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(captions);
    expect(captions).toHaveAttribute("aria-pressed", "false");
    // Without captions the state is shown in large words.
    expect(screen.getByText("Listening")).toBeInTheDocument();
    expect(localStorage.getItem("learnable.assistant.captions")).toBe("false");
  });
  it("folds the conversation list away and remembers it", async () => {
    view();
    await openConversation();
    const toggle = screen.getByRole("button", { name: "Collapse conversation list" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(toggle);
    expect(screen.queryByRole("navigation", { name: "Conversation history" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand conversation list" })).toHaveAttribute("aria-expanded", "false");
    expect(localStorage.getItem("learnable.assistant.sidebar")).toBe("true");
  });

  it("supports the page shortcuts", async () => {
    view();
    await openConversation();
    await userEvent.keyboard("{Control>}{Shift>}m{/Shift}{/Control}");
    expect(screen.getByRole("button", { name: "End call" })).toBeInTheDocument();
    await userEvent.keyboard("{Control>}{Shift>}m{/Shift}{/Control}");
    expect(screen.getByLabelText("Your question")).toBeInTheDocument();

    await userEvent.keyboard("{Control>}{Shift>}l{/Shift}{/Control}");
    await waitFor(() => expect(api.getAssistantMessageAudio).toHaveBeenCalledWith("c1", "m2"));

    await userEvent.keyboard("{Control>}/{/Control}");
    const help = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(help).getByText("Ctrl+Shift+E")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.keyboard("{Control>}{Shift>}h{/Shift}{/Control}");
    expect(screen.getByRole("heading", { level: 3, name: "Assistant — answer 1, 2 sources" })).toHaveFocus();

    await userEvent.keyboard("{Control>}{Shift>}e{/Shift}{/Control}");
    expect(screen.getByRole("heading", { level: 2, name: "New conversation" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveFocus();
  });

  it("offers only the subjects of the student's curriculum", async () => {
    view();
    const course = screen.getByRole("combobox", { name: "Course" });
    await within(course).findByRole("option", { name: /PRO192/ });
    expect(within(course).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "PRO192 — Object-Oriented Programming",
      "MAD101 — Discrete Mathematics",
    ]);
    expect(api.getAssistantConversations).toHaveBeenCalledWith("course-1");
  });

  it("says no course is available when the student has no curriculum, and asks nothing", async () => {
    api.getMyCurriculumSubjectIds.mockResolvedValue(null);
    view();
    expect(await screen.findByText("No courses are available to you.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Course" })).toBeDisabled();
    expect(api.getAssistantConversations).not.toHaveBeenCalled();
  });

  it("says which step failed, and why, when the curriculum cannot be read", async () => {
    api.getMyCurriculumSubjectIds.mockRejectedValue(
      new CurriculumLookupFailure("profile", new ApiFailure({ kind: "server", status: 403 }, "Forbidden.")),
    );
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The course list could not be loaded.");
    expect(alert).toHaveTextContent("Your student profile could not be read. (HTTP 403: Forbidden.)");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("moves between messages with the arrow keys from the latest answer", async () => {
    view();
    const log = await openConversation();
    await userEvent.keyboard("{Control>}{Shift>}h{/Shift}{/Control}");
    expect(within(log).getByRole("heading", { level: 3, name: /^Assistant — answer 1/ })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(within(log).getByRole("article", { name: "You — question 1" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(within(log).getByRole("article", { name: /^Assistant — answer 1/ })).toHaveFocus();
  });

  it("asks for a simpler explanation of the latest answer with one button", async () => {
    api.askAssistant.mockResolvedValue(answer({ messageId: "m3", text: "It keeps data safe inside an object." }));
    view();
    const log = await openConversation();
    expect(within(log).getByText("Grounded in 2 sources")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Simpler explanation" }));
    expect(api.askAssistant.mock.calls[0].slice(0, 2)).toEqual([
      "c1",
      "Explain your last answer again in simpler words, with a short example.",
    ]);
    expect(await within(log).findByText("It keeps data safe inside an object.")).toBeInTheDocument();
  });

  it("keeps the current keys in view", async () => {
    view();
    await openConversation();
    const keys = screen.getByRole("complementary", { name: "Keys" });
    expect(within(keys).getByText("move through messages")).toBeInTheDocument();
    expect(within(keys).getByText("send")).toBeInTheDocument();
    expect(within(keys).getByText("start or end a voice call")).toBeInTheDocument();
  });

  describe("live voice", () => {
    beforeEach(stubLiveVoice);
    afterEach(() => {
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    });

    const callStatus = () => within(screen.getByRole("region", { name: /Call mode/ })).getByRole("status");
    const realtimeAnswer = { conversationId: "c1", sdp: "v=0 answer", model: null, voice: null };

    it("connects over WebRTC as soon as the call opens; Mute silences the microphone and End frees it", async () => {
      api.getAssistantMessages.mockResolvedValue([]);
      api.startAssistantRealtimeSession.mockResolvedValue(realtimeAnswer);
      const { container } = view();
      await openConversation();
      await chooseVoice();
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening — speak any time"));
      expect(api.startAssistantRealtimeSession).toHaveBeenCalledWith("c1", "v=0 offer", expect.any(AbortSignal));
      const connection = FakePeerConnection.instances[0];
      expect(connection.addTrack).toHaveBeenCalledTimes(1);
      expect(connection.remoteDescription).toEqual({ type: "answer", sdp: "v=0 answer" });
      expect(FakeRecognition.instances).toHaveLength(0);
      await expectNoAxeViolations(container);

      await userEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
      expect(micTrack.enabled).toBe(false);
      expect(connection.close).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "End call" }));
      expect(connection.close).toHaveBeenCalled();
      expect(micTrack.stop).toHaveBeenCalled();
      expect(screen.getByLabelText("Your question")).toHaveFocus();
    });

    it("waits for both peer and data channel, then shows spoken answers as captions and in the conversation", async () => {
      FakePeerConnection.autoConnect = false;
      api.getAssistantMessages.mockResolvedValueOnce([]).mockResolvedValue([message({}), answer()]);
      api.startAssistantRealtimeSession.mockResolvedValue({ sdp: "v=0 answer" });
      api.askAssistant.mockResolvedValue(answer());
      view();
      await openConversation();
      await chooseVoice();
      await waitFor(() => expect(api.startAssistantRealtimeSession).toHaveBeenCalled());
      const peer = FakePeerConnection.instances[0];
      await waitFor(() => expect(peer.remoteDescription).not.toBeNull());
      expect(peer.createDataChannel.mock.invocationCallOrder[0]).toBeLessThan(peer.createOffer.mock.invocationCallOrder[0]);
      expect(callStatus()).toHaveTextContent("Connecting to your learning assistant…");
      act(() => { peer.connectionState = "connected"; peer.onconnectionstatechange?.(); });
      expect(callStatus()).toHaveTextContent("Connecting");
      act(() => { peer.channel.readyState = "open"; peer.channel.onopen?.(); });
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening"));
      const remoteStream = { id: "remote-audio" };
      act(() => peer.ontrack?.({ streams: [remoteStream] }));
      expect(FakeAudio.instances.at(-1)?.srcObject).toBe(remoteStream);
      expect(FakeAudio.instances.at(-1)?.play).toHaveBeenCalled();
      act(() => peer.channel.onmessage?.({ data: JSON.stringify({
        type: "response.function_call_arguments.done", name: "ask_course_assistant",
        call_id: "call-1", arguments: JSON.stringify({ message: "Explain encapsulation" }),
      }) }));
      await waitFor(() => expect(api.askAssistant).toHaveBeenCalledWith("c1", "Explain encapsulation", expect.any(AbortSignal)));
      await waitFor(() => expect(peer.channel.send).toHaveBeenCalledTimes(2));
      expect(api.getAssistantMessageAudio).not.toHaveBeenCalled();
      // The caption follows the voice's own transcript as it arrives, not the backend's text all at once.
      const region = screen.getByRole("region", { name: /Call mode/ });
      expect(within(region).queryByText("Encapsulation hides state.")).not.toBeInTheDocument();
      const emit = (data: object) => act(() => peer.channel.onmessage?.({ data: JSON.stringify(data) }));
      emit({ type: "response.created", response: { id: "read-1" } });
      emit({ type: "response.output_audio_transcript.delta", response_id: "read-1", delta: "Encapsulation keeps" });
      expect(await within(region).findByText("Encapsulation keeps")).toBeInTheDocument();
      emit({ type: "response.output_audio_transcript.delta", response_id: "read-1", delta: " state private." });
      expect(within(region).getByText("Encapsulation keeps state private.")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "End call" }));
      expect(peer.channel.close).toHaveBeenCalled();
      expect(api.startAssistantRealtimeSession.mock.calls[0][2].aborted).toBe(true);
      const log = await screen.findByRole("log", { name: "Conversation" });
      expect(await within(log).findByRole("separator", { name: /^Voice call/ })).toBeInTheDocument();
      expect(within(log).getByText("Spoken")).toBeInTheDocument();
    });

    it("without a transcript of the voice, shows the knowledge-base answer marked Answering while it speaks", async () => {
      api.startAssistantRealtimeSession.mockResolvedValue(realtimeAnswer);
      api.askAssistant.mockResolvedValue(answer());
      view();
      await openConversation();
      await chooseVoice();
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening"));
      const peer = FakePeerConnection.instances[0];
      const emit = (data: object) => act(() => peer.channel.onmessage?.({ data: JSON.stringify(data) }));
      emit({ type: "response.function_call_arguments.done", name: "ask_course_assistant", call_id: "call-1", arguments: JSON.stringify({ message: "Explain encapsulation" }) });
      await waitFor(() => expect(peer.channel.send).toHaveBeenCalledTimes(2));
      emit({ type: "output_audio_buffer.started" });
      expect(callStatus()).toHaveTextContent("Answering");
      const region = screen.getByRole("region", { name: /Call mode/ });
      expect(await within(region).findByText("Encapsulation hides state.", {}, { timeout: 4000 })).toBeInTheDocument();
      expect(within(region).getByText("Answering", { selector: "span" })).toBeInTheDocument();
      // A transcript that turns up late does not replace the written answer half-way through.
      emit({ type: "response.created", response: { id: "read-1" } });
      emit({ type: "response.output_audio_transcript.delta", response_id: "read-1", delta: "Encapsulation" });
      expect(within(region).getByText("Encapsulation hides state.")).toBeInTheDocument();
      emit({ type: "output_audio_buffer.stopped" });
      expect(callStatus()).toHaveTextContent("Listening");
      expect(within(region).queryByText("Answering", { selector: "span" })).not.toBeInTheDocument();
    });

    it("starts the conversation first when there is none, and Esc ends the call", async () => {
      api.getAssistantConversations.mockResolvedValue([]);
      api.startAssistantConversation.mockResolvedValue(conversation({ conversationId: "c9", title: null }));
      api.startAssistantRealtimeSession.mockResolvedValue({ ...realtimeAnswer, conversationId: "c9" });
      view();
      await screen.findByRole("option", { name: /PRO192/ });
      await chooseVoice();
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening"));
      expect(api.startAssistantConversation).toHaveBeenCalledWith("course-1", "vi");
      expect(api.startAssistantRealtimeSession).toHaveBeenCalledWith("c9", "v=0 offer", expect.any(AbortSignal));

      await userEvent.keyboard("{Escape}");
      expect(screen.getByLabelText("Your question")).toBeInTheDocument();
      expect(FakePeerConnection.instances[0].close).toHaveBeenCalled();
    });

    it("explains a refused microphone, a failed start and a lost connection, with Try again", async () => {
      api.getAssistantMessages.mockResolvedValue([]);
      view();
      await openConversation();
      getUserMedia.mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
      await chooseVoice();
      expect(await screen.findByText(/Microphone access was refused/)).toBeInTheDocument();
      expect(api.startAssistantRealtimeSession).not.toHaveBeenCalled();

      api.startAssistantRealtimeSession.mockRejectedValueOnce(new Error("503"));
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText(/Live voice could not start/)).toBeInTheDocument();
      expect(micTrack.stop).toHaveBeenCalled();
      expect(screen.getByText("Connection diagnostics")).toBeInTheDocument();

      api.startAssistantRealtimeSession.mockResolvedValue(realtimeAnswer);
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening"));
      const connection = FakePeerConnection.instances.at(-1)!;
      connection.connectionState = "failed";
      act(() => connection.onconnectionstatechange?.());
      expect(await screen.findByText(/connection was lost/)).toBeInTheDocument();
    });

    it("listens again after Try again, when the connection was lost while the assistant was speaking", async () => {
      api.startAssistantRealtimeSession.mockResolvedValue(realtimeAnswer);
      view();
      await openConversation();
      await chooseVoice();
      await waitFor(() => expect(callStatus()).toHaveTextContent("Listening"));
      const lost = FakePeerConnection.instances[0];
      act(() => lost.channel.onmessage?.({ data: JSON.stringify({ type: "output_audio_buffer.started" }) }));
      expect(callStatus()).toHaveTextContent("Answering");
      lost.connectionState = "failed";
      act(() => lost.onconnectionstatechange?.());

      await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
      await waitFor(() => expect(callStatus()).toHaveTextContent(/Listening|Answering/));
      expect(callStatus()).toHaveTextContent("Listening");
    });

    it("uses speech recognition for the call when the browser has no WebRTC", async () => {
      vi.stubGlobal("RTCPeerConnection", undefined);
      api.getAssistantMessages.mockResolvedValue([]);
      view();
      await openConversation();
      await chooseVoice();
      expect(lastRecognition().start).toHaveBeenCalled();
      expect(api.startAssistantRealtimeSession).not.toHaveBeenCalled();
    });
  });
});
