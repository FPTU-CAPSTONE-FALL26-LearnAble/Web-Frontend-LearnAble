import { vi } from "vitest";
import type { LearningMaterial } from "@/api/catalog";

/** Stands in for the browser's audio element: `play()` reports "playing", and a test ends or breaks it by hand. */
export class FakeAudio extends EventTarget {
  static instances: FakeAudio[] = [];
  currentTime = 0;
  duration = 60;
  playbackRate = 1;
  preload = "";
  paused = true;
  constructor(public src: string) {
    super();
    FakeAudio.instances.push(this);
  }
  play = vi.fn(async () => {
    this.paused = false;
    this.dispatchEvent(new Event("playing"));
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  removeAttribute = vi.fn();
  end() {
    this.dispatchEvent(new Event("ended"));
  }
  fail() {
    this.dispatchEvent(new Event("error"));
  }
}

export class FakeUtterance {
  voice: unknown = null;
  lang = "";
  rate = 1;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

/** Installs a speech engine that only records what it was asked to say. */
export function installSpeech() {
  const spoken: FakeUtterance[] = [];
  const synthesis = {
    speak: vi.fn((utterance: FakeUtterance) => void spoken.push(utterance)),
    cancel: vi.fn(),
    getVoices: () => [],
  };
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("speechSynthesis", synthesis);
  return { spoken, synthesis };
}

export const material = (over: Partial<LearningMaterial> = {}): LearningMaterial => ({
  materialId: "material-1",
  topicId: "topic-1",
  uploadedBy: null,
  title: "Introduction to objects",
  description: "What a class is and how objects are made from it.",
  materialType: "PDF",
  fileUrl: null,
  fileName: "objects.pdf",
  fileSizeBytes: 1024,
  pageCount: 3,
  ocrStatus: "Completed",
  hasManagedFile: true,
  status: "Published",
  uploadedAt: "2026-11-01T08:00:00Z",
  ...over,
});

/** A PDF whose pages each hold the given lines; one line is one sentence here. */
export function fakePdf(pages: string[][]) {
  return {
    numPages: pages.length,
    getPage: vi.fn(async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: (pages[pageNumber - 1] ?? []).map((str, line) => ({
          str,
          hasEOL: true,
          height: 12,
          // Far apart, so every line is its own paragraph.
          transform: [1, 0, 0, 1, 0, 700 - line * 60],
        })),
      }),
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
      render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
    })),
    destroy: vi.fn(async () => undefined),
  };
}
