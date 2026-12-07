/**
 * Where a student is in each material, kept on this device: the page they
 * were on and the pages they have finished listening to or marked as read.
 * The Backend keeps no reading progress, so this is what "Continue" uses.
 */

const KEY = "learnable.learn.progress";

export type MaterialProgress = {
  /** The page the student was last on (1-based). */
  page: number;
  /** Pages finished, in any order. */
  done: number[];
  /** Kept so "Continue" can name the material without loading it. */
  title: string;
  pages: number;
  /** When it was last opened, ISO. */
  at: string;
};

type Store = Record<string, MaterialProgress>;

function read(): Store {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return stored && typeof stored === "object" ? (stored as Store) : {};
  } catch {
    return {};
  }
}

function write(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Private browsing: progress simply lasts for this visit only.
  }
}

export const getProgress = (materialId: string): MaterialProgress | null => read()[materialId] ?? null;

export const getAllProgress = (): Store => read();

/** The material opened most recently, for "Continue where you left off". */
export function getLastOpened(): ({ materialId: string } & MaterialProgress) | null {
  const entries = Object.entries(read());
  if (!entries.length) return null;
  const [materialId, progress] = entries.reduce((latest, entry) => (entry[1].at > latest[1].at ? entry : latest));
  return { materialId, ...progress };
}

export function saveProgress(
  materialId: string,
  update: { page: number; title: string; pages: number; done?: number; undone?: number },
): MaterialProgress {
  const store = read();
  const done = new Set(store[materialId]?.done ?? []);
  if (update.done) done.add(update.done);
  if (update.undone) done.delete(update.undone);
  const next: MaterialProgress = {
    page: update.page,
    done: [...done].sort((a, b) => a - b),
    title: update.title,
    pages: update.pages,
    at: new Date().toISOString(),
  };
  write({ ...store, [materialId]: next });
  return next;
}
