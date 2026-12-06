import { useEffect, useState } from "react";
import { AssessmentPlayer } from "@/shared/ui/patterns/exam/AssessmentPlayer";
import { applyContrastTheme } from "@/shared/a11y/contrastTheme";
import type {
  ContrastOption,
  PlayerControls,
} from "@/shared/ui/patterns/exam/AssessmentPlayerOptions";
import type { TextScaleOption } from "@/shared/ui/patterns/exam/AssessmentPlayerTextSizeOptions";
import type { Answers } from "@/shared/ui/patterns/exam/assessment-player-types";
import {
  assessmentPlayerCandidate,
  assessmentPlayerQuestions,
  assessmentPlayerTitle,
} from "@/features/demo/data/assessmentPlayer";

const DEMO_TOTAL_MS = 60 * 60 * 1000;
const DEMO_REMAINING_MS = 35 * 60 * 1000;

/** What a desktop host would list for a student with a few shortcuts and the built-in gestures. */
const DEMO_CONTROLS: PlayerControls = {
  keyboard: [
    { action: "Next question", keys: ["Ctrl", "Alt", "→"] },
    { action: "Previous question", keys: ["Ctrl", "Alt", "←"] },
    { action: "Choose option A", keys: ["Alt", "1"] },
    { action: "Read what has focus", keys: ["Alt", "Shift", "R"] },
  ],
  gestures: [
    { action: "Next question", gesture: "Open palm" },
    { action: "Previous question", gesture: "Closed fist" },
    { action: "Choose the next option", gesture: "Thumb up" },
  ],
};

export function AssessmentPlayerDemoRoute() {
  const [answers, setAnswers] = useState<Answers>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [textScale, setTextScale] = useState<TextScaleOption>(100);
  const [contrast, setContrast] = useState<ContrastOption>("default");
  const [remainingMs, setRemainingMs] = useState(DEMO_REMAINING_MS);

  useEffect(() => {
    const id = window.setInterval(
      () => setRemainingMs((ms) => Math.max(0, ms - 1000)),
      1000,
    );
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reduceMotion = "true";
    return () => {
      delete root.dataset.reduceMotion;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (textScale === 100) root.style.removeProperty("--text-scale");
    else root.style.setProperty("--text-scale", String(textScale / 100));
    return () => {
      root.style.removeProperty("--text-scale");
    };
  }, [textScale]);

  useEffect(() => {
    applyContrastTheme(contrast);
    return () => applyContrastTheme("default");
  }, [contrast]);

  return (
    <AssessmentPlayer
      title={assessmentPlayerTitle}
      candidate={assessmentPlayerCandidate}
      exam={{ name: "PRO192 - Final Exam", id: "07342" }}
      timeLimit={{ remainingMs, totalMs: DEMO_TOTAL_MS }}
      questions={assessmentPlayerQuestions}
      answers={answers}
      flagged={flagged}
      contrast={contrast}
      onContrastChange={setContrast}
      textScale={textScale}
      onTextScaleChange={setTextScale}
      controls={DEMO_CONTROLS}
      onAnswerChange={(questionId, value) =>
        setAnswers((previous) => ({ ...previous, [questionId]: value }))
      }
      onToggleFlag={(questionId) =>
        setFlagged((items) =>
          items.includes(questionId)
            ? items.filter((id) => id !== questionId)
            : [...items, questionId],
        )
      }
      onGoToSubmission={() => {
        setAnswers({});
        setFlagged([]);
      }}
      onStartOver={() => {
        setAnswers({});
        setFlagged([]);
      }}
    />
  );
}
