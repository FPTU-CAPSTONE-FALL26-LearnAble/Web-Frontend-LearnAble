import { announce } from "@/shared/a11y/announcer";
import {
  BUILT_IN_VOICES_AND_THEMES,
  type VoicesAndThemesConfig,
} from "@/shared/a11y/voicesAndThemes";
import { toast } from "@/shared/ui/primitives/toast";

/**
 * The voice and theme configuration students follow (UC-62, UC-73). The
 * server does not publish one yet, so it is the configuration built into the
 * apps; `setStudentVoicesAndThemes` replaces it once there is one to read.
 */
let configuration: VoicesAndThemesConfig = BUILT_IN_VOICES_AND_THEMES;

export const studentVoicesAndThemes = (): VoicesAndThemesConfig => configuration;

export function setStudentVoicesAndThemes(next: VoicesAndThemesConfig | null) {
  configuration = next ?? BUILT_IN_VOICES_AND_THEMES;
}

/** Tells the student their voice or theme was replaced: on screen and to the screen reader. */
export function noticeMoved(message: string) {
  toast({ title: message, variant: "info" });
  announce(message);
}
