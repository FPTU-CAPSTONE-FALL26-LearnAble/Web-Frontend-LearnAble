# Institutional landing assets and demo

The institutional homepage uses real LearnAble Desktop exam captures with sample data, not production student records. Capture source: DesktopApplication-Frontend-Learnable develop revision `434a861`, using the shared assessment player. English question text was substituted only in the capture harness; interface controls remain available in English/Vietnamese.

- `public/assets/landing/desktop-434a861-en/`: English sample exam text, both UI locales. The active hero uses the contrast and light exam captures. Keyboard help is now a designed card with a full accessible textual guide rather than an image of the desktop help table.
- `public/assets/landing/desktop-434a861/`: original desktop captures retained as source reference.
- `public/assets/landing/exam-demo-en/`: active English sample recordings, synthesized offline with the installed Microsoft Zira Desktop voice via Windows System.Speech, rate -1, 22050Hz WAV. These are sample narration, not a claim about production backend voices.
- `public/assets/landing/exam-demo/`: original Vietnamese desktop demo recordings retained as source reference.

The interactive exam journey uses the shared assessment player for choice, C coding and PlantUML questions, followed by local review and a demo receipt. Sample code/diagram execution is illustrative, with no real exam submission, camera activation or backend grading. Narration is opt-in. Institutional pages suppress automatic app speech/cues while retaining screen-reader semantics and student-route audio preferences.

The keyboard guide intentionally documents only the ten main desktop exam shortcuts for listening, answering, navigation, time, submission and help. Editor-specific commands and secondary controls are omitted. Personalised bindings can override defaults; the desktop's own per-attempt help remains authoritative. The marketing guide does not bind these keys to exam actions on the landing page.
