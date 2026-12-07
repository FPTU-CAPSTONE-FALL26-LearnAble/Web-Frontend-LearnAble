import { render, screen, fireEvent } from "@testing-library/react";
import { ScenarioAudioPlayer } from "./ScenarioAudioPlayer";

it("plays the ready scenario and requests a fresh link without regeneration", () => {
 const refresh = vi.fn();
 const { rerender } = render(<ScenarioAudioPlayer audio={{ status: "Ready", audio: { url: "https://audio.example/scenario.wav" } }} refreshing={false} onRefresh={refresh} />);
 const player = screen.getByLabelText("Shared scenario audio");
 expect(player).toHaveAttribute("src", "https://audio.example/scenario.wav");
 expect(player).toHaveAttribute("controls");
 expect(player).not.toHaveAttribute("autoplay");
 fireEvent.error(player);
 expect(screen.getByRole("alert")).toHaveTextContent("may have expired");
 fireEvent.click(screen.getByRole("button", { name: "Refresh audio link" }));
 expect(refresh).toHaveBeenCalledTimes(1);
 rerender(<ScenarioAudioPlayer audio={{ status: "Ready", audio: { url: "https://audio.example/new.wav" } }} refreshing={false} onRefresh={refresh} />);
 expect(screen.getByLabelText("Shared scenario audio")).toHaveAttribute("src", "https://audio.example/new.wav");
 expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("does not show a player for a queued scenario", () => {
 render(<ScenarioAudioPlayer audio={{ status: "Pending", audio: null }} refreshing={false} onRefresh={vi.fn()} />);
 expect(screen.queryByRole("region", { name: "Scenario audio player" })).not.toBeInTheDocument();
});
it.each([null, {}, { url: "javascript:alert(1)" }])("handles missing or invalid audio links", (audio) => {
 render(<ScenarioAudioPlayer audio={{ status: "Ready", audio }} refreshing={true} onRefresh={vi.fn()} />);
 expect(screen.queryByLabelText("Shared scenario audio")).not.toBeInTheDocument();
 expect(screen.getByRole("alert")).toHaveTextContent("no playable link");
 expect(screen.getByRole("button", { name: "Refreshing…" })).toBeDisabled();
});
