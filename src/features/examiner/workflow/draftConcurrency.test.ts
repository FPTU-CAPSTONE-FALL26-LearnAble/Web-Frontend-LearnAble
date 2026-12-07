import { subjectSnapshot, paperSnapshot, safeDraftETag } from "./draftConcurrency";

describe("draft resource concurrency", () => {
 it("accepts a parent revision changed by paper creation when saved fields are unchanged", () => {
  const saved = subjectSnapshot({ subjectId: "s", name: "Exam", durationMinutes: 90 });
  expect(safeDraftETag("subject-v1", "subject-v2", saved, saved)).toBe("subject-v2");
 });
 it("refuses newer saved changes and legacy drafts with no baseline", () => {
  const saved = subjectSnapshot({ name: "Original" });
  expect(() => safeDraftETag("v1", "v2", saved, subjectSnapshot({ name: "Changed elsewhere" }))).toThrow();
  expect(() => safeDraftETag("v1", "v2", undefined, saved)).toThrow();
 });
 it("requires a current resource ETag and never substitutes a paper token", () => {
  expect(() => safeDraftETag("subject-v1", null, undefined, {})).toThrow();
  expect(() => safeDraftETag("paper-v1", "subject-v1", undefined, {})).toThrow();
  expect(safeDraftETag("subject-v1", "subject-v1", undefined, {})).toBe("subject-v1");
 });
 it("checks paper details independently, normalizing nullable scenario and order", () => {
  expect(paperSnapshot({ scenario: null })).toEqual(paperSnapshot({ scenario: "", preserveQuestionOrder: false }));
  expect(() => safeDraftETag("p1", "p2", paperSnapshot({ scenario: "Old" }), paperSnapshot({ scenario: "New" }))).toThrow();
 });
});
