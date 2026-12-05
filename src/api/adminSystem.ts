import { z } from "zod";
import { envelopeFailure, request } from "@/api/client";

/**
 * System administration contract (role Admin, after the 05/11/2026 split that
 * moved academic data to University Staff).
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
