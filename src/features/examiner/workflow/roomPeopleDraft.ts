import { create } from "zustand";
import { autoAssignSeats, cancelExamEnrollment, getExamEnrollments, getExamInvigilators, setExamInvigilators } from "@/api/exams";

type Draft = { students?: Set<string>; invigilators?: Set<string> };
export const useRoomPeopleDraft = create<{
  rooms: Record<string, Draft>;
  set: (id: string, kind: keyof Draft, value: Set<string> | null) => void;
  clear: (id: string) => void;
}>((set) => ({
  rooms: {},
  set: (id, kind, value) => set((state) => {
    const rooms = { ...state.rooms };
    const draft = { ...rooms[id] };
    if (value === null) delete draft[kind]; else draft[kind] = value;
    if (draft.students || draft.invigilators) rooms[id] = draft; else delete rooms[id];
    return { rooms };
  }),
  clear: (id) => set((state) => { const rooms = { ...state.rooms }; delete rooms[id]; return { rooms }; }),
}));

/** Persist only on explicit publication, keeping drafts after a failed save. */
export async function saveRoomPeopleDraft(id: string) {
  const draft = useRoomPeopleDraft.getState().rooms[id];
  if (!draft) return;
  if (draft.students && !draft.students.size) throw new Error("Select at least one student before publishing.");
  if (draft.invigilators && !draft.invigilators.size) throw new Error("Select at least one invigilator before publishing.");
  if (draft.students) {
    for (const student of await getExamEnrollments(id)) {
      if (!/cancel/i.test(student.status) && !draft.students.has(student.studentId)) await cancelExamEnrollment(id, student.enrollmentId);
    }
    await autoAssignSeats(id);
  }
  if (draft.invigilators) {
    const selected = (await getExamInvigilators(id)).filter((person) => draft.invigilators!.has(person.lecturerId));
    if (selected.length !== draft.invigilators.size) throw new Error("The invigilator list changed. Reload it before publishing.");
    await setExamInvigilators(id, selected.map((person, index) => ({ lecturerId: person.lecturerId, assignmentRole: index === 0 ? "Chief" : "Assistant" })));
  }
  useRoomPeopleDraft.getState().clear(id);
}
