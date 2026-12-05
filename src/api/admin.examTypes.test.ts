import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/client")>();
  return { ...actual, request: client.request };
});

import {
  adminExamTypeSchema,
  createExamType,
  deleteExamType,
  getAdminExamTypes,
  updateExamType,
} from "./admin";

const ok = { success: true, message: null, errors: null, data: null };
const calls = () => client.request.mock.calls.map(([path, , init]) => ({ path: path as string, init: init as RequestInit & { json?: unknown } }));
const body = { code: "MIDTERM", name: "Midterm", description: null, isActive: true };

describe("Exam type API", () => {
  beforeEach(() => {
    client.request.mockReset();
    client.request.mockResolvedValue(ok);
  });

  it("lists inactive exam types too so they can be re-enabled", async () => {
    client.request.mockResolvedValue({ ...ok, data: [] });
    await expect(getAdminExamTypes()).resolves.toEqual([]);
    expect(calls()[0].path).toBe("/examtypes?includeInactive=true");
  });

  it("creates, replaces and deletes exam types", async () => {
    await createExamType(body);
    await updateExamType("t1", { ...body, isActive: false });
    await deleteExamType("t1");
    expect(calls()).toEqual([
      { path: "/examtypes", init: { method: "POST", json: body } },
      { path: "/examtypes/t1", init: { method: "PUT", json: { ...body, isActive: false } } },
      { path: "/examtypes/t1", init: { method: "DELETE" } },
    ]);
  });

  it("reports a rejected delete instead of treating it as done", async () => {
    client.request.mockResolvedValue({ success: false, message: "Exam type is in use.", errors: null });
    await expect(deleteExamType("t1")).rejects.toBeTruthy();
  });

  it("fills missing text so the table never shows null", () => {
    expect(adminExamTypeSchema.parse({ examTypeId: "t1", code: null, name: null, description: null, isActive: false })).toEqual({
      examTypeId: "t1",
      code: "Not available",
      name: "Not available",
      description: "",
      isActive: false,
    });
  });
});
