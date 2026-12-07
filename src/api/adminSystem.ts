import { z } from "zod";
import { ApiFailure, envelopeFailure, request } from "@/api/client";
import { CONTRAST_THEMES } from "@/shared/a11y/contrastTheme";
import {
  BUILT_IN_VOICES_AND_THEMES,
  voiceGenders,
  type VoicesAndThemesConfig,
} from "@/shared/a11y/voicesAndThemes";

/**
 * System administration contract (role Admin, after the 05/11/2026 split that
 * moved academic data to University Staff).
 *
 * Voices and themes (UC-62, UC-73 → FFCB-203) are NOT in the deployed OpenAPI
 * document yet: the shape below is the proposal handed to backend, and
 * `src/mocks/adminSystem.ts` serves it when `VITE_USE_MSW=true`. Until that API
 * ships, the page shows the configuration built into the apps and says that
 * saving needs the server.
 *
 * System monitoring (FR-28) is deployed as `GET /monitoring`.
 * Exam keyboard shortcuts (FR-52) are deployed and live in `src/api/shortcuts.ts`.
 *
 * Every response uses the same `{ success, message, data, errors }` envelope as
 * the rest of the admin API.
 */

function envelope<T extends z.ZodTypeAny>(data: T) {
  return z.object({
    success: z.boolean(),
    message: z.string().nullable().optional(),
    data: data.nullable(),
    errors: z.array(z.string()).nullable().optional(),
  });
}

async function read<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await request(path, envelope(schema));
  if (!response.success || response.data === null || response.data === undefined) {
    throw envelopeFailure(response);
  }
  return response.data as T;
}

async function write<T>(
  path: string,
  schema: z.ZodType<T>,
  body: unknown,
): Promise<T> {
  const response = await request(path, envelope(schema), {
    method: "PUT",
    json: body,
  });
  if (!response.success || response.data === null || response.data === undefined) {
    throw envelopeFailure(response);
  }
  return response.data as T;
}

/* --------------------------------------------- voices and themes (UC-62, UC-73) */

export const voiceOptionSchema = z.object({
  voiceKey: z.string(),
  displayName: z.string(),
  languageCode: z.string(),
  gender: z.enum(voiceGenders),
  /** Words found in the device voice's name, or "*" for every other voice of the language. */
  match: z.string(),
  isActive: z.boolean(),
});

export const voicesAndThemesSchema = z.object({
  voices: z.array(voiceOptionSchema),
  defaultVoiceKey: z.string().nullable(),
  speed: z.object({ min: z.number(), max: z.number(), default: z.number() }),
  themes: z.array(z.object({ theme: z.enum(CONTRAST_THEMES), isAvailable: z.boolean() })),
  defaultTheme: z.enum(CONTRAST_THEMES),
  updatedAt: z.string().nullable(),
  updatedBy: z.string().nullable(),
});

export type VoicesAndThemes = z.infer<typeof voicesAndThemesSchema> & {
  /** "built-in" while the server has no stored configuration to send. */
  source: "server" | "built-in";
};

/**
 * GET /admin/voice-settings — the whole voice and theme configuration. The
 * server does not offer it yet; until it does (not found), the configuration
 * built into the apps is returned and marked as such.
 */
export async function getVoicesAndThemes(): Promise<VoicesAndThemes> {
  try {
    return { ...(await read("/admin/voice-settings", voicesAndThemesSchema)), source: "server" };
  } catch (error) {
    if (error instanceof ApiFailure && error.detail.kind === "not_found") {
      return { ...BUILT_IN_VOICES_AND_THEMES, updatedAt: null, updatedBy: null, source: "built-in" };
    }
    throw error;
  }
}

/** PUT /admin/voice-settings — replaces the whole voice and theme configuration. */
export const saveVoicesAndThemes = (body: VoicesAndThemesConfig) =>
  write("/admin/voice-settings", voicesAndThemesSchema, body);

/* ----------------------------------------------------------- monitoring */

/**
 * The server sends `status`, `databaseStatus` and `severity` as free text
 * (`/health` answers `"healthy"`), so they stay strings here and the screen
 * maps the words it recognises; see `healthLevel` in `SystemSurfaces`.
 */
export const monitoringAlertSchema = z.object({
  code: z.string().nullish(),
  severity: z.string().nullish(),
  message: z.string().nullish(),
});

export const requestMetricsSchema = z.object({
  /** Length of the recent window the counts below cover. */
  windowSeconds: z.number(),
  requests: z.number(),
  serverErrors: z.number(),
  /** 0–100. */
  errorRatePercent: z.number(),
  averageDurationMs: z.number(),
});

export const monitoringSchema = z.object({
  timestamp: z.string(),
  status: z.string().nullish(),
  databaseStatus: z.string().nullish(),
  /** Time since the API process started. */
  uptimeSeconds: z.number(),
  /** Memory the API process holds. */
  workingSetBytes: z.number(),
  metrics: requestMetricsSchema.nullish(),
  alerts: z.array(monitoringAlertSchema).nullish(),
});

export type MonitoringAlert = z.infer<typeof monitoringAlertSchema>;
export type Monitoring = z.infer<typeof monitoringSchema>;

/** GET /monitoring — API status, database status, recent request metrics and active alerts. */
export const getMonitoring = () => read("/monitoring", monitoringSchema);
