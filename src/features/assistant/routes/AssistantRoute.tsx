import { cn } from "@/shared/ui/cn";
import { ReadingSelect } from "@/components/ReadingSelect";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AudioLines, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSearchParams } from "react-router";
import { ApiFailure } from "@/api/client";
import {
  CurriculumLookupFailure,
  deleteAllAssistantConversations,
  deleteAssistantConversation,
  getAssistantConversations,
  startAssistantConversation,
  type AssistantConversation,
  type AssistantMessage,
} from "@/api/learningAssistant";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import { Button } from "@/shared/ui/primitives/button";
import { Spinner } from "@/shared/ui/primitives/spinner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/primitives/sheet";
import { useAssistantCourses } from "@/features/assistant/api/useAssistantCourses";
import { AnswerActions } from "@/features/assistant/components/AnswerActions";
import { AssistantSidebar } from "@/features/assistant/components/AssistantSidebar";
import { ChatComposer, type Dictation } from "@/features/assistant/components/ChatComposer";
import { CallView, type CallPhase, type CallTurn } from "@/features/assistant/components/CallView";
import { LATEST_ANSWER_ID, MessageLog } from "@/features/assistant/components/MessageLog";
import { OptionsDialog } from "@/features/assistant/components/OptionsDialog";
import { ShortcutsDialog } from "@/features/assistant/components/ShortcutsDialog";
import { messagesKey, useAssistantChat, type AskOutcome } from "@/features/assistant/hooks/useAssistantChat";
import { ASSISTANT_SHORTCUTS, useAssistantShortcuts } from "@/features/assistant/hooks/useAssistantShortcuts";
import { useBeep } from "@/features/assistant/hooks/useBeep";
import { useMessageAudio } from "@/features/assistant/hooks/useMessageAudio";
import { useRealtimeVoice } from "@/features/assistant/hooks/useRealtimeVoice";
import { useStoredState } from "@/lib/useStoredState";
import {
  useSpeechRecognition,
  type SpeechFailure,
  type SpeechLanguage,
} from "@/features/assistant/hooks/useSpeechRecognition";
import { ACTION, conversationTitle, courseNameOf } from "@/features/assistant/ui";

const t = vi.assistant;

/** The course picker in the top bar, plain like a model picker. */
const COURSE_FIELD =
  "h-9 max-w-full truncate rounded-md border-0 bg-transparent px-2 text-base font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 outline-none";
const conversationsKey = (courseId: string | null) => ["assistant", "conversations", courseId];

type Mode = "chat" | "voice";
/** Turn-based voice: speech recognition hears a question, the answer is played as audio. */
type VoiceState = "idle" | "listening" | "waiting" | "speaking" | "error";

function hourMinute(time: number) {
  const date = new Date(time);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** SCR-05 — FR-08 (FFCB-139): ask about one course by text or by voice, with cited sources. */
export function AssistantRoute() {
  useRouteAnnouncer(t.pageTitle, t.title);
  const client = useQueryClient();

  const coursesQuery = useAssistantCourses();
  const courses = coursesQuery.data ?? [];
  // The Backend lists conversations one course at a time; start on the first course.
  const [chosenCourseId, setChosenCourseId] = useState<string | null>(null);
  // A material in Learn links here with its subject; it is used only when it is one of the student's courses.
  const [params] = useSearchParams();
  const asked = courses.find((course) => course.courseId === params.get("course"))?.courseId;
  const courseId = chosenCourseId ?? asked ?? courses[0]?.courseId ?? null;
  const conversations = useQuery({
    queryKey: conversationsKey(courseId),
    queryFn: () => getAssistantConversations(courseId!),
    enabled: !!courseId,
    meta: { silent: true },
  });

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("chat");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [deleting, setDeleting] = useState<AssistantConversation | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);

  const conversation = conversations.data?.find((item) => item.conversationId === conversationId) ?? null;
  const chat = useAssistantChat(conversationId);
  const audio = useMessageAudio(conversationId);
  const speech = useSpeechRecognition();
  const live = useRealtimeVoice();
  const beep = useBeep();

  const composer = useRef<HTMLTextAreaElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const conversationHeading = useRef<HTMLHeadingElement>(null);
  const endCallButton = useRef<HTMLButtonElement>(null);
  /** Where focus goes after the next render: the question box, or the call's End button. */
  const focusNext = useRef<"composer" | "end" | null>(null);
  const [, renderForFocus] = useState(0);
  /** Chat: straight to the question box. A call: its End button, with Mute and Hold beside it. */
  const focusAsk = useCallback((target: Mode) => {
    focusNext.current = target === "chat" ? "composer" : "end";
    // Nothing else may have changed (a new conversation while already on one), so ask for the render.
    renderForFocus((n) => n + 1);
  }, []);
  /** Set when a conversation was deleted: its row, which had focus, no longer exists. */
  const focusNewButton = useRef(false);
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    const element = target === "composer" ? composer.current : endCallButton.current;
    if (!element) return;
    focusNext.current = null;
    element.focus();
  });

  // ── Voice mode ───────────────────────────────────────────────────────────
  const [voice, setVoice] = useState<VoiceState>("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [language, setLanguage] = useState<SpeechLanguage>("vi-VN");
  // Kept on this device.
  const [autoRead, setAutoRead] = useStoredState<boolean>("learnable.assistant.autoRead", false);
  /** Bumped by every stop, so a finished step of an abandoned turn does nothing. */
  const turn = useRef(0);
  const settings = useRef({ language, mode, autoRead, courseId });
  settings.current = { language, mode, autoRead, courseId };

  // ── Voice call ───────────────────────────────────────────────────────────
  const [callTurns, setCallTurns] = useState<CallTurn[]>([]);
  /**
   * Live voice: what the voice has said of the current answer, for word-by-word captions.
   * null shows the whole answer instead: before any answer, or when no transcript arrives.
   */
  const [spokenCaption, setSpokenCaption] = useState<string | null>(null);
  const captionFallback = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** No transcript came in time for this answer: keep showing the written answer, without switching. */
  const writtenAnswer = useRef(false);
  const [liveSpeaking, setLiveSpeaking] = useState(false);
  useEffect(() => () => clearTimeout(captionFallback.current), []);
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [captions, setCaptions] = useStoredState<boolean>("learnable.assistant.captions", true);
  /** Answers given in a call, marked "Spoken" in the conversation, and where each call began. */
  const [spokenAnswers, setSpokenAnswers] = useState<ReadonlySet<string>>(() => new Set());
  const [callDividers, setCallDividers] = useState<ReadonlyMap<string, string>>(() => new Map());
  const call = useRef({ startedAt: 0, firstAnswerId: null as string | null, answered: 0, muted: false, held: false });
  /** A spoken question and its answer: shown as captions now, written into the conversation for later. */
  const recordSpoken = useCallback((question: string, answer: AssistantMessage) => {
    setCallTurns((turns) => {
      const last = turns.at(-1);
      return last && last.question === question && !last.answer
        ? [...turns.slice(0, -1), { question, answer: answer.text }]
        : [...turns, { question, answer: answer.text }];
    });
    setSpokenAnswers((ids) => new Set(ids).add(answer.messageId));
    call.current.answered += 1;
    call.current.firstAnswerId ??= answer.messageId;
  }, []);

  const { ask, stop: stopAsking } = chat;
  const { play, stop: stopAudio, didFail: audioFailed } = audio;
  const { listen, stop: stopListening } = speech;
  const { start: startLive, stop: stopLive, state: liveState, setMicEnabled, setOutputMuted } = live;

  /** The first question of a new conversation starts it, so there is no separate "create" step. */
  const ensureConversation = useCallback(async () => {
    const course = settings.current.courseId;
    if (!course) throw new Error("no course");
    // The conversation speaks the language chosen for voice; Vietnamese unless changed.
    const created = await startAssistantConversation(
      course,
      settings.current.language === "en-US" ? "en" : "vi",
    );
    client.setQueryData<AssistantConversation[]>(conversationsKey(course), (current) => [
      created,
      ...(current ?? []).filter((item) => item.conversationId !== created.conversationId),
    ]);
    client.setQueryData(messagesKey(created.conversationId), []);
    setConversationId(created.conversationId);
    return created.conversationId;
  }, [client]);

  /**
   * Asks, then tells the student once. In chat mode the screen reader gets the
   * source count and the answer itself; when the answer is played as audio it
   * gets the count only, so two voices never talk over each other.
   */
  const askQuestion = useCallback(
    async (question: string, spokenByCaller = false): Promise<AskOutcome> => {
      const outcome = await ask(question, ensureConversation);
      if (outcome.status !== "answered") return outcome;
      const { answer } = outcome;
      const ready = t.answerReady(answer.sources.length);
      const audible = spokenByCaller || settings.current.autoRead;
      announce(audible ? ready : `${ready}. ${answer.text}`);
      if (!spokenByCaller && settings.current.autoRead) void play(answer.messageId);
      return outcome;
    },
    [ask, ensureConversation, play],
  );

  const failVoice = useCallback(
    (message: string) => {
      setVoice("error");
      setVoiceError(message);
      beep("error");
      announce(message, { assertive: true });
    },
    [beep],
  );

  const startListening = useCallback(() => {
    const mine = ++turn.current;
    // Speaking over the answer interrupts it.
    stopAudio();
    setVoiceError(null);
    setVoice("listening");
    beep("listen");
    listen({
      language: settings.current.language,
      onError: (failure: SpeechFailure) => {
        if (mine !== turn.current) return;
        // A call stays open through silence: listen again.
        if (failure === "no-speech" && settings.current.mode === "voice") {
          startListening();
          return;
        }
        failVoice(
          failure === "denied"
            ? t.voice.micDenied
            : failure === "no-speech"
              ? t.voice.nothingHeard
              : t.voice.recognitionError,
        );
      },
      onResult: async (heard) => {
        if (mine !== turn.current) return;
        setCallTurns((turns) => [...turns, { question: heard }]);
        setVoice("waiting");
        beep("waiting");
        const outcome = await askQuestion(heard, true);
        if (mine !== turn.current) return;
        if (outcome.status !== "answered") {
          if (outcome.status === "failed") {
            setVoice("error");
            setVoiceError(t.askError);
            beep("error");
          } else {
            setVoice("idle");
          }
          return;
        }
        recordSpoken(heard, outcome.answer);
        setVoice("speaking");
        const finished = await play(outcome.answer.messageId);
        if (mine !== turn.current) return;
        setVoice("idle");
        // No voice came back: the answer must still reach a student who cannot see it.
        if (!finished && audioFailed(outcome.answer.messageId)) announce(outcome.answer.text);
        // A call listens again by itself, unless the microphone is muted or the call is on hold.
        if (settings.current.mode === "voice" && !call.current.muted && !call.current.held) startListening();
      },
    });
  }, [askQuestion, audioFailed, beep, failVoice, listen, play, recordSpoken, stopAudio]);

  const isBusy =
    chat.pendingQuestion !== null ||
    audio.playingId !== null ||
    audio.loadingId !== null ||
    speech.listening ||
    liveState !== "idle";

  /** Esc: stop listening, stop the audio and stop waiting for an answer. */
  const stopAll = useCallback(() => {
    turn.current += 1;
    stopListening();
    stopAudio();
    stopAsking();
    if (liveState !== "idle") {
      stopLive();
      // The Backend may have stored the spoken turns; show them if it did.
      void client.invalidateQueries({ queryKey: ["assistant", "messages"] });
    }
    setVoice("idle");
    setVoiceError(null);
    announce(t.voice.stoppedAll);
  }, [client, liveState, stopAsking, stopAudio, stopLive, stopListening]);

  // ── Live voice (WebRTC) ──────────────────────────────────────────────────
  const conversationRef = useRef(conversationId);
  conversationRef.current = conversationId;
  const startLiveVoice = useCallback(() => {
    // One microphone, one voice: end the turn-based exchange first.
    turn.current += 1;
    stopListening();
    stopAudio();
    stopAsking();
    setVoice("idle");
    setVoiceError(null);
    void startLive({
      conversation: async () => conversationRef.current ?? (await ensureConversation()),
      onLive: () => {
        beep("listen");
        setMicEnabled(!call.current.muted && !call.current.held);
        setOutputMuted(call.current.held);
      },
      onAnswer: (question, answer, id) => {
        void client.cancelQueries({ queryKey: messagesKey(id) }).then(() => {
          client.setQueryData<AssistantMessage[]>(messagesKey(id), (current) => current?.some((item) => item.messageId === answer.messageId) ? current : [
            ...(current ?? []),
            { messageId: `voice-${answer.messageId}`, role: "user", text: question, sources: [], limitations: [], evidenceStatus: null, createdAt: null },
            answer,
          ]);
          void client.invalidateQueries({ queryKey: ["assistant", "conversations"] });
        });
        setSpokenCaption("");
        writtenAnswer.current = false;
        clearTimeout(captionFallback.current);
        captionFallback.current = setTimeout(() => setSpokenCaption((text) => {
          if (text) return text;
          writtenAnswer.current = true;
          return null;
        }), 3000);
        recordSpoken(question, answer);
        announce(t.answerReady(answer.sources.length));
      },
      onTranscript: ({ text }) => {
        if (writtenAnswer.current) return;
        clearTimeout(captionFallback.current);
        setSpokenCaption(text);
      },
      onSpeaking: setLiveSpeaking,
      onFailure: (failure) => {
        beep("error");
        announce(t.voice.live.failure[failure], { assertive: true });
      },
    });
  }, [beep, client, ensureConversation, recordSpoken, setMicEnabled, setOutputMuted, startLive, stopAsking, stopAudio, stopListening]);

  const voiceAvailable = live.supported || speech.supported;

  /** Connects (live) or starts listening (turn-based). */
  const connectCall = useCallback(() => {
    setVoiceError(null);
    if (live.supported) startLiveVoice();
    else startListening();
  }, [live.supported, startLiveVoice, startListening]);

  /** A call opens straight away, like picking up a phone, and stays in this conversation. */
  const startCall = useCallback(() => {
    if (mode === "voice" || !voiceAvailable || !settings.current.courseId) return;
    if (isBusy) {
      turn.current += 1;
      stopListening();
      stopAudio();
      stopAsking();
    }
    call.current = { startedAt: Date.now(), firstAnswerId: null, answered: 0, muted: false, held: false };
    setMuted(false);
    setHeld(false);
    setCallTurns([]);
    setSpokenCaption(null);
    setLiveSpeaking(false);
    setMode("voice");
    announce(t.call.started);
    connectCall();
    focusAsk("voice");
  }, [connectCall, focusAsk, isBusy, mode, stopAsking, stopAudio, stopListening, voiceAvailable]);

  /** Back to the same conversation, with what was said written in under a "Voice call" divider. */
  const endCall = useCallback(() => {
    if (mode !== "voice") return;
    turn.current += 1;
    stopListening();
    stopAudio();
    stopAsking();
    if (liveState !== "idle") stopLive();
    // Live voice asks through its own bridge; the Backend may have stored more turns than it reported.
    if (live.supported) void client.invalidateQueries({ queryKey: ["assistant", "messages"] });
    setVoice("idle");
    setVoiceError(null);
    const { startedAt, firstAnswerId, answered } = call.current;
    if (firstAnswerId) {
      const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      setCallDividers((dividers) =>
        new Map(dividers).set(firstAnswerId, t.call.divider(hourMinute(startedAt), t.call.duration(seconds))),
      );
    }
    setMode("chat");
    announce(t.call.ended(answered));
    focusAsk("chat");
  }, [client, focusAsk, live.supported, liveState, mode, stopAsking, stopAudio, stopListening, stopLive]);

  /** Mute: the microphone only. The assistant may finish what it is saying. */
  const toggleMute = useCallback(() => {
    const next = !call.current.muted;
    call.current.muted = next;
    setMuted(next);
    announce(next ? t.call.mutedNow : t.call.unmutedNow);
    if (live.supported) {
      setMicEnabled(!next && !call.current.held);
      return;
    }
    if (next) {
      if (!speech.listening) return;
      turn.current += 1;
      stopListening();
      setVoice("idle");
    } else if (!call.current.held && (voice === "idle" || voice === "error")) {
      startListening();
    }
  }, [live.supported, setMicEnabled, speech.listening, startListening, stopListening, voice]);

  /** Hold: microphone and assistant both paused; the call time stops. */
  const toggleHold = useCallback(() => {
    const next = !call.current.held;
    call.current.held = next;
    setHeld(next);
    announce(next ? t.call.onHold : t.call.resumed);
    if (live.supported) {
      setMicEnabled(!next && !call.current.muted);
      setOutputMuted(next);
      return;
    }
    if (next) {
      turn.current += 1;
      stopListening();
      stopAudio();
      stopAsking();
      setVoice("idle");
    } else if (!call.current.muted) {
      startListening();
    }
  }, [live.supported, setMicEnabled, setOutputMuted, startListening, stopAsking, stopAudio, stopListening]);

  // ── Conversations ────────────────────────────────────────────────────────
  const openConversation = useCallback(
    (id: string | null) => {
      if (isBusy) stopAll();
      setConversationId(id);
      chat.clearFailure();
    },
    [chat, isBusy, stopAll],
  );

  const courseLabel = courses.find((course) => course.courseId === courseId)?.name ?? null;
  const newConversation = () => {
    openConversation(null);
    if (!courseLabel) {
      announce(t.chooseCourseFirst);
      return;
    }
    announce(t.newConversationReady(courseLabel));
    focusAsk(mode);
  };
  const reopen = (id: string) => {
    openConversation(id);
    focusAsk(mode);
  };

  const remove = useMutation({
    mutationFn: (target: AssistantConversation) => deleteAssistantConversation(target.conversationId),
    onSuccess: (_, target) => {
      client.setQueryData<AssistantConversation[]>(conversationsKey(courseId), (current) =>
        (current ?? []).filter((item) => item.conversationId !== target.conversationId),
      );
      if (target.conversationId === conversationId) openConversation(null);
      setDeleting(null);
      announce(t.deleted);
      focusNewButton.current = true;
    },
    onError: () => announce(t.deleteError, { assertive: true }),
  });

  const removeAll = useMutation({
    mutationFn: deleteAllAssistantConversations,
    onSuccess: () => {
      // Every course's list is now empty, not only the one on screen.
      client.setQueriesData<AssistantConversation[]>({ queryKey: ["assistant", "conversations"] }, []);
      client.removeQueries({ queryKey: ["assistant", "messages"] });
      openConversation(null);
      setDeletingAll(false);
      announce(t.deletedAll);
      focusNewButton.current = true;
    },
    onError: () => announce(t.deleteAllError, { assertive: true }),
  });

  // ── Chat ─────────────────────────────────────────────────────────────────
  const messages = chat.messages.data ?? [];
  const lastAnswer = [...messages].reverse().find((message) => message.role === "assistant");

  useAssistantShortcuts({
    newConversation,
    toggleMode: () => (mode === "chat" ? startCall() : endCall()),
    talk: () => {
      if (mode !== "voice") return false;
      toggleMute();
    },
    replay: () => {
      if (!lastAnswer) return false;
      void play(lastAnswer.messageId);
    },
    latestAnswer: () => {
      const heading = document.getElementById(LATEST_ANSWER_ID);
      if (!heading) {
        announce(t.noAnswerYet);
        return;
      }
      heading.focus();
    },
    stop: () => {
      if (mode === "voice") return endCall();
      if (!isBusy) return false;
      stopAll();
    },
    help: () => setShortcutsOpen(true),
  });

  const waiting = chat.pendingQuestion !== null;
  // ── Dictation: speech into the question box, checked before it is sent ──
  const dictation: Dictation | undefined = speech.supported
    ? {
        listening: speech.listening && mode === "chat",
        start: (onText) => {
          stopAudio();
          beep("listen");
          announce(t.conversationUi.listeningStarted);
          listen({
            language: settings.current.language,
            onResult: (heard) => {
              onText(heard);
              announce(t.conversationUi.dictated);
              composer.current?.focus();
            },
            onError: (failure: SpeechFailure) => {
              beep("error");
              announce(
                failure === "denied"
                  ? t.voice.micDenied
                  : failure === "no-speech"
                    ? t.voice.nothingHeard
                    : t.voice.recognitionError,
                { assertive: true },
              );
            },
          });
        },
        stop: () => {
          if (!speech.listening) return;
          stopListening();
          announce(t.conversationUi.listeningStopped);
        },
      }
    : undefined;

  // ── Layout ───────────────────────────────────────────────────────────────
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useStoredState<boolean>("learnable.assistant.sidebar", false);
  const courseName = conversation ? courseNameOf(conversation, courses) : courseLabel;
  /** One line that says what to do now; it replaces a numbered guide. */
  const hint = !courseId
    ? null // The empty conversation already says to choose a course.
    : waiting
      ? t.guide.waiting
      : lastAnswer
        ? t.guide.followUpChat
        : t.guide.askChat;

  const sidebarProps = {
    conversations: conversations.data,
    courses,
    courseId,
    isPending: conversations.isPending,
    isError: conversations.isError,
    errorDetail: conversations.error instanceof ApiFailure ? conversations.error.serverMessage : null,
    onRetry: () => void conversations.refetch(),
    selectedId: conversationId,
    onOpenShortcuts: () => setShortcutsOpen(true),
    onDeleteAll: () => {
      removeAll.reset();
      setDeletingAll(true);
    },
  };
  /** Nothing asked yet: the greeting and the question box sit together in the middle. */
  const empty = messages.length === 0 && !waiting && !chat.failure && (!conversationId || !!chat.messages.data);

  const errorBox = (message: string, onRetry: () => void, detail?: string | null) => (
    <div role="alert" className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-3 px-4 text-sm">
      <p className="font-medium text-destructive">{message}</p>
      {detail ? <p>{detail}</p> : null}
      <Button variant="outline" size="sm" onClick={onRetry}>
        {vi.common.retry}
      </Button>
    </div>
  );

  // The conversation goes on here: the Backend keeps its history, so a follow-up
  // ("give an example", "why?") is answered in the context of the earlier answers.
  const composerBox = (
    <ChatComposer
      ref={composer}
      pending={waiting}
      enabled={!!courseId}
      onSend={(question) => void askQuestion(question)}
      dictation={dictation}
      onCallMode={voiceAvailable && courseId ? startCall : undefined}
      onOptions={() => setOptionsOpen(true)}
    />
  );

  const callError = live.supported
    ? liveState === "idle" && live.failure
      ? t.voice.live.failure[live.failure]
      : null
    : voice === "error"
      ? voiceError
      : null;
  const callPhase: CallPhase = callError
    ? "error"
    : held
      ? "held"
      : live.supported
        ? liveState === "live"
          ? liveSpeaking
            ? "speaking"
            : "listening"
          : "connecting"
        : voice === "waiting"
          ? "thinking"
          : voice === "speaking"
            ? "speaking"
            : "listening";

  return (
    <div className="flex flex-col gap-4">
      <h1 tabIndex={-1} aria-describedby="assistant-intro" className="text-2xl font-semibold tracking-tight">
        {t.title}
      </h1>
      <p id="assistant-intro" className="sr-only">
        {t.intro}
      </p>

      {/* The chat app: the conversation list on the left, the chat on the right, in one box. */}
      <div className="flex h-[min(85dvh,56rem)] min-h-[32rem] overflow-hidden rounded-xl border bg-background">
        {mode === "voice" ? (
          // A call takes the whole box: no conversation list, since a call stays in one conversation.
          <CallView
            courseName={courseName}
            phase={callPhase}
            muted={muted}
            turns={callTurns}
            captions={captions}
            onCaptionsChange={setCaptions}
            onToggleMute={toggleMute}
            onToggleHold={toggleHold}
            onEnd={endCall}
            onOptions={() => setOptionsOpen(true)}
            error={callError}
            onRetry={connectCall}
            playbackBlocked={live.playbackBlocked}
            onResumeAudio={live.resumeAudio}
            diagnostics={live.supported ? live.diagnostics : []}
            answerCaption={spokenCaption ?? undefined}
            getLevel={liveState === "live" ? () => Math.max(live.getInputVolume(), live.getOutputVolume()) : undefined}
            endRef={endCallButton}
          />
        ) : (
        <>
        {!sidebarCollapsed ? (
          <aside
            id="assistant-sidebar"
            aria-label={t.conversationUi.conversations}
            className="hidden w-64 shrink-0 flex-col overflow-y-auto border-e bg-muted/40 p-2 lg:flex"
          >
            <AssistantSidebar
              {...sidebarProps}
              newButtonRef={newButton}
              className="flex-1"
              onNewConversation={newConversation}
              onSelect={reopen}
              onDelete={setDeleting}
            />
          </aside>
        ) : null}

        <section aria-labelledby="assistant-conversation" className="flex min-w-0 flex-1 flex-col">
          {/* Top bar: the list toggle, the course (like a model picker), and the conversation's name. */}
          <div className="flex h-14 shrink-0 items-center gap-2 px-3">
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              aria-label={sidebarCollapsed ? t.conversationUi.expandSidebar : t.conversationUi.collapseSidebar}
              title={sidebarCollapsed ? t.conversationUi.expandSidebar : t.conversationUi.collapseSidebar}
              aria-expanded={!sidebarCollapsed}
              aria-controls="assistant-sidebar"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              {sidebarCollapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label={t.conversationUi.conversations}
              title={t.conversationUi.conversations}
              aria-haspopup="dialog"
              onClick={() => setSheetOpen(true)}
            >
              <Menu aria-hidden />
            </Button>
            <label htmlFor="assistant-course" className="sr-only">
              {t.historyCourseLabel}
            </label>
            <div className="min-w-0 max-w-sm">
              <ReadingSelect
                id="assistant-course"
                label={t.historyCourseLabel}
                fieldClassName={COURSE_FIELD}
                value={courseId ?? ""}
                disabled={courses.length === 0}
                aria-describedby="assistant-course-hint"
                options={
                  courses.length === 0
                    ? [{ value: "", label: t.coursePlaceholder }]
                    : courses.map((course) => ({ value: course.courseId, label: course.name }))
                }
                onChange={(next) => {
                  openConversation(null);
                  setChosenCourseId(next);
                  const name = courses.find((course) => course.courseId === next)?.name;
                  if (name) announce(t.courseChanged(name));
                }}
              />
            </div>
            <p id="assistant-course-hint" className="sr-only">
              {t.historyCourseHint}
            </p>
            <h2
              id="assistant-conversation"
              ref={conversationHeading}
              tabIndex={-1}
              className="ms-auto min-w-0 truncate rounded-md px-1 text-sm text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {/* The course is in the picker beside it, so a new conversation is just that. */}
              {conversation ? conversationTitle(conversation, courses) : t.newTitle}
            </h2>
            {conversation && courseName ? <p className="sr-only">{t.courseScope(courseName)}</p> : null}
          </div>

          {coursesQuery.isPending ? <p role="status" className="px-4 text-sm">{t.coursesLoading}</p> : null}
          {coursesQuery.isError
            ? errorBox(
                t.coursesError,
                () => void coursesQuery.refetch(),
                coursesQuery.error instanceof CurriculumLookupFailure
                  ? `${t.coursesErrorStep[coursesQuery.error.step]}${coursesQuery.error.reason ? ` (${coursesQuery.error.reason})` : ""}`
                  : null,
              )
            : null}
          {coursesQuery.data && courses.length === 0 ? <p className="px-4 text-sm font-medium">{t.coursesEmpty}</p> : null}
          {conversationId && chat.messages.isError ? errorBox(t.messagesError, () => void chat.messages.refetch()) : null}

          {/* Empty: the greeting and the box together in the middle. Otherwise the messages scroll and the box stays at the foot. */}
          <div className={cn("flex min-h-0 flex-1 flex-col", empty && "justify-center pb-[10dvh]")}>
            {/* While a conversation loads, its thread already takes the full height, so the box stays at the foot. */}
            {conversationId && chat.messages.isPending ? (
              <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner aria-hidden />
                <p role="status">{t.messagesLoading}</p>
              </div>
            ) : null}
            {!conversationId || chat.messages.data ? (
              <div className={cn("min-h-0", !empty && "flex-1")}>
                <MessageLog
                  messages={messages}
                  pendingQuestion={chat.pendingQuestion}
                  emptyText={courseLabel ? t.startPrompt(courseLabel) : t.chooseCourseFirst}
                  playingId={audio.playingId}
                  spokenAnswers={spokenAnswers}
                  callDividers={callDividers}
                  waiting={waiting}
                  onStop={stopAsking}
                  failure={
                    chat.failure
                      ? { message: chat.failure.message, onRetry: () => void askQuestion(chat.failure!.question) }
                      : null
                  }
                  renderActions={(message) => (
                    <AnswerActions
                      message={message}
                      onSimpler={
                        message.messageId === lastAnswer?.messageId && !waiting && courseId
                          ? () => void askQuestion(t.simplerPrompt)
                          : undefined
                      }
                    />
                  )}
                />
              </div>
            ) : null}

            <div className="mx-auto flex w-full max-w-3xl shrink-0 flex-col items-center gap-2 px-4 pt-2 pb-3">
              {composerBox}
              {hint ? <p className="text-center text-xs text-muted-foreground">{hint}</p> : null}
              {/* The one way into Call mode on screen; Ctrl+Shift+M opens it from anywhere. */}
              {empty && courseId ? (
                <div className="mt-4 flex flex-col items-center gap-2 text-center">
                  <Button
                    size="lg"
                    variant="secondary"
                    disabled={!voiceAvailable}
                    aria-keyshortcuts="Control+Shift+M"
                    aria-describedby="assistant-call-hint"
                    onClick={startCall}
                  >
                    <AudioLines data-icon="inline-start" aria-hidden />
                    {t.call.openLarge}
                  </Button>
                  <p id="assistant-call-hint" className="max-w-md text-sm text-muted-foreground">
                    {voiceAvailable ? t.call.openHint : t.voiceUnsupported}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </section>
        </>
        )}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t.conversationUi.conversations}</SheetTitle>
            <SheetDescription className="sr-only">{t.historyCourseHint}</SheetDescription>
          </SheetHeader>
          <AssistantSidebar
            {...sidebarProps}
            className="mx-4 mb-4"
            onNewConversation={() => {
              setSheetOpen(false);
              newConversation();
            }}
            onSelect={(id) => {
              setSheetOpen(false);
              reopen(id);
            }}
            onDelete={(target) => {
              setSheetOpen(false);
              setDeleting(target);
            }}
            onDeleteAll={() => {
              setSheetOpen(false);
              sidebarProps.onDeleteAll();
            }}
            onOpenShortcuts={() => {
              setSheetOpen(false);
              setShortcutsOpen(true);
            }}
          />
        </SheetContent>
      </Sheet>

      <OptionsDialog
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        autoRead={autoRead}
        onAutoReadChange={setAutoRead}
        language={language}
        onLanguageChange={setLanguage}
        liveSupported={live.supported}
        speechSupported={speech.supported}
      />

      <PageKeys
        keys={[
          ...(mode === "chat"
            ? ([
                ["Enter", t.keys.send],
                ["↑ ↓", t.keys.messages],
                [ASSISTANT_SHORTCUTS.latestAnswer, t.keys.latestAnswer],
                [ASSISTANT_SHORTCUTS.toggleMode, t.keys.mode],
                [ASSISTANT_SHORTCUTS.stop, t.keys.stop],
              ] as const)
            : ([
                [ASSISTANT_SHORTCUTS.talk, t.keys.talk],
                [ASSISTANT_SHORTCUTS.toggleMode, t.keys.mode],
                [ASSISTANT_SHORTCUTS.stop, t.call.endLabel],
              ] as const)),
          [ASSISTANT_SHORTCUTS.help, t.keys.help],
        ]}
      />

      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            if (!focusNewButton.current) return;
            // Land on a control that still exists instead of the deleted row.
            focusNewButton.current = false;
            event.preventDefault();
            newButton.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? t.deleteDescription(conversationTitle(deleting, courses)) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {remove.isError ? (
            <p role="alert" className="font-semibold text-destructive">
              {t.deleteError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel size="exam" className={ACTION}>
              {vi.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              size="exam"
              className={ACTION}
              disabled={remove.isPending}
              onClick={(event) => {
                // Keep the dialog open until the Backend has confirmed.
                event.preventDefault();
                if (deleting) remove.mutate(deleting);
              }}
            >
              {t.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deletingAll} onOpenChange={(open) => !open && setDeletingAll(false)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            if (!focusNewButton.current) return;
            // The button that opened this is gone with the list.
            focusNewButton.current = false;
            event.preventDefault();
            newButton.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteAllTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteAllDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          {removeAll.isError ? (
            <p role="alert" className="font-semibold text-destructive">
              {t.deleteAllError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel size="exam" className={ACTION}>
              {vi.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              size="exam"
              className={ACTION}
              disabled={removeAll.isPending}
              onClick={(event) => {
                // Keep the dialog open until the Backend has confirmed.
                event.preventDefault();
                removeAll.mutate();
              }}
            >
              {t.deleteAllConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
