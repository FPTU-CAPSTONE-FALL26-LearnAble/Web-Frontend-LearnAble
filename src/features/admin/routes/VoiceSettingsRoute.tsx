import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AudioLines,
  Gauge,
  Info,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  getVoicesAndThemes,
  saveVoicesAndThemes,
  type VoicesAndThemes,
} from "@/api/adminSystem";
import {
  CONTRAST_THEMES,
  type ContrastTheme,
} from "@/shared/a11y/contrastTheme";
import {
  ANY_VOICE,
  SPEED_LIMITS,
  availableThemes,
  validateVoicesAndThemes,
  voiceGenders,
  voiceLanguages,
  type ConfigProblem,
  type VoiceOption,
  type VoicesAndThemesConfig,
} from "@/shared/a11y/voicesAndThemes";
import { en } from "@/shared/strings/en";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent } from "@/shared/ui/primitives/card";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Label } from "@/shared/ui/primitives/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/primitives/table";
import { PageHeading, ReadState } from "@/components/workbench/Workbench";
import { ChoiceField, TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { cn } from "@/shared/ui/cn";
import {
  adminKeys,
  useAdminWrite,
  useExpiredAdminSession,
} from "../api/useAdminData";
import { FormDialog } from "../components/AdminSurfaces";
import { formatDateTime } from "../components/SystemSurfaces";

const speedLabel = (value: number) => `${value}×`;
const languageLabel = (code: string) =>
  code === "vi-VN" ? "Vietnamese" : code === "en-US" ? "English (US)" : code;
const themeCopy = (theme: ContrastTheme) => en.a11ySettings.themes[theme];

/** Each problem in words, with how to fix it. */
export function describeProblem(problem: ConfigProblem): string {
  switch (problem.code) {
    case "noVoice":
      return "Make at least one voice available to students.";
    case "defaultVoiceHidden":
      return "Choose a default voice that is available to students.";
    case "languageWithoutVoice":
      return `Keep at least one ${languageLabel(problem.languageCode)} voice available, or content in that language cannot be read aloud.`;
    case "speedOutOfLimits":
      return `Keep every speed between ${speedLabel(SPEED_LIMITS.min)} and ${speedLabel(SPEED_LIMITS.max)}.`;
    case "speedOrder":
      return "Set the speeds so that the minimum is no more than the default, and the default no more than the maximum.";
    case "noTheme":
      return "Make at least one colour theme available to students.";
    case "defaultThemeHidden":
      return "Choose a default theme that is available to students, or make the default theme available.";
  }
}

/** The configuration's problems in words; empty when it can be saved. */
export const validateVoiceSettings = (config: VoicesAndThemesConfig) =>
  validateVoicesAndThemes(config).map(describeProblem);

type VoiceDraft = {
  voiceKey: string;
  displayName: string;
  match: string;
  languageCode: string;
  gender: string;
};
const emptyVoice: VoiceDraft = {
  voiceKey: "",
  displayName: "",
  match: "",
  languageCode: "vi-VN",
  gender: "Female",
};

const toConfig = ({
  voices,
  defaultVoiceKey,
  speed,
  themes,
  defaultTheme,
}: VoicesAndThemes): VoicesAndThemesConfig => ({
  voices,
  defaultVoiceKey,
  speed,
  themes,
  defaultTheme,
});

const keyFor = (draft: VoiceDraft) =>
  `${draft.languageCode.slice(0, 2)}-${draft.displayName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

/** UC-62 and UC-73 (SCR-65) — the voices, reading speeds and colour themes students may choose. */
export function VoiceSettingsRoute() {
  useRouteAnnouncer("Voices and themes · LearnAble Admin", "Voices and themes");
  const settings = useQuery({
    queryKey: adminKeys.list("voice-settings"),
    queryFn: getVoicesAndThemes,
  });
  useExpiredAdminSession(settings.error);
  const [draft, setDraft] = useState<VoicesAndThemesConfig | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceForm, setVoiceForm] = useState<{
    mode: "create" | "edit";
    value: VoiceDraft;
  } | null>(null);
  const [voiceErrors, setVoiceErrors] = useState<string[]>([]);
  const [speedText, setSpeedText] = useState<Record<
    "min" | "default" | "max",
    string
  > | null>(null);

  const current = draft ?? (settings.data ? toConfig(settings.data) : null);
  const builtIn = settings.data?.source === "built-in";
  const dirty = draft !== null;
  const update = (
    change: (config: VoicesAndThemesConfig) => VoicesAndThemesConfig,
  ) => {
    if (!current) return;
    setDraft(change(current));
    setErrors([]);
    setNotice(null);
  };

  const save = useAdminWrite({
    resource: "voice-settings",
    action: "Save voice and theme settings",
    mutationFn: async () => {
      await saveVoicesAndThemes(current!);
    },
    onSuccess: () => {
      setDraft(null);
      setSpeedText(null);
    },
  });
  const submit = () => {
    if (!current) return;
    const found = validateVoiceSettings(current);
    setErrors(found);
    setNotice(null);
    if (found.length) return;
    if (builtIn) {
      setNotice(
        "No problems found. These changes cannot be kept yet: the server has no place to store this configuration (FFCB-203).",
      );
      return;
    }
    save.mutate();
  };
  const discard = () => {
    setDraft(null);
    setErrors([]);
    setNotice(null);
    setSpeedText(null);
  };

  const setVoice = (voiceKey: string, patch: Partial<VoiceOption>) =>
    update((config) => ({
      ...config,
      voices: config.voices.map((voice) =>
        voice.voiceKey === voiceKey ? { ...voice, ...patch } : voice,
      ),
    }));

  const submitVoice = () => {
    if (!voiceForm || !current) return;
    const value = {
      ...voiceForm.value,
      displayName: voiceForm.value.displayName.trim(),
      match: voiceForm.value.match.trim(),
    };
    const voiceKey =
      voiceForm.mode === "create" ? keyFor(value) : value.voiceKey;
    const found: string[] = [];
    if (!value.displayName) found.push("Display name is required.");
    if (!value.match)
      found.push(
        `Enter words from the device voice's name, or ${ANY_VOICE} for every other voice of this language.`,
      );
    if (
      voiceForm.mode === "create" &&
      current.voices.some((voice) => voice.voiceKey === voiceKey)
    )
      found.push("A voice with this name and language is already in the list.");
    setVoiceErrors(found);
    if (found.length) return;
    const voice: VoiceOption = {
      voiceKey,
      displayName: value.displayName,
      match: value.match,
      languageCode: value.languageCode,
      gender: value.gender as VoiceOption["gender"],
      isActive: true,
    };
    if (voiceForm.mode === "create")
      update((config) => ({ ...config, voices: [...config.voices, voice] }));
    else
      setVoice(voiceKey, {
        displayName: voice.displayName,
        match: voice.match,
        languageCode: voice.languageCode,
        gender: voice.gender,
      });
    setVoiceForm(null);
  };

  const shownSpeed = current
    ? (speedText ?? {
        min: String(current.speed.min),
        default: String(current.speed.default),
        max: String(current.speed.max),
      })
    : null;
  const setSpeed = (field: "min" | "default" | "max", text: string) => {
    if (!current || !shownSpeed) return;
    const next = { ...shownSpeed, [field]: text };
    setSpeedText(next);
    update((config) => ({
      ...config,
      speed: {
        ...config.speed,
        [field]: text.trim() === "" ? Number.NaN : Number(text),
      },
    }));
  };

  const activeVoices = current?.voices.filter((voice) => voice.isActive) ?? [];
  const shownThemes = current ? availableThemes(current) : [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Voices and themes"
        description="The reading voices, speeds and colour themes students can choose on the web and in the desktop app."
      >
        <Button
          variant="outline"
          disabled={!dirty || save.isPending}
          onClick={discard}
        >
          <RotateCcw aria-hidden />
          Discard changes
        </Button>
        <Button disabled={!dirty || save.isPending} onClick={submit}>
          <Save aria-hidden />
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </PageHeading>

      {(settings.isPending || settings.error) && (
        <ReadState
          pending={settings.isPending}
          error={settings.error}
          retry={() => void settings.refetch()}
        />
      )}

      {current && settings.data && (
        <>
          {builtIn && (
            <div className="flex gap-3 rounded-xl border border-border bg-muted p-4">
              <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
              <p>
                <span className="font-bold">
                  Showing the configuration built into the apps.
                </span>{" "}
                The server cannot store voice and theme settings yet, so changes
                here are checked but not kept. Students use this built-in
                configuration on the web and in the desktop app.
              </p>
            </div>
          )}

          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-destructive bg-destructive/10 p-4 text-destructive"
            >
              <p className="font-bold">Fix the following before saving:</p>
              <ul className="mt-2 list-inside list-disc text-sm">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-xl border border-border p-4 font-semibold"
            >
              {notice}
            </p>
          )}

          <p className="text-sm text-muted-foreground">
            {dirty ? (
              <span role="status" className="font-bold text-foreground">
                You have unsaved changes.{" "}
              </span>
            ) : null}
            {builtIn
              ? "Never saved on the server."
              : `Last saved ${formatDateTime(settings.data.updatedAt)}${settings.data.updatedBy ? ` by ${settings.data.updatedBy}` : ""}.`}{" "}
            Students keep their own voice and theme while it is still available;
            otherwise they are moved to the default and told so.
          </p>

          <Card>
            <CardContent>
              <div className="flex flex-col gap-4">
                <h2 className="text-lg font-bold">Defaults for students</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ChoiceField
                    label="Default voice"
                    value={current.defaultVoiceKey ?? ""}
                    placeholder="Choose a voice"
                    options={activeVoices.map((voice) => ({
                      value: voice.voiceKey,
                      label: `${voice.displayName} (${languageLabel(voice.languageCode)})`,
                    }))}
                    onChange={(value) =>
                      update((config) => ({
                        ...config,
                        defaultVoiceKey: value,
                      }))
                    }
                  />
                  <ChoiceField
                    label="Default theme"
                    value={
                      shownThemes.includes(current.defaultTheme)
                        ? current.defaultTheme
                        : ""
                    }
                    placeholder="Choose a theme"
                    options={shownThemes.map((theme) => ({
                      value: theme,
                      label: themeCopy(theme).name,
                    }))}
                    onChange={(value) =>
                      update((config) => ({
                        ...config,
                        defaultTheme: value as ContrastTheme,
                      }))
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-border">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
              <div>
                <div className="flex items-center gap-2">
                  <AudioLines aria-hidden className="size-5" />
                  <h2 className="text-lg font-bold">Voices</h2>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Students read with the voices installed on their device. A
                  voice is offered when its name contains the words below;{" "}
                  {ANY_VOICE} stands for every other voice of that language.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setVoiceErrors([]);
                  setVoiceForm({ mode: "create", value: emptyVoice });
                }}
              >
                <Plus aria-hidden />
                Add voice
              </Button>
            </div>
            <Table containerLabel="Voices table">
              <TableHeader>
                <TableRow>
                  <TableHead>Voice</TableHead>
                  <TableHead>Language</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Device voice name contains</TableHead>
                  <TableHead>Available to students</TableHead>
                  <TableHead>
                    <span className="sr-only">Edit</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {current.voices.map((voice) => {
                  const checkboxId = `voice-active-${voice.voiceKey}`;
                  return (
                    <TableRow key={voice.voiceKey}>
                      <TableCell>
                        <span className="font-bold">{voice.displayName}</span>
                        {voice.voiceKey === current.defaultVoiceKey ? (
                          <span className="ml-2 text-sm text-muted-foreground">
                            (default)
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>{languageLabel(voice.languageCode)}</TableCell>
                      <TableCell>{voice.gender}</TableCell>
                      <TableCell>
                        {voice.match === ANY_VOICE ? (
                          <span>Any other voice</span>
                        ) : (
                          <span className="font-mono text-sm">
                            {voice.match}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex min-h-11 items-center gap-3">
                          <Checkbox
                            id={checkboxId}
                            checked={voice.isActive}
                            onCheckedChange={(checked) =>
                              setVoice(voice.voiceKey, {
                                isActive: checked === true,
                              })
                            }
                          />
                          <Label
                            htmlFor={checkboxId}
                            className="cursor-pointer"
                          >
                            {voice.isActive ? "Available" : "Hidden"}
                            <span className="sr-only">
                              {" "}
                              — {voice.displayName}
                            </span>
                          </Label>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          aria-label={`Edit ${voice.displayName}`}
                          onClick={() => {
                            setVoiceErrors([]);
                            setVoiceForm({
                              mode: "edit",
                              value: {
                                voiceKey: voice.voiceKey,
                                displayName: voice.displayName,
                                match: voice.match,
                                languageCode: voice.languageCode,
                                gender: voice.gender,
                              },
                            });
                          }}
                        >
                          <Pencil aria-hidden />
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!current.voices.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center">
                      <p className="font-bold">No voices yet.</p>
                      <p className="mt-2 text-muted-foreground">
                        Add the first voice students can listen with.
                      </p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </section>

          <Card>
            <CardContent>
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <Gauge aria-hidden className="size-5" />
                  <h2 className="text-lg font-bold">Reading speed</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Students pick a speed in steps of{" "}
                  {speedLabel(SPEED_LIMITS.step)} between the minimum and the
                  maximum; 1 is normal speed. Allowed values:{" "}
                  {speedLabel(SPEED_LIMITS.min)} to{" "}
                  {speedLabel(SPEED_LIMITS.max)}.
                </p>
                {shownSpeed && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {(["min", "default", "max"] as const).map((field) => (
                      <TextField
                        key={field}
                        label={
                          field === "min"
                            ? "Minimum speed"
                            : field === "max"
                              ? "Maximum speed"
                              : "Default speed"
                        }
                        type="number"
                        min={String(SPEED_LIMITS.min)}
                        max={String(SPEED_LIMITS.max)}
                        step={String(SPEED_LIMITS.step)}
                        value={shownSpeed[field]}
                        onChange={(text) => setSpeed(field, text)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="themes-heading" className="space-y-3">
            <div>
              <div className="flex items-center gap-2">
                <Palette aria-hidden className="size-5" />
                <h2 id="themes-heading" className="text-lg font-bold">
                  Colour themes
                </h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                The themes are built into the web and desktop apps, each with
                text at a contrast of 7:1 or more. You choose which ones
                students can switch to.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {CONTRAST_THEMES.map((theme) => {
                const option = current.themes.find(
                  (item) => item.theme === theme,
                );
                const available = option?.isAvailable ?? false;
                const checkboxId = `theme-available-${theme}`;
                return (
                  <li key={theme}>
                    <Card className="h-full">
                      <CardContent className="h-full">
                        <div className="flex h-full flex-col gap-3">
                          <div
                            aria-hidden
                            data-contrast={theme}
                            className={cn(
                              "rounded-lg border-2 border-border bg-background p-3 text-foreground",
                              (theme === "dark" || theme === "yellow") &&
                                "dark",
                            )}
                          >
                            <p className="font-bold">
                              Aa {themeCopy(theme).name}
                            </p>
                            <p className="text-sm">
                              The quick brown fox reads the question.
                            </p>
                            <span className="mt-2 inline-block rounded-md bg-primary px-2 py-1 text-sm font-semibold text-primary-foreground">
                              Next question
                            </span>
                          </div>
                          <div className="flex-1">
                            <h3 className="font-bold">
                              {themeCopy(theme).name}
                              {theme === current.defaultTheme ? (
                                <span className="ml-2 text-sm font-normal text-muted-foreground">
                                  (default)
                                </span>
                              ) : null}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              {themeCopy(theme).description}
                            </p>
                          </div>
                          <div className="flex min-h-11 items-center gap-3">
                            <Checkbox
                              id={checkboxId}
                              checked={available}
                              onCheckedChange={(checked) =>
                                update((config) => ({
                                  ...config,
                                  themes: CONTRAST_THEMES.map((item) => ({
                                    theme: item,
                                    isAvailable:
                                      item === theme
                                        ? checked === true
                                        : (config.themes.find(
                                            (o) => o.theme === item,
                                          )?.isAvailable ?? false),
                                  })),
                                }))
                              }
                            />
                            <Label
                              htmlFor={checkboxId}
                              className="cursor-pointer"
                            >
                              {available ? "Available" : "Hidden"}
                              <span className="sr-only">
                                {" "}
                                — {themeCopy(theme).name}
                              </span>
                            </Label>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      <FormDialog
        open={!!voiceForm}
        onOpenChange={(open) => !open && setVoiceForm(null)}
        title={voiceForm?.mode === "edit" ? "Edit voice" : "Add voice"}
        description={`Students are offered every installed voice whose name contains these words. Use ${ANY_VOICE} for every other voice of the language.`}
        submitLabel={voiceForm?.mode === "edit" ? "Update voice" : "Add voice"}
        pending={false}
        errors={voiceErrors}
        onSubmit={submitVoice}
      >
        {voiceForm && (
          <div className="grid gap-4">
            <TextField
              label="Display name"
              required
              value={voiceForm.value.displayName}
              onChange={(displayName) =>
                setVoiceForm({
                  ...voiceForm,
                  value: { ...voiceForm.value, displayName },
                })
              }
            />
            <TextField
              label="Device voice name contains"
              value={voiceForm.value.match}
              placeholder="For example HoaiMy"
              onChange={(match) =>
                setVoiceForm({
                  ...voiceForm,
                  value: { ...voiceForm.value, match },
                })
              }
            />
            <ChoiceField
              label="Language"
              value={voiceForm.value.languageCode}
              disabled={voiceForm.mode === "edit"}
              options={voiceLanguages.map((code) => ({
                value: code,
                label: languageLabel(code),
              }))}
              onChange={(languageCode) =>
                setVoiceForm({
                  ...voiceForm,
                  value: { ...voiceForm.value, languageCode },
                })
              }
            />
            <ChoiceField
              label="Gender"
              value={voiceForm.value.gender}
              options={[...voiceGenders]}
              onChange={(gender) =>
                setVoiceForm({
                  ...voiceForm,
                  value: { ...voiceForm.value, gender },
                })
              }
            />
          </div>
        )}
      </FormDialog>
    </div>
  );
}
