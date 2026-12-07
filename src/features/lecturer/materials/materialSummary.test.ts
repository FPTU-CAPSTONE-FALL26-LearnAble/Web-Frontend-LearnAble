import { expect, it } from "vitest";
import type { LearningMaterial } from "@/api/catalog";
import { summarizeMaterials } from "./materialSummary";

it("counts statuses separately from missing required metadata", () => {
  const rows = [
    { title: "Published notes", topicId: "t1", materialType: "PDF", status: "Published" },
    { title: "Draft notes", topicId: "t1", materialType: "PDF", status: "Draft" },
    { title: "Archived notes", topicId: "t1", materialType: "PDF", status: "Archived" },
    { title: "Not available", topicId: "t1", materialType: "PDF", status: "Draft" },
    { title: "Missing topic", topicId: null, materialType: "PDF", status: "Draft" },
    { title: "Missing type", topicId: "t1", materialType: " ", status: "Draft" },
  ] as LearningMaterial[];
  expect(summarizeMaterials(rows)).toEqual({ total: 6, published: 1, archived: 1, needsMetadata: 3 });
});

it("returns real zeroes for an empty library", () => {
  expect(summarizeMaterials([])).toEqual({ total: 0, published: 0, archived: 0, needsMetadata: 0 });
});
