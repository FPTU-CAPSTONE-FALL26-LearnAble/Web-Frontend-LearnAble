import { renderHook, waitFor } from "@testing-library/react";
import { updateAccessibilityProfile } from "@/api/accessibility";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { noticeMoved, setStudentVoicesAndThemes } from "@/lib/a11y/voicesAndThemesPolicy";
import { BUILT_IN_VOICES_AND_THEMES } from "@/shared/a11y/voicesAndThemes";
import { useKeepVoiceOffered } from "./useKeepVoiceOffered";

vi.mock("@/api/accessibility", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/accessibility")>()),
  updateAccessibilityProfile: vi.fn(async () => ({})),
}));

vi.mock("@/lib/a11y/voicesAndThemesPolicy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/a11y/voicesAndThemesPolicy")>()),
  noticeMoved: vi.fn(),
}));

const hoaiMy = { voiceURI: "hoaimy", name: "Microsoft HoaiMy Online", lang: "vi-VN", default: false, localService: false };
const linh = { voiceURI: "linh", name: "Linh", lang: "vi-VN", default: false, localService: true };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [hoaiMy, linh],
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    cancel: vi.fn(),
    speak: vi.fn(),
  });
});

afterEach(() => setStudentVoicesAndThemes(null));

it("moves a voice that is no longer offered, saves it and tells the student", async () => {
  setStudentVoicesAndThemes({
    ...BUILT_IN_VOICES_AND_THEMES,
    voices: BUILT_IN_VOICES_AND_THEMES.voices.map((v) => (v.voiceKey === "vi-hoaimy" ? { ...v, isActive: false } : v)),
    defaultVoiceKey: "vi-linh",
    speed: { min: 0.5, max: 1.5, default: 1 },
  });
  useTtsStore.setState({ voiceUri: "hoaimy", rate: 2 });
  renderHook(() => useKeepVoiceOffered());

  await waitFor(() => expect(useTtsStore.getState().voiceUri).toBe("linh"));
  expect(useTtsStore.getState().rate).toBe(1.5);
  expect(updateAccessibilityProfile).toHaveBeenCalledWith(expect.objectContaining({ ttsVoiceUri: "linh" }));
  expect(noticeMoved).toHaveBeenCalledTimes(1);
});

it("leaves an offered voice alone", async () => {
  useTtsStore.setState({ voiceUri: "hoaimy", rate: 1 });
  renderHook(() => useKeepVoiceOffered());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(useTtsStore.getState().voiceUri).toBe("hoaimy");
  expect(noticeMoved).not.toHaveBeenCalled();
});
