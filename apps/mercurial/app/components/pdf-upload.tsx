"use client";

import { useRef, useState } from "react";
import { MAX_UPLOAD_BYTES, UPLOAD_LIMIT_LABEL, type PdfUploadResult } from "@/lib/upload-contract";

export function PdfUpload({ onImported }: { onImported?: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const upload = async (file?: File) => {
    if (!file || busy) return;
    if (!file.name.toLowerCase().endsWith(".pdf") || file.size > MAX_UPLOAD_BYTES) {
      setMessage(`Sélectionnez un PDF de ${UPLOAD_LIMIT_LABEL} maximum.`);
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    setMessage("Import en cours. Vous pouvez continuer à consulter les factures.");
    try {
      const form = new FormData();
      form.append("files", file);
      const response = await fetch("/api/import/upload", { method: "POST", body: form });
      const payload = await response.json().catch(() => ({})) as { results?: PdfUploadResult[]; error?: string };
      const reference = response.headers.get("X-Request-Id");
      if (!response.ok) throw new Error(`${payload.error ?? (response.status === 413 ? "PDF trop volumineux : 4 Mo maximum." : "Import indisponible. Réessayez.")}${reference ? ` Référence : ${reference}` : ""}`);
      const result = payload.results?.[0];
      if (!result) throw new Error("Réponse d’import incomplète. Actualisez les factures avant de réessayer.");
      const outcome = result.status === "duplicate" ? "Ce PDF est déjà enregistré." : result.status === "failed" ? (result.error ?? "Original conservé. Le motif de l’échec figure dans Factures.") : result.needsReview ? "PDF enregistré. Vérifiez les éléments signalés ci-dessous." : "Facture importée.";
      setMessage(`${outcome}${result.status === "failed" && reference ? ` Référence : ${reference}` : ""}`);
      try { await onImported?.(); }
      catch { setMessage(`${outcome} La liste n’a pas pu être actualisée ; rechargez la page.`); }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Envoi interrompu. Actualisez avant de réessayer le même PDF.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return <section className="card import-card" aria-labelledby="pdf-upload-title" aria-busy={busy}>
    <div><h2 id="pdf-upload-title">Importer des factures</h2>
      <p className="muted">Ajoutez un PDF ({UPLOAD_LIMIT_LABEL} maximum) ou synchronisez Gmail dans Paramètres.</p>
      <p className="muted">Privilégiez un PDF dont le texte peut être sélectionné. Un scan sans texte peut nécessiter une copie avec reconnaissance de texte ; son original reste conservé si l’extraction échoue.</p>
      <button className="button outline" disabled={busy} onClick={() => input.current?.click()} type="button">{busy ? "Import en cours…" : "Choisir un PDF"}</button>
      <input ref={input} accept=".pdf,application/pdf" aria-label="Fichier PDF à importer" hidden disabled={busy} onChange={(event) => void upload(event.target.files?.[0])} type="file" />
      {message ? <p role="status" aria-live="polite">{message}</p> : null}
    </div>
  </section>;
}
