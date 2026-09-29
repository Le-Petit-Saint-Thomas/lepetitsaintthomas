import type { InvoiceDocument } from "./types";

export const DOCUMENTS_PAGE_SIZE = 20;

function searchHaystack(value: string | undefined): string {
  return (value ?? "").toLocaleLowerCase("fr-FR");
}

export function filterDocuments(documents: InvoiceDocument[], query: string): InvoiceDocument[] {
  const needle = query.trim().toLocaleLowerCase("fr-FR");
  if (!needle) return documents;
  return documents.filter((document) => {
    return searchHaystack(document.filename).includes(needle) || searchHaystack(document.supplier).includes(needle);
  });
}

export function paginateDocuments<T>(items: T[], page: number, pageSize = DOCUMENTS_PAGE_SIZE): {
  items: T[];
  page: number;
  pageCount: number;
  total: number;
} {
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: current,
    pageCount,
    total,
  };
}
