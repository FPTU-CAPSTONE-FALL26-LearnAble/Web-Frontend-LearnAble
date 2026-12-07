import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { AccessibilitySettingsRoute } from "./AccessibilitySettingsRoute";
import { listenForAnnouncements, useFeedbackStore } from "@/lib/a11y/feedback";
import { onAnnounce } from "@/shared/a11y/announcer";

const english: SpeechSynthesisVoice = { voiceURI: "en-voice", name: "English voice", lang: "en-US", default: true, localService: true };
const vietnamese: SpeechSynthesisVoice = { voiceURI: "vi-voice", name: "Vietnamese voice", lang: "vi-VN", default: false, localService: true };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("makes saved Vietnamese voices unavailable while previewing and saving an English voice", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const speak = vi.fn();
  vi.stubGlobal("speechSynthesis", { getVoices: () => [english, vietnamese], addEventListener: vi.fn(), removeEventListener: vi.fn(), cancel: vi.fn(), speak });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  // The deployed preferences envelope: a saved Vietnamese voice.
  const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { voiceCode: "vi-voice", speechRate: 1 } })));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><main><AccessibilitySettingsRoute /></main></MemoryRouter></QueryClientProvider>);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await waitFor(() => expect(JSON.parse(localStorage.getItem("learnable.tts")!).state.voiceUri).toBe("en-voice"));
  expect(screen.getByText(/To use a Vietnamese voice, switch the language/i)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Preview voice" }));
  expect(speak).toHaveBeenCalledWith(expect.objectContaining({ lang: "en-US", voice: english }));
  fireEvent.click(screen.getByRole("combobox", { name: "Voice" }));
  expect(await screen.findByRole("option", { name: /Vietnamese voice/ })).toHaveAttribute("aria-disabled", "true");
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: "PUT", body: JSON.stringify({ voiceCode: "en-voice", speechRate: 1 }) })));
});

it("turns spoken confirmations on and off, confirming each change aloud, with sounds on by default", async () => {
  const speak = vi.fn();
  vi.stubGlobal("speechSynthesis", { getVoices: () => [english], addEventListener: vi.fn(), removeEventListener: vi.fn(), cancel: vi.fn(), speak });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true, data: {} }))));
  const stopListening = listenForAnnouncements();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><main><AccessibilitySettingsRoute /></main></MemoryRouter></QueryClientProvider>);
  expect(screen.getByRole("checkbox", { name: "Play a short sound after each action" })).toBeChecked();
  const aloud = screen.getByRole("checkbox", { name: "Read confirmations aloud" });
  expect(aloud).not.toBeChecked();
  expect(aloud).toHaveAccessibleDescription(/you will hear each confirmation twice/);
  fireEvent.click(aloud);
  expect(useFeedbackStore.getState().speak).toBe(true);
  expect(speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Confirmations will be read aloud" }));
  fireEvent.click(aloud);
  expect(useFeedbackStore.getState().speak).toBe(false);
  expect(speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Confirmations will not be read aloud" }));
  expect(speak).toHaveBeenCalledTimes(2);
  stopListening();
});

it("chooses how much of the typing is read back, and confirms the choice", async () => {
  vi.stubGlobal("speechSynthesis", { getVoices: () => [english], addEventListener: vi.fn(), removeEventListener: vi.fn(), cancel: vi.fn(), speak: vi.fn() });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true, data: {} }))));
  useFeedbackStore.setState({ typingEcho: "both" });
  const heard: string[] = [];
  const stopHearing = onAnnounce((message) => heard.push(message));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><main><AccessibilitySettingsRoute /></main></MemoryRouter></QueryClientProvider>);
  const group = screen.getByRole("group", { name: "Read back what I type" });
  expect(group).toHaveAccessibleDescription(/Alt and R/);
  expect(screen.getByRole("radio", { name: /whole entry when I pause/ })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Each character only" }));
  expect(useFeedbackStore.getState().typingEcho).toBe("characters");
  expect(heard).toContain("Read back what I type: Each character only");
  stopHearing();
});
