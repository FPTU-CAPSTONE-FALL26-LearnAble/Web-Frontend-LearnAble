import { useQueryClient } from "@tanstack/react-query";
import {
  createCurriculum,
  createDepartment,
  createExamRoom,
  createExamType,
  createMajor,
  createSemester,
  createSubject,
  createTopic,
  getAdminSubjects,
  getDepartments,
  getMajors,
  type CreateCurriculumBody,
  type CreateDepartmentBody,
  type CreateMajorBody,
  type CreateSemesterBody,
  type CreateSubjectBody,
  type CreateTopicBody,
  type ExamRoomBody,
  type ExamTypeBody,
} from "@/api/admin";
import { fetchAllPages } from "@/api/pagination";
import { ImportExcelButton, type ImportOutcome } from "@/components/workbench/ImportExcelButton";
import type { ImportColumn } from "@/lib/excelSheetImport";
import { adminKeys, useUniversityScope } from "../api/useAdminData";

/**
 * Excel imports for the catalogue lists. The Backend has no bulk endpoint for these,
 * so each row goes through the same create call as the "New …" form and is refused
 * by the same rules (a code that already exists, for example).
 */

type Values = Record<string, string>;
const NO_UNIVERSITY = "Your account is not linked to a university, so nothing can be imported.";
const description: ImportColumn = { header: "Description", key: "description", note: "A short note." };

/** Refetches the lists an import can change. */
function useRefresh(...resources: string[]) {
  const queryClient = useQueryClient();
  return () => {
    for (const resource of resources) void queryClient.invalidateQueries({ queryKey: adminKeys.resource(resource) });
  };
}

/** Finds what a row refers to by its code, ignoring case. */
function byCode<Item>(items: Item[], codeOf: (item: Item) => string) {
  const found = new Map(items.map((item) => [codeOf(item).trim().toLowerCase(), item]));
  return (code: string) => found.get(code.trim().toLowerCase());
}

const loadDepartments = async () =>
  byCode((await fetchAllPages((PageNumber, PageSize) => getDepartments({ PageNumber, PageSize }))).items, (row) => row.departmentCode);
type DepartmentLookup = Awaited<ReturnType<typeof loadDepartments>>;

export function DepartmentsImport() {
  const { universityId } = useUniversityScope();
  const refresh = useRefresh("departments");
  return (
    <ImportExcelButton<CreateDepartmentBody>
      name="departments"
      sheet="Departments"
      noun="department"
      columns={[
        { header: "Code", key: "code", required: true, note: "Unique department code.", example: "SE" },
        { header: "Department", key: "name", required: true, note: "Department name.", example: "Software Engineering" },
        description,
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      toBody={(values): ImportOutcome<CreateDepartmentBody> =>
        universityId
          ? { body: { universityId, departmentCode: values.code, departmentName: values.name, description: values.description || null } }
          : { errors: [NO_UNIVERSITY] }}
      create={createDepartment}
      onImported={refresh}
    />
  );
}

export function MajorsImport() {
  const refresh = useRefresh("majors");
  return (
    <ImportExcelButton<CreateMajorBody, DepartmentLookup>
      name="majors"
      sheet="Majors"
      noun="major"
      columns={[
        { header: "Code", key: "code", required: true, note: "Unique major code.", example: "SE-AI" },
        { header: "Major", key: "name", required: true, note: "Major name.", example: "Artificial Intelligence" },
        { header: "Department code", key: "department", required: true, note: "Code of a department that already exists.", example: "SE" },
        description,
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      prepare={loadDepartments}
      toBody={(values, departments) => {
        const owner = departments(values.department);
        return owner
          ? { body: { departmentId: owner.departmentId, majorCode: values.code, majorName: values.name, description: values.description || null } }
          : { errors: [`No department has the code "${values.department}".`] };
      }}
      create={createMajor}
      onImported={refresh}
    />
  );
}

export function SubjectsImport() {
  const { universityId } = useUniversityScope();
  const refresh = useRefresh("subjects");
  return (
    <ImportExcelButton<CreateSubjectBody, DepartmentLookup>
      name="subjects"
      sheet="Subjects"
      noun="subject"
      columns={[
        { header: "Code", key: "code", required: true, note: "Unique subject code.", example: "PRF192" },
        { header: "English name", key: "nameEn", required: true, example: "Programming Fundamentals" },
        { header: "Vietnamese name", key: "nameVi", example: "Cơ sở lập trình" },
        { header: "Department code", key: "department", note: "Code of an existing department. Leave empty for a subject with no department.", example: "SE" },
        description,
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      prepare={loadDepartments}
      toBody={(values, departments) => {
        if (!universityId) return { errors: [NO_UNIVERSITY] };
        const owner = values.department ? departments(values.department) : undefined;
        if (values.department && !owner) return { errors: [`No department has the code "${values.department}".`] };
        return {
          body: {
            universityId,
            departmentId: owner?.departmentId ?? null,
            subjectCode: values.code,
            subjectNameEn: values.nameEn,
            subjectNameVi: values.nameVi || null,
            description: values.description || null,
          },
        };
      }}
      create={createSubject}
      onImported={refresh}
    />
  );
}

const loadSubjects = async () =>
  byCode((await fetchAllPages((PageNumber, PageSize) => getAdminSubjects({ PageNumber, PageSize }))).items, (row) => row.subjectCode);

export function TopicsImport() {
  const refresh = useRefresh("topics");
  return (
    <ImportExcelButton<CreateTopicBody, Awaited<ReturnType<typeof loadSubjects>>>
      name="topics"
      sheet="Topics"
      noun="topic"
      columns={[
        { header: "Subject code", key: "subject", required: true, note: "Code of a subject that already exists.", example: "PRF192" },
        { header: "Code", key: "code", required: true, note: "Topic code, unique within its subject.", example: "T01" },
        { header: "Topic", key: "name", required: true, note: "Topic name.", example: "Loops" },
        description,
      ]}
      identify={{ label: "Subject and code", of: (values) => [values.subject, values.code].filter(Boolean).join(" · ") }}
      prepare={loadSubjects}
      toBody={(values, subjects) => {
        const owner = subjects(values.subject);
        return owner
          ? { body: { subjectId: owner.subjectId, topicCode: values.code, topicName: values.name, description: values.description || null } }
          : { errors: [`No subject has the code "${values.subject}".`] };
      }}
      create={createTopic}
      onImported={refresh}
    />
  );
}

export function SemestersImport() {
  const { universityId } = useUniversityScope();
  const refresh = useRefresh("semesters");
  return (
    <ImportExcelButton<CreateSemesterBody>
      name="semesters"
      sheet="Semesters"
      noun="semester"
      columns={[
        { header: "Code", key: "code", required: true, note: "Unique semester code.", example: "FA26" },
        { header: "Semester", key: "name", required: true, note: "Semester name.", example: "Fall 2026" },
        { header: "Academic year", key: "year", required: true, example: "2026-2027" },
        { header: "Start date", key: "start", required: true, kind: "date", note: "An Excel date or yyyy-mm-dd.", example: "2026-09-07" },
        { header: "End date", key: "end", required: true, kind: "date", note: "After the start date.", example: "2026-12-20" },
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      toBody={(values) => {
        if (!universityId) return { errors: [NO_UNIVERSITY] };
        if (values.end <= values.start) return { errors: ["End date must be after the start date."] };
        return {
          body: { universityId, semesterCode: values.code, semesterName: values.name, academicYear: values.year, startDate: values.start, endDate: values.end },
        };
      }}
      create={createSemester}
      onImported={refresh}
    />
  );
}

const loadMajors = async () =>
  byCode((await fetchAllPages((PageNumber, PageSize) => getMajors({ PageNumber, PageSize }))).items, (row) => row.majorCode);

export function CurriculumsImport() {
  const refresh = useRefresh("curriculums");
  return (
    <ImportExcelButton<CreateCurriculumBody, Awaited<ReturnType<typeof loadMajors>>>
      name="curriculums"
      sheet="Curriculums"
      noun="curriculum"
      columns={[
        { header: "Code", key: "code", required: true, note: "Unique curriculum code.", example: "BIT_SE_K20" },
        { header: "Curriculum", key: "name", required: true, note: "Curriculum name.", example: "Software Engineering K20" },
        { header: "Major code", key: "major", required: true, note: "Code of a major that already exists.", example: "SE-AI" },
        { header: "Version", key: "version", required: true, example: "1.0" },
        { header: "Intake year", key: "intake", required: true, kind: "integer", note: "Four-digit year.", example: "2026" },
        { header: "Effective from", key: "from", kind: "date", note: "An Excel date or yyyy-mm-dd.", example: "2026-09-01" },
        { header: "Effective to", key: "to", kind: "date", note: "After the effective-from date.", example: "2030-08-31" },
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      prepare={loadMajors}
      toBody={(values, majors) => {
        const errors: string[] = [];
        const owner = majors(values.major);
        if (!owner) errors.push(`No major has the code "${values.major}".`);
        if (!/^\d{4}$/.test(values.intake)) errors.push("Intake year must be a four-digit year.");
        if (values.from && values.to && values.to <= values.from) errors.push("Effective-to date must be after the effective-from date.");
        if (errors.length || !owner) return { errors };
        return {
          body: {
            majorId: owner.majorId,
            curriculumCode: values.code,
            curriculumName: values.name,
            version: values.version,
            intakeYear: Number(values.intake),
            effectiveFrom: values.from || null,
            effectiveTo: values.to || null,
          },
        };
      }}
      create={createCurriculum}
      onImported={refresh}
    />
  );
}

/** "Active"/"Inactive" (or yes/no, true/false); empty means active. */
const readActive = (value: string): boolean | null => {
  const text = value.trim().toLowerCase();
  if (!text || ["active", "yes", "true", "1"].includes(text)) return true;
  if (["inactive", "no", "false", "0"].includes(text)) return false;
  return null;
};
const status: ImportColumn = { header: "Status", key: "status", note: "Active or Inactive. Empty means Active.", example: "Active" };
const STATUS_ERROR = "Status must be Active or Inactive.";

export function ExamTypesImport({ onImported }: { onImported?: () => void }) {
  const refresh = useRefresh("examTypes");
  return (
    <ImportExcelButton<ExamTypeBody>
      name="exam-types"
      sheet="Exam types"
      noun="exam type"
      columns={[
        { header: "Code", key: "code", required: true, note: "Letters, digits, hyphens and underscores, up to 50 characters.", example: "FINAL" },
        { header: "Name", key: "name", required: true, maxLength: 200, example: "Final exam" },
        description,
        status,
      ]}
      identify={{ label: "Code", of: (values: Values) => values.code }}
      toBody={(values) => {
        const errors: string[] = [];
        if (!/^[A-Za-z0-9_-]{1,50}$/.test(values.code)) errors.push("Code may hold only letters, digits, hyphens and underscores, up to 50 characters.");
        const isActive = readActive(values.status);
        if (isActive === null) errors.push(STATUS_ERROR);
        if (errors.length || isActive === null) return { errors };
        return { body: { code: values.code, name: values.name, description: values.description || null, isActive } };
      }}
      create={createExamType}
      onImported={() => {
        refresh();
        onImported?.();
      }}
    />
  );
}

export function ExamRoomsImport({ universityId }: { universityId: string }) {
  const refresh = useRefresh("examRooms");
  return (
    <ImportExcelButton<ExamRoomBody>
      name="exam-rooms"
      sheet="Exam rooms"
      noun="exam room"
      columns={[
        { header: "Room code", key: "code", required: true, note: "Unique room code.", example: "R101" },
        { header: "Room", key: "name", required: true, note: "Room name.", example: "Computer Lab 1" },
        { header: "Building", key: "building", required: true, example: "Alpha" },
        { header: "Floor", key: "floor", kind: "integer", note: "Whole number.", example: "1" },
        status,
      ]}
      identify={{ label: "Room code", of: (values) => values.code }}
      toBody={(values) => {
        if (!universityId) return { errors: [NO_UNIVERSITY] };
        const isActive = readActive(values.status);
        if (isActive === null) return { errors: [STATUS_ERROR] };
        return {
          body: { universityId, roomCode: values.code, name: values.name, building: values.building, floor: values.floor ? Number(values.floor) : null, isActive },
        };
      }}
      create={createExamRoom}
      onImported={refresh}
    />
  );
}
