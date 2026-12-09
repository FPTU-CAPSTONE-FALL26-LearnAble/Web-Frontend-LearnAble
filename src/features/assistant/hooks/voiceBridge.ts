import type { AssistantMessage } from "@/api/learningAssistant";

/**
 * The "voice client bridge" of the Backend's live voice (WebRTC).
 *
 * The realtime model hears the microphone but may not answer by itself: for
 * every spoken turn it calls the one function it was given,
 * `ask_course_assistant({ message })`, over the `oai-events` data channel. The
 * browser puts that question to the conversation's ordinary messages API,
 * where access, quota and citations are checked, and hands the approved answer
 * back for the model to read aloud.
 *
 * The player stays muted except while an approved answer is being read, so
 * nothing the model says on its own is ever heard.
 */

export const VOICE_CHANNEL = "oai-events";
export const VOICE_TOOL = "ask_course_assistant";
/** The Backend's limit for one question. */
const MAX_QUESTION = 2000;

const READ_ALOUD =
  "Read approved_answer aloud exactly as written, in the language it is written in. " +
  "Add nothing before or after it, and do not read source IDs or links.";

type Channel = { readyState: string; send: (data: string) => void };

type Options = {
  channel: Channel;
  player: { muted: boolean };
  /** Puts one question to the conversation; rejects when it is refused. */
  ask: (message: string) => Promise<AssistantMessage>;
  /** Every approved answer, spoken or not, so the page can show it in writing. */
  onAnswer: (question: string, answer: AssistantMessage) => void;
  /** The session cannot go on: a question failed or the model stepped out of bounds. */
  onFailure: () => void;
  log: (event: string, detail?: unknown) => void;
};

type FunctionCall = { type?: unknown; name?: unknown; call_id?: unknown; arguments?: unknown };
type RealtimeEvent = {
  type?: unknown;
  response?: { id?: unknown; metadata?: { turn?: unknown } | null; output?: FunctionCall[] | null } | null;
};

/** The spoken question, or null when the call is anything but the agreed function. */
function questionOf(call: FunctionCall): string | null {
  if (call.name !== VOICE_TOOL || typeof call.arguments !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(call.arguments);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    // The model may forward the question and nothing else: no course, no conversation.
    const keys = Object.keys(parsed);
    const message = (parsed as { message?: unknown }).message;
    if (keys.length !== 1 || typeof message !== "string" || !message.trim()) return null;
    return message.trim().slice(0, MAX_QUESTION);
  } catch {
    return null;
  }
}

export function createVoiceBridge({ channel, player, ask, onAnswer, onFailure, log }: Options) {
  /** Bumped by every new question and every interruption; only the newest answer is spoken. */
  let turn = 0;
  let closed = false;
  /** The response now reading an approved answer aloud, if any. */
  let speaking: string | null = null;
  const handled = new Set<string>();
  /** Questions go to the conversation one at a time. */
  let queue: Promise<void> = Promise.resolve();

  const send = (event: object) => {
    if (closed || channel.readyState !== "open") return;
    channel.send(JSON.stringify(event));
  };

  /** Stops the answer being read, on the speaker at once and at the provider. */
  const silence = () => {
    player.muted = true;
    if (!speaking) return;
    send({ type: "response.cancel", response_id: speaking });
    send({ type: "output_audio_buffer.clear" });
    speaking = null;
  };

  const fail = (reason: string) => {
    if (closed) return;
    log("bridge.failed", reason);
    closed = true;
    player.muted = true;
    onFailure();
  };

  const answer = (mine: number, callId: string, question: string) => {
    queue = queue.then(async () => {
      // A newer question arrived before this one was asked.
      if (closed || mine !== turn) return;
      let approved: AssistantMessage;
      try {
        approved = await ask(question);
      } catch {
        return fail("question refused");
      }
      if (closed) return;
      onAnswer(question, approved);
      // The student has moved on: the answer stays in writing and is not spoken.
      if (mine !== turn) return log("bridge.answer.superseded");
      send({
        type: "conversation.item.create",
        item: { type: "function_call_output", call_id: callId, output: JSON.stringify({ status: "answered" }) },
      });
      if (!approved.text.trim()) return;
      send({
        type: "response.create",
        response: {
          // Out of band: earlier turns of the realtime session are not part of what is read.
          conversation: "none",
          metadata: { turn: String(mine) },
          output_modalities: ["audio"],
          tool_choice: "none",
          instructions: READ_ALOUD,
          input: [
            {
              type: "message",
              role: "user",
              content: [{ type: "input_text", text: JSON.stringify({ approved_answer: approved.text }) }],
            },
          ],
        },
      });
      log("bridge.answer.sent");
    });
  };

  const handle = (data: unknown) => {
    if (closed || typeof data !== "string") return;
    let event: RealtimeEvent;
    try {
      event = JSON.parse(data) as RealtimeEvent;
    } catch {
      return;
    }
    if (!event || typeof event !== "object" || typeof event.type !== "string") return;
    log(`event ${event.type}`);

    if (event.type === "input_audio_buffer.speech_started") {
      // Speaking over the answer interrupts it. An answer still being fetched is kept.
      if (speaking) turn += 1;
      silence();
      return;
    }
    if (event.type === "response.created") {
      const mine = event.response?.metadata?.turn === String(turn);
      player.muted = !mine;
      if (mine && typeof event.response?.id === "string") speaking = event.response.id;
      return;
    }
    if (event.type !== "response.done") return;
    if (speaking !== null && event.response?.id === speaking) speaking = null;
    for (const item of event.response?.output ?? []) {
      if (item?.type !== "function_call") continue;
      const callId = typeof item.call_id === "string" ? item.call_id : null;
      if (!callId) return fail("function call without an id");
      if (handled.has(callId)) continue;
      handled.add(callId);
      const question = questionOf(item);
      if (question === null) return fail("unexpected function call");
      silence();
      turn += 1;
      answer(turn, callId, question);
    }
  };

  return {
    handle,
    close: () => {
      closed = true;
      player.muted = true;
    },
  };
}
