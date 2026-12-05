import { HttpResponse, delay, http } from "msw";
import type { Monitoring } from "@/api/adminSystem";

/** Mock of the deployed system-monitoring API; `*` matches any API host. */

const ok = <T,>(data: T) =>
  HttpResponse.json({ success: true, message: null, data, errors: null });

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
  // The full prefix keeps this off `/examschedules/:id/monitoring`.
  http.get("*/api/v1/monitoring", async () => {
    await delay(250);
    return ok(monitoring());
  }),
];
