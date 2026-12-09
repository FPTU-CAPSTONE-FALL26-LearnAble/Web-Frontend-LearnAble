import { describe, expect, it, vi } from "vitest";
import type { AssistantMessage } from "@/api/learningAssistant";
import { createVoiceBridge } from "@/features/assistant/hooks/voiceBridge";

const approved = (text: string): AssistantMessage => ({
  messageId: `m-${text}`,
  role: "assistant",
  text,
  sources: [],
  limitations: [],
  evidenceStatus: null,
  createdAt: null,
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

type Sent = { type: string; response_id?: string; item?: { call_id: string }; response: {
  conversation: string; tool_choice: string; metadata: { turn: string };
  input: { content: { text: string }[] }[];
} };

function setup(ask = vi.fn(async (message: string) => approved(`Answer to ${message}`))) {
  const sent: Sent[] = [];
  const channel = { readyState: "open", send: (data: string) => sent.push(JSON.parse(data) as Sent) };
  const player = { muted: true };
  const onAnswer = vi.fn();
  const onFailure = vi.fn();
  const bridge = createVoiceBridge({ channel, player, ask, onAnswer, onFailure, log: () => undefined });
  const emit = (event: object) => bridge.handle(JSON.stringify(event));
  /** One spoken turn, as the realtime session reports it. */
  const question = (id: string, message: string, overrides: object = {}) => {
    const done = {
      type: "response.done",
      response: {
        id,
        output: [
          {
            type: "function_call",
            name: "ask_course_assistant",
            call_id: `call-${id}`,
            arguments: JSON.stringify({ message }),
            ...overrides,
          },
        ],
      },
    };
    emit({ type: "input_audio_buffer.speech_started" });
    emit({ type: "response.created", response: { id, metadata: {} } });
    emit(done);
    return done;
  };
  const spoken = () => sent.filter((event) => event.type === "response.create");
  return { ask, bridge, channel, emit, onAnswer, onFailure, player, question, sent, spoken };
}

describe("voice bridge", () => {
  it("answers a spoken question through the conversation and has the approved answer read aloud once", async () => {
    const f = setup();
    const done = f.question("r1", "Explain this");
    f.emit(done); // a repeated event is not a second question
    await settle();

    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(f.ask).toHaveBeenCalledWith("Explain this");
    expect(f.onAnswer).toHaveBeenCalledWith("Explain this", approved("Answer to Explain this"));
    expect(f.sent.find((event) => event.type === "conversation.item.create")?.item?.call_id).toBe("call-r1");
    const [{ response }] = f.spoken();
    expect(response.conversation).toBe("none");
    expect(response.tool_choice).toBe("none");
    expect(JSON.parse(response.input[0].content[0].text)).toEqual({ approved_answer: "Answer to Explain this" });

    // Nothing is heard until the response reading that answer starts.
    expect(f.player.muted).toBe(true);
    f.emit({ type: "response.created", response: { id: "spoken-1", metadata: response.metadata } });
    expect(f.player.muted).toBe(false);
  });

  it("stops the answer when the student speaks over it", async () => {
    const f = setup();
    f.question("r1", "First");
    await settle();
    f.emit({ type: "response.created", response: { id: "spoken-1", metadata: f.spoken()[0].response.metadata } });

    f.emit({ type: "input_audio_buffer.speech_started" });
    expect(f.player.muted).toBe(true);
    expect(f.sent.find((event) => event.type === "response.cancel")?.response_id).toBe("spoken-1");
    expect(f.sent.some((event) => event.type === "output_audio_buffer.clear")).toBe(true);
  });

  it("asks one question at a time and never speaks an answer the student has moved on from", async () => {
    const release: ((answer: AssistantMessage) => void)[] = [];
    const ask = vi.fn(() => new Promise<AssistantMessage>((resolve) => release.push(resolve)));
    const f = setup(ask);
    f.question("r1", "First");
    await settle();
    f.question("r2", "Second");
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);

    release[0](approved("Old"));
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask).toHaveBeenLastCalledWith("Second");
    // The first answer is kept in writing, and stays unspoken.
    expect(f.onAnswer).toHaveBeenCalledWith("First", approved("Old"));
    expect(f.spoken()).toHaveLength(0);

    release[1](approved("Current"));
    await settle();
    expect(JSON.parse(f.spoken()[0].response.input[0].content[0].text)).toEqual({ approved_answer: "Current" });
  });

  it("ends the session when a question is refused, and speaks nothing", async () => {
    const f = setup(vi.fn(async () => Promise.reject(new Error("403"))));
    f.question("r1", "Question");
    await settle();
    expect(f.onFailure).toHaveBeenCalledTimes(1);
    expect(f.spoken()).toHaveLength(0);
    expect(f.player.muted).toBe(true);
  });

  it.each([
    ["a scope chosen by the model", { arguments: JSON.stringify({ message: "Question", courseId: "other" }) }],
    ["another tool", { name: "arbitrary_search" }],
    ["unreadable arguments", { arguments: "{" }],
  ])("never sends %s to the Backend", async (_name, overrides) => {
    const f = setup();
    f.question("r1", "Question", overrides);
    await settle();
    expect(f.ask).not.toHaveBeenCalled();
    expect(f.onFailure).toHaveBeenCalledTimes(1);
  });

  it("does nothing after it is closed", async () => {
    const f = setup();
    f.bridge.close();
    f.question("late", "Question");
    await settle();
    expect(f.ask).not.toHaveBeenCalled();
    expect(f.sent).toHaveLength(0);
  });
});
