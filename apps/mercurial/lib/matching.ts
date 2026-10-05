import type { InvoiceLine, Product } from "./types";

function searchValue(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr-FR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function containsLabel(description: string, label: string): boolean {
  return ` ${description} `.includes(` ${label} `);
}

/**
 * Match only explicit catalogue labels. This deliberately does not infer a
 * product from a unit, price, or an approximate description.
 */
export function matchProductDeterministically(line: Pick<InvoiceLine, "productId" | "originalDescription" | "normalizedUnit" | "packSizeUnit">, products: Product[]): Product | undefined {
  const existing = line.productId ? products.find((product) => product.id === line.productId) : undefined;
  const expectedUnit = line.normalizedUnit ?? line.packSizeUnit;
  if (existing && (!expectedUnit || existing.unit === expectedUnit)) return existing;

  const description = searchValue(line.originalDescription);
  const candidates = products.flatMap((product) => {
    if (expectedUnit && product.unit !== expectedUnit) return [];

    const labels = [...new Set([product.name, ...product.aliases].map(searchValue).filter((label) => label.length > 0))];
    const matchingLabel = labels.filter((label) => containsLabel(description, label)).sort((a, b) => b.length - a.length)[0];
    if (!matchingLabel) return [];

    return [{ product, score: matchingLabel.length * 10 + (matchingLabel === searchValue(product.name) ? 1 : 0) }];
  });
  if (!candidates.length) return undefined;

  const highestScore = Math.max(...candidates.map((candidate) => candidate.score));
  const best = candidates.filter((candidate) => candidate.score === highestScore);
  return best.length === 1 ? best[0].product : undefined;
}
