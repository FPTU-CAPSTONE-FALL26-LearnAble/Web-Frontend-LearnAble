import { useEffect } from "react";
import { Link } from "react-router";
import { Keyboard } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/shared/ui/primitives/card";
import { Button } from "@/shared/ui/primitives/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/primitives/radio-group";
import { Label } from "@/shared/ui/primitives/label";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { getLocale } from "@/shared/strings/catalog";
import { confirmAction, playCue, speak, useFeedbackStore, type TypingEchoMode } from "@/lib/a11y/feedback";
import { ContrastThemePicker } from "@/features/accessibility/components/ContrastThemePicker";
import {
  TextSizeSelect,
  useSaveStatus,
} from "@/features/accessibility/components/DisplayControls";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { studentVoicesAndThemes } from "@/lib/a11y/voicesAndThemesPolicy";
import { allowedDeviceVoices, clampSpeed, resolveVoice, speedSteps } from "@/shared/a11y/voicesAndThemes";
import { useEnglishVoices, useViVoices } from "@/features/accessibility/hooks/useViVoices";
import {
  useAccessibilityProfile,
  useUpdateAccessibilityProfile,
} from "@/features/accessibility/api/useAccessibilityProfile";


/** SCR-02 — FR-02 */
export function AccessibilitySettingsRoute() {
  useRouteAnnouncer(vi.a11ySettings.pageTitle, vi.a11ySettings.title);

  // Voices for the interface language; the other language's voices are listed but cannot be chosen.
  const englishVoices = useEnglishVoices();
  const vietnameseVoices = useViVoices();
  const inVietnamese = getLocale() === "vi";
  // Only the voices and speeds LearnAble offers (UC-62).
  const policy = studentVoicesAndThemes();
  const language = inVietnamese ? "vi-VN" : "en-US";
  const deviceVoices = inVietnamese ? vietnameseVoices : englishVoices;
  const voices = allowedDeviceVoices(policy, deviceVoices, language);
  const otherVoices = allowedDeviceVoices(policy, inVietnamese ? englishVoices : vietnameseVoices, inVietnamese ? "en-US" : "vi-VN");
  const rates = speedSteps(policy).map(String);
  const { voiceUri, rate, setVoiceUri, setRate } = useTtsStore();
  const profileQuery = useAccessibilityProfile();
  const updateMutation = useUpdateAccessibilityProfile();
  const textSizeSave = useSaveStatus();
  const feedback = useFeedbackStore();

  // Đồng bộ hồ sơ server → store cục bộ lần đầu tải
  useEffect(() => {
    if (profileQuery.data) {
      setVoiceUri(profileQuery.data.ttsVoiceUri);
      setRate(clampSpeed(studentVoicesAndThemes(), profileQuery.data.ttsRate));
    }
  }, [profileQuery.data, setVoiceUri, setRate]);

  // Saved Vietnamese preferences remain supported but cannot activate during the English-only policy.
  const selectedVoice = resolveVoice(policy, deviceVoices, language, voiceUri).voice;

  useEffect(() => {
    const activeUri = selectedVoice?.voiceURI ?? null;
    if (voiceUri !== activeUri) setVoiceUri(activeUri);
  }, [selectedVoice, voiceUri, setVoiceUri]);

  const preview = () => {
    if (!selectedVoice) return;
    const utterance = new SpeechSynthesisUtterance(vi.a11ySettings.ttsPreviewText);
    utterance.voice = selectedVoice;
    utterance.lang = selectedVoice.lang;
    utterance.rate = rate;
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  };

  // Each switch answers in the way it controls, so the student hears what changed.
  // The store updates at once, so turning one on is confirmed by the new setting itself;
  // turning one off is confirmed one last time in the way just turned off.
  const setSounds = (on: boolean) => {
    feedback.setSounds(on);
    if (!on) playCue("cancel", true);
    confirmAction(on ? vi.a11ySettings.feedbackSoundsOn : vi.a11ySettings.feedbackSoundsOff, {
      cue: on ? "done" : "cancel",
    });
  };
  const setSpeak = (on: boolean) => {
    feedback.setSpeak(on);
    const message = on ? vi.a11ySettings.feedbackSpeakOn : vi.a11ySettings.feedbackSpeakOff;
    confirmAction(message, { cue: on ? "done" : "cancel" });
    if (!on) speak(message, { force: true, interrupt: true });
  };

  const setTypingEcho = (mode: TypingEchoMode) => {
    feedback.setTypingEcho(mode);
    confirmAction(vi.a11ySettings.typingEchoSaved(vi.a11ySettings.typingEchoOptions[mode]), {
      cue: mode === "off" ? "cancel" : "done",
    });
  };

  const save = () => {
    updateMutation.mutate(
      { ttsVoiceUri: selectedVoice?.voiceURI ?? null, ttsRate: rate },
      { onSuccess: () => confirmAction(vi.a11ySettings.saved) },
    );
  };

  return (
    // One centred reading column: heading, intro and both cards share the same width.
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight">
          {vi.a11ySettings.title}
        </h1>
        <p className="text-xl">{vi.a11ySettings.intro}</p>
      </header>

      <Card>
        <CardHeader>
          <h2 className="text-2xl font-extrabold tracking-tight">{vi.a11ySettings.themeSection}</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-6 text-base">
            <p className="text-muted-foreground">{vi.a11ySettings.themeHint}</p>
            <TextSizeSelect idPrefix="settings" onSave={textSizeSave.track} />
            {textSizeSave.failed ? (
              <p role="alert" className="text-destructive">
                {vi.a11ySettings.card.saveFailed}
              </p>
            ) : null}
            <ContrastThemePicker />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-2xl font-extrabold tracking-tight">{vi.a11ySettings.feedbackSection}</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 text-base">
            <p className="text-muted-foreground">{vi.a11ySettings.feedbackHint}</p>
            {(
              [
                ["feedback-sounds", feedback.sounds, setSounds, vi.a11ySettings.feedbackSounds, vi.a11ySettings.feedbackSoundsHint],
                ["feedback-speak", feedback.speak, setSpeak, vi.a11ySettings.feedbackSpeak, vi.a11ySettings.feedbackSpeakHint],
              ] as const
            ).map(([id, checked, onChange, label, hint]) => (
              // The whole row is the target, so it is far larger than 44×44 px.
              <label
                key={id}
                htmlFor={id}
                className="flex min-h-14 cursor-pointer items-start gap-4 rounded-md border-2 border-border p-4 hover:border-foreground hover:bg-muted has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <Checkbox
                  id={id}
                  className="mt-1"
                  checked={checked}
                  // It confirms itself in the way it controls (setSounds / setSpeak).
                  data-feedback="self"
                  // Named by its title alone; the hint is its description.
                  aria-labelledby={`${id}-label`}
                  aria-describedby={`${id}-hint`}
                  onCheckedChange={(value) => onChange(value === true)}
                />
                <span className="flex flex-col gap-1">
                  <span id={`${id}-label`} className="text-lg font-bold">
                    {label}
                  </span>
                  <span id={`${id}-hint`} className="text-muted-foreground">
                    {hint}
                  </span>
                </span>
              </label>
            ))}
            <fieldset className="flex flex-col gap-3" aria-describedby="typing-echo-hint">
              <legend className="mb-1 text-lg font-bold">{vi.a11ySettings.typingEcho}</legend>
              <p id="typing-echo-hint" className="text-muted-foreground">
                {vi.a11ySettings.typingEchoHint}
              </p>
              <RadioGroup
                value={feedback.typingEcho}
                onValueChange={(value) => setTypingEcho(value as TypingEchoMode)}
              >
                {(["both", "characters", "off"] as const).map((mode) => (
                  <div key={mode} className="flex min-h-[44px] items-center gap-3">
                    {/* It confirms itself in its own words (setTypingEcho). */}
                    <RadioGroupItem id={`typing-echo-${mode}`} value={mode} data-feedback="self" />
                    <Label htmlFor={`typing-echo-${mode}`} className="cursor-pointer">
                      {vi.a11ySettings.typingEchoOptions[mode]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-2xl font-extrabold tracking-tight">{vi.a11ySettings.ttsSection}</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-6 text-base">
            <p className="text-muted-foreground">{vi.a11ySettings.englishOnly}</p>
            {deviceVoices.length === 0 ? <p className="text-warning-foreground">{vi.a11ySettings.noEnVoice}</p> : null}
            {deviceVoices.length > 0 && voices.length === 0 ? <p className="text-warning-foreground">{vi.a11ySettings.noAllowedVoice}</p> : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="tts-voice-select">{vi.a11ySettings.ttsVoice}</Label>
              <Select value={selectedVoice?.voiceURI} onValueChange={setVoiceUri}>
                <SelectTrigger id="tts-voice-select"><SelectValue placeholder={vi.a11ySettings.ttsVoice} /></SelectTrigger>
                <SelectContent>
                  {voices.map((voice) => <SelectItem key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</SelectItem>)}
                  {otherVoices.map((voice) => <SelectItem key={voice.voiceURI} value={voice.voiceURI} disabled>{voice.name} — {vi.a11ySettings.unavailable}</SelectItem>)}
                  {otherVoices.length === 0 ? <SelectItem value="vi-unavailable" disabled>{vi.a11ySettings.vietnameseUnavailable}</SelectItem> : null}
                </SelectContent>
              </Select>
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 font-medium">{vi.a11ySettings.ttsRate}</legend>
              <RadioGroup value={String(rate)} onValueChange={(v) => setRate(Number(v))}>
                {rates.map((r) => (
                  <div key={r} className="flex min-h-[44px] items-center gap-3">
                    <RadioGroupItem id={`rate-${r}`} value={r} />
                    <Label htmlFor={`rate-${r}`} className="cursor-pointer">
                      {vi.a11ySettings.ttsRateValue(r)}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>

            <div className="flex gap-3">
              <Button variant="secondary" onClick={preview} disabled={!selectedVoice}>
                {vi.a11ySettings.ttsPreview}
              </Button>
              <Button onClick={save} disabled={updateMutation.isPending || !selectedVoice}>
                {vi.common.save}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-2xl font-extrabold tracking-tight">{vi.shortcuts.settingsSection}</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-start gap-4">
            <p className="text-lg">{vi.shortcuts.settingsHint}</p>
            <Button asChild variant="secondary">
              <Link to="/settings/shortcuts">
                <Keyboard aria-hidden />
                {vi.shortcuts.settingsLink}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
