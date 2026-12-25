import { useId } from "react";
import { vi } from "@/shared/strings/vi";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/primitives/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { Switch } from "@/shared/ui/primitives/switch";
import type { SpeechLanguage } from "@/features/assistant/hooks/useSpeechRecognition";

const t = vi.assistant;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Read each new answer aloud. The route stores it under `learnable.assistant.autoRead`. */
  autoRead: boolean;
  onAutoReadChange: (value: boolean) => void;
  /** Turn-based voice only; a voice call always listens again, so the call screen leaves it out. */
  handsFree?: boolean;
  onHandsFreeChange?: (value: boolean) => void;
  language: SpeechLanguage;
  onLanguageChange: (language: SpeechLanguage) => void;
  liveSupported: boolean;
  speechSupported: boolean;
};

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col">
        <label htmlFor={id} className="min-h-11 py-2 font-semibold">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-muted-foreground">
          {hint}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-describedby={`${id}-hint`}
        className="mt-3"
      />
    </div>
  );
}

/** Assistant settings: read answers aloud, and (without live voice) hands-free listening and language. */
export function OptionsDialog({
  open,
  onOpenChange,
  autoRead,
  onAutoReadChange,
  handsFree,
  onHandsFreeChange,
  language,
  onLanguageChange,
  liveSupported,
  speechSupported,
}: Props) {
  const base = useId();
  const voice = t.voice;
  const showTurnOptions = !liveSupported && speechSupported;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Each setting has its own hint; the dialog needs no description of its own. */}
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t.conversationUi.options}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <SwitchRow
            id={`${base}-auto-read`}
            label={t.autoRead}
            hint={t.autoReadHint}
            checked={autoRead}
            onCheckedChange={onAutoReadChange}
          />
          {showTurnOptions ? (
            <>
              {onHandsFreeChange ? (
                <SwitchRow
                  id={`${base}-hands-free`}
                  label={voice.handsFree}
                  hint={voice.handsFreeHint}
                  checked={handsFree ?? false}
                  onCheckedChange={onHandsFreeChange}
                />
              ) : null}
              <div className="flex flex-col gap-2">
                <label htmlFor={`${base}-language`} className="font-semibold">
                  {voice.language}
                </label>
                <Select value={language} onValueChange={(value) => onLanguageChange(value as SpeechLanguage)}>
                  <SelectTrigger id={`${base}-language`} size="exam" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{voice.language}</SelectLabel>
                      <SelectItem value="vi-VN">{voice.languageVi}</SelectItem>
                      <SelectItem value="en-US">{voice.languageEn}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}
          {!liveSupported && !speechSupported ? (
            <p id="assistant-voice-unsupported">{t.voiceUnsupported}</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
