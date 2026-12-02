import { HttpResponse, delay, http } from "msw";
import type {
  Monitoring,
  VoiceSettings,
  VoiceSettingsBody,
} from "@/api/adminSystem";

/**
 * Mock of the proposed system-administration API (see `src/api/adminSystem.ts`).
 * Voice settings double as the contract handed to backend (FFCB-203);
 * monitoring follows the deployed `GET /api/v1/monitoring`. `*` matches any
 * API host.
 */

const ok = <T,>(data: T) =>
  HttpResponse.json({ success: true, message: null, data, errors: null });

let voiceSettings: VoiceSettings = {
  voices: [
    { voiceKey: "vi-VN-HoaiMyNeural", displayName: "Hoài My", languageCode: "vi-VN", gender: "Female", isActive: true },
    { voiceKey: "vi-VN-NamMinhNeural", displayName: "Nam Minh", languageCode: "vi-VN", gender: "Male", isActive: true },
    { voiceKey: "en-US-JennyNeural", displayName: "Jenny", languageCode: "en-US", gender: "Female", isActive: true },
    { voiceKey: "en-US-GuyNeural", displayName: "Guy", languageCode: "en-US", gender: "Male", isActive: false },
  ],
  speeds: [
    { value: 0.75, isActive: true },
    { value: 1, isActive: true },
    { value: 1.25, isActive: true },
    { value: 1.5, isActive: true },
    { value: 2, isActive: false },
  ],
  defaultVoiceKey: "vi-VN-HoaiMyNeural",
  defaultSpeed: 1,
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
    return ok(voiceSettings);
  }),
  http.put("*/admin/voice-settings", async ({ request }) => {
    await delay(400);
    const body = (await request.json()) as VoiceSettingsBody;
    voiceSettings = {
      ...body,
      updatedAt: new Date().toISOString(),
      updatedBy: "System Admin",
    };
    return ok(voiceSettings);
  }),

  // The full prefix keeps this off `/examschedules/:id/monitoring`.
  http.get("*/api/v1/monitoring", async () => {
    await delay(250);
    return ok(monitoring());
  }),
];
