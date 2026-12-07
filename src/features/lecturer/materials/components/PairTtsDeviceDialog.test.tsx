import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LecturerSidebar } from "../../shell/LecturerSidebar";
import { PairTtsDeviceDialog } from "./PairTtsDeviceDialog";
const api = vi.hoisted(() => ({ getMaterialTtsAgents: vi.fn(async () => []), getMaterialTtsOptions: vi.fn(async () => ({ modelVersion: "model-1" })), registerMaterialTtsAgent: vi.fn(async () => ({ agentId: "agent-1", token: "private-token", expiresAt: "2026-12-06T20:00:00Z" })), revokeMaterialTtsAgent: vi.fn() }));
vi.mock("@/api/materialTts", () => api);
vi.mock("@/api/notifications", () => ({ getUnreadNotificationCount: vi.fn(async () => ({ unreadCount: 0 })) }));
function Surface({ collapsed }: { collapsed: boolean }) {
  const location = useLocation();
  return <><output aria-label="Current page">{location.pathname}{location.search}</output><input aria-label="Unsaved page content" defaultValue="Keep my draft" /><LecturerSidebar activePath={location.pathname} user={{ id: "l1", fullName: "Lecturer", email: "lecturer@example.com", role: "Lecturer" }} onSignOut={() => {}} onUnavailable={() => {}} collapsed={collapsed} /><PairTtsDeviceDialog /></>;
}
it.each([false, true])("opens pairing on the current page and preserves its filters and form (collapsed=%s)", async (collapsed) => {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/lecturer/questions/exam?subject=s1"]}><Surface collapsed={collapsed} /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link", { name: "Pair TTS Device" }));
  expect(await screen.findByRole("dialog", { name: "Pair your audio device" })).toBeInTheDocument();
  expect(screen.getByLabelText("Current page")).toHaveTextContent("/lecturer/questions/exam?subject=s1&pair=1");
  await user.type(screen.getByLabelText("Device name"), "My laptop");
  await user.click(screen.getByRole("button", { name: "Register device" }));
  await waitFor(() => expect(api.registerMaterialTtsAgent).toHaveBeenCalledWith("My laptop", "model-1"));
  expect(await screen.findByLabelText("Agent ID")).toHaveValue("agent-1");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByLabelText("Current page")).toHaveTextContent("/lecturer/questions/exam?subject=s1");
  expect(screen.getByLabelText("Unsaved page content")).toHaveValue("Keep my draft");
});
