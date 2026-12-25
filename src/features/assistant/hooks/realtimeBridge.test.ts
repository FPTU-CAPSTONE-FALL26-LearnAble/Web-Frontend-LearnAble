import type { AssistantMessage } from "@/api/learningAssistant";
import { createRealtimeBridge } from "./realtimeBridge";

const answer: AssistantMessage = {
  messageId: "answer-1", role: "assistant", text: "Approved course answer",
  sources: [], limitations: [], evidenceStatus: null, createdAt: null,
};

function setup() {
  const channel = { readyState: "open", send: vi.fn(), onmessage: null } as unknown as RTCDataChannel;
  const abort = new AbortController();
  const ask = vi.fn(async () => answer);
  const onAnswer = vi.fn();
  const onTranscript = vi.fn();
  const log = vi.fn();
  const dispose = createRealtimeBridge({ channel, conversationId: "current-conversation", signal: abort.signal, ask, onAnswer, onTranscript, log });
  const emit = (data: object) => channel.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  const tool = (overrides: object = {}) => emit({ type: "response.function_call_arguments.done", call_id: "call-1", name: "ask_course_assistant", arguments: JSON.stringify({ message: "My spoken question" }), ...overrides });
  const sent = () => vi.mocked(channel.send).mock.calls.map(([data]) => JSON.parse(String(data)));
  return { channel, abort, ask, onAnswer, onTranscript, log, dispose, emit, tool, sent };
}

describe("realtime course bridge", () => {
  it("passes on the spoken words of an approved answer, and only of that response", async () => {
    const s = setup();
    s.emit({ type: "response.created", response: { id: "tool-response" } });
    s.emit({ type: "response.output_audio_transcript.delta", response_id: "tool-response", delta: "Let me check." });
    s.tool();
    await vi.waitFor(() => expect(s.channel.send).toHaveBeenCalledTimes(1));
    s.emit({ type: "response.done", response: { id: "tool-response", output: [] } });
    s.emit({ type: "response.created", response: { id: "read" } });
    s.emit({ type: "response.output_audio_transcript.delta", response_id: "read", delta: "Approved" });
    s.emit({ type: "response.audio_transcript.delta", response_id: "read", delta: " course answer" });
    s.emit({ type: "response.output_audio_transcript.done", response_id: "read", transcript: "Approved course answer" });
    expect(s.onTranscript.mock.calls.map(([t]) => t)).toEqual([
      { text: "Approved", done: false },
      { text: "Approved course answer", done: false },
      { text: "Approved course answer", done: true },
    ]);
    expect(JSON.stringify(s.log.mock.calls)).not.toContain("Approved");
  });

  it("uses the captured conversation and reads the approved answer without repeating the tool", async () => {
    const s = setup();
    s.emit({ type: "response.created", response: { id: "tool-response" } });
    s.tool();
    await vi.waitFor(() => expect(s.channel.send).toHaveBeenCalledTimes(1));
    expect(s.ask).toHaveBeenCalledWith("current-conversation", "My spoken question", s.abort.signal);
    expect(s.onAnswer).toHaveBeenCalledWith("My spoken question", answer, "current-conversation");
    expect(s.sent()[0].item).toMatchObject({ type: "function_call_output", call_id: "call-1" });
    expect(JSON.parse(s.sent()[0].item.output).answer).toBe(answer.text);
    s.emit({ type: "response.done", response: { id: "tool-response", output: [] } });
    expect(s.sent()[1]).toMatchObject({ type: "response.create", response: { tool_choice: "none" } });
    expect(JSON.stringify(s.log.mock.calls)).not.toContain("My spoken question");
    expect(JSON.stringify(s.log.mock.calls)).not.toContain(answer.text);
  });

  it("deduplicates the same call reported by multiple provider events", async () => {
    const s = setup();
    const item = { type: "function_call", call_id: "call-1", name: "ask_course_assistant", arguments: JSON.stringify({ message: "Question" }) };
    s.emit({ type: "response.output_item.done", item });
    s.emit({ type: "response.done", response: { id: "r", output: [item] } });
    s.tool();
    await vi.waitFor(() => expect(s.channel.send).toHaveBeenCalledTimes(2));
    expect(s.ask).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: "different_tool" },
    { arguments: "invalid json" },
    { arguments: JSON.stringify({ message: "Question", conversationId: "other-conversation" }) },
    { arguments: JSON.stringify({ message: "x".repeat(2001) }) },
  ])("rejects unsupported tool arguments: %j", async (overrides) => {
    const s = setup();
    s.tool(overrides);
    await vi.waitFor(() => expect(s.channel.send).toHaveBeenCalledTimes(2));
    expect(s.ask).not.toHaveBeenCalled();
    expect(JSON.parse(s.sent()[0].item.output)).toHaveProperty("error");
  });

  it.each(["abort", "dispose"])("does not send or display a late answer after %s", async (method) => {
    const s = setup();
    let finish!: (value: AssistantMessage) => void;
    s.ask.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    s.tool();
    await vi.waitFor(() => expect(s.ask).toHaveBeenCalled());
    if (method === "abort") s.abort.abort(); else s.dispose();
    finish(answer);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(s.channel.send).not.toHaveBeenCalled();
    expect(s.onAnswer).not.toHaveBeenCalled();
  });

  it("returns a generic tool error when the messages API fails", async () => {
    const s = setup();
    s.ask.mockRejectedValue(new Error("private server details"));
    s.tool();
    await vi.waitFor(() => expect(s.channel.send).toHaveBeenCalledTimes(2));
    expect(JSON.parse(s.sent()[0].item.output)).toEqual({ error: "The course answer is currently unavailable." });
    expect(JSON.stringify(s.sent())).not.toContain("private server details");
    expect(s.onAnswer).not.toHaveBeenCalled();
  });
});
