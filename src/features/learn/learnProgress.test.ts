import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAllProgress, getLastOpened, getProgress, saveProgress } from "@/features/learn/learnProgress";

describe("learn progress", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it("remembers the page and the pages finished, and can take one back", () => {
    expect(getProgress("m1")).toBeNull();
    saveProgress("m1", { page: 2, title: "Objects", pages: 5, done: 1 });
    saveProgress("m1", { page: 3, title: "Objects", pages: 5, done: 2 });
    expect(getProgress("m1")).toMatchObject({ page: 3, done: [1, 2], title: "Objects", pages: 5 });
    saveProgress("m1", { page: 3, title: "Objects", pages: 5, undone: 1 });
    expect(getProgress("m1")?.done).toEqual([2]);
  });

  it("names the material opened most recently", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T08:00:00Z"));
    saveProgress("m1", { page: 1, title: "Objects", pages: 5 });
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    saveProgress("m2", { page: 4, title: "Sets", pages: 9 });
    expect(getLastOpened()).toMatchObject({ materialId: "m2", title: "Sets", page: 4, pages: 9 });
    expect(Object.keys(getAllProgress())).toEqual(["m1", "m2"]);
  });

  it("starts empty when what is stored cannot be read", () => {
    localStorage.setItem("learnable.learn.progress", "not json");
    expect(getAllProgress()).toEqual({});
    expect(getLastOpened()).toBeNull();
  });
});
