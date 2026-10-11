import { MercurialHttpError } from "../mercurial/http";
/** Validate before upload/retry mutation; the scheduled Codex worker drains durable originals. */
export function importProcessingMode(request: Request): "deferred" {
  const values = new URL(request.url).searchParams.getAll("processing");
  if (!values.length || values.length === 1 && (values[0] === "auto" || values[0] === "deferred")) return "deferred";
  throw new MercurialHttpError(422, "Le mode de traitement n’est pas valide.", "invalid_processing_mode");
}
