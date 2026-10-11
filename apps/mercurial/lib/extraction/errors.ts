export type ExtractionErrorCode = "corrupt_pdf" | "encrypted_pdf" | "limit" | "incomplete" | "invalid_response" | "network" | "timeout" | "suspended";
export type PdfFailureStage = "dependency_resolution" | "worker_bootstrap" | "worker_spawn" | "worker_output" | "worker_exit" | "import_unpdf" | "import_canvas" | "import_pdfjs" | "setup_pdfjs";

export class ExtractionError extends Error {
  readonly retry: "never" | "later" | "suspended";
  constructor(readonly code: ExtractionErrorCode, message: string, readonly stage?: PdfFailureStage) {
    super(message);
    this.name = "ExtractionError";
    this.retry = code === "network" || code === "timeout" ? "later" : code === "suspended" ? "suspended" : "never";
  }
}
