import { getAgentStatus } from "./agentStatus";

const now = Date.parse("2026-11-25T10:00:00Z");
const agent = {
  agentId: "agent-1",
  deviceName: "Lecturer laptop",
  lastSeenAt: "2026-11-25T09:59:30Z",
  expiresAt: "2026-11-25T12:00:00Z",
  revokedAt: null,
};

it("separates a registered machine from a recent heartbeat", () => {
  expect(getAgentStatus([agent], now).recentAgent).toEqual(agent);
  expect(getAgentStatus([{ ...agent, lastSeenAt: "2026-11-25T09:30:00Z" }], now)).toEqual({
    registered: [{ ...agent, lastSeenAt: "2026-11-25T09:30:00Z" }],
    recentAgent: undefined,
  });
  expect(getAgentStatus([{ ...agent, revokedAt: "2026-11-25T09:55:00Z" }], now).registered).toHaveLength(0);
});

it("names the device that actually sent the recent heartbeat", () => {
  const stale = { ...agent, agentId: "agent-2", deviceName: "Old laptop", lastSeenAt: "2026-11-25T09:30:00Z" };
  expect(getAgentStatus([stale, agent], now).recentAgent?.deviceName).toBe("Lecturer laptop");
});
