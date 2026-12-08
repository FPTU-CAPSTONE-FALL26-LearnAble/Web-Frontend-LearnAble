import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ScenarioAudioProgress } from "./ScenarioAudioProgress";
it("tracks queued, generating and ready states without invented percentages", () => {
 const props = { onRefresh: vi.fn(), refreshing: false };
 const view = render(<ScenarioAudioProgress {...props} audio={{ status: "Pending", waitingReason: "AGENT_BUSY" }} />);
 expect(screen.getByRole("status")).toHaveTextContent("Queued");
 expect(screen.getByText(/Agent busy/)).toBeInTheDocument();
 view.rerender(<ScenarioAudioProgress {...props} audio={{ status: "Processing", jobId: "job-123" }} />);
 expect(screen.getByRole("status")).toHaveTextContent("Generating");
 expect(screen.getByText(/Agent is generating audio/)).toBeInTheDocument();
 expect(screen.queryByText(/queued for your/)).not.toBeInTheDocument();
 expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
 expect(screen.queryByRole("list", { name: "Scenario audio stages" })).not.toBeInTheDocument();
 expect(screen.queryByText(/Job job-123/)).not.toBeInTheDocument();
 view.rerender(<ScenarioAudioProgress {...props} audio={{ status: "Ready" }} />);
 expect(screen.getByRole("status")).toHaveTextContent("Ready");
 expect(screen.getByText(/Audio is ready/)).toBeInTheDocument();
});
it("explains offline agents and allows refreshing status", async () => {
 const onRefresh = vi.fn();
 render(<ScenarioAudioProgress onRefresh={onRefresh} audio={{ status: "Pending", waitingReason: "AGENT_OFFLINE" }} />);
 expect(screen.getByText(/Open your Local TTS Agent/)).toBeInTheDocument();
 await userEvent.click(screen.getByRole("button", { name: "Refresh scenario audio status" }));
 expect(onRefresh).toHaveBeenCalledTimes(1);
});
it("keeps the last known job visible when a status refresh fails", () => {
 render(<ScenarioAudioProgress onRefresh={vi.fn()} audio={{ status: "Processing" }} error="Connection lost" />);
 expect(screen.getByRole("status")).toHaveTextContent("Generating");
 expect(screen.getByRole("alert")).toHaveTextContent("Connection lost");
});
