import { HttpResponse, delay, http } from "msw";
import type { ShortcutBody } from "@/api/shortcuts";

/**
 * Offline stand-in for the deployed `MyShortcuts` API (see
 * `src/api/shortcuts.ts`), used only when `VITE_USE_MSW=true`.
 */

const ok = <T,>(data: T) =>
  HttpResponse.json({ success: true, message: null, data, errors: null });
const fail = (status: number, message: string) =>
  HttpResponse.json({ success: false, message, data: null, errors: null }, { status });

/** The deployed catalog (InputActionCatalog, UserShortcutRules): actions and KeyboardEvent.code key names. */
const catalog = {
  actions: [
    { code: "TOGGLE_OPTION_A", name: "Toggle option A", description: "Toggle the first displayed option of the current question." },
    { code: "TOGGLE_OPTION_B", name: "Toggle option B", description: "Toggle the second displayed option of the current question." },
    { code: "TOGGLE_OPTION_C", name: "Toggle option C", description: "Toggle the third displayed option of the current question." },
    { code: "TOGGLE_OPTION_D", name: "Toggle option D", description: "Toggle the fourth displayed option of the current question." },
    { code: "READ_FOCUSED_CONTENT", name: "Read focused content", description: "Read the accessible content of the current focus without activating it." },
    { code: "TOGGLE_AUDIO_PLAYBACK", name: "Pause or resume audio", description: "Pause or resume the current audio playback without selecting an answer." },
    { code: "NEXT_ITEM", name: "Focus next item", description: "Move focus to the next available item and announce it; do not activate it." },
    { code: "PREVIOUS_ITEM", name: "Focus previous item", description: "Move focus to the previous available item and announce it; do not activate it." },
    { code: "ACTIVATE_FOCUSED_ITEM", name: "Activate focused item", description: "Activate the available focused control. Submission must use a separate safe confirmation step." },
    { code: "NEXT_QUESTION", name: "Next question", description: "Move to the next question in the attempt's displayed order." },
    { code: "PREVIOUS_QUESTION", name: "Previous question", description: "Move to the previous question in the attempt's displayed order." },
  ],
  keyCodes: [
    ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => `Key${letter}`),
    ..."0123456789".split("").map((digit) => `Digit${digit}`),
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Space", "Enter", "Escape",
  ],
  modifierOrder: ["Ctrl", "Alt", "Shift", "Meta"],
  reservedCombinations: ["Ctrl+KeyW", "Ctrl+KeyT", "Ctrl+KeyN", "Ctrl+KeyL", "Ctrl+KeyR", "Ctrl+KeyP", "Ctrl+KeyS", "Ctrl+KeyF", "Alt+Space"],
  requiresControlAltOrMeta: true,
};

type Row = ShortcutBody & {
  shortcutId: string;
  createdAt: string;
  updatedAt: string;
  eTag: string;
};

let revision = 1;
const row = (actionCode: string, keyCombination: string): Row => ({
  shortcutId: crypto.randomUUID(),
  actionCode,
  keyCombination,
  isEnabled: true,
  createdAt: "2026-11-05T09:00:00Z",
  updatedAt: "2026-11-05T09:00:00Z",
  eTag: `"${revision++}"`,
});

let rows: Row[] = [
  row("TOGGLE_OPTION_A", "Ctrl+Alt+Digit1"),
  row("TOGGLE_OPTION_B", "Ctrl+Alt+Digit2"),
  row("TOGGLE_OPTION_C", "Ctrl+Alt+Digit3"),
  row("TOGGLE_OPTION_D", "Ctrl+Alt+Digit4"),
  row("PREVIOUS_QUESTION", "Ctrl+Alt+ArrowLeft"),
  row("NEXT_QUESTION", "Ctrl+Alt+ArrowRight"),
  row("READ_FOCUSED_CONTENT", "Ctrl+Alt+KeyR"),
];

const conflict = (body: ShortcutBody, selfId?: string) =>
  rows.some(
    (item) =>
      item.shortcutId !== selfId &&
      (item.actionCode === body.actionCode ||
        item.keyCombination.toLowerCase() === body.keyCombination.toLowerCase()),
  );

export const shortcutHandlers = [
  http.get("*/me/shortcuts/catalog", async () => {
    await delay(200);
    return ok(catalog);
  }),
  http.get("*/me/shortcuts", async () => {
    await delay(250);
    return ok(rows);
  }),
  http.post("*/me/shortcuts", async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as ShortcutBody;
    if (conflict(body)) return fail(409, "This action or key combination is already configured.");
    const created = { ...row(body.actionCode, body.keyCombination), isEnabled: body.isEnabled };
    rows = [...rows, created];
    return ok(created);
  }),
  http.get("*/me/shortcuts/:shortcutId", async ({ params }) => {
    const found = rows.find((item) => item.shortcutId === params.shortcutId);
    return found ? ok(found) : fail(404, "Shortcut not found.");
  }),
  http.put("*/me/shortcuts/:shortcutId", async ({ params, request }) => {
    await delay(300);
    const found = rows.find((item) => item.shortcutId === params.shortcutId);
    if (!found) return fail(404, "Shortcut not found.");
    const match = request.headers.get("If-Match");
    if (match && match !== found.eTag)
      return fail(412, "This shortcut was changed by someone else. Reload and try again.");
    const body = (await request.json()) as ShortcutBody;
    if (conflict(body, found.shortcutId))
      return fail(409, "This key combination is already used by another action.");
    const updated = {
      ...found,
      ...body,
      updatedAt: new Date().toISOString(),
      eTag: `"${revision++}"`,
    };
    rows = rows.map((item) => (item === found ? updated : item));
    return ok(updated);
  }),
  http.delete("*/me/shortcuts/:shortcutId", async ({ params }) => {
    await delay(300);
    rows = rows.filter((item) => item.shortcutId !== params.shortcutId);
    return ok(null);
  }),
];
