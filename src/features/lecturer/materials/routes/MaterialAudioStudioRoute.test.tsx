import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MaterialAudioStudioRoute } from "./MaterialAudioStudioRoute";
const api = vi.hoisted(() => ({
 getMaterialTtsSlides: vi.fn(), getMaterialAudioInfo: vi.fn(), getMaterialFileLink: vi.fn(), getMaterialTtsOptions: vi.fn(), getMaterialTtsAgents: vi.fn(), getSlideAudioVersions: vi.fn(),
 updateSlideTtsText: vi.fn(), generateSlideAudio: vi.fn(), regenerateSlideAudio: vi.fn(), generateMaterialAudio: vi.fn(), getMaterialTtsJob: vi.fn(), getMaterialTtsBatch: vi.fn(),
 approveSlideAudio: vi.fn(), cancelMaterialTtsJob: vi.fn(), getSlideAudioPlayback: vi.fn(),
}));
vi.mock("@/api/materialTts", () => api);
let pages: { slideId: string; slideNumber: number; originalText: string; ttsText: string; audioVersions: never[] }[];
beforeEach(() => {
 vi.clearAllMocks(); sessionStorage.clear();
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
