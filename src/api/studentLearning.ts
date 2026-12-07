import { z } from "zod";
import { envelopeFailure, request } from "@/api/client";
import { getMaterials, materialSchema, type LearningMaterial } from "@/api/catalog";

/**
 * What a student can read of the learning materials their lecturers published.
 *
 * The Backend gives a student the material itself, its pages (number, and
 * whether a lecturer published a recording for it) and a short-lived link to
 * that recording. It does not give the page's text: the reader takes that from
 * the material's own file (see `features/learn/pdf`).
 */

function envelope<T extends z.ZodTypeAny>(schema: T) {
  return z.object({
    success: z.boolean(),
    message: z.string().nullable().optional(),
    data: schema.nullable(),
    errors: z.array(z.string()).nullable().optional(),
  });
}

async function unwrap<T extends z.ZodTypeAny>(path: string, schema: T): Promise<z.infer<T>> {
  const response = await request(path, envelope(schema));
  if (!response.success || response.data == null) throw envelopeFailure(response);
  return response.data;
}

const id = (value: string) => encodeURIComponent(value);

const pageSchema = z.object({
  slideId: z.string(),
  slideNumber: z.number(),
  hasPublishedAudio: z.boolean(),
});
export type StudentMaterialPage = z.infer<typeof pageSchema>;

const playbackSchema = z.object({
  availability: z.string().nullable().optional(),
  playback: z
    .object({ url: z.string().nullable().optional(), expiresAt: z.string().nullable().optional() })
    .nullable()
    .optional(),
});

const fileLinkSchema = z.object({ url: z.string().nullable().optional(), expiresAt: z.string().nullable().optional() });

/** A material is listed for students only once it is published. */
const isPublished = (material: LearningMaterial) => material.status === "Published";

const PAGE_SIZE = 100;
/** Stops a runaway loop if the Backend keeps saying there is another page. */
const MAX_PAGES = 10;

/** Every published material, newest first as the Backend returns them. */
export async function getPublishedMaterials(): Promise<LearningMaterial[]> {
  const all: LearningMaterial[] = [];
  for (let pageNumber = 1; pageNumber <= MAX_PAGES; pageNumber += 1) {
    const page = await getMaterials({ PageNumber: pageNumber, PageSize: PAGE_SIZE });
    all.push(...page.items);
    if (!page.hasNextPage) break;
  }
  return all.filter(isPublished);
}

export const getStudentMaterial = (materialId: string): Promise<LearningMaterial> =>
  unwrap(`/LearningMaterials/${id(materialId)}`, materialSchema) as Promise<LearningMaterial>;

/** The pages of a material in reading order. Empty for a material that was never split into pages. */
export async function getStudentMaterialPages(materialId: string): Promise<StudentMaterialPage[]> {
  const pages = await unwrap(`/student/materials/${id(materialId)}/slides`, z.array(pageSchema));
  return [...pages].sort((a, b) => a.slideNumber - b.slideNumber);
}

/** A link to the lecturer's recording of a page, or `null` when none is published. The link expires. */
export async function getStudentPageAudioUrl(slideId: string): Promise<string | null> {
  const playback = await unwrap(`/student/slides/${id(slideId)}/audio/playback-url`, playbackSchema);
  return playback.playback?.url ?? null;
}

/** A short-lived link to the material's own file. Refused (409) for a material that has no stored file. */
export async function getStudentMaterialFileUrl(materialId: string): Promise<string | null> {
  const link = await unwrap(`/LearningMaterials/${id(materialId)}/file`, fileLinkSchema);
  return link.url ?? null;
}
