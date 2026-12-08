import { z } from "zod";
import { envelopeFailure, request, requestBlob } from "@/api/client";

const rowSchema = z.object({
  rowNumber: z.number(), values: z.record(z.string()).nullable().optional(), status: z.string().nullable().optional(),
  userId: z.string().nullable().optional(), errors: z.array(z.object({ field: z.string().nullable().optional(), code: z.string().nullable().optional() })).nullable().optional(),
  /** Student batches only: Ready, Attached, Pending, Invalid or Missing. */
  photoStatus: z.string().nullable().optional(),
});
const batchSchema = z.object({
  batchId: z.string(), role: z.string().nullable().optional(), status: z.string().nullable().optional(), revision: z.string(),
  totalRows: z.number(), errorRows: z.number(), expiresAt: z.string(), failureCode: z.string().nullable().optional(),
  credentialsExpiresAt: z.string().nullable().optional(), credentialsAvailable: z.boolean(), rows: z.array(rowSchema).nullable().optional(),
});
const envelope = z.object({ success: z.boolean(), message: z.string().nullable().optional(), data: batchSchema.nullable(), errors: z.array(z.string()).nullable().optional() });
export type AccountImportBatch = z.infer<typeof batchSchema>;

async function unwrap(path: string, init?: RequestInit & { json?: unknown }) {
  const result = await request(path, envelope, init);
  if (!result.success || !result.data) throw envelopeFailure(result);
  return result.data;
}

export const getAccountImportTemplate = (role: string, universityId?: string) => {
  const query = new URLSearchParams({ role });
  // The backend needs the target university to build a Staff template for Admins.
  if (universityId) query.set("universityId", universityId);
  return requestBlob(`/account-imports/template?${query.toString()}`);
};
/** The Backend's own limit for the photos archive. */
export const MAX_PHOTOS_ZIP_BYTES = 50 * 1024 * 1024;
/**
 * `photosZip` is for Student imports only: JPEG or PNG files named after the
 * student code (SE123.jpg), each matched to the row with that UserCode.
 */
export const previewAccountImport = (role: string, file: File, universityId?: string, photosZip?: File | null) => {
  const body = new FormData();
  body.set("Role", role);
  body.set("File", file);
  // Admins import Staff for a chosen university; Staff imports stay in their own scope.
  if (universityId) body.set("UniversityId", universityId);
  if (photosZip) body.set("PhotosZip", photosZip);
  return unwrap("/account-imports/preview", { method: "POST", body });
};
export const getAccountImport = (batchId: string) => unwrap(`/account-imports/${batchId}`);
export const commitAccountImport = (batch: AccountImportBatch, operationId: string) =>
  unwrap(`/account-imports/${batch.batchId}/commit`, { method: "POST", json: { operationId, expectedRevision: batch.revision } });
export const getAccountImportResult = (batchId: string) => requestBlob(`/account-imports/${batchId}/result-file`);
export const downloadAccountImportCredentials = (batchId: string) => requestBlob(`/account-imports/${batchId}/credentials/download`, { method: "POST" });

const photoEnvelope = z.object({ success: z.boolean(), message: z.string().nullable().optional(),
  data: z.object({ url: z.string(), expiresAt: z.string().nullable().optional() }).nullable().optional(), errors: z.array(z.string()).nullable().optional() });
/** A short-lived link to the photo staged for one row of a Student batch. */
export async function getAccountImportPhoto(batchId: string, rowNumber: number) {
  const result = await request(`/account-imports/${batchId}/rows/${rowNumber}/photo`, photoEnvelope);
  if (!result.success || !result.data) throw envelopeFailure(result);
  return result.data;
}
