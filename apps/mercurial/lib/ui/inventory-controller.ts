import Decimal from "decimal.js";
import type { Inventory, InventoryLine, InventoryPatch, MercurialeRow, Unit } from "../contracts";
import { assessInventoryExport } from "../inventory/export-validation";

export function normalizeDecimalInput(value: string): string | null | undefined {
  const normalized = value.replace(/[\s\u00a0\u202f]/gu, "").replace(",", ".");
  if (!normalized) return null;
  return /^(?:0|[1-9]\d{0,19})(?:\.\d{1,8})?$/u.test(normalized) ? normalized : undefined;
}

export function comparableHistory<T extends { unit: Unit | null }>(rows: T[], unit: Unit | null): T[] {
  return unit ? rows.filter((row) => row.unit === unit) : [];
}

export function lineReasons(line: InventoryLine): string[] {
  if (line.quantity === null) return ["Quantité non comptée"];
  if (new Decimal(line.quantity).isZero()) return [];
  const reasons: string[] = [];
  if (!line.description.trim()) reasons.push("Désignation manquante");
  if (!line.unit) reasons.push("Unité manquante");
  if (line.unitPrice === null) reasons.push("Prix manquant");
  return reasons;
}

type Change = Partial<Pick<InventoryLine, "supplierName" | "supplierReference" | "description" | "unit" | "unitPrice" | "quantity">>;
type Operation =
  | { operation: "update"; lineId: string; changes: Change }
  | { operation: "remove"; lineId: string }
  | { operation: "add-manual"; line: Pick<InventoryLine, "supplierName" | "supplierReference" | "description" | "unit" | "unitPrice" | "quantity">; tempId: string }
  | { operation: "add-from-mercuriale"; sourceLineId: string; preview: InventoryLine; tempId: string };

function project(inventory: Inventory, operations: Operation[]): Inventory {
  const lines = [...inventory.lines];
  for (const operation of operations) {
    if (operation.operation === "update") {
      const index = lines.findIndex((line) => line.id === operation.lineId);
      if (index >= 0) lines[index] = { ...lines[index]!, ...operation.changes };
    } else if (operation.operation === "remove") {
      const index = lines.findIndex((line) => line.id === operation.lineId);
      if (index >= 0) lines.splice(index, 1);
    } else {
      lines.push(operation.operation === "add-manual" ? {
        ...operation.line, id: operation.tempId, sourceLineId: null, variantKey: null, position: lines.length,
      } : operation.preview);
    }
  }
  return { ...inventory, lines };
}

export class InventoryController {
  private confirmed: Inventory;
  private operations: Operation[] = [];
  private running: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private cellDrafts = new Map<string, string>();
  private exportBlockedLines = new Map<string, InventoryLine>();
  private exportBlockedIds: string[] = [];
  private exportTotalBlocked = false;
  private latestExportAttempt = 0;
  private save: (patch: InventoryPatch) => Promise<Response>;
  draft: Inventory;
  status: "saving" | "saved" | "error" | "conflict" = "saved";
  error: string | null = null;
  exportFeedbackVersion = 0;

  constructor(inventory: Inventory, save: (patch: InventoryPatch) => Promise<Response>) {
    this.confirmed = inventory;
    this.draft = inventory;
    this.save = save;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() { for (const listener of this.listeners) listener(); }

  setCellDraft(key: string, value: string | null): void {
    if (value === null) {
      this.cellDrafts.delete(key);
      this.reconcileExportBlockedLines();
    }
    else this.cellDrafts.set(key, value);
    this.notify();
  }

  cellDraft(key: string): string | undefined { return this.cellDrafts.get(key); }
  get hasCellDrafts(): boolean { return this.cellDrafts.size > 0; }
  get firstCellDraftKey(): string | undefined { return this.cellDrafts.keys().next().value; }

  get blockedLineIds(): readonly string[] { return this.exportBlockedIds; }

  beginExportAttempt(): number { return ++this.latestExportAttempt; }

  setExportBlockedLines(lineIds: readonly string[], exported: Inventory = this.confirmed, attempt = this.latestExportAttempt): void {
    if (attempt !== this.latestExportAttempt) return;
    const lines = new Map(exported.lines.map((line) => [line.id, line]));
    const exportedAssessment = lineIds.length ? assessInventoryExport(exported) : null;
    this.exportTotalBlocked = exportedAssessment !== null && !exportedAssessment.ok && exportedAssessment.code === "excel_precision";
    this.exportBlockedLines = new Map();
    for (const id of lineIds) {
      const line = lines.get(id);
      if (line) this.exportBlockedLines.set(id, { ...line });
    }
    this.exportBlockedIds = [...this.exportBlockedLines.keys()];
    this.reconcileExportBlockedLines();
    this.exportFeedbackVersion++;
    this.notify();
  }

  private reconcileExportBlockedLines(): void {
    // A rejection stays attached to the exported fields until a complete correction is confirmed.
    if (!this.exportBlockedLines.size) return;
    const confirmed = new Map(this.confirmed.lines.map((line) => [line.id, line]));
    const assessment = assessInventoryExport(this.confirmed);
    const invalidIds = new Set(assessment.ok ? [] : assessment.lineIds);
    for (const [id, exported] of this.exportBlockedLines) {
      const line = confirmed.get(id);
      const corrected = line && (line.quantity !== exported.quantity || line.description !== exported.description || line.unit !== exported.unit || line.unitPrice !== exported.unitPrice);
      const hasDraft = [...this.cellDrafts.keys()].some((key) => key.startsWith(`${id}:`));
      const resolved = this.exportTotalBlocked ? assessment.ok : corrected && !invalidIds.has(id);
      if (!line || (resolved && !hasDraft)) {
        this.exportBlockedLines.delete(id);
      }
    }
    if (this.exportBlockedIds.length !== this.exportBlockedLines.size) this.exportBlockedIds = [...this.exportBlockedLines.keys()];
  }

  private enqueue(operation: Operation): void {
    this.operations.push(operation);
    this.draft = project(this.confirmed, this.operations);
    this.notify();
    if (this.status !== "conflict" && this.status !== "error") this.start();
  }

  update(lineId: string, changes: Change): void { this.enqueue({ operation: "update", lineId, changes }); }
  remove(lineId: string): void { this.enqueue({ operation: "remove", lineId }); }
  addManual(line: Extract<Operation, { operation: "add-manual" }>["line"]): void {
    this.enqueue({ operation: "add-manual", line, tempId: `local-${crypto.randomUUID()}` });
  }
  addFromMercuriale(row: MercurialeRow): void {
    const tempId = `local-${crypto.randomUUID()}`;
    this.enqueue({ operation: "add-from-mercuriale", sourceLineId: row.lineId, tempId, preview: {
      id: tempId, sourceLineId: row.lineId, variantKey: row.variantKey,
      supplierName: row.supplierName, supplierReference: row.supplierReference,
      description: row.description, unit: row.unit, unitPrice: row.unitPrice,
      quantity: null, position: this.draft.lines.length,
    } });
  }

  private start(): void {
    if (this.running || !this.operations.length) return;
    this.status = "saving";
    this.error = null;
    this.notify();
    this.running = this.drain().finally(() => { this.running = null; });
    void this.running.catch(() => undefined);
  }

  private async drain(): Promise<void> {
    while (this.operations.length) {
      const operation = this.operations[0]!;
      const { tempId: _tempId, preview: _preview, ...wire } = operation as Operation & { tempId?: string; preview?: InventoryLine };
      const patch = { ...wire, inventoryId: this.confirmed.id, expectedRevision: this.confirmed.revision } as InventoryPatch;
      try {
        let response: Response;
        try { response = await this.save(patch); }
        catch { throw new Error("Connexion interrompue. Vérifiez votre connexion, puis réessayez."); }
        const payload = await response.json().catch(() => ({})) as Inventory & { error?: string };
        if (!response.ok) {
          this.status = response.status === 409 ? "conflict" : "error";
          this.error = payload.error ?? "Enregistrement impossible.";
          this.notify();
          throw new Error(this.error);
        }
        if (operation.operation === "add-manual" || operation.operation === "add-from-mercuriale") {
          const previousIds = new Set(this.confirmed.lines.map((line) => line.id));
          const added = payload.lines.find((line) => !previousIds.has(line.id));
          if (!added) throw new Error("Le nouveau produit n’a pas été confirmé. Réessayez.");
          this.operations = this.operations.map((pending, index) => index > 0 && (pending.operation === "update" || pending.operation === "remove") && pending.lineId === operation.tempId
            ? { ...pending, lineId: added.id } : pending);
        }
        if (operation.operation === "remove") {
          for (const key of this.cellDrafts.keys()) {
            if (key.startsWith(`${operation.lineId}:`)) this.cellDrafts.delete(key);
          }
        }
        this.confirmed = payload;
        this.operations.shift();
        this.draft = project(this.confirmed, this.operations);
        this.reconcileExportBlockedLines();
        this.notify();
      } catch (error) {
        if (this.status === "saving") {
          this.status = "error";
          this.error = error instanceof Error ? error.message : "Enregistrement impossible.";
          this.notify();
        }
        throw error;
      }
    }
    this.status = "saved";
    this.error = null;
    this.notify();
  }

  async settled(): Promise<void> {
    if (this.running) await this.running;
    if (this.status === "error" || this.status === "conflict") return Promise.reject(new Error(this.error ?? "Enregistrement impossible."));
    if (this.hasCellDrafts) throw new Error("Corrigez ou validez les saisies en cours avant de continuer.");
  }

  retry(): void { if (this.status === "error") this.start(); }

  reapply(fresh: Inventory): void {
    this.confirmed = fresh;
    this.draft = project(fresh, this.operations);
    this.reconcileExportBlockedLines();
    this.status = "saved";
    this.error = null;
    this.notify();
    this.start();
  }

  get revision(): number { return this.confirmed.revision; }
  get canExport(): boolean { return this.status === "saved" && this.operations.length === 0 && !this.hasCellDrafts; }
}
