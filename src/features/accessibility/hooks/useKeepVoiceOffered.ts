import { useEffect } from "react";
import { updateAccessibilityProfile } from "@/api/accessibility";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { noticeMoved, studentVoicesAndThemes } from "@/lib/a11y/voicesAndThemesPolicy";
import { clampSpeed, resolveVoice } from "@/shared/a11y/voicesAndThemes";
import { vi } from "@/shared/strings/vi";
import { useEnglishVoices, useViVoices } from "./useViVoices";

/**
 * Keeps the student's voice and speed inside what LearnAble offers (UC-62).
 * A chosen voice that is no longer offered moves to the default one: the
 * student is told, and the account keeps the new choice. A speed outside the
 * allowed range moves to its nearest end. A voice that is simply not installed
 * on this device is left alone, since it may be on the student's other device.
 */
export function useKeepVoiceOffered() {
  const english = useEnglishVoices();
  const vietnamese = useViVoices();
  const voiceUri = useTtsStore((state) => state.voiceUri);
  const rate = useTtsStore((state) => state.rate);
  const setVoiceUri = useTtsStore((state) => state.setVoiceUri);
  const setRate = useTtsStore((state) => state.setRate);

  useEffect(() => {
    const allowedRate = clampSpeed(studentVoicesAndThemes(), rate);
    if (allowedRate !== rate) setRate(allowedRate);
  }, [rate, setRate]);

  useEffect(() => {
    if (!voiceUri) return;
    const voices = [...english, ...vietnamese];
    const saved = voices.find((voice) => voice.voiceURI === voiceUri);
    if (!saved) return;
    const language = saved.lang.toLowerCase().startsWith("vi") ? "vi-VN" : "en-US";
    const { voice, moved } = resolveVoice(studentVoicesAndThemes(), voices, language, voiceUri);
    if (!moved) return;
    const next = voice?.voiceURI ?? null;
    setVoiceUri(next);
    const { rate: currentRate } = useTtsStore.getState();
    // Guests and failed saves keep the move in this browser; the next save carries it.
    updateAccessibilityProfile({ ttsVoiceUri: next, ttsRate: clampSpeed(studentVoicesAndThemes(), currentRate) }).catch(() => {});
    noticeMoved(vi.a11ySettings.voiceMoved(saved.name, voice?.name ?? vi.a11ySettings.deviceVoice));
  }, [english, vietnamese, voiceUri, setVoiceUri]);
}
