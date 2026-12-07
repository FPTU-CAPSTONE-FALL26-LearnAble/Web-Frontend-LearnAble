import { HttpResponse, delay, http } from "msw";
import type { Monitoring, VoicesAndThemes } from "@/api/adminSystem";
import {
  BUILT_IN_VOICES_AND_THEMES,
  type VoicesAndThemesConfig,
} from "@/shared/a11y/voicesAndThemes";

type StoredVoicesAndThemes = Omit<VoicesAndThemes, "source">;

/**
 * Mock of the proposed system-administration API (see `src/api/adminSystem.ts`).
 * Voices and themes double as the contract handed to backend (FFCB-203);
 * monitoring follows the deployed `GET /api/v1/monitoring`. `*` matches any
 * API host.
 */

const ok = <T,>(data: T) =>
  HttpResponse.json({ success: true, message: null, data, errors: null });

let voicesAndThemes: StoredVoicesAndThemes = {
  ...structuredClone(BUILT_IN_VOICES_AND_THEMES),
  updatedAt: "2026-11-01T09:30:00Z",
  updatedBy: "System Admin",
};

const started = Date.now() - 3 * 86_400_000 - 4 * 3_600_000;

const monitoring = (): Monitoring => ({
  timestamp: new Date().toISOString(),
  status: "degraded",
  databaseStatus: "healthy",
  uptimeSeconds: (Date.now() - started) / 1000,
  workingSetBytes: 412 * 1024 * 1024,
  metrics: {
    windowSeconds: 300,
    requests: 1842,
    serverErrors: 9,
    errorRatePercent: 0.49,
    averageDurationMs: 186.4,
  },
  alerts: [
    {
      code: "HIGH_LATENCY",
      severity: "warning",
      message: "Average response time is above the 150 ms target.",
    },
  ],
});

export const adminSystemHandlers = [
  http.get("*/admin/voice-settings", async () => {
    await delay(250);
    return ok(voicesAndThemes);
  }),
  http.put("*/admin/voice-settings", async ({ request }) => {
    await delay(400);
    const body = (await request.json()) as VoicesAndThemesConfig;
    voicesAndThemes = {
      ...body,
      updatedAt: new Date().toISOString(),
      updatedBy: "System Admin",
    };
    return ok(voicesAndThemes);
  }),

  // The full prefix keeps this off `/examschedules/:id/monitoring`.
  http.get("*/api/v1/monitoring", async () => {
    await delay(250);
    return ok(monitoring());
  }),
];
