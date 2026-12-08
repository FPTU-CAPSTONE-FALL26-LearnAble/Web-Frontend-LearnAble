import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AttemptRecordingsPanel } from "./AttemptRecordingsPanel";
import { getAttemptRecordings, getProctoringPlayback } from "@/api/proctoring";
vi.mock("@/api/proctoring", () => ({ getAttemptRecordings: vi.fn(), getProctoringPlayback: vi.fn(), downloadProctoringSegmentContent: vi.fn() }));
vi.mock("@/api/examOperations", () => ({ getAttemptIntegrity: vi.fn(async () => ({ events: { items: [] } })), reportAttemptIntegrity: vi.fn() }));
beforeEach(() => {
 vi.clearAllMocks();
 vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
 const page = { pageNumber: 1, pageSize: 100, totalCount: 3, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
 vi.mocked(getAttemptRecordings).mockResolvedValue({ ...page, totalCount: 1, items: [{ recordingId: "r1", attemptId: "a1", revision: "r", startedAt: "2026-12-08T00:00:00Z", expiresAt: "2027-01-01T00:00:00Z", uploadDeadlineAt: "2026-12-08T01:00:00Z", segmentDurationSeconds: 60, uploadJitterMaxSeconds: 1, maxSegmentSizeBytes: 10000, maxSegmentsPerRecording: 100, missingSequenceNumbers: [], segments: { ...page, items: [3,1,2].map(sequenceNumber => ({ sequenceNumber, status: "Ready", durationMs: 60000, startedOffsetMs: (sequenceNumber - 1) * 60000, expectedSizeBytes: 100, canDeleteLocalFile: false })) } }] });
 vi.mocked(getProctoringPlayback).mockImplementation(async (_id, sequence) => ({ url: `https://example.test/${sequence}.webm`, requiresAuthentication: false }) as Awaited<ReturnType<typeof getProctoringPlayback>>);
});
afterEach(() => vi.restoreAllMocks());
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AttemptRecordingsPanel attemptId="a1" /></QueryClientProvider>); }
it("plays the next segment in sequence and stops at the end", async () => {
 const { container } = mount();
 fireEvent.click(await screen.findByRole("button", { name: "Play segment 1" }));
 await waitFor(() => expect(container.querySelector("video")).toHaveAttribute("src", "https://example.test/1.webm"));
 fireEvent.ended(container.querySelector("video")!);
 await waitFor(() => expect(container.querySelector("video")).toHaveAttribute("src", "https://example.test/2.webm"));
 fireEvent.ended(container.querySelector("video")!);
 await waitFor(() => expect(container.querySelector("video")).toHaveAttribute("src", "https://example.test/3.webm"));
 fireEvent.ended(container.querySelector("video")!);
 expect(getProctoringPlayback).toHaveBeenCalledTimes(3);
});
it("captures the current video time in an incident report", async () => {
 const { container } = mount();
 fireEvent.click(await screen.findByRole("button", { name: "Play segment 1" }));
 await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
 Object.defineProperty(container.querySelector("video"), "currentTime", { configurable: true, value: 12.5 });
 fireEvent.timeUpdate(container.querySelector("video")!);
 fireEvent.click(screen.getByRole("button", { name: /Report incident for/ }));
 expect(screen.getByText(/segment 1.*00:12/)).toBeInTheDocument();
});
