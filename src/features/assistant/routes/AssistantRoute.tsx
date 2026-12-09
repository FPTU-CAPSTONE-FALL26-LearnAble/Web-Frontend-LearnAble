import { cn } from "@/shared/ui/cn";
import { ReadingSelect } from "@/components/ReadingSelect";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Keyboard, MessageSquarePlus, MessageSquareText, Mic, Sparkles, Square } from "lucide-react";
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
import { useAssistantCourses } from "@/features/assistant/api/useAssistantCourses";
import { AssistantOrb, type AgentState } from "@/features/assistant/components/AssistantOrb";
import { ChatComposer } from "@/features/assistant/components/ChatComposer";
import { ConversationHistory } from "@/features/assistant/components/ConversationHistory";
import { LiveVoice } from "@/features/assistant/components/LiveVoice";
import { LATEST_ANSWER_ID, MessageLog } from "@/features/assistant/components/MessageLog";
import { ShortcutsDialog } from "@/features/assistant/components/ShortcutsDialog";
import { VoiceOptions, VoicePanel, type VoiceState } from "@/features/assistant/components/VoicePanel";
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
import { ACTION, FIELD, conversationTitle, courseNameOf } from "@/features/assistant/ui";

const t = vi.assistant;
const conversationsKey = (courseId: string | null) => ["assistant", "conversations", courseId];

type Mode = "chat" | "voice";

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
  /** Where focus goes after the next render: the question box, or the conversation's heading. */
  const focusNext = useRef<"composer" | "heading" | null>(null);
  const [, renderForFocus] = useState(0);
  /** Chat: straight to the question box. Voice: the heading, just above the voice controls. */
  const focusAsk = useCallback((target: Mode) => {
    focusNext.current = target === "chat" ? "composer" : "heading";
    // Nothing else may have changed (a new conversation while already on one), so ask for the render.
    renderForFocus((n) => n + 1);
  }, []);
  /** Set when a conversation was deleted: its row, which had focus, no longer exists. */
  const focusNewButton = useRef(false);
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    const element = target === "composer" ? composer.current : conversationHeading.current;
    if (!element) return;
    focusNext.current = null;
    element.focus();
  });

  // ── Voice mode ───────────────────────────────────────────────────────────
  const [voice, setVoice] = useState<VoiceState>("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [handsFree, setHandsFree] = useState(false);
  const [language, setLanguage] = useState<SpeechLanguage>("vi-VN");
  // Kept on this device.
  const [autoRead, setAutoRead] = useStoredState<boolean>("learnable.assistant.autoRead", false);
  /** Bumped by every stop, so a finished step of an abandoned turn does nothing. */
  const turn = useRef(0);
  const settings = useRef({ handsFree, language, mode, autoRead, courseId });
  settings.current = { handsFree, language, mode, autoRead, courseId };

  const { ask, stop: stopAsking } = chat;
  const { play, stop: stopAudio, didFail: audioFailed } = audio;
  const { listen, stop: stopListening } = speech;
  const { start: startLive, stop: stopLive, state: liveState } = live;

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
    async (question: string, spokenByCaller = false, searchWeb = false): Promise<AskOutcome> => {
      const outcome = await ask(question, ensureConversation, searchWeb);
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
    setTranscript(null);
    setVoice("listening");
    beep("listen");
    announce(t.voice.state.listening);
    listen({
      language: settings.current.language,
      onError: (failure: SpeechFailure) => {
        if (mine !== turn.current) return;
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
        setTranscript(heard);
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
        setVoice("speaking");
        const finished = await play(outcome.answer.messageId);
        if (mine !== turn.current) return;
        setVoice("idle");
        // No voice came back: the answer must still reach a student who cannot see it.
        if (!finished && audioFailed(outcome.answer.messageId)) announce(outcome.answer.text);
        if (finished && settings.current.handsFree && settings.current.mode === "voice") {
          startListening();
        }
      },
    });
  }, [askQuestion, audioFailed, beep, failVoice, listen, play, stopAudio]);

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
    announce(t.voice.live.state.connecting);
    void startLive({
      conversation: async () => conversationRef.current ?? (await ensureConversation()),
      onLive: () => {
        beep("listen");
        announce(t.voice.live.state.live);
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
        announce(t.answerReady(answer.sources.length));
      },
      onFailure: (failure) => {
        beep("error");
        announce(t.voice.live.failure[failure], { assertive: true });
      },
    });
  }, [beep, client, ensureConversation, startLive, stopAsking, stopAudio, stopListening]);

  const endLiveVoice = useCallback(() => {
    stopLive();
    void client.invalidateQueries({ queryKey: ["assistant", "messages"] });
    announce(t.voice.live.ended);
  }, [client, stopLive]);

  const toggleListening = useCallback(() => {
    if (live.supported) {
      if (liveState === "idle") startLiveVoice(); else endLiveVoice();
      return;
    }
    if (liveState !== "idle") return;
    if (speech.listening) {
      turn.current += 1;
      stopListening();
      setVoice("idle");
      announce(t.voice.state.idle);
    } else {
      startListening();
    }
  }, [live.supported, liveState, startLiveVoice, endLiveVoice, speech.listening, startListening, stopListening]);

  const changeMode = useCallback(
    (next: Mode) => {
      if (next === mode || (next === "voice" && !live.supported && !speech.supported)) return;
      if (isBusy) stopAll();
      setMode(next);
      announce(t.modeChanged(next === "chat" ? t.modeChat : t.modeVoice));
      focusAsk(next);
    },
    [focusAsk, isBusy, mode, live.supported, speech.supported, stopAll],
  );

  // ── Conversations ────────────────────────────────────────────────────────
  const openConversation = useCallback(
    (id: string | null) => {
      if (isBusy) stopAll();
      setConversationId(id);
      setTranscript(null);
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
    toggleMode: () => changeMode(mode === "chat" ? "voice" : "chat"),
    talk: () => {
      if (mode !== "voice" || !courseId) return false;
      toggleListening();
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
      if (!isBusy) return false;
      stopAll();
    },
    help: () => setShortcutsOpen(true),
  });

  const waiting = chat.pendingQuestion !== null;
  // What the orb shows. Live voice drives it with real loudness instead.
  const orbState: AgentState =
    waiting || liveState === "connecting"
      ? "thinking"
      : speech.listening
        ? "listening"
        : audio.playingId !== null
          ? "talking"
          : null;
  const orb = (className: string) => (
    <AssistantOrb
      agentState={orbState}
      getInputVolume={liveState === "live" ? live.getInputVolume : undefined}
      getOutputVolume={liveState === "live" ? live.getOutputVolume : undefined}
      className={className}
    />
  );
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      setElapsed(seconds);
      // A long silence sounds like a frozen page; confirm every ten seconds that it is not.
      if (seconds > 0 && seconds % 10 === 0) announce(t.stillSearching(seconds));
    }, 1000);
    return () => {
      clearInterval(timer);
      setElapsed(0);
    };
  }, [waiting]);

  const courseName = conversation ? courseNameOf(conversation, courses) : courseLabel;
  /** One line that says what to do now; it replaces a numbered guide. */
  const hint = !courseId
    ? null // The empty conversation already says to choose a course.
    : waiting
      ? t.guide.waiting
      : mode === "chat"
        ? lastAnswer
          ? t.guide.followUpChat
          : t.guide.askChat
        : lastAnswer
          ? t.guide.followUpVoice
          : t.guide.askVoice;

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>

      {/* Two parts: what to ask about and how (left), and the conversation itself. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* The course, a new conversation, and the earlier ones. */}
          <div className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-5 text-card-foreground">
            <Button
              ref={newButton}
              size="exam"
              className={cn(ACTION, "w-full whitespace-normal")}
              onClick={newConversation}
              aria-keyshortcuts="Control+Shift+E"
            >
              <MessageSquarePlus aria-hidden />
              {t.newConversation}
            </Button>

            <div className="flex flex-col gap-2">
              <label htmlFor="assistant-course" className="text-xl font-bold">
                {t.historyCourseLabel}
              </label>
              <ReadingSelect
                id="assistant-course"
                label={t.historyCourseLabel}
                fieldClassName={FIELD}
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
              <p id="assistant-course-hint" className="sr-only">
                {t.historyCourseHint}
              </p>
              {coursesQuery.isPending ? <p role="status">{t.coursesLoading}</p> : null}
              {coursesQuery.isError ? (
                <div
                  role="alert"
                  className="flex flex-col items-start gap-3 rounded-xl border-2 border-destructive p-4"
                >
                  <div>
                    <p className="font-bold text-destructive">{t.coursesError}</p>
                    {coursesQuery.error instanceof CurriculumLookupFailure ? (
                      <p>
                        {t.coursesErrorStep[coursesQuery.error.step]}
                        {coursesQuery.error.reason ? ` (${coursesQuery.error.reason})` : null}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    variant="outline-strong"
                    size="exam"
                    className={ACTION}
                    onClick={() => coursesQuery.refetch()}
                  >
                    {vi.common.retry}
                  </Button>
                </div>
              ) : null}
              {coursesQuery.data && courses.length === 0 ? <p className="font-bold">{t.coursesEmpty}</p> : null}
            </div>

            <div className="border-t-2 border-border pt-5">
              <ConversationHistory
                conversations={conversations.data}
                courses={courses}
                courseId={courseId}
                isPending={conversations.isPending}
                isError={conversations.isError}
                errorDetail={conversations.error instanceof ApiFailure ? conversations.error.serverMessage : null}
                onRetry={() => conversations.refetch()}
                selectedId={conversationId}
                onSelect={reopen}
                onDelete={setDeleting}
                onDeleteAll={() => {
                  removeAll.reset();
                  setDeletingAll(true);
                }}
              />
            </div>
          </div>

          {/* How to ask: Chat or Voice, and what goes with each. */}
          <section
            aria-labelledby="assistant-options"
            className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-5 text-card-foreground"
          >
            <h2 id="assistant-options" className="text-xl font-bold">
              {t.optionsTitle}
            </h2>

            {/* Two choices; the chosen one is filled and announced as pressed. */}
            <div role="group" aria-label={t.modeLabel} className="grid grid-cols-2 gap-2">
              {(["chat", "voice"] as const).map((option) => {
                const Icon = option === "chat" ? MessageSquareText : Mic;
                return (
                  <Button
                    key={option}
                    variant={mode === option ? "default" : "outline-strong"}
                    size="exam"
                    className={ACTION}
                    aria-pressed={mode === option}
                    disabled={option === "voice" && !live.supported && !speech.supported}
                    aria-describedby={
                      option === "voice" && !live.supported && !speech.supported ? "assistant-voice-unsupported" : undefined
                    }
                    onClick={() => changeMode(option)}
                  >
                    <Icon aria-hidden />
                    {option === "chat" ? t.modeChat : t.modeVoice}
                  </Button>
                );
              })}
            </div>
            {!live.supported && !speech.supported ? <p id="assistant-voice-unsupported">{t.voiceUnsupported}</p> : null}

            {mode === "chat" ? (
              <div>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 text-lg font-bold">
                  <input
                    type="checkbox"
                    className="size-7 shrink-0 accent-primary focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    checked={autoRead}
                    onChange={(event) => setAutoRead(event.target.checked)}
                    aria-describedby="assistant-auto-read-hint"
                  />
                  {t.autoRead}
                </label>
                <p id="assistant-auto-read-hint" className="text-muted-foreground">
                  {t.autoReadHint}
                </p>
              </div>
            ) : (
              <>
                {!live.supported ? <VoiceOptions
                  handsFree={handsFree}
                  onHandsFreeChange={setHandsFree}
                  language={language}
                  onLanguageChange={setLanguage}
                /> : null}
                <LiveVoice
                  supported={live.supported}
                  enabled={!!courseId}
                  state={liveState}
                  failure={live.failure}
                  onStart={startLiveVoice}
                  onStop={endLiveVoice}
                  diagnostics={live.diagnostics}
                  playbackBlocked={live.playbackBlocked}
                  onResumeAudio={live.resumeAudio}
                />
              </>
            )}

            <Button
              variant="outline-strong"
              size="exam"
              className={ACTION}
              onClick={() => setShortcutsOpen(true)}
              aria-keyshortcuts="Control+/"
            >
              <Keyboard aria-hidden />
              {t.shortcuts.open}
            </Button>
          </section>
        </div>

        {/* The conversation, with the question box (Chat) or the orb (Voice) at its foot. */}
        <section
          aria-labelledby="assistant-conversation"
          className="flex min-h-[70dvh] min-w-0 flex-col gap-6 rounded-lg border-2 border-border bg-muted p-5 text-card-foreground"
        >
          <div className="flex min-w-0 items-center gap-4 border-b-4 border-foreground pb-4">
            {mode === "chat" ? orb("size-16") : null}
            <div className="min-w-0">
              <h2
                id="assistant-conversation"
                ref={conversationHeading}
                tabIndex={-1}
                className="text-2xl font-bold break-words focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                {conversation
                  ? conversationTitle(conversation, courses)
                  : courseLabel
                    ? t.newConversationTitle(courseLabel)
                    : t.newTitle}
              </h2>
              {conversation && courseName ? <p className="sr-only">{t.courseScope(courseName)}</p> : null}
              {hint ? <p className="mt-1 text-lg">{hint}</p> : null}
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-6">
            {conversationId && chat.messages.isPending ? <p role="status">{t.messagesLoading}</p> : null}
            {conversationId && chat.messages.isError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-destructive p-4"
              >
                <p className="font-bold text-destructive">{t.messagesError}</p>
                <Button variant="outline-strong" size="exam" className={ACTION} onClick={() => chat.messages.refetch()}>
                  {vi.common.retry}
                </Button>
              </div>
            ) : null}

            {!conversationId || chat.messages.data ? (
              <MessageLog
                messages={messages}
                pendingQuestion={chat.pendingQuestion}
                emptyText={courseLabel ? t.startPrompt(courseLabel) : t.chooseCourseFirst}
                audio={{
                  playingId: audio.playingId,
                  loadingId: audio.loadingId,
                  failedId: audio.failedId,
                  unavailable: audio.unavailable,
                  onPlay: (messageId) => void play(messageId),
                  onStop: stopAudio,
                }}
              />
            ) : null}

            {waiting ? (
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border-4 border-foreground p-5">
                <p className="text-xl font-bold motion-safe:animate-pulse">
                  {t.searching} <span className="font-mono tabular-nums">{t.elapsed(elapsed)}</span>
                </p>
                <Button variant="outline-strong" size="exam" className={ACTION} onClick={stopAsking}>
                  <Square aria-hidden />
                  {t.stop}
                </Button>
              </div>
            ) : null}

            {chat.failure ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-4 rounded-2xl border-4 border-destructive p-5"
              >
                <p className="text-xl font-bold text-destructive">{chat.failure.message}</p>
                <Button
                  variant="outline-strong"
                  size="exam"
                  className={ACTION}
                  onClick={() => void askQuestion(chat.failure!.question)}
                >
                  {t.retry}
                </Button>
              </div>
            ) : null}

            {lastAnswer && !waiting && courseId ? (
              <Button
                variant="outline-strong"
                size="exam"
                className={`${ACTION} self-start`}
                onClick={() => void askQuestion(t.simplerPrompt)}
              >
                <Sparkles aria-hidden />
                {t.simpler}
              </Button>
            ) : null}
          </div>

          {/* The foot of the conversation: where the next question comes from. */}
          <div className="border-t-2 border-border pt-5">
            {mode === "chat" ? (
              // The conversation goes on here: the Backend keeps its history, so a follow-up
              // ("give an example", "why?") is answered in the context of the earlier answers.
              <ChatComposer
                ref={composer}
                pending={waiting}
                enabled={!!courseId}
                onSend={(question, searchWeb) => void askQuestion(question, false, searchWeb)}
              />
            ) : (
              <div className="flex flex-col items-center gap-5">
                {orb("size-48")}
                <div className="w-full max-w-2xl">
                  <VoicePanel
                    state={liveState === "connecting" ? "waiting" : liveState === "live" ? "listening" : live.failure ? "error" : voice}
                    error={live.failure ? t.voice.live.failure[live.failure] : voiceError}
                    transcript={transcript}
                    onToggleListening={toggleListening}
                    onStopAll={stopAll}
                    liveActive={liveState === "connecting"}
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <PageKeys
        keys={[
          mode === "chat" ? (["Enter", t.keys.send] as const) : ([ASSISTANT_SHORTCUTS.talk, t.keys.talk] as const),
          ["↑ ↓", t.keys.messages],
          [ASSISTANT_SHORTCUTS.latestAnswer, t.keys.latestAnswer],
          [ASSISTANT_SHORTCUTS.toggleMode, t.keys.mode],
          [ASSISTANT_SHORTCUTS.stop, t.keys.stop],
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
