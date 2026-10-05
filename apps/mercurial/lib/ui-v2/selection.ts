import type { MercurialeRow } from "../contracts";
import { comparableHistory } from "./inventory-controller";

export async function loadInitialDate(loadInventories: () => Promise<string | null>, loadMercuriale: (date: string) => Promise<void>, fallback: string): Promise<void> {
  await loadMercuriale((await loadInventories()) ?? fallback);
}

export class LatestRows {
  private sequence = 0;
  date = "";
  rows: MercurialeRow[] = [];

  async load(date: string, fetchRows: (date: string) => Promise<MercurialeRow[]>): Promise<boolean> {
    const sequence = ++this.sequence;
    const rows = await fetchRows(date);
    if (sequence !== this.sequence) return false;
    this.date = date;
    this.rows = rows;
    return true;
  }
}

export class HistorySelection {
  private sequence = 0;
  selected: MercurialeRow | null = null;
  rows: MercurialeRow[] = [];
  loading = false;
  error = "";
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private notify(): void { for (const listener of this.listeners) listener(); }

  clear(): void {
    this.sequence++;
    this.selected = null;
    this.rows = [];
    this.loading = false;
    this.error = "";
    this.notify();
  }

  async select(row: MercurialeRow, load: (variantKey: string) => Promise<MercurialeRow[]>): Promise<void> {
    const sequence = ++this.sequence;
    this.selected = row;
    this.rows = [];
    this.loading = true;
    this.error = "";
    this.notify();
    try {
      const rows = comparableHistory(await load(row.variantKey), row.unit);
      if (sequence === this.sequence) this.rows = rows;
    } catch {
      if (sequence === this.sequence) this.error = "Historique indisponible. Réessayez.";
    } finally {
      if (sequence === this.sequence) { this.loading = false; this.notify(); }
    }
  }
}
