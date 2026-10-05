import type {
  DocumentSummaryMercurial,
  ImportIssuesMercurial,
} from "../../app/views/documents-mercurial-view";

export interface PageMetadata {
  total: number;
  start: number;
  nextCursor: string | null;
}
export interface DocumentsResponse {
  documents: DocumentSummaryMercurial[];
  pagination: PageMetadata;
  importIssues: ImportIssuesMercurial;
}
type Section = "documents" | "issues";
type History = Record<Section, Array<string | null>>;

/** Keeps only the visible rows; cursor history lets each list navigate independently. */
export class DocumentsController {
  result: DocumentsResponse = {
    documents: [],
    pagination: { total: 0, start: 0, nextCursor: null },
    importIssues: { items: [], total: 0, start: 0, nextCursor: null },
  };
  loading = false;
  error = "";
  private history: History = { documents: [null], issues: [null] };
  private sequence = 0;
  private listeners = new Set<() => void>();
  constructor(private fetchPage: (url: string) => Promise<DocumentsResponse>) {}
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private notify() {
    for (const listener of this.listeners) listener();
  }
  canPrevious(section: Section) {
    return this.history[section].length > 1;
  }
  refresh() {
    return this.load(this.history);
  }
  reset() {
    return this.load({ documents: [null], issues: [null] });
  }
  next(section: Section) {
    const cursor =
      section === "documents"
        ? this.result.pagination.nextCursor
        : this.result.importIssues.nextCursor;
    return cursor
      ? this.load({
          ...this.history,
          [section]: [...this.history[section], cursor],
        })
      : Promise.resolve();
  }
  previous(section: Section) {
    return this.canPrevious(section)
      ? this.load({
          ...this.history,
          [section]: this.history[section].slice(0, -1),
        })
      : Promise.resolve();
  }
  first(section: Section) {
    return this.load({ ...this.history, [section]: [null] });
  }
  private async load(history: History): Promise<void> {
    const sequence = ++this.sequence;
    this.loading = true;
    this.error = "";
    this.notify();
    const query = new URLSearchParams();
    const cursor = history.documents.at(-1),
      issueCursor = history.issues.at(-1);
    if (cursor) query.set("cursor", cursor);
    if (issueCursor) query.set("issueCursor", issueCursor);
    try {
      const result = await this.fetchPage(
        "/api/mercurial/documents" + (query.size ? `?${query}` : ""),
      );
      if (sequence === this.sequence) {
        this.result = result;
        this.history = history;
      }
    } catch (error) {
      if (sequence === this.sequence) {
        this.error =
          error instanceof Error
            ? error.message
            : "Page indisponible. Réessayez.";
        throw error;
      }
    } finally {
      if (sequence === this.sequence) {
        this.loading = false;
        this.notify();
      }
    }
  }
}
