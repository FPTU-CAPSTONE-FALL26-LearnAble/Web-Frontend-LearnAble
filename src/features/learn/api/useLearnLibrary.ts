import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSubjects, getTopics, type LearningMaterial } from "@/api/catalog";
import { getMyCurriculumSubjectIds } from "@/api/learningAssistant";
import { getPublishedMaterials } from "@/api/studentLearning";

/**
 * The names a material needs to be found: its topic, and the subject that
 * topic belongs to. A material only carries a topic id.
 */
export type LearnCatalogue = {
  /** topicId → its name and subject. */
  topics: Map<string, { name: string; subjectId: string }>;
  /** subjectId → "CODE — Name". */
  subjects: Map<string, string>;
};

async function loadCatalogue(): Promise<LearnCatalogue> {
  const [topics, subjects] = await Promise.all([getTopics(), getSubjects()]);
  return {
    topics: new Map(
      topics.items.map((topic) => [topic.topicId, { name: topic.topicName, subjectId: topic.subjectId }]),
    ),
    subjects: new Map(
      subjects.items.map((subject) => [
        subject.subjectId,
        [subject.subjectCode, subject.subjectNameEn].filter(Boolean).join(" — "),
      ]),
    ),
  };
}

export function useLearnCatalogue() {
  return useQuery({
    queryKey: ["learn", "catalogue"],
    queryFn: loadCatalogue,
    staleTime: 5 * 60_000,
    // The page explains a failure itself.
    meta: { silent: true },
  });
}

/**
 * The subjects of the student's curriculum, found the same way as the AI
 * assistant's courses (profile → curriculum → its subjects). There is no
 * Backend endpoint that lists a student's own materials, so the library is
 * filtered with these. Empty when the student has no curriculum, or one with
 * no subjects yet.
 */
export function useCurriculumSubjects() {
  return useQuery({
    queryKey: ["learn", "curriculum"],
    queryFn: async () => new Set((await getMyCurriculumSubjectIds()) ?? []),
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
}

export type LibraryMaterial = {
  material: LearningMaterial;
  topicName: string | null;
  subjectId: string;
};

export type LibrarySubject = {
  subjectId: string;
  name: string;
  materials: LibraryMaterial[];
};

/**
 * Published materials of the student's subjects, grouped by subject in name
 * order. A material whose topic or subject is unknown cannot be shown to
 * belong to the curriculum, so it is left out.
 */
export function groupBySubject(
  materials: readonly LearningMaterial[],
  catalogue: LearnCatalogue,
  curriculum: ReadonlySet<string>,
): LibrarySubject[] {
  const groups = new Map<string, LibrarySubject>();
  for (const material of materials) {
    const topic = material.topicId ? catalogue.topics.get(material.topicId) : undefined;
    if (!topic || !curriculum.has(topic.subjectId)) continue;
    const name = catalogue.subjects.get(topic.subjectId);
    if (!name) continue;
    const group = groups.get(topic.subjectId) ?? { subjectId: topic.subjectId, name, materials: [] };
    group.materials.push({ material, topicName: topic.name, subjectId: topic.subjectId });
    groups.set(topic.subjectId, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function useLearnLibrary() {
  const curriculum = useCurriculumSubjects();
  const catalogue = useLearnCatalogue();
  const hasSubjects = (curriculum.data?.size ?? 0) > 0;
  const materials = useQuery({
    queryKey: ["learn", "materials"],
    queryFn: getPublishedMaterials,
    staleTime: 60_000,
    // Nothing to list for a student without subjects.
    enabled: hasSubjects,
    meta: { silent: true },
  });
  const subjects = useMemo(
    () =>
      materials.data && catalogue.data && curriculum.data
        ? groupBySubject(materials.data, catalogue.data, curriculum.data)
        : null,
    [materials.data, catalogue.data, curriculum.data],
  );
  return {
    isPending: curriculum.isPending || (hasSubjects && (materials.isPending || catalogue.isPending)),
    error: curriculum.error ?? materials.error ?? catalogue.error,
    refetch: () => Promise.all([curriculum.refetch(), materials.refetch(), catalogue.refetch()]),
    /** The student's curriculum has no subjects (or there is no curriculum). */
    noCurriculum: curriculum.data !== undefined && !hasSubjects,
    subjects,
  };
}
