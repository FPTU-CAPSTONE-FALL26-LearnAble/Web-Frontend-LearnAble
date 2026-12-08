import { useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { playCue, speak, useFeedbackStore } from "@/lib/a11y/feedback";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * Spoken confirmations, on or off, from the header of every page: a button
 * next to the audio guide and the Accessibility menu, and the T key. It says
 * which way it went, so the change is heard as well as seen.
 *
 * T is left alone while typing and while a dialog is open; the audio guide
 * handles T itself on its own step.
 */
export function SpeechToggleButton({ className }: { className?: string }) {
  const t = vi.audioGuide;
  const on = useFeedbackStore((state) => state.speak);

  useEffect(() => {
    const toggle = () => {
      const { speak: was, setSpeak } = useFeedbackStore.getState();
      setSpeak(!was);
      playCue(was ? "cancel" : "done", true);
      speak(was ? vi.audioGuide.speechOff : vi.audioGuide.speechOn, { force: true, interrupt: true });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      if (event.key?.toLowerCase() !== "t") return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      toggle();
    };
    const onToggle = () => toggle();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(TOGGLE_EVENT, onToggle);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(TOGGLE_EVENT, onToggle);
    };
  }, []);

  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-keyshortcuts="T"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_EVENT))}
      // It says its own new state.
      data-feedback="self"
      className={cn(
        "inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-foreground px-4 text-lg font-bold whitespace-nowrap hover:bg-foreground hover:text-background",
        className,
      )}
    >
      <Icon aria-hidden className="size-6" strokeWidth={2.5} />
      {/* The word and the icon carry the state. Short on screen; a screen reader hears the full name. */}
      <span aria-hidden>
        {t.speechShort}: {on ? t.on : t.off}
      </span>
      <span className="sr-only">
        {t.toggleSpeech}: {on ? t.on : t.off}
      </span>
      <kbd aria-hidden className="rounded border-2 border-current px-1.5 font-mono text-base">
        T
      </kbd>
    </button>
  );
}

const TOGGLE_EVENT = "learnable:toggle-speech";
