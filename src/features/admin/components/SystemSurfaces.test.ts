import { formatBytes, formatDuration, healthLevel } from "./SystemSurfaces";

describe("monitoring words", () => {
  it("maps the server's free-text statuses without guessing unknown words into a better state", () => {
    expect(["healthy", "Healthy", " OK ", "connected"].map(healthLevel)).toEqual(["Healthy", "Healthy", "Healthy", "Healthy"]);
    expect(["degraded", "Warning"].map(healthLevel)).toEqual(["Degraded", "Degraded"]);
    expect(["unhealthy", "Down", "disconnected", "failed"].map(healthLevel)).toEqual(["Unhealthy", "Unhealthy", "Unhealthy", "Unhealthy"]);
    expect([null, undefined, "", "maintenance"].map(healthLevel)).toEqual(["Unknown", "Unknown", "Unknown", "Unknown"]);
  });

  it("states uptime in its two largest units", () => {
    expect(formatDuration(0)).toBe("0 seconds");
    expect(formatDuration(45.8)).toBe("45 seconds");
    expect(formatDuration(125)).toBe("2 minutes 5 seconds");
    expect(formatDuration(3_605)).toBe("1 hour");
    expect(formatDuration(3 * 86_400 + 4 * 3_600 + 125)).toBe("3 days 4 hours");
    expect(formatDuration(null)).toBe("Not available");
  });

  it("states memory in the largest sensible unit", () => {
    expect(formatBytes(512)).toBe("512 bytes");
    expect(formatBytes(412 * 1024 * 1024)).toBe("412 MB");
    expect(formatBytes(1.5 * 1024 ** 3)).toBe("1.5 GB");
    expect(formatBytes(-1)).toBe("Not available");
  });
});
