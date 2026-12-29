import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { describeError } from "@/app/providers";
import { practiceDraftKey } from "@/lib/practiceAnswerDrafts";
import { recoveryCopy } from "./recoveryCopy";
import { getGestureConfig } from "@/api/gestureConfig";
import { getShortcuts } from "@/api/shortcuts";
import { applyPlayerAction, readFocusedContent, type ActionTarget } from "@/features/practice/input/actions";
import { GestureIndicator } from "@/features/practice/input/GestureIndicator";
import { DEFAULT_GESTURE_SETTINGS, gestureSettingsFrom, type GestureSettings } from "@/features/practice/input/gestureSettings";
import { GESTURE_KEY_CHORD, playerControls } from "@/features/practice/input/playerControls";
import { useAttemptShortcuts, useControlsKey, useGestureKey, useSubmitKey } from "@/features/practice/input/useAttemptKeys";
import { useGestureInput } from "@/features/practice/input/useGestureInput";
import { sameChord, userShortcutBindings } from "@/features/practice/input/userShortcuts";
import type { OptionsView } from "@/shared/ui/patterns/exam/AssessmentPlayerOptions";
import type { AnswerOperation, StoredAnswer, StudentQuestion } from "@/api/assessmentAttempt";
import { isSupportedCoding, toPlayerQuestions } from "@/features/practice/attempt/playerMapping";
import { useCodeRuns } from "@/features/practice/attempt/useCodeRuns";
import {
  formatRemaining,
  useAttemptAnswers,
  useRemainingSeconds,
} from "@/features/practice/attempt/useAttemptAnswers";
import { plantUmlRenderer } from "@/lib/plantUml";
import { announce } from "@/shared/a11y/announcer";
import { vi } from "@/shared/strings/vi";
import { AssessmentPlayer } from "@/shared/ui/patterns/exam/AssessmentPlayer";
import { SaveStatus } from "@/shared/ui/patterns/exam/SaveStatus";
import type { PlayerNavigation, PlayerScenario } from "@/shared/ui/patterns/exam/assessment-player-types";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/primitives/dialog";

const t = vi.practice;

/** Who is taking the attempt, as the player's top bar shows it. */
export type Candidate = { id: string; name: string };

/** Remembers where the student was and what they flagged, for a reload of the same attempt. */
function useSessionState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(key);
      return stored ? (JSON.parse(stored) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Without storage a reload simply starts from the contents.
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export type PracticePlayerProps = {
  title: string;
  candidate: Candidate;
  attemptId: string;
  /** Shared context the paper's questions refer to, e.g. a case study. */
  scenario?: PlayerScenario | null;
  /**
   * Names this player's place and flags in session storage. It must identify
   * the student and the attempt, so neither another student nor another
   * attempt of the same paper picks them up.
   */
  storageScope: string;
  /** Names the student in the player's own cache entries; defaults to the candidate's id. */
  studentId?: string;
  questions: StudentQuestion[];
  stored: StoredAnswer[];
  /**
   * The server's deadline and clock for this attempt. `null` when the attempt
   * is not timed: no countdown is shown and nothing is submitted by a timer.
   */
  deadline: { deadlineAt: string; serverNow: string } | null;
  /** Saves one answer to this attempt. */
  save: (operation: AnswerOperation) => Promise<{ acceptedRevision: number }>;
  /** Fresh server answers for reconciliation, scoped to this same attempt. */
  readStored?: () => Promise<StoredAnswer[]>;
  /** Submits this attempt with the answers not yet confirmed. Rejects when the submit fails. */
  submit: (finalAnswers: AnswerOperation[]) => Promise<void | StoredAnswer[]>;
  /** Read-only check for a terminal attempt when the deadline passes during recovery. */
  readClosed?: () => Promise<StoredAnswer[] | null>;
  /** Runs once the submit is accepted: refresh what changed and leave the player. */
  onSubmitted: () => void | Promise<void>;
  /** The practice session whose code-run API serves this attempt; `null` when there is none. */
  codeRunSessionId: string | null;
  /** A message that replaces the usual ones and locks the player, e.g. the attempt was closed elsewhere. */
  closedNotice?: ReactNode;
};

/**
 * One practice attempt in the same full-window `AssessmentPlayer` as an exam.
 * Every save, run and submit goes to the attempt this player was opened for;
 * the host remounts it (`key={attemptId}`) when the attempt changes, so no
 * answer, flag or pending save crosses from one attempt to another.
 */
export function PracticePlayer({
  title,
  candidate,
  attemptId,
  scenario,
  storageScope,
  studentId = candidate.id,
  questions: attemptQuestions,
  stored,
  deadline,
  save,
  readStored,
  submit: submitAttempt,
  onSubmitted,
  readClosed,
  codeRunSessionId,
  closedNotice,
}: PracticePlayerProps) {
  const questions = useMemo(() => toPlayerQuestions(attemptQuestions), [attemptQuestions]);
  const byId = useMemo(() => new Map(attemptQuestions.map((q) => [q.attemptQuestionId, q])), [attemptQuestions]);
  const { answers, change, saveState, saveFailed, finalAnswers, savedRevision, retry, hasConflict, resolveConflict, draftDurable, clearDraft, retainTerminalDraft, matchesStored } = useAttemptAnswers({
    questions: attemptQuestions,
    stored,
    save,
    readStored,
    draftKey: practiceDraftKey(studentId, attemptId),
  });
  const runCode = useCodeRuns({
    sessionId: codeRunSessionId ?? "",
    attemptId,
    questions: attemptQuestions,
    savedRevision,
  });

  const storageKey = `learnable.practice.${storageScope}`;
  const [navigation, setNavigation] = useSessionState<PlayerNavigation>(`${storageKey}.position`, {
    questionId: null,
    view: "contents",
    filter: "all",
  });
  const [flagged, setFlagged] = useSessionState<string[]>(`${storageKey}.flags`, []);
  const [showTimer, setShowTimer] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingLock = useRef(false);
  const [recovering, setRecovering] = useState(false);
  const recoveryLock = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [terminalWarning, setTerminalWarning] = useState(false);

  const seconds = useRemainingSeconds(deadline?.deadlineAt ?? null, deadline?.serverNow ?? "");
  const timeUp = seconds === 0;
  const closed = Boolean(closedNotice) || terminalWarning;

  const clearAttemptState = () => {
    clearDraft();
    try {
      sessionStorage.removeItem(`${storageKey}.position`);
      sessionStorage.removeItem(`${storageKey}.flags`);
    } catch { /* Storage may be unavailable. */ }
  };

  const warnTerminal = () => {
    retainTerminalDraft();
    setTerminalWarning(true);
    setConfirming(false);
    announce(recoveryCopy.deadlineUnconfirmed, { assertive: true });
  };

  const finishSubmitted = async (receipt?: StoredAnswer[]) => {
    if (receipt && !matchesStored(receipt)) {
      warnTerminal();
      return;
    }
    clearAttemptState();
    announce(t.submitted);
    await onSubmitted();
  };

  const checkClosed = async () => {
    if (!readClosed) return false;
    try {
      const receipt = await readClosed();
      if (receipt) {
        await finishSubmitted(receipt);
        return true;
      }
    } catch { /* Keep the draft if the terminal state is not confirmed. */ }
    return false;
  };

  const submit = async () => {
    if (submittingLock.current || recoveryLock.current || closed) return;
    submittingLock.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // A genuine conflict must not be resolved by overwriting after the deadline.
      if (timeUp && hasConflict && readClosed) {
        if (!await checkClosed()) setSubmitError(recoveryCopy.deadlineCheck);
        setConfirming(false);
        submittingLock.current = false;
        setSubmitting(false);
        return;
      }
      const receipt = await submitAttempt(await finalAnswers());
      await finishSubmitted(receipt || undefined);
      submittingLock.current = false;
      setSubmitting(false);
    } catch (error) {
      if (timeUp && readClosed) {
        if (!await checkClosed()) setSubmitError(recoveryCopy.deadlineCheck);
      } else setSubmitError(`${t.submitFailed} ${error instanceof Error && [recoveryCopy.conflict, recoveryCopy.pendingSubmit].includes(error.message) ? error.message : describeError(error)}`);
      setConfirming(false);
      submittingLock.current = false;
      setSubmitting(false);
    }
  };

  // When the time runs out the attempt is handed in with what is on screen.
  const submittedAtDeadline = useRef(false);
  useEffect(() => {
    if (!timeUp || submittedAtDeadline.current || recoveryLock.current || submittingLock.current) return;
    submittedAtDeadline.current = true;
    setConfirming(false);
    announce(hasConflict && readClosed ? recoveryCopy.deadlineCheck : t.timeUp);
    void submit();
    // `submit` reads the latest answers through refs; running once at the deadline is the intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, recovering, submitting]);

  // The student's own shortcuts and the university's gesture settings, as in an exam on the desktop. Keyed by the
  // student, like every practice cache entry, so the next account on this device never reuses them. Either failing
  // to load leaves the player as it was: no own shortcuts, the built-in gesture settings.
  const shortcutList = useQuery({ queryKey: ["practice", studentId, "shortcuts"], queryFn: getShortcuts, staleTime: 60_000, retry: false, meta: { silent: true } });
  const gestureConfig = useQuery({ queryKey: ["practice", studentId, "gesture-settings"], queryFn: getGestureConfig, staleTime: 60_000, retry: false, meta: { silent: true } });
  const shortcuts = useMemo(() => shortcutList.data ?? [], [shortcutList.data]);
  const gestureSettings = useMemo<GestureSettings>(
    () =>
      gestureConfig.data
        ? gestureSettingsFrom(gestureConfig.data)
        : gestureConfig.isError
          ? DEFAULT_GESTURE_SETTINGS
          : { ...DEFAULT_GESTURE_SETTINGS, enabled: false },
    [gestureConfig.data, gestureConfig.isError],
  );
  // Controlled so F1 can open Options straight on Keyboard and gestures.
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsView, setOptionsView] = useState<OptionsView>("menu");

  // Shortcuts and gestures answer and move only while the student could do the same with the player's own controls.
  const blocked = submitting || recovering || timeUp || closed || confirming;
  const actionTarget: ActionTarget = { questions, navigation, navigate: setNavigation, answers, change };
  useAttemptShortcuts({ shortcuts, enabled: !closed && !submitting, blocked, target: actionTarget });
  const gesture = useGestureInput({
    settings: gestureSettings,
    onAction: (action) => {
      if (action === "read") readFocusedContent();
      else if (!blocked) applyPlayerAction(action, actionTarget);
    },
    onSubmitHold: blocked ? undefined : () => setConfirming(true),
  });
  const { mode: gestureMode, stop: stopGestures } = gesture;
  // The camera goes off once the attempt is handed in or closed.
  useEffect(() => {
    if ((submitting || closed) && gestureMode === "gesture") stopGestures(true);
  }, [submitting, closed, gestureMode, stopGestures]);
  useControlsKey({
    enabled: !closed && !confirming,
    onPress: () => {
      if (optionsOpen && optionsView === "controls") {
        setOptionsOpen(false);
        setOptionsView("menu");
      } else {
        setOptionsView("controls");
        setOptionsOpen(true);
      }
    },
  });
  useSubmitKey({
    enabled: !closed && !submitting && !timeUp,
    onPress: () => {
      if (confirming) void submit();
      else setConfirming(true);
    },
  });
  useGestureKey({
    enabled: !closed && !submitting && gesture.offered && !gesture.starting,
    onPress: gesture.toggle,
    yieldsTo: () => userShortcutBindings(shortcuts).some(({ chord }) => sameChord(chord, GESTURE_KEY_CHORD)),
  });
  const controls = useMemo(
    () => playerControls({ shortcuts, gestures: gestureSettings, gestureMode }),
    [shortcuts, gestureSettings, gestureMode],
  );

  const current = navigation.view === "question" && navigation.questionId ? byId.get(navigation.questionId) : undefined;
  // A coding question the web editor cannot edit (not C) is shown but not answerable.
  const unsupportedCoding = current?.questionType === "Coding" && !isSupportedCoding(current);
  const answered = questions.filter((q) => {
    const value = answers[q.id];
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  }).length;

  useEffect(() => {
    if (closedNotice && !terminalWarning) retainTerminalDraft();
  }, [closedNotice, terminalWarning, retainTerminalDraft]);

  const recover = async (choice?: boolean) => {
    if (recoveryLock.current || submittingLock.current) return;
    recoveryLock.current = true;
    setRecovering(true);
    setSubmitError(null);
    try { if (choice === undefined) await retry(); else await resolveConflict(choice); }
    finally { recoveryLock.current = false; setRecovering(false); }
  };

  const feedback = terminalWarning ? (
    <div className="mx-2 mb-2 rounded border-2 border-destructive px-4 py-3 font-semibold">
      <p role="alert">{recoveryCopy.deadlineUnconfirmed}</p>
      <p>{draftDurable ? recoveryCopy.evidenceKept : recoveryCopy.evidenceUnavailable}</p>
      <Button className="mt-2" size="xl" variant="outline" onClick={() => void onSubmitted()}>{t.viewResult}</Button>
    </div>
  ) : closed ? (
    <div role="alert" className="mx-2 mb-2 rounded border-2 border-foreground px-4 py-3 font-semibold">
      {closedNotice}
    </div>
  ) : timeUp && readClosed && (hasConflict || submitError) ? (
    <div className="mx-2 mb-2 rounded border-2 border-destructive px-4 py-3 font-semibold">
      <p role="alert">{recoveryCopy.deadlineCheck}</p>
      <Button className="mt-2" size="xl" variant="outline" disabled={recovering || submitting} onClick={() => {
        if (submittingLock.current || recoveryLock.current) return;
        submittingLock.current = true; setSubmitting(true);
        void checkClosed().finally(() => { submittingLock.current = false; setSubmitting(false); });
      }}>{recoveryCopy.checkStatus}</Button>
    </div>
  ) : hasConflict ? (
    <div className="mx-2 mb-2 rounded border-2 border-destructive px-4 py-3 font-semibold">
      <p role="alert">{recoveryCopy.conflict}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Button size="xl" variant="outline" disabled={recovering || submitting || timeUp} onClick={() => void recover(true)}>{recoveryCopy.keepLocal}</Button>
        <Button size="xl" variant="outline" disabled={recovering || submitting || timeUp} onClick={() => void recover(false)}>{recoveryCopy.useServer}</Button>
      </div>
    </div>
  ) : submitError || saveFailed ? (
    <div className="mx-2 mb-2 rounded border-2 border-destructive px-4 py-3 font-semibold">
      <p role="alert">{submitError ?? t.saveFailed} {saveFailed ? (draftDurable ? recoveryCopy.kept : recoveryCopy.unavailable) : null}</p>
      {saveFailed && !timeUp ? <Button className="mt-2" size="xl" variant="outline" disabled={recovering || submitting} onClick={() => void recover()}>{recoveryCopy.retry}</Button> : null}
      {timeUp && submitError ? <Button className="mt-2" size="xl" variant="outline" disabled={recovering || submitting} onClick={() => void submit()}>{vi.common.retry}</Button> : null}
    </div>
  ) : timeUp ? (
    <p role="alert" className="mx-2 mb-2 rounded border-2 border-foreground px-4 py-3 font-semibold">
      {t.timeUp}
    </p>
  ) : unsupportedCoding ? (
    <p className="mx-2 mb-2 rounded border-2 border-foreground px-4 py-3 font-semibold">{t.codingUnsupported}</p>
  ) : null;

  return (
    <>
      <AssessmentPlayer
        title={title}
        candidate={candidate}
        questions={questions}
        answers={answers}
        flagged={flagged}
        scenario={scenario}
        onAnswerChange={change}
        onToggleFlag={(questionId) =>
          setFlagged((items) =>
            items.includes(questionId) ? items.filter((id) => id !== questionId) : [...items, questionId],
          )
        }
        navigation={navigation}
        onNavigationChange={setNavigation}
        timer={
          seconds !== null && showTimer ? <span aria-live="off">{t.remaining(formatRemaining(seconds))}</span> : undefined
        }
        saveStatus={terminalWarning || (timeUp && readClosed) ? null : <SaveStatus state={saveState} />}
        interactionLocked={submitting || recovering || timeUp || closed}
        enabledSettings={seconds !== null ? ["remainingTime"] : []}
        onSelectSetting={(setting) => {
          if (setting === "remainingTime") setShowTimer((shown) => !shown);
        }}
        onGoToSubmission={() => setConfirming(true)}
        onRunCode={codeRunSessionId ? runCode : undefined}
        onRenderPlantUml={plantUmlRenderer}
        feedback={feedback}
        inputModeIndicator={
          <GestureIndicator
            mode={gesture.mode}
            starting={gesture.starting}
            onToggle={gesture.toggle}
            offered={gesture.offered && !closed}
            notice={gesture.notice}
            videoRef={gesture.videoRef}
          />
        }
        controls={controls}
        controlsShortcut="F1"
        optionsOpen={optionsOpen}
        onOptionsOpenChange={setOptionsOpen}
        optionsView={optionsView}
        onOptionsViewChange={setOptionsView}
        focusOnMount
      />
      <Dialog open={confirming && !closed} onOpenChange={(open) => !submitting && setConfirming(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.submitTitle}</DialogTitle>
            <DialogDescription>{t.submitBody(answered, questions.length)}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="xl" onClick={() => setConfirming(false)} disabled={submitting}>
              {t.keepWorking}
            </Button>
            <Button size="xl" onClick={() => void submit()} disabled={submitting}>
              {submitting ? t.submitting : t.submit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
