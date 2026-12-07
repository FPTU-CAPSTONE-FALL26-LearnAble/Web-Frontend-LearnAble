import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PptxSlidePreview } from "./PptxSlidePreview";
const mocks = vi.hoisted(() => ({ open: vi.fn(), goToSlide: vi.fn(), destroy: vi.fn(), fetch: vi.fn() }));
vi.mock("@aiden0z/pptx-renderer", () => ({
 RECOMMENDED_ZIP_LIMITS: { maxEntries: 2000 },
 PptxViewer: class { open = mocks.open; goToSlide = mocks.goToSlide; destroy = mocks.destroy; },
}));
beforeEach(() => {
 vi.clearAllMocks();
 mocks.open.mockResolvedValue(undefined); mocks.goToSlide.mockResolvedValue(undefined);
 mocks.fetch.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) });
 vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => vi.unstubAllGlobals());
it("opens the PPTX locally, follows the selected slide without downloading again, and disposes it", async () => {
 const view = render(<PptxSlidePreview url="https://files.test/deck.pptx" slideNumber={2} />);
 await waitFor(() => expect(mocks.goToSlide).toHaveBeenCalledWith(1));
 expect(mocks.open).toHaveBeenCalledWith(expect.any(ArrayBuffer), expect.objectContaining({ renderMode: "slide" }));
 view.rerender(<PptxSlidePreview url="https://files.test/deck.pptx" slideNumber={5} />);
 await waitFor(() => expect(mocks.goToSlide).toHaveBeenLastCalledWith(4));
 expect(mocks.fetch).toHaveBeenCalledTimes(1);
 view.unmount(); expect(mocks.destroy).toHaveBeenCalledTimes(1);
});
it("shows a retryable error for unavailable files and recovers", async () => {
 mocks.fetch.mockResolvedValueOnce({ ok: false, status: 403 });
 render(<PptxSlidePreview url="https://files.test/deck.pptx" slideNumber={1} />);
 expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the original slides");
 await userEvent.click(screen.getByRole("button", { name: "Retry slide preview" }));
 await waitFor(() => expect(mocks.goToSlide).toHaveBeenCalledWith(0));
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("ignores a stale file response after unmount", async () => {
 let finish!: (value: unknown) => void;
 mocks.fetch.mockReturnValue(new Promise(resolve => { finish = resolve; }));
 const view = render(<PptxSlidePreview url="https://files.test/deck.pptx" slideNumber={1} />);
 await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
 view.unmount();
 finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) });
 await Promise.resolve(); await Promise.resolve();
 expect(mocks.open).not.toHaveBeenCalled();
});
