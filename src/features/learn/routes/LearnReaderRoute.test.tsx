import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getProgress, saveProgress } from "@/features/learn/learnProgress";
import { openPdf } from "@/features/learn/pdf/pdfDocument";
import { FakeAudio, fakePdf, installSpeech, material } from "@/features/learn/testing/fakes";
import { useLocaleStore } from "@/lib/i18n/localeStore";
import { LiveRegion } from "@/shared/a11y/LiveRegion";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { LearnReaderRoute } from "./LearnReaderRoute";

const api = vi.hoisted(() => ({
  getStudentMaterial: vi.fn(),
  getStudentMaterialPages: vi.fn(),
  getStudentPageAudioUrl: vi.fn(),
  getStudentMaterialFileUrl: vi.fn(),
}));
vi.mock("@/api/studentLearning", () => api);
vi.mock("@/api/learningAssistant", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/learningAssistant")>()),
  getMyCurriculumSubjectIds: vi.fn(async () => ["subject-1"]),
}));
vi.mock("@/api/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/catalog")>()),
  getSubjects: vi.fn(async () => ({
    items: [{ subjectId: "subject-1", subjectCode: "PRO192", subjectNameEn: "Object-Oriented Programming" }],
  })),
  getTopics: vi.fn(async () => ({
    items: [{ topicId: "topic-1", subjectId: "subject-1", topicName: "Classes and objects" }],
  })),
}));
vi.mock("@/features/learn/pdf/pdfDocument", () => ({ openPdf: vi.fn() }));

const slides = [
  { slideId: "slide-1", slideNumber: 1, hasPublishedAudio: true },
  { slideId: "slide-2", slideNumber: 2, hasPublishedAudio: false },
  { slideId: "slide-3", slideNumber: 3, hasPublishedAudio: false },
];
const TEXT = [
  ["A class is a blueprint.", "An object is made from it."],
  ["Encapsulation hides data.", "Methods give access to it."],
  ["Lớp là khuôn mẫu của đối tượng."],
];

function view() {
  const router = createMemoryRouter(
    [
      { path: "/learn", element: <h1>Library page</h1> },
      { path: "/learn/:materialId", element: <main><LearnReaderRoute /></main> },
    ],
    { initialEntries: ["/learn/material-1"] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
      <LiveRegion />
    </QueryClientProvider>,
  );
}
const pageHeading = (name: string) => screen.findByRole("heading", { level: 2, name });
const player = () => within(screen.getByRole("group", { name: "Listen to this page" }));

describe("LearnReaderRoute", () => {
  let speech: ReturnType<typeof installSpeech>;
  beforeEach(() => {
    localStorage.clear();
    FakeAudio.instances = [];
    vi.stubGlobal("Audio", FakeAudio);
    speech = installSpeech();
    Object.values(api).forEach((mock) => mock.mockReset());
    api.getStudentMaterial.mockResolvedValue(material());
    api.getStudentMaterialPages.mockResolvedValue(slides);
    api.getStudentPageAudioUrl.mockResolvedValue("https://cdn.example.com/slide-1.wav");
    api.getStudentMaterialFileUrl.mockResolvedValue("https://cdn.example.com/objects.pdf");
    vi.mocked(openPdf).mockReset().mockResolvedValue(fakePdf(TEXT) as never);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useLocaleStore.setState({ locale: "en" });
  });

  it("opens the material with its name, its subject, the page as text and no axe violations", async () => {
    view();
    expect(await pageHeading("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Introduction to objects" })).toHaveFocus();
    expect(document.title).toBe("Introduction to objects — Learn — LearnAble");
    expect(screen.getByText("PRO192 — Object-Oriented Programming")).toBeInTheDocument();
    expect(screen.getByText("Classes and objects")).toBeInTheDocument();
    expect(await screen.findByText("A class is a blueprint.")).toBeInTheDocument();
    expect(player().getByText("This page has a recording published by your lecturer.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Go to page" })).toHaveDisplayValue("Page 1 — recording");
    expect(screen.getByRole("link", { name: "Ask the AI assistant about this subject" })).toHaveAttribute(
      "href",
      "/assistant?course=subject-1",
    );
    expect(screen.getByRole("link", { name: "Back to all materials" })).toHaveAttribute("href", "/learn");
    await expectNoAxeViolations(document.body);
  });

  it("plays the lecturer's recording, then carries on to the next page by itself", async () => {
    view();
    await pageHeading("Page 1 of 3");
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    expect(await player().findByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(FakeAudio.instances[0].src).toBe("https://cdn.example.com/slide-1.wav");
    expect(api.getStudentPageAudioUrl).toHaveBeenCalledWith("slide-1");
    expect(player().getByText("Playing")).toBeInTheDocument();

    act(() => FakeAudio.instances[0].end());
    // Page 2 has no recording: the device voice reads its text, without the student doing anything.
    expect(await pageHeading("Page 2 of 3")).toBeInTheDocument();
    await vi.waitFor(() => expect(speech.spoken[0]?.text).toBe("Encapsulation hides data."));
    expect(screen.getByText("1 of 3 pages finished")).toBeInTheDocument();
    expect(getProgress("material-1")).toMatchObject({ page: 2, done: [1] });
    expect(player().getByText(/Sentence 1 of 2/)).toBeInTheDocument();
    expect(player().getByRole("progressbar", { name: "Where you are on this page" })).toHaveAttribute(
      "aria-valuetext",
      "Sentence 1 of 2",
    );
  });

  it("reads with the voice of the language the student chose, whatever the page is written in", async () => {
    // English is chosen: a page with Vietnamese letters is still read with the English voice.
    saveProgress("material-1", { page: 3, title: "Introduction to objects", pages: 3 });
    view();
    await pageHeading("Page 3 of 3");
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    expect(speech.spoken[0]).toMatchObject({ text: "Lớp là khuôn mẫu của đối tượng.", lang: "en-US" });
  });

  it("reads a Vietnamese page in Vietnamese once Tiếng Việt is chosen, and marks the sentence being read", async () => {
    useLocaleStore.setState({ locale: "vi" });
    saveProgress("material-1", { page: 3, title: "Introduction to objects", pages: 3 });
    view();
    await pageHeading("Page 3 of 3");
    const sentence = await screen.findByText("Lớp là khuôn mẫu của đối tượng.");
    expect(sentence.closest("[lang]")).toHaveAttribute("lang", "vi");
    expect(
      player().getByText("No recording for this page. LearnAble reads its text with your device's voice."),
    ).toBeInTheDocument();
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    expect(speech.spoken[0]).toMatchObject({ text: "Lớp là khuôn mẫu của đối tượng.", lang: "vi-VN" });
    expect(sentence).toHaveClass("underline");

    // The last page ends the material: said in words, and nothing else starts.
    act(() => speech.spoken[0].onend?.());
    expect(await screen.findByText("End of the material")).toBeInTheDocument();
    expect(player().getByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(player().getByRole("button", { name: "Page finished" })).toBeInTheDocument();
  });

  it("moves between pages with the buttons, the list and the shortcut, and says where the student is", async () => {
    view();
    await pageHeading("Page 1 of 3");
    await userEvent.click(player().getByRole("button", { name: "Next page" }));
    expect(await pageHeading("Page 2 of 3")).toHaveFocus();
    await userEvent.keyboard("{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}");
    expect(await pageHeading("Page 3 of 3")).toHaveFocus();
    await userEvent.keyboard("{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}");
    expect(await screen.findByText("This is the last page")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Go to page" }), "Page 1 — recording");
    expect(await pageHeading("Page 1 of 3")).toHaveFocus();
    await userEvent.click(player().getByRole("button", { name: "Previous page" }));
    expect(await screen.findByText("This is the first page")).toBeInTheDocument();
    expect(speech.spoken).toHaveLength(0);
  });

  it("plays and pauses with Ctrl+Space, steps by sentence, and stops with Esc", async () => {
    saveProgress("material-1", { page: 2, title: "Introduction to objects", pages: 3 });
    view();
    await pageHeading("Page 2 of 3");
    await screen.findByText("Encapsulation hides data.");
    await userEvent.keyboard("{Control>} {/Control}");
    expect(speech.spoken[0].text).toBe("Encapsulation hides data.");
    expect(player().getByRole("button", { name: "Pause" })).toBeInTheDocument();

    await userEvent.click(player().getByRole("button", { name: "Next sentence" }));
    expect(speech.spoken[1].text).toBe("Methods give access to it.");

    // Ctrl silences LearnAble's voice the moment it goes down; with Space it is still "pause", not "play again".
    await userEvent.keyboard("{Control>} {/Control}");
    expect(player().getByRole("button", { name: "Continue" })).toBeInTheDocument();
    expect(speech.spoken).toHaveLength(2);
    expect(await screen.findByText("Paused", { selector: "[aria-live] *, [aria-live]" })).toBeInTheDocument();

    await userEvent.click(player().getByRole("button", { name: "Previous sentence" }));
    expect(player().getByText(/Sentence 1 of 2/)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(player().getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("stays on the page when continuing automatically is turned off", async () => {
    view();
    await pageHeading("Page 1 of 3");
    const auto = screen.getByRole("checkbox", { name: "Continue to the next page automatically" });
    expect(auto).toBeChecked();
    await userEvent.click(auto);
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    await player().findByRole("button", { name: "Pause" });
    act(() => FakeAudio.instances[0].end());
    expect(await player().findByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Page 1 of 3" })).toBeInTheDocument();
    expect(speech.spoken).toHaveLength(0);
  });

  it("changes the reading speed and marks a page finished or not by hand", async () => {
    view();
    await pageHeading("Page 1 of 3");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Reading speed" }), "1.5×");
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    await player().findByRole("button", { name: "Pause" });
    expect(FakeAudio.instances[0].playbackRate).toBe(1.5);

    await userEvent.click(player().getByRole("button", { name: "Mark this page as finished" }));
    expect(screen.getByText("1 of 3 pages finished")).toBeInTheDocument();
    await userEvent.click(player().getByRole("button", { name: "Page finished" }));
    expect(screen.getByText("0 of 3 pages finished")).toBeInTheDocument();
  });

  it("lets the device voice read a page whose recording cannot be played", async () => {
    api.getStudentPageAudioUrl.mockResolvedValue(null);
    view();
    await pageHeading("Page 1 of 3");
    await screen.findByText("A class is a blueprint.");
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    await vi.waitFor(() => expect(speech.spoken[0]?.text).toBe("A class is a blueprint."));
    expect(player().getByRole("alert")).toHaveTextContent("The audio could not be played.");
  });

  it("lets the student choose between the extracted text and the original file", async () => {
    view();
    expect(await screen.findByText("A class is a blueprint.")).toBeInTheDocument();
    const choice = within(screen.getByRole("group", { name: "Show the page as" }));
    const text = choice.getByRole("button", { name: "Extracted text" });
    const file = choice.getByRole("button", { name: "Original file" });
    expect(text).toHaveAttribute("aria-pressed", "true");
    expect(file).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("combobox", { name: "Page size" })).not.toBeInTheDocument();

    await userEvent.click(file);
    expect(file).toHaveAttribute("aria-pressed", "true");
    expect(text).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("combobox", { name: "Page size" })).toBeInTheDocument();
    // The text leaves the screen but stays for a screen reader.
    expect(screen.getByText("A class is a blueprint.").closest("section")).toHaveClass("sr-only");
    expect(localStorage.getItem("learnable.learn.view")).toContain("image");

    await userEvent.click(text);
    expect(screen.getByText("A class is a blueprint.").closest("section")).not.toHaveClass("sr-only");
  });

  it("plays recordings of a material that is not a PDF, and says why its text is not shown", async () => {
    api.getStudentMaterial.mockResolvedValue(material({ materialType: "DOCX", fileName: "objects.docx" }));
    view();
    await pageHeading("Page 1 of 3");
    expect(screen.getByText("Only PDF materials can be shown as text here. This one is DOCX.")).toBeInTheDocument();
    expect(openPdf).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Show the page as" })).not.toBeInTheDocument();
    await userEvent.click(player().getByRole("button", { name: "Next page" }));
    await pageHeading("Page 2 of 3");
    expect(
      player().getByText("This page has no recording, and no text that can be read aloud."),
    ).toBeInTheDocument();
  });

  it("reads the pages of the file itself when the material was never split into pages", async () => {
    api.getStudentMaterialPages.mockResolvedValue([]);
    view();
    expect(await pageHeading("Page 1 of 3")).toBeInTheDocument();
    await screen.findByText("A class is a blueprint.");
    await userEvent.click(player().getByRole("button", { name: "Play" }));
    expect(speech.spoken[0].text).toBe("A class is a blueprint.");
    expect(api.getStudentPageAudioUrl).not.toHaveBeenCalled();
  });

  it("explains a material with no pages and no file, and points to what still works", async () => {
    api.getStudentMaterialPages.mockResolvedValue([]);
    api.getStudentMaterialFileUrl.mockRejectedValue(new Error("This legacy material has no managed S3 file"));
    view();
    expect(
      await screen.findByText("This material has not been prepared for reading page by page yet."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ask the AI assistant about this subject" })).toBeInTheDocument();

    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await userEvent.click(screen.getByRole("button", { name: /Open the original file/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The original file could not be opened.");
    open.mockRestore();
  });

  it("explains a material that cannot be opened and tries again on request", async () => {
    api.getStudentMaterial.mockRejectedValueOnce(new Error("offline"));
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This material could not be opened.");
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await pageHeading("Page 1 of 3")).toBeInTheDocument();
  });
});
