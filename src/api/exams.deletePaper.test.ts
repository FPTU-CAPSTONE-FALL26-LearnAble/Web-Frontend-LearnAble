import { beforeEach, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import { deleteExamPaper } from "./exams";
const client = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async original => ({ ...await original<typeof import("@/api/client")>(), request: client.request }));
beforeEach(() => client.request.mockReset());
it("sends the exact paper ETag and accepts the deployed null-data success envelope", async () => {
 client.request.mockResolvedValue({ success: true, data: null, message: "Exam paper deleted successfully" });
 await expect(deleteExamPaper("paper-1", '"paper-1-42"')).resolves.toBeNull();
 expect(client.request).toHaveBeenCalledWith("/exampapers/paper-1", expect.anything(), { method: "DELETE", headers: { "If-Match": '"paper-1-42"' } });
});
it("preserves a business refusal returned in a success-status envelope", async () => {
 client.request.mockResolvedValue({ success: false, data: null, message: "This paper is linked to a practice activity.", errors: [] });
 const error = await deleteExamPaper("p", '"r"').catch(e => e);
 expect(error).toBeInstanceOf(ApiFailure);
 if (!(error instanceof ApiFailure)) throw error;
 expect(error.serverMessage).toBe("This paper is linked to a practice activity.");
});
