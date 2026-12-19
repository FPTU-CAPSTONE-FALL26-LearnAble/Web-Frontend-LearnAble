import { useCallback, useEffect, useRef, useState } from "react";
import { askAssistant, startAssistantRealtimeSession, type AssistantMessage } from "@/api/learningAssistant";
import { ApiFailure } from "@/api/client";
import { createRealtimeBridge, type SpokenTranscript, type VoiceDiagnostic } from "./realtimeBridge";

/** WebRTC signalling, a course-authorized tool bridge, and remote audio playback. */
export type RealtimeState = "idle" | "connecting" | "live";
export type RealtimeFailure = "unsupported" | "denied" | "failed" | "lost";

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
  stream: MediaStream;
  player: HTMLAudioElement;
  /** Loudness meters for the orb; absent where Web Audio is not available. */
  audio: AudioContext | null;
  input: Meter | null;
  output: Meter | null;
  channel: RTCDataChannel | null;
  abort: AbortController;
  disposeBridge?: () => void;
  timer?: ReturnType<typeof setTimeout>;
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
  onFailure?: (failure: RealtimeFailure) => void;
  onAnswer?: (question: string, answer: AssistantMessage, conversationId: string) => void;
  onTranscript?: (transcript: SpokenTranscript) => void;
  onSpeaking?: (speaking: boolean) => void;
};

export function useRealtimeVoice() {
  const [state, setState] = useState<RealtimeState>("idle");
  const [failure, setFailure] = useState<RealtimeFailure | null>(null);
  const live = useRef<Live | null>(null);
  const [diagnostics, setDiagnostics] = useState<VoiceDiagnostic[]>([]);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const log = useCallback((event: string, detail?: string) => setDiagnostics((current) => [...current.slice(-99), { at: new Date().toISOString(), event, ...(detail ? { detail } : {}) }]), []);
  /** Bumped by every start and stop, so an abandoned start cleans up after itself. */
  const run = useRef(0);

  const release = useCallback((target: Live | null) => {
    if (!target) return;
    target.abort.abort();
    clearTimeout(target.timer);
    target.disposeBridge?.();
    if (target.channel) { target.channel.onopen = null; target.channel.onclose = null; target.channel.onerror = null; target.channel.close(); }
    target.connection.oniceconnectionstatechange = null;
    target.connection.onconnectionstatechange = null;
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
    setPlaybackBlocked(false);
    log("session.stopped");
  }, [release, log]);

  const start = useCallback(
    async ({ conversation, onLive, onFailure, onAnswer, onTranscript, onSpeaking }: StartOptions) => {
      const mine = ++run.current;
      release(live.current);
      live.current = null;
      setDiagnostics([]);
      setPlaybackBlocked(false);
      const fail = (reason: RealtimeFailure) => {
        if (mine !== run.current) return;
        run.current += 1;
        release(live.current);
        live.current = null;
        setState("idle");
        setFailure(reason);
        log("session.failed", reason);
        onFailure?.(reason);
      };
      setFailure(null);
      if (!isRealtimeVoiceSupported()) return fail("unsupported");
      setState("connecting");
      log("microphone.requested");
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        log("microphone.granted");
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "UnknownError";
        log("microphone.failed", ["NotAllowedError", "SecurityError", "NotFoundError", "NotReadableError"].includes(name) ? name : "UnknownError");
        return fail(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "failed");
      }
      if (mine !== run.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      try {
        const connection = new RTCPeerConnection();
        const player = new Audio();
        player.autoplay = true;
        const audio = audioContext();
        const current: Live = { connection, stream, player, audio, input: meter(audio, stream), output: null, channel: null, abort: new AbortController() };
        live.current = current;
        let remoteApplied = false;
        let announced = false;
        const ready = () => {
          if (mine !== run.current || !remoteApplied || announced || connection.connectionState !== "connected" || current.channel?.readyState !== "open") return;
          announced = true;
          clearTimeout(current.timer);
          setState("live");
          log("session.connected", "peer connected; channel open");
          onLive?.();
        };
        current.timer = setTimeout(() => fail("failed"), 30_000);
        stream.getTracks().forEach((track) => connection.addTrack(track, stream));
        connection.ontrack = (event) => {
          if (mine !== run.current) return;
          const remote = event.streams[0] ?? new MediaStream([event.track]);
          player.srcObject = remote;
          current.output = meter(audio, remote);
          log("remote_audio.track_received");
          void player.play().then(() => { if (mine === run.current) { setPlaybackBlocked(false); log("remote_audio.playing"); } }).catch(() => { if (mine === run.current) { setPlaybackBlocked(true); log("remote_audio.playback_blocked"); } });
        };
        connection.onconnectionstatechange = () => {
          if (mine !== run.current) return;
          log("peer.connectionState", connection.connectionState);
          if (["failed", "disconnected", "closed"].includes(connection.connectionState)) return fail("lost");
          ready();
        };
        connection.oniceconnectionstatechange = () => {
          if (mine !== run.current) return;
          log("peer.iceConnectionState", connection.iceConnectionState);
          if (connection.iceConnectionState === "failed") fail("lost");
        };
        // The data-channel m-section must be negotiated in the original SDP offer.
        const channel = connection.createDataChannel("oai-events");
        current.channel = channel;
        log("channel.created");
        channel.onopen = () => { if (mine === run.current) { log("channel.open"); ready(); } };
        channel.onclose = () => { if (mine === run.current) { log("channel.closed"); fail("lost"); } };
        channel.onerror = () => { if (mine === run.current) { log("channel.error"); fail("lost"); } };
        const conversationId = await conversation();
        if (mine !== run.current) return;
        current.disposeBridge = createRealtimeBridge({ channel, conversationId, signal: current.abort.signal, ask: askAssistant, onAnswer, onTranscript, onSpeaking, log });
        await connection.setLocalDescription(await connection.createOffer());
        await iceGathered(connection);
        if (mine !== run.current) return;
        const offer = connection.localDescription?.sdp;
        if (!offer) throw new Error("no offer");
        log("signalling.request", `POST /me/learning-assistant/conversations/${encodeURIComponent(conversationId)}/realtime/sessions; body.sdp omitted (${offer.length} characters); Authorization omitted`);
        const answer = await startAssistantRealtimeSession(conversationId, offer, current.abort.signal);
        if (mine !== run.current) return;
        log("signalling.response", `accepted; data.sdp omitted (${answer.sdp.length} characters)`);
        await connection.setRemoteDescription({ type: "answer", sdp: answer.sdp });
        if (mine !== run.current) return;
        remoteApplied = true;
        ready();
      } catch (error) {
        if (mine !== run.current) return;
        if (!live.current) stream.getTracks().forEach((track) => track.stop());
        log("signalling.failed", error instanceof ApiFailure ? error.detail.kind === "server" ? `HTTP ${error.detail.status}` : error.detail.kind : "connection setup error");
        fail("failed");
      }
    },
    [release, log],
  );

  const resumeAudio = useCallback(() => {
    const current = live.current;
    if (!current) return;
    void current.player.play().then(() => { if (live.current === current) { setPlaybackBlocked(false); log("remote_audio.playing"); } }).catch(() => log("remote_audio.playback_blocked"));
  }, [log]);

  useEffect(() => stop, [stop]);

  /** Mute: the microphone sends silence while the session stays open. */
  const setMicEnabled = useCallback((enabled: boolean) => {
    live.current?.stream.getTracks().forEach((track) => { track.enabled = enabled; });
  }, []);
  /** Hold: the assistant's voice is silenced too. */
  const setOutputMuted = useCallback((muted: boolean) => {
    if (live.current) live.current.player.muted = muted;
  }, []);

  /** Microphone and assistant loudness, 0–1; both read 0 when nothing is live. */
  const getInputVolume = useCallback(() => live.current?.input?.() ?? 0, []);
  const getOutputVolume = useCallback(() => live.current?.output?.() ?? 0, []);

  return {
    diagnostics,
    playbackBlocked,
    resumeAudio,
    supported: isRealtimeVoiceSupported(),
    state,
    failure,
    start,
    stop,
    getInputVolume,
    getOutputVolume,
    setMicEnabled,
    setOutputMuted,
  };
}
