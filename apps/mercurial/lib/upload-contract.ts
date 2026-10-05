// Shared with the browser; deliberately contains no server imports.
export const MAX_UPLOAD_BYTES = 4_000_000;
export const UPLOAD_LIMIT_LABEL = "4 Mo";
export type PdfUploadResult = { status: "imported" | "duplicate" | "failed"; documentId?: string; needsReview?: boolean; error?: string };
