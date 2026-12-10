import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, CameraOff, CircleCheck, Hand, Keyboard, MousePointerClick, TriangleAlert, type LucideIcon } from "lucide-react";
import { getGestureConfig } from "@/api/gestureConfig";
import { getShortcuts } from "@/api/shortcuts";
import { applyPlayerAction, describeContent, moveFocus, type PlayerAction } from "@/features/practice/input/actions";
import { DEFAULT_GESTURE_SETTINGS, gestureSettingsFrom, type GestureSettings } from "@/features/practice/input/gestureSettings";
import { practiceInput } from "@/features/practice/input/inputStrings";
import { GESTURE_KEY_CHORD, keyNames } from "@/features/practice/input/playerControls";
import { ACTIVATABLE, isSubmitKey, useGestureKey } from "@/features/practice/input/useAttemptKeys";
import { useGestureInput } from "@/features/practice/input/useGestureInput";
import { matchShortcut, sameChord, userShortcutBindings } from "@/features/practice/input/userShortcuts";
import {
  actionLabel,
  FROM_SHORTCUT,
  inputControls,
  simulatedGestures,
  SUBMIT_CHORD,
  type ActionControl,
  type PracticeAction,
} from "@/features/practice/inputPractice/inputControls";
import { inputPracticeStrings as t } from "@/features/practice/inputPractice/inputPracticeStrings";
import {
  describePlace,
  describeSession,
  initialSession,
  mockQuestions,
  MockQuestions,
  OPTION_LETTERS,
  type MockSession,
} from "@/features/practice/inputPractice/MockQuestions";
import { nameOf } from "@/lib/a11y/actionFeedback";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import type { PlayerQuestion } from "@/shared/ui/patterns/exam/assessment-player-types";
import { Button } from "@/shared/ui/primitives/button";
import { Kbd, KbdGroup } from "@/shared/ui/primitives/kbd";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/primitives/table";

/** How an action reached the page. Each has its own icon and words, never colour alone. */
type InputMethod = keyof typeof t.methods;

const METHOD_ICONS: Record<InputMethod, LucideIcon> = {
  keyboard: Keyboard,
  gesture: Camera,
  simulatedGesture: Hand,
  button: MousePointerClick,
};

/** One action the page recognised. */
interface Recognised {
  id: number;
  action: PracticeAction;
  method: InputMethod;
  /** The keys or the gesture, such as "Ctrl + Right arrow". */
  detail: string | null;
  effect: string;
}

const RECENT = 5;
const OPTION_INDEX: Partial<Record<PracticeAction, number>> = { optionA: 0, optionB: 1, optionC: 2, optionD: 3 };
const gestureName = (gesture: keyof typeof practiceInput.controls.gestures) => practiceInput.controls.gestures[gesture];

/** What an answering or moving action did to the mock attempt, in words. */
function effectOf(action: PracticeAction, questions: PlayerQuestion[], before: MockSession, after: MockSession): string {
  const e = t.effects;
  if (action === "next" || action === "prev") {
    if (after.navigation === before.navigation) return action === "next" ? e.atEnd : e.atStart;
    return describePlace(after.navigation, questions);
  }
  const question = before.navigation.view === "question" ? questions.find((item) => item.id === before.navigation.questionId) : undefined;
  if (!question) return e.notOnQuestion;
  if (action === "confirm" && question.kind === "multi") return e.singleOnly;
  const index = OPTION_INDEX[action];
  if (after.answers === before.answers) return e.noOption(OPTION_LETTERS[index ?? 0]);
  const value = after.answers[question.id];
  if (typeof value === "string") return `${practiceInput.answerSelected(value.slice(-1))}.`;
  const letter = OPTION_LETTERS[index ?? 0];
  const selected = Array.isArray(value) ? value : [];
  const change = selected.includes(`${question.id}-${letter}`) ? practiceInput.answerSelected(letter) : practiceInput.answerDeselected(letter);
  return `${change}, ${practiceInput.selectedCount(selected.length)}.`;
}

/**
 * Input practice: every action a practice attempt or exam honours, with the
 * student's own keyboard shortcuts and the university's hand gestures, taken
 * from the same settings and mapping the practice player uses. Each action can
 * be tried by its keys, by a gesture in front of the camera, by a simulated
 * gesture or by its Try button, and acts on a few mock questions. Nothing is
 * sent to the exam service; the last action is shown and announced.
 */
export function InputPracticeRoute({ studentId }: {
  /** The signed-in student: the queries share the practice player's cache, keyed by this. */
  studentId: string;
}) {
  useRouteAnnouncer(t.pageTitle, t.title);
  // The same queries, and so the same cache, as the practice player.
  const shortcutList = useQuery({ queryKey: ["practice", studentId, "shortcuts"], queryFn: getShortcuts, staleTime: 60_000, retry: false, meta: { silent: true } });
  const gestureConfig = useQuery({ queryKey: ["practice", studentId, "gesture-settings"], queryFn: getGestureConfig, staleTime: 60_000, retry: false, meta: { silent: true } });
  const shortcuts = useMemo(() => shortcutList.data ?? [], [shortcutList.data]);
  const gestureSettings = useMemo<GestureSettings>(
    () => (gestureConfig.data ? gestureSettingsFrom(gestureConfig.data) : DEFAULT_GESTURE_SETTINGS),
    [gestureConfig.data],
  );
  const bindings = useMemo(() => userShortcutBindings(shortcuts), [shortcuts]);
  const rows = inputControls({ shortcuts, gestures: gestureSettings });
  const simulated = simulatedGestures(gestureSettings);
  const questions = mockQuestions();

  const [session, setSession] = useState<MockSession>(() => initialSession(questions));
  const sessionRef = useRef(session);
  const commit = (next: MockSession) => {
    sessionRef.current = next;
    setSession(next);
  };
  const regionRef = useRef<HTMLElement>(null);
  const [recent, setRecent] = useState<Recognised[]>([]);
  const counter = useRef(0);

  const step = (action: PlayerAction) => {
    const before = sessionRef.current;
    let after = before;
    applyPlayerAction(action, {
      questions,
      navigation: before.navigation,
      answers: before.answers,
      navigate: (navigation) => {
        after = { ...after, navigation };
      },
      change: (questionId, value) => {
        after = { ...after, answers: { ...after.answers, [questionId]: value } };
      },
    });
    if (after !== before) commit(after);
    return effectOf(action, questions, before, after);
  };

  const perform = (action: PracticeAction, method: InputMethod, detail: string | null) => {
    const region = regionRef.current;
    const focused = document.activeElement instanceof HTMLElement && region?.contains(document.activeElement) ? document.activeElement : null;
    let effect: string;
    switch (action) {
      case "read":
        effect = focused ? `${describeContent(focused)}.` : describeSession(sessionRef.current, questions);
        break;
      case "nextItem":
      case "prevItem": {
        const moved = region ? moveFocus(action === "nextItem" ? 1 : -1, region) : null;
        effect = moved ? t.effects.focused(describeContent(moved)) : t.effects.nothingToFocus;
        break;
      }
      case "activate":
        // Like the player, the focused control is pressed as Enter would; submitting still asks first.
        if (focused?.matches(ACTIVATABLE) && !focused.matches(":disabled")) {
          effect = t.effects.activated(nameOf(focused));
          focused.click();
        } else {
          effect = t.effects.nothingFocused;
        }
        break;
      case "submit":
        effect = t.effects.submit;
        break;
      default:
        effect = step(action);
    }
    counter.current += 1;
    const entry: Recognised = { id: counter.current, action, method, detail, effect };
    setRecent((list) => [entry, ...list].slice(0, RECENT));
    // One message: anything the action said itself would be replaced before it is heard.
    announce(t.feedback.announce(actionLabel(action), t.methods[method], effect));
  };
  const performRef = useRef(perform);
  performRef.current = perform;

  // The student's own shortcuts, then the fixed submit key, taken before the page's other keys see them.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const binding = matchShortcut(bindings, {
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
        target: event.target,
        altGraph: event.getModifierState?.("AltGraph"),
      });
      const action = binding ? FROM_SHORTCUT[binding.action] : isSubmitKey(event) ? "submit" : undefined;
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) performRef.current(action, "keyboard", keyNames(binding?.chord ?? SUBMIT_CHORD).join(" + "));
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [bindings]);

  const gestureFor = (action: PracticeAction) =>
    rows.find((row) => row.action === action)?.gestures.map(gestureName).join(" / ") || null;
  const gesture = useGestureInput({
    settings: gestureSettings,
    onAction: (action) => performRef.current(action, "gesture", gestureFor(action)),
    onSubmitHold: () => performRef.current("submit", "gesture", practiceInput.controls.submitHold.gesture),
  });
  useGestureKey({
    enabled: gesture.offered,
    onPress: gesture.toggle,
    yieldsTo: () => bindings.some(({ chord }) => sameChord(chord, GESTURE_KEY_CHORD)),
  });

  const loading = shortcutList.isPending || gestureConfig.isPending;
  const last = recent[0];

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>
      <PageKeys
        keys={[
          [keyNames(SUBMIT_CHORD).join("+"), t.keys.submit],
          ...(gesture.offered ? [[keyNames(GESTURE_KEY_CHORD).join("+"), t.keys.gesture] as const] : []),
        ]}
      />

      {loading ? <p role="status">{t.loading}</p> : null}
      {shortcutList.isError || gestureConfig.isError ? (
        <p className="flex items-start gap-2 rounded-md border-2 border-border p-4">
          <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0" />
          {t.loadFailed}
        </p>
      ) : null}

      <div className="grid items-start gap-8 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-8">
          {loading ? null : (
            <ControlsTable rows={rows} lastAction={last?.action} noShortcuts={!bindings.length} onTry={(action) => perform(action, "button", null)} />
          )}

          <section aria-labelledby="input-practice-gestures" className="flex flex-col gap-4 rounded-lg border-2 border-border p-5">
            <h2 id="input-practice-gestures" className="text-2xl font-extrabold">{t.camera.heading}</h2>
            {gesture.offered ? (
              <>
                <p>{t.camera.intro}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <p className="flex items-center gap-2 font-bold">
                    {gesture.mode === "gesture" ? <Camera aria-hidden className="size-5" /> : <CameraOff aria-hidden className="size-5" />}
                    {gesture.starting ? practiceInput.gesture.starting : gesture.mode === "gesture" ? practiceInput.gesture.cameraOn : practiceInput.gesture.cameraOff}
                  </p>
                  <Button
                    variant="outline-strong"
                    size="exam"
                    onClick={gesture.toggle}
                    disabled={gesture.starting}
                    aria-pressed={gesture.mode === "gesture"}
                    aria-keyshortcuts="Alt+G"
                  >
                    <Hand aria-hidden />
                    {practiceInput.gesture.toggleLabel}
                  </Button>
                </div>
                {gesture.notice && gesture.mode !== "gesture" ? (
                  <p className="flex items-start gap-2 rounded-md border-2 border-border bg-muted p-3 font-medium">
                    <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0" />
                    {gesture.notice}
                  </p>
                ) : null}
                <div role="group" aria-labelledby="input-practice-simulate" className="flex flex-col gap-3">
                  <h3 id="input-practice-simulate" className="text-xl font-bold">{t.camera.simulateHeading}</h3>
                  <p>{t.camera.simulateIntro}</p>
                  <ul className="flex flex-wrap gap-3">
                    {simulated.map(({ gesture: code, action, hold }) => {
                      const name = hold ? practiceInput.controls.submitHold.gesture : gestureName(code);
                      return (
                        <li key={`${code}-${action}`}>
                          <Button variant="outline-strong" size="exam" onClick={() => perform(action, "simulatedGesture", name)}>
                            <Hand aria-hidden />
                            {name}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            ) : (
              <p>{t.camera.disabled}</p>
            )}
            {/* Never shown: the recognizer reads the frames, which stay on this computer. */}
            <video ref={gesture.videoRef} muted playsInline aria-hidden className="pointer-events-none fixed -left-[9999px] size-px opacity-0" />
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <Feedback recent={recent} />
          <MockQuestions
            ref={regionRef}
            questions={questions}
            session={session}
            onNavigate={(navigation) => commit({ ...sessionRef.current, navigation })}
            onAnswer={(questionId, value) =>
              commit({ ...sessionRef.current, answers: { ...sessionRef.current.answers, [questionId]: value } })
            }
            onStep={(direction) => {
              step(direction);
            }}
          />
        </div>
      </div>
    </div>
  );
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <>
      <span className="sr-only">{keys.join(" + ")}</span>
      <KbdGroup aria-hidden>
        {keys.map((key, index) => (
          <Fragment key={`${key}-${index}`}>
            {index ? <span>+</span> : null}
            <Kbd size="exam">{key}</Kbd>
          </Fragment>
        ))}
      </KbdGroup>
    </>
  );
}

function ControlsTable({ rows, lastAction, noShortcuts, onTry }: {
  rows: ActionControl[];
  lastAction: PracticeAction | undefined;
  noShortcuts: boolean;
  onTry: (action: PracticeAction) => void;
}) {
  const c = t.controls;
  return (
    <section aria-labelledby="input-practice-controls" className="flex flex-col gap-4">
      <h2 id="input-practice-controls" className="text-2xl font-extrabold">{c.heading}</h2>
      {noShortcuts ? <p className="max-w-prose">{c.noShortcuts}</p> : null}
      <div className="overflow-x-auto rounded-lg border-2 border-border">
        <Table aria-labelledby="input-practice-controls">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{c.action}</TableHead>
              <TableHead scope="col">{c.keyboard}</TableHead>
              <TableHead scope="col">{c.gesture}</TableHead>
              <TableHead scope="col">{c.tryColumn}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const gestures = row.gestures.map(gestureName);
              if (row.holdGesture) gestures.push(practiceInput.controls.submitHold.gesture);
              return (
                <TableRow key={row.action}>
                  <TableHead scope="row" className="whitespace-normal">
                    <span className="flex flex-wrap items-center gap-2">
                      {row.label}
                      {lastAction === row.action ? (
                        <span className="inline-flex items-center gap-1 rounded-md border-2 border-foreground px-2 text-sm font-bold">
                          <CircleCheck aria-hidden className="size-4" />
                          {c.lastUsed}
                        </span>
                      ) : null}
                    </span>
                  </TableHead>
                  <TableCell>{row.keys ? <Keys keys={row.keys} /> : <span className="text-muted-foreground">{c.notSet}</span>}</TableCell>
                  <TableCell className="whitespace-normal">
                    {gestures.length ? gestures.join(" / ") : <span className="text-muted-foreground">{c.noGesture}</span>}
                  </TableCell>
                  <TableCell>
                    <Button variant="outline-strong" size="exam" aria-label={c.tryLabel(row.label)} onClick={() => onTry(row.action)}>
                      {c.tryButton}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

/** The last action, shown in full; the announcement carries it to a screen reader, so this is not a live region. */
function Feedback({ recent }: { recent: Recognised[] }) {
  const f = t.feedback;
  const [last, ...earlier] = recent;
  return (
    <section aria-labelledby="input-practice-feedback" className="flex flex-col gap-4 rounded-lg border-4 border-foreground p-5">
      <h2 id="input-practice-feedback" className="text-2xl font-extrabold">{f.heading}</h2>
      {last ? (
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt className="font-bold">{f.action}</dt>
          <dd className="flex items-center gap-2 text-2xl font-extrabold">
            <CircleCheck aria-hidden className="size-6 shrink-0" />
            {actionLabel(last.action)}
          </dd>
          <dt className="font-bold">{f.method}</dt>
          <dd><Method entry={last} /></dd>
          <dt className="font-bold">{f.effect}</dt>
          <dd>{last.effect}</dd>
        </dl>
      ) : (
        <p>{f.none}</p>
      )}
      {earlier.length ? (
        <div className="flex flex-col gap-2 border-t-2 border-border pt-3">
          <h3 className="text-lg font-bold">{f.recent}</h3>
          <ol className="flex flex-col gap-1 text-base">
            {earlier.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-x-2">
                <span className="font-semibold">{actionLabel(entry.action)}</span>
                <span aria-hidden>·</span>
                <Method entry={entry} />
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

function Method({ entry }: { entry: Recognised }) {
  const Icon = METHOD_ICONS[entry.method];
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Icon aria-hidden className="size-5 shrink-0" />
      {t.methods[entry.method]}
      {entry.detail ? <span>({entry.detail})</span> : null}
    </span>
  );
}
