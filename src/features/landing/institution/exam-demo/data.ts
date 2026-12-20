import type { PlayerQuestion } from "@/shared/ui/patterns/exam/assessment-player-types";
import { codingWorkspaceQuestions, runDemoCode } from "@/features/demo/data/codingWorkspace";
import { drawDemoDiagram } from "@/features/demo/data/plantUmlWorkspace";
import type { PlantUmlRenderer } from "@/shared/ui/patterns/exam/plantUmlRender";

export type DemoLanguage = "en" | "vi";
export const MCQ_ID = "desktop-stack";
export const CODE_ID = "coding-sum-even";
export const UML_ID = "demo-sequence";
export const englishChoice = {
  prompt:"Which data structure follows the last-in, first-out (LIFO) principle?",
  options:[{id:"a",text:"Queue"},{id:"b",text:"Stack"},{id:"c",text:"Doubly linked list"},{id:"d",text:"Hash table"}],
};
export const sampleCode = '#include <stdio.h>\n\nint main(void) {\n    int n, value, sum = 0;\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) {\n        scanf("%d", &value);\n        if (value % 2 == 0) sum += value;\n    }\n    printf("%d\\n", sum);\n    return 0;\n}\n';
export const sampleDiagram = "@startuml\nparticipant Student\nparticipant ExamApp\nStudent -> ExamApp : Submit answers\nExamApp -> Student : Show receipt\n@enduml";

export function demoQuestions(language: DemoLanguage): PlayerQuestion[] {
  const vi = language === "vi";
  const coding = codingWorkspaceQuestions.find(q => q.id === CODE_ID)!;
  return [
    {
      id: MCQ_ID, kind: "single", title: vi ? "Trắc nghiệm" : "Multiple choice",
      ...englishChoice, stemLang:"en",
    },
    { ...coding, title: vi ? "Lập trình (C)" : "Coding (C)", stemLang:"en" },
    { id:UML_ID, kind:"essay", title:"PlantUML", stemLang:"en", essay:{format:"PlantUml"}, prompt:"**Submit an exam and receive a receipt**\n\nDraw a sequence diagram with Student and ExamApp. Student sends Submit answers to ExamApp; ExamApp returns Show receipt.\n\nUse @startuml and @enduml. This demo uses a simplified local renderer." },
  ];
}
export { runDemoCode };
/** Explicitly use only the offline helper, never the optional production renderer. */
export const renderLocalDiagram: PlantUmlRenderer = async (source, signal) => {
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  return drawDemoDiagram(source);
};
