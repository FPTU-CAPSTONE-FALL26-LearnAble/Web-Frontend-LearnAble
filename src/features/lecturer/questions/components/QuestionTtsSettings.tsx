import { useId } from "react";
import { useQuestionTtsPreferences } from "../model/questionTtsPreferences";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";

export function QuestionTtsSettings() {
  const id = useId();
  const { language, set } = useQuestionTtsPreferences();
  return <div className="flex shrink-0 items-center gap-2">
    <label htmlFor={`${id}-language`} className="text-sm font-medium">Audio language</label>
    <Select value={language} onValueChange={(value) => set({ language: value as "en" | "vi" })}>
      <SelectTrigger id={`${id}-language`} size="exam"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="vi">Vietnamese</SelectItem></SelectContent>
    </Select>
  </div>;
}
