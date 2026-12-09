import { useCallback, useEffect, useRef, useState } from "react";
import {
  askAssistantInCourse,
  startAssistantRealtimeSession,
  type AssistantMessage,
} from "@/api/learningAssistant";
import { VOICE_CHANNEL, createVoiceBridge } from "@/features/assistant/hooks/voiceBridge";

/**
 * Live voice with the assistant over WebRTC: the microphone goes up, the
 * assistant's voice comes back, with no "send" step in between.
 *
 * Signalling is microphone, SDP offer, the Backend's answer
 * (`POST …/realtime/sessions`), remote audio. Each spoken question then comes
 * back over the data channel and is answered through the conversation's
 * messages API; see `voiceBridge`.
 */

export type RealtimeState = "idle" | "connecting" | "live";
export type RealtimeFailure = "unsupported" | "denied" | "failed" | "lost" | "answer";

/**
 * Connection diagnostics in the browser console: on in development, and
 * anywhere after `localStorage.setItem("learnable.debug.voice", "1")`. Only
 * states and event names are written — never the SDP, a token or what was said.
 */
function voiceLog(event: string, detail?: unknown) {
  let enabled = import.meta.env.DEV && import.meta.env.MODE !== "test";
  try {
    enabled ||= window.localStorage.getItem("learnable.debug.voice") === "1";
  } catch {
    // Storage can be blocked; the default stands.
  }
  if (!enabled) return;
  if (detail === undefined) console.info(`[live voice] ${event}`);
  else console.info(`[live voice] ${event}`, detail);
}

/** How long to wait for ICE candidates before sending the offer as it is. */
const ICE_WAIT_MS = 3000;

export const isRealtimeVoiceSupported = () =>
  typeof window !== "undefined" &&
  typeof window.RTCPeerConnection === "function" &&
  typeof navigator.mediaDevices?.getUserMedia === "function";

function iceGathered(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      connection.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => {
      if (connection.iceGatheringState === "complete") done();
    };
    const timer = setTimeout(done, ICE_WAIT_MS);
    connection.addEventListener("icegatheringstatechange", check);
  });
}

type Meter = () => number;
type Live = {
  connection: RTCPeerConnection;
  channel: RTCDataChannel | null;
  bridge: { close: () => void } | null;
  stream: MediaStream;
  player: HTMLAudioElement;
  /** Loudness meters for the orb; absent where Web Audio is not available. */
  audio: AudioContext | null;
  input: Meter | null;
  output: Meter | null;
};

function audioContext(): AudioContext | null {
  try {
    return typeof AudioContext === "function" ? new AudioContext() : null;
  } catch {
    return null;
  }
}

/** A 0–1 loudness reading of a stream (RMS, scaled so ordinary speech fills the range). */
function meter(context: AudioContext | null, stream: MediaStream): Meter | null {
  if (!context) return null;
  try {
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    return () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
      return Math.min(1, Math.sqrt(sum / samples.length) * 4);
    };
  } catch {
    return null;
  }
}

type StartOptions = {
  /** Resolves the conversation to talk in, creating it when there is none yet. */
  conversation: () => Promise<string>;
  onLive?: () => void;
  /** An answer the Backend approved for a spoken question, to show in writing. */
  onAnswer?: (conversationId: string, question: string, answer: AssistantMessage) => void;
  onFailure?: (failure: RealtimeFailure) => void;
};

export function useRealtimeVoice() {
  const [state, setState] = useState<RealtimeState>("idle");
  const [failure, setFailure] = useState<RealtimeFailure | null>(null);
  const live = useRef<Live | null>(null);
  /** Bumped by every start and stop, so an abandoned start cleans up after itself. */
  const run = useRef(0);

  const release = useCallback((target: Live | null) => {
    if (!target) return;
    target.bridge?.close();
    if (target.channel) {
      target.channel.onmessage = null;
      target.channel.onopen = null;
      target.channel.onclose = null;
      target.channel.close();
    }
    target.connection.onconnectionstatechange = null;
    target.connection.oniceconnectionstatechange = null;
    target.connection.ontrack = null;
    target.stream.getTracks().forEach((track) => track.stop());
    target.connection.close();
    target.player.pause();
    target.player.srcObject = null;
    void target.audio?.close().catch(() => undefined);
  }, []);

  const stop = useCallback(() => {
    run.current += 1;
    release(live.current);
    live.current = null;
    setState("idle");
  }, [release]);

  const start = useCallback(
    async ({ conversation, onLive, onAnswer, onFailure }: StartOptions) => {
      const mine = ++run.current;
      release(live.current);
      live.current = null;
      const fail = (reason: RealtimeFailure) => {
        if (mine !== run.current) return;
        voiceLog(`stopped: ${reason}`);
        release(live.current);
        live.current = null;
        setState("idle");
        setFailure(reason);
        onFailure?.(reason);
      };
      setFailure(null);
      if (!isRealtimeVoiceSupported()) return fail("unsupported");
      setState("connecting");

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        voiceLog("microphone error", name || "unknown");
        return fail(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "failed");
      }
      const connection = new RTCPeerConnection();
      const player = new Audio();
      player.autoplay = true;
      // Only an approved answer is heard; the bridge unmutes for it.
      player.muted = true;
      const audio = audioContext();
      const current: Live = {
        connection,
        channel: null,
        bridge: null,
        stream,
        player,
        audio,
        input: meter(audio, stream),
        output: null,
      };
      if (mine !== run.current) return release(current);
      live.current = current;

      try {
        stream.getTracks().forEach((track) => connection.addTrack(track, stream));
        connection.ontrack = (event) => {
          const remote = event.streams[0] ?? new MediaStream([event.track]);
          player.srcObject = remote;
          current.output = meter(audio, remote);
          void player.play().catch(() => undefined);
        };
        connection.onconnectionstatechange = () => {
          if (mine !== run.current) return;
          const status = connection.connectionState;
          voiceLog("connectionState", status);
          if (status === "failed" || status === "disconnected" || status === "closed") fail("lost");
        };
        connection.oniceconnectionstatechange = () =>
          voiceLog("iceConnectionState", connection.iceConnectionState);
        // The channel has to be part of the offer.
        const channel = connection.createDataChannel(VOICE_CHANNEL);
        current.channel = channel;
        channel.onopen = () => voiceLog("data channel open");
        channel.onclose = () => voiceLog("data channel closed");
        await connection.setLocalDescription(await connection.createOffer());
        await iceGathered(connection);
        const offer = connection.localDescription?.sdp;
        if (!offer) throw new Error("no offer");
        const conversationId = await conversation();
        if (mine !== run.current) return;
        const bridge = createVoiceBridge({
          channel,
          player,
          ask: (message) => askAssistantInCourse(conversationId, message),
          onAnswer: (question, approved) => {
            if (mine === run.current) onAnswer?.(conversationId, question, approved);
          },
          onFailure: () => fail("answer"),
          log: voiceLog,
        });
        current.bridge = bridge;
        channel.onmessage = (event) => bridge.handle(event.data);
        voiceLog("POST realtime/sessions");
        const answer = await startAssistantRealtimeSession(conversationId, offer);
        if (mine !== run.current) return;
        voiceLog("session answered", { model: answer.model, voice: answer.voice });
        await connection.setRemoteDescription({ type: "answer", sdp: answer.sdp });
        if (mine !== run.current) return;
        setState("live");
        onLive?.();
      } catch (error) {
        voiceLog("start failed", error instanceof Error ? error.message : "unknown");
        fail("failed");
      }
    },
    [release],
  );

  useEffect(() => stop, [stop]);

  /** Microphone and assistant loudness, 0–1; both read 0 when nothing is live. */
  const getInputVolume = useCallback(() => live.current?.input?.() ?? 0, []);
  const getOutputVolume = useCallback(() => live.current?.output?.() ?? 0, []);

  return {
    supported: isRealtimeVoiceSupported(),
    state,
    failure,
    start,
    stop,
    getInputVolume,
    getOutputVolume,
  };
}
