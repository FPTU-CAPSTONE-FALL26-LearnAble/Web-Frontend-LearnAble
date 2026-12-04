import type { LearningMaterial } from "@/api/catalog";

/** Required upload metadata; description and audio are optional. */
export function summarizeMaterials(materials: LearningMaterial[]) {
  const missing = (value: string | null | undefined) => !value?.trim() || value.trim().toLowerCase() === "not available";
  return {
    total: materials.length,
    published: materials.filter((material) => material.status.toLowerCase() === "published").length,
    needsMetadata: materials.filter((material) => missing(material.title) || missing(material.topicId) || missing(material.materialType)).length,
    archived: materials.filter((material) => material.status.toLowerCase() === "archived").length,
  };
}
