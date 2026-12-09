import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MaterialAudioStudioRoute } from "./MaterialAudioStudioRoute";
const api = vi.hoisted(() => ({
 getMaterialPlacement: vi.fn(), getMaterialTtsSlides: vi.fn(), getMaterialAudioInfo: vi.fn(), getMaterialFileLink: vi.fn(), getMaterialTtsOptions: vi.fn(), getMaterialTtsAgents: vi.fn(), getSlideAudioVersions: vi.fn(),
 updateSlideTtsText: vi.fn(), generateSlideAudio: vi.fn(), regenerateSlideAudio: vi.fn(), generateMaterialAudio: vi.fn(), getMaterialTtsJob: vi.fn(), getMaterialTtsBatch: vi.fn(),
 replaceLearningMaterialFile: vi.fn(), approveSlideAudio: vi.fn(), cancelMaterialTtsJob: vi.fn(), getSlideAudioPlayback: vi.fn(), publishLearningMaterial: vi.fn(), toast: vi.fn(),
}));
vi.mock("@/api/materialTts", () => api);
vi.mock("@/api/lecturer", () => ({ replaceLearningMaterialFile: api.replaceLearningMaterialFile, publishLearningMaterial: api.publishLearningMaterial }));
vi.mock("@/shared/ui/primitives/toast", () => ({ toast: api.toast }));
let pages: { slideId: string; slideNumber: number; originalText: string; ttsText: string; audioVersions: never[] }[];
beforeEach(() => {
 vi.clearAllMocks(); sessionStorage.clear();
 api.getMaterialPlacement.mockResolvedValue({ topic: { topicId: "topic-1", topicName: "Trees and hierarchies", subjectId: "subject-1" }, subject: { subjectId: "subject-1", subjectCode: "CSD201", subjectNameEn: "Data Structures and Algorithms" } });
 pages = [1, 2].map((number) => ({ slideId: `page-${number}`, slideNumber: number, originalText: `Original ${number}`, ttsText: `Original ${number}`, audioVersions: [] }));
 api.getMaterialTtsSlides.mockImplementation(async () => pages.map((page) => ({ ...page })));
 api.getMaterialAudioInfo.mockResolvedValue({ title: "Test document", fileName: "test.pdf", materialType: "pdf", status: "Draft" });
 api.getMaterialFileLink.mockResolvedValue({ url: null }); api.getMaterialTtsOptions.mockResolvedValue({ voiceId: "voice", synthesisSpeed: 1 }); api.getMaterialTtsAgents.mockResolvedValue([]); api.getSlideAudioVersions.mockResolvedValue([]);
 api.updateSlideTtsText.mockImplementation(async (slideId, text) => { pages = pages.map((page) => page.slideId === slideId ? { ...page, ttsText: text } : page); });
 api.generateSlideAudio.mockResolvedValue({ jobId: "job-1", status: "Pending" }); api.getMaterialTtsJob.mockResolvedValue({ jobId: "job-1", status: "Pending" });
 api.generateMaterialAudio.mockResolvedValue({ batchId: "batch-1", jobs: [] }); api.getMaterialTtsBatch.mockResolvedValue({ batchId: "batch-1", jobs: [] });
});
function view() {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
 const router = createMemoryRouter([{ path: "/lecturer/materials/:materialId/audio", element: <MaterialAudioStudioRoute /> }], { initialEntries: ["/lecturer/materials/material-1/audio"] });
 const result = render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
 return { ...result, client };
}
it("confirms publish immediately while the refresh waits and keeps the published status", async () => {
 api.getMaterialTtsSlides.mockResolvedValue(pages.map(page => ({ ...page, publishedAudioId: `approved-${page.slideId}` })));
 api.publishLearningMaterial.mockResolvedValue(undefined);
 view();
 const publish = await screen.findByRole("button", { name: "Publish material" });
 await waitFor(() => expect(publish).toBeEnabled());
 // A slow or temporarily stale GET must not delay confirmation of a successful PATCH.
 let finishRefresh!: (value: object) => void;
 api.getMaterialAudioInfo.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
 await userEvent.click(publish);
 await waitFor(() => expect(api.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Material published", variant: "success" })));
 expect(within(screen.getByRole("status", { name: "Publication status" })).getByText("Published")).toBeInTheDocument();
 expect(screen.getByRole("button", { name: "Material published" })).toBeDisabled();
 await act(async () => finishRefresh({ title: "Test document", fileName: "test.pdf", materialType: "pdf", status: "Draft" }));
 expect(within(screen.getByRole("status", { name: "Publication status" })).getByText("Published")).toBeInTheDocument();
 expect(api.publishLearningMaterial).toHaveBeenCalledWith("material-1");
});

it("shows an already published material after reopening without another publish request", async () => {
 api.getMaterialAudioInfo.mockResolvedValue({ title: "Published lesson", fileName: "test.pdf", materialType: "pdf", status: "Published" });
 const first = view();
 expect(await screen.findByRole("button", { name: "Material published" })).toBeDisabled();
 expect(within(screen.getByRole("status", { name: "Publication status" })).getByText("Published")).toBeInTheDocument();
 first.unmount(); view();
 expect(await screen.findByRole("button", { name: "Material published" })).toBeDisabled();
 expect(api.publishLearningMaterial).not.toHaveBeenCalled();
 expect(api.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Material published" }));
});

it("keeps the draft status and allows retry when publishing fails", async () => {
 api.getMaterialTtsSlides.mockResolvedValue(pages.map(page => ({ ...page, publishedAudioId: `approved-${page.slideId}` })));
 api.publishLearningMaterial.mockRejectedValue(new Error("Publish failed"));
 view();
 const publish = await screen.findByRole("button", { name: "Publish material" });
 await waitFor(() => expect(publish).toBeEnabled());
 await userEvent.click(publish);
 await waitFor(() => expect(api.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Material could not be published", variant: "error" })));
 expect(within(screen.getByRole("status", { name: "Publication status" })).getByText("Draft")).toBeInTheDocument();
 expect(publish).toBeEnabled();
 expect(api.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Material published" }));
});
it("saves edited narration before generating and restores the saved content after remount", async () => {
 const first = view(); const editor = await screen.findByRole("textbox", { name: "Editable narration text for Page 1" });
 fireEvent.change(editor, { target: { value: "Edited text\nwith exact spacing." } });
 await userEvent.click(screen.getByRole("button", { name: "Generate audio" }));
 await waitFor(() => expect(api.generateSlideAudio).toHaveBeenCalledWith("page-1", expect.objectContaining({ text: "Edited text\nwith exact spacing." })));
 expect(api.updateSlideTtsText.mock.invocationCallOrder[0]).toBeLessThan(api.generateSlideAudio.mock.invocationCallOrder[0]);
 first.unmount(); view(); expect(await screen.findByRole("textbox", { name: "Editable narration text for Page 1" })).toHaveValue("Edited text\nwith exact spacing.");
});
it("keeps drafts per page through switches and background refresh and saves all drafts before a batch", async () => {
 const { client } = view();
 fireEvent.change(await screen.findByRole("textbox", { name: "Editable narration text for Page 1" }), { target: { value: "Draft one" } });
 await userEvent.click(screen.getByRole("button", { name: /Page 2,/ }));
 fireEvent.change(screen.getByRole("textbox", { name: "Editable narration text for Page 2" }), { target: { value: "Draft two" } });
 await act(async () => { await client.invalidateQueries({ queryKey: ["material-tts", "slides", "material-1"] }); });
 expect(screen.getByRole("textbox", { name: "Editable narration text for Page 2" })).toHaveValue("Draft two");
 await userEvent.click(screen.getByRole("button", { name: /Page 1,/ }));
 expect(screen.getByRole("textbox", { name: "Editable narration text for Page 1" })).toHaveValue("Draft one");
 await userEvent.click(screen.getByRole("button", { name: "Generate all audio" }));
 await waitFor(() => expect(api.generateMaterialAudio).toHaveBeenCalled());
 expect(api.updateSlideTtsText).toHaveBeenCalledWith("page-1", "Draft one"); expect(api.updateSlideTtsText).toHaveBeenCalledWith("page-2", "Draft two");
 expect(api.updateSlideTtsText.mock.invocationCallOrder[1]).toBeLessThan(api.generateMaterialAudio.mock.invocationCallOrder[0]);
});
it("does not generate audio when narration could not be saved", async () => {
 api.updateSlideTtsText.mockRejectedValue(new Error("Save failed")); view();
 fireEvent.change(await screen.findByRole("textbox", { name: "Editable narration text for Page 1" }), { target: { value: "Keep this correction" } });
 await userEvent.click(screen.getByRole("button", { name: "Generate audio" }));
 await waitFor(() => expect(api.updateSlideTtsText).toHaveBeenCalled());
 expect(api.generateSlideAudio).not.toHaveBeenCalled();
 expect(screen.getByRole("textbox", { name: "Editable narration text for Page 1" })).toHaveValue("Keep this correction");
});

it("shows the saved text of each audio version without overwriting the current draft", async () => {
 api.getSlideAudioVersions.mockResolvedValue([
  { audioId: "v1", version: 1, textSnapshot: "Original version one", status: "READY_FOR_REVIEW", speed: 1, createdAt: "2026-12-07T01:00:00Z" },
  { audioId: "v2", version: 2, textSnapshot: "Edited version two", status: "READY_FOR_REVIEW", speed: 1, createdAt: "2026-12-07T02:00:00Z" },
  { audioId: "legacy", version: 3, textSnapshot: null, status: "READY_FOR_REVIEW", speed: 1, createdAt: "2026-12-07T03:00:00Z" },
 ]);
 api.getSlideAudioPlayback.mockResolvedValue({ url: "https://example.test/version-one.mp3" });
 const first = view();
 expect(screen.queryByRole("button", { name: "View text" })).not.toBeInTheDocument();
 fireEvent.change(await screen.findByRole("textbox", { name: "Editable narration text for Page 1" }), { target: { value: "Unsaved current draft" } });
 await userEvent.click(await screen.findByRole("button", { name: "Version 1" }));
 expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 1" })).toHaveTextContent("Original version one");
 expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 1" })).toHaveAttribute("aria-readonly", "true");
 expect(screen.queryByRole("button", { name: "Save text" })).not.toBeInTheDocument();
 await userEvent.click(screen.getByRole("button", { name: "Version 2" }));
 expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 2" })).toHaveTextContent("Edited version two");
 await userEvent.click(within(screen.getByText("Version 1").closest("div.rounded-xl") as HTMLElement).getByRole("button", { name: "Preview" }));
 await waitFor(() => expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 1" })).toHaveTextContent("Original version one"));
 expect(api.getSlideAudioPlayback).toHaveBeenCalledWith("page-1", "v1");
 await userEvent.click(screen.getByRole("button", { name: "Version 3" }));
 expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 3" })).toHaveTextContent("");
 expect(screen.getByText(/No text snapshot is available/)).toBeInTheDocument();
 await userEvent.click(screen.getByRole("button", { name: "Edit current narration" }));
 expect(screen.getByRole("textbox", { name: "Editable narration text for Page 1" })).toHaveValue("Unsaved current draft");
 expect(api.updateSlideTtsText).not.toHaveBeenCalled();
 first.unmount(); view();
 await userEvent.click(await screen.findByRole("button", { name: "Version 1" }));
 expect(screen.getByRole("textbox", { name: "Narration text for Page 1, version 1" })).toHaveTextContent("Original version one");
});

it("identifies PPTX slide extraction errors without calling the file a PDF", async () => {
 const { ApiFailure } = await import("@/api/client");
 api.getMaterialAudioInfo.mockResolvedValue({ title: "Slides", fileName: "lesson.pptx", materialType: "pptx", status: "Draft" });
 api.getMaterialTtsSlides.mockRejectedValue(new ApiFailure({ kind: "server", status: 400 }, "No PDF pages found"));
 view();
 expect(await screen.findByText("Slides aren't available yet")).toBeInTheDocument();
 expect(screen.getByText(/server has not provided any slides for this PPTX file/)).toBeInTheDocument();
 expect(screen.queryByText(/This PDF/)).not.toBeInTheDocument();
 expect(screen.getByRole("button", { name: "Generate all audio" })).toBeDisabled();
});

it("opens PPTX slide narration when the server returns extracted slides", async () => {
 api.getMaterialAudioInfo.mockResolvedValue({ title: "Slides", fileName: "lesson.pptx", materialType: "pptx", status: "Draft" });
 api.getMaterialTtsSlides.mockResolvedValue(pages.map(page => ({ ...page, unitKind: "slide" })));
 view();
 expect(await screen.findByRole("textbox", { name: "Editable narration text for Slide 1" })).toBeInTheDocument();
 expect(screen.getByRole("button", { name: "Generate audio" })).toBeEnabled();
});


it("repairs a legacy PPTX with the new missing-slides response and reloads narration", async () => {
 const { ApiFailure } = await import("@/api/client");
 api.getMaterialAudioInfo.mockResolvedValue({ title: "Slides", fileName: "lesson.pptx", materialType: "PPTX", status: "Draft" });
 api.getMaterialTtsSlides.mockRejectedValue(new ApiFailure({ kind: "not_found" }, "No extracted pages or slides found for this material."));
 api.replaceLearningMaterialFile.mockImplementation(async () => {
  api.getMaterialTtsSlides.mockResolvedValue(pages.map(page => ({ ...page, unitKind: "Slide" })));
 });
 view();
 expect(await screen.findByText("Slides aren't available yet")).toBeInTheDocument();
 const file = new File(["test"], "lesson.pptx", { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
 await userEvent.upload(screen.getByLabelText("Re-upload material file"), file);
 await waitFor(() => expect(api.replaceLearningMaterialFile).toHaveBeenCalledWith("material-1", file));
 expect(await screen.findByRole("textbox", { name: "Editable narration text for Slide 1" })).toBeInTheDocument();
 expect(screen.queryByText("Slides aren't available yet")).not.toBeInTheDocument();
});

it("keeps a failed repair actionable and does not hide the error", async () => {
 const { ApiFailure } = await import("@/api/client");
 api.getMaterialTtsSlides.mockRejectedValue(new ApiFailure({ kind: "not_found" }, "No extracted pages or slides found for this material."));
 api.replaceLearningMaterialFile.mockRejectedValue(new ApiFailure({ kind: "server", status: 500 }, "File repair failed"));
 view();
 await screen.findByText("Pages aren't available yet");
 await userEvent.upload(screen.getByLabelText("Re-upload material file"), new File(["test"], "test.pdf", { type: "application/pdf" }));
 expect(await screen.findByText(/File repair failed/)).toBeInTheDocument();
 expect(screen.getByLabelText("Re-upload material file")).toBeEnabled();
});

it("keeps extracted pages open when voice configuration fails", async () => {
 const { ApiFailure } = await import("@/api/client");
 api.getMaterialTtsOptions.mockRejectedValue(new ApiFailure({ kind: "server", status: 503 }, "Voice service unavailable"));
 view();
 expect(await screen.findByRole("textbox", { name: "Editable narration text for Page 1" })).toBeInTheDocument();
 expect(screen.queryByText("We couldn't open this material")).not.toBeInTheDocument();
 expect(await screen.findByText(/Voice service unavailable/)).toBeInTheDocument();
 expect(screen.getByRole("button", { name: "Generate all audio" })).toBeDisabled();
 await userEvent.click(screen.getByRole("button", { name: "Retry voice settings" }));
 expect(api.getMaterialTtsOptions.mock.calls.length).toBeGreaterThan(1);
});

it("shows the assigned course and topic using backend placement", async () => {
 api.getMaterialAudioInfo.mockResolvedValue({ materialId: "material-1", title: "Tree notes", fileName: "notes.pdf", materialType: "PDF", topicId: "topic-1" });
 view();
 const information = await screen.findByRole("region", { name: "Material information" });
 expect(await within(information).findByText("CSD201 · Data Structures and Algorithms")).toBeInTheDocument();
 expect(within(information).getByText("Trees and hierarchies")).toBeInTheDocument();
 expect(api.getMaterialPlacement).toHaveBeenCalledWith("topic-1");
});
it("keeps whole-document playback narration in one highlighted surface", async () => {
 const playMedia = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
 const pauseMedia = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
 api.getMaterialTtsSlides.mockResolvedValue([{ slideId: "page-1", slideNumber: 1, ttsText: "Original one.", audioVersions: [{ audioId: "audio-1", version: 1, textSnapshot: "Original one.", status: "APPROVED", createdAt: "2026-12-08T00:00:00Z" }] }]);
 api.getSlideAudioVersions.mockResolvedValue([]);
 api.getSlideAudioPlayback.mockResolvedValue({ url: "https://audio.example/page-1.wav" });
 view();
 const play = await screen.findByRole("button", { name: "Play whole document" });
 await waitFor(() => expect(play).toBeEnabled());
 await userEvent.click(play);
 const narration = await screen.findByRole("textbox", { name: "Narration text for Page 1, version 1" });
 expect(narration).toHaveTextContent("Original one.");
 expect(screen.getAllByRole("textbox", { name: /narration text/i })).toHaveLength(1);
 expect(screen.queryByText("Playback reading guide")).not.toBeInTheDocument();
 playMedia.mockRestore(); pauseMedia.mockRestore();
});

it("tracks two regenerated pages together instead of restoring the first cancelled job", async () => {
 sessionStorage.setItem("material-tts-batch:material-1", "old-batch");
 const cancelled = pages.map(page => ({ jobId: `old-${page.slideId}`, slideId: page.slideId, audioVersion: 1, status: "Cancelled" }));
 api.getMaterialTtsBatch.mockResolvedValue({ batchId: "old-batch", jobs: cancelled });
 api.generateSlideAudio.mockImplementation(async slideId => ({ jobId: `new-${slideId}`, slideId, audioVersion: 2, status: "Pending" }));
 api.getMaterialTtsJob.mockImplementation(async jobId => ({ jobId, slideId: jobId.replace("new-", ""), audioVersion: 2, status: "Pending" }));
 view();
 await screen.findByRole("textbox", { name: "Editable narration text for Page 1" });
 await userEvent.click(screen.getByRole("button", { name: "Generate audio" }));
 await waitFor(() => expect(api.generateSlideAudio).toHaveBeenCalledTimes(1));
 await userEvent.click(screen.getByRole("button", { name: /Page 2,/ }));
 await screen.findByRole("textbox", { name: "Editable narration text for Page 2" });
 await userEvent.click(screen.getByRole("button", { name: "Generate audio" }));
 await waitFor(() => {
  const jobs = screen.getByLabelText("Audio jobs by page");
  expect(within(jobs).getAllByText("Pending", { exact: false })).toHaveLength(2);
  expect(within(jobs).queryByText("Cancelled", { exact: false })).not.toBeInTheDocument();
 });
});
